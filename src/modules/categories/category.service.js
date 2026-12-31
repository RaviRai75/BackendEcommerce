import { AppError } from "../../utils/AppError.js";
import { ErrorCode } from "../../utils/errorCodes.js";
import {
  invalidateCategoryCache,
  publicCache,
} from "../../utils/publicCache.js";
import {
  inSession,
  saveOptions,
  withCatalogueWrite,
} from "../catalogue/catalogueWrite.js";
import { Product, ProductStatus } from "../products/product.model.js";
import { auditService } from "../system/audit.service.js";
import { AuditAction, AuditTargetType } from "../system/auditLog.model.js";
import {
  safeCustomizationDto,
  resolveEffectiveCustomization,
} from "../customization/customizationConfig.js";
import { sizeGuideService } from "../sizeGuides/sizeGuide.service.js";
import { mediaService } from "../../services/media/media.service.js";
import { MediaPurpose } from "../media/mediaAsset.model.js";
import { Category, CategoryStatus } from "./category.model.js";

function categoryImageDto(media, { includeManagement = false } = {}) {
  if (!media) return null;
  const dto = {
    type: media.type,
    url: media.url,
    publicId: media.publicId,
    altText: media.altText,
    delivery: mediaService.deliveryForMedia(media),
  };
  if (includeManagement) dto.assetId = media.assetId.toString();
  return dto;
}

async function assertCategoryImage(image, session = null) {
  if (!image) return;
  await mediaService.assertReadyMedia(image, {
    purpose: MediaPurpose.CATEGORY,
    session,
    label: "category image",
  });
}

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function publicCategory(category) {
  return {
    id: category._id.toString(),
    slug: category.slug,
    name: category.name,
    description: category.description ?? null,
    image: categoryImageDto(category.image),
    seo: {
      title: category.seo?.title ?? null,
      description: category.seo?.description ?? null,
    },
    customization: safeCustomizationDto(
      resolveEffectiveCustomization(null, category),
    ),
  };
}

function adminCategory(category) {
  const value = category.toObject ? category.toObject() : category;
  return {
    ...publicCategory(value),
    image: categoryImageDto(value.image, { includeManagement: true }),
    sizeGuideId: value.sizeGuide?.toString?.() ?? null,
    status: value.status,
    revision: value.__v ?? 0,
    sortOrder: value.sortOrder,
    publishedAt: value.publishedAt ?? null,
    archivedAt: value.archivedAt ?? null,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

function statusAuditAction(status) {
  if (status === CategoryStatus.PUBLISHED)
    return AuditAction.CATEGORY_PUBLISHED;
  if (status === CategoryStatus.ARCHIVED) return AuditAction.CATEGORY_ARCHIVED;
  return AuditAction.CATEGORY_UPDATED;
}

async function publishedProductUses(categoryId, session) {
  return inSession(
    Product.exists({ category: categoryId, status: ProductStatus.PUBLISHED }),
    session,
  );
}

export const categoryService = {
  async listPublic() {
    return publicCache.getOrLoad("categories:list", 300_000, async () => {
      const categories = await Category.find({
        status: CategoryStatus.PUBLISHED,
      })
        .sort({ sortOrder: 1, name: 1 })
        .lean();
      return categories.map(publicCategory);
    });
  },

  async getPublicBySlug(slug) {
    return publicCache.getOrLoad(
      `categories:slug:${String(slug).trim().toLowerCase()}`,
      300_000,
      async () => {
        const category = await Category.findOne({
          slug,
          status: CategoryStatus.PUBLISHED,
        }).lean();
        if (!category) throw AppError.notFound("Category");
        return publicCategory(category);
      },
    );
  },

  async listAdmin({ page = 1, limit = 24, status, q } = {}) {
    const query = {};
    if (status) query.status = status;
    if (q) query.name = { $regex: escapeRegex(q), $options: "i" };
    const [categories, total] = await Promise.all([
      Category.find(query)
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Category.countDocuments(query),
    ]);
    return {
      categories: categories.map(adminCategory),
      total,
      page,
      limit,
    };
  },

  async getAdminById(id) {
    const category = await Category.findById(id).lean();
    if (!category) throw AppError.notFound("Category");
    return adminCategory(category);
  },

  async create(input, actor, req) {
    await sizeGuideService.assertExists(input.sizeGuideId);
    await assertCategoryImage(input.image);
    const category = await Category.create({
      image: input.image ?? null,
      name: input.name,
      slug: input.slug,
      description: input.description,
      seo: input.seo,
      customization: input.customization,
      sizeGuide: input.sizeGuideId ?? null,
      sortOrder: input.sortOrder,
    });
    await auditService.record({
      action: AuditAction.CATEGORY_CREATED,
      actor,
      targetType: AuditTargetType.CATEGORY,
      targetId: category._id,
      targetLabel: category.name,
      req,
    });
    invalidateCategoryCache();
    return adminCategory(category);
  },

  async update(id, input, actor, req) {
    const changedFields = [];
    const fields = {};
    for (const field of [
      "name",
      "slug",
      "description",
      "seo",
      "customization",
      "image",
      "sortOrder",
    ]) {
      if (Object.hasOwn(input, field)) {
        fields[field] = input[field];
        changedFields.push(field);
      }
    }
    if (Object.hasOwn(input, "sizeGuideId")) {
      fields.sizeGuide = input.sizeGuideId ?? null;
      changedFields.push("sizeGuide");
    }

    let previousAssetId = null;
    const category = await withCatalogueWrite(async (session) => {
      const current = await inSession(Category.findById(id), session);
      if (!current) throw AppError.notFound("Category");
      previousAssetId = current.image?.assetId?.toString() ?? null;
      if (current.__v !== input.expectedRevision) {
        throw new AppError(ErrorCode.STOCK_CHANGED, {
          message:
            "This category changed after you loaded it. Reload and try again.",
        });
      }
      if (current.status === CategoryStatus.ARCHIVED) {
        throw new AppError(ErrorCode.VALIDATION_ERROR, {
          message: "Archived categories cannot be changed.",
        });
      }
      if (Object.hasOwn(input, "sizeGuideId")) {
        await sizeGuideService.assertExists(input.sizeGuideId, { session });
      }
      await assertCategoryImage(input.image, session);

      const updated = await Category.findOneAndUpdate(
        {
          _id: id,
          __v: input.expectedRevision,
          status: { $ne: CategoryStatus.ARCHIVED },
        },
        { $set: fields, $inc: { __v: 1 } },
        { new: true, runValidators: true, session },
      );
      if (!updated) {
        throw new AppError(ErrorCode.STOCK_CHANGED, {
          message:
            "This category changed after you loaded it. Reload and try again.",
        });
      }
      return updated;
    });

    await auditService.record({
      action: AuditAction.CATEGORY_UPDATED,
      actor,
      targetType: AuditTargetType.CATEGORY,
      targetId: category._id,
      targetLabel: category.name,
      metadata: { changedFields },
      req,
    });
    const nextAssetId = category.image?.assetId?.toString() ?? null;
    if (
      Object.hasOwn(input, "image") &&
      previousAssetId &&
      previousAssetId !== nextAssetId
    ) {
      await mediaService.deleteUnreferencedAssets(
        [previousAssetId],
        actor,
        req,
      );
    }
    invalidateCategoryCache();
    return adminCategory(category);
  },

  async setStatus(id, input, actor, req) {
    const { status, expectedRevision } = input;
    let changed = false;
    let archivedAssetId = null;
    const category = await withCatalogueWrite(async (session) => {
      const document = await inSession(
        Category.findOne({ _id: id, __v: expectedRevision }),
        session,
      );
      if (!document) {
        if (await inSession(Category.exists({ _id: id }), session))
          throw new AppError(ErrorCode.STOCK_CHANGED, {
            message:
              "This category changed after you loaded it. Reload and try again.",
          });
        throw AppError.notFound("Category");
      }
      if (document.status === CategoryStatus.ARCHIVED) {
        throw new AppError(ErrorCode.VALIDATION_ERROR, {
          message: "Archived categories cannot be restored.",
        });
      }
      if (document.status === status) return document;

      if (
        [CategoryStatus.DRAFT, CategoryStatus.ARCHIVED].includes(status) &&
        (await publishedProductUses(document._id, session))
      ) {
        throw new AppError(ErrorCode.VALIDATION_ERROR, {
          message:
            "Unpublish products in this category before changing its public status.",
        });
      }

      document.status = status;
      document.publishedAt =
        status === CategoryStatus.PUBLISHED ? new Date() : undefined;
      document.archivedAt =
        status === CategoryStatus.ARCHIVED ? new Date() : undefined;
      if (status === CategoryStatus.ARCHIVED && document.image?.assetId) {
        archivedAssetId = document.image.assetId.toString();
        document.image = null;
      }
      document.increment();
      await document.save(saveOptions(session));

      changed = true;
      return document;
    });

    if (changed) {
      await auditService.record({
        action: statusAuditAction(status),
        actor,
        targetType: AuditTargetType.CATEGORY,
        targetId: category._id,
        targetLabel: category.name,
        metadata: { status },
        req,
      });
    }
    if (archivedAssetId) {
      await mediaService.deleteUnreferencedAssets(
        [archivedAssetId],
        actor,
        req,
      );
    }
    invalidateCategoryCache();
    return adminCategory(category);
  },
};
