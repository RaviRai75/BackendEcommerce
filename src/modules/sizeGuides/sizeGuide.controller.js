import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  sendPublicCached,
  sendPublicPaginated,
} from "../../utils/publicCache.js";
import {
  sendCreated,
  sendPaginated,
  sendSuccess,
} from "../../utils/response.js";
import { sizeGuideService } from "./sizeGuide.service.js";

export const listPublicSizeGuides = asyncHandler(async (req, res) => {
  const result = await sizeGuideService.listPublic(req.query);
  sendPublicPaginated(
    req,
    res,
    result.guides,
    result,
    {},
    { cacheControl: "public, max-age=120, stale-while-revalidate=300" },
  );
});

export const getPublicSizeGuide = asyncHandler(async (req, res) => {
  sendPublicCached(
    req,
    res,
    await sizeGuideService.getPublicBySlug(req.params.slug),
    { cacheControl: "public, max-age=120, stale-while-revalidate=300" },
  );
});

export const listAdminSizeGuides = asyncHandler(async (req, res) => {
  const result = await sizeGuideService.listAdmin(req.query);
  sendPaginated(res, result.guides, result, {
    filters: {
      state: req.query.state ?? null,
      q: req.query.q ?? null,
    },
  });
});

export const getAdminSizeGuide = asyncHandler(async (req, res) => {
  sendSuccess(res, await sizeGuideService.getAdminById(req.params.id));
});

export const createSizeGuide = asyncHandler(async (req, res) => {
  sendCreated(
    res,
    await sizeGuideService.create(req.body, req.user, req.serviceContext),
  );
});

export const saveSizeGuideDraft = asyncHandler(async (req, res) => {
  sendSuccess(
    res,
    await sizeGuideService.saveDraft(
      req.params.id,
      req.body,
      req.user,
      req.serviceContext,
    ),
  );
});

export const publishSizeGuide = asyncHandler(async (req, res) => {
  sendSuccess(
    res,
    await sizeGuideService.publish(
      req.params.id,
      req.body,
      req.user,
      req.serviceContext,
    ),
  );
});

export const unpublishSizeGuide = asyncHandler(async (req, res) => {
  sendSuccess(
    res,
    await sizeGuideService.unpublish(
      req.params.id,
      req.body,
      req.user,
      req.serviceContext,
    ),
  );
});
