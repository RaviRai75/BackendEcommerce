/**
 * Work Gallery Service
 *
 * Four operations:
 *   list    — public list of visible photos, ordered by sortOrder
 *   listAll — admin list of all photos (visible + hidden), ordered by sortOrder
 *   add     — admin adds a photo (Cloudinary asset already uploaded)
 *   update  — admin patches altText or isVisible on one photo
 *   reorder — admin replaces the full sortOrder sequence atomically
 *   remove  — admin hard-deletes a photo
 */
import { AppError } from "../../utils/AppError.js";
import {
  invalidateGalleryCache,
  publicCache,
} from "../../utils/publicCache.js";
import { mediaService } from "../../services/media/media.service.js";
import { WorkGalleryPhoto } from "./workGalleryPhoto.model.js";

function photoDto(doc) {
  return {
    id: doc._id.toString(),
    publicId: doc.publicId,
    url: doc.url,
    altText: doc.altText,
    sortOrder: doc.sortOrder,
    isVisible: doc.isVisible,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export const workGalleryService = {
  /** Public: visible photos ordered by sortOrder asc. */
  async list() {
    return publicCache.getOrLoad("gallery:list", 300_000, async () => {
      const photos = await WorkGalleryPhoto.find({ isVisible: true })
        .sort({ sortOrder: 1, _id: 1 })
        .lean();
      return photos.map(photoDto);
    });
  },

  /** Admin: all photos (visible + hidden) ordered by sortOrder asc. */
  async listAll() {
    const photos = await WorkGalleryPhoto.find({})
      .sort({ sortOrder: 1, _id: 1 })
      .lean();
    return photos.map(photoDto);
  },

  /** Admin: add a new photo. The Cloudinary asset must already be uploaded. */
  async add(user, { publicId, url, altText }) {
    const count = await WorkGalleryPhoto.countDocuments();
    const photo = await WorkGalleryPhoto.create({
      publicId,
      url,
      altText,
      sortOrder: count,
      isVisible: true,
      uploadedBy: user._id,
    });
    invalidateGalleryCache();
    return photoDto(photo);
  },

  /** Admin: patch altText or isVisible on one photo. */
  async update(id, { altText, isVisible }) {
    const photo = await WorkGalleryPhoto.findById(id);
    if (!photo) throw AppError.notFound("Gallery photo");
    if (altText !== undefined) photo.altText = altText;
    if (isVisible !== undefined) photo.isVisible = isVisible;
    await photo.save();
    invalidateGalleryCache();
    return photoDto(photo);
  },

  /**
   * Admin: replace the full sort order.
   *
   * @param {string[]} orderedIds — every photo id in the desired display order
   */
  async reorder(orderedIds) {
    const existing = await WorkGalleryPhoto.find({
      _id: { $in: orderedIds },
    }).lean();

    if (existing.length !== orderedIds.length) {
      throw new AppError("VALIDATION_ERROR", {
        message: "One or more photo IDs are invalid.",
        status: 422,
      });
    }

    const ops = orderedIds.map((id, index) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: { sortOrder: index } },
      },
    }));
    await WorkGalleryPhoto.bulkWrite(ops, { ordered: false });
    invalidateGalleryCache();
    return this.listAll();
  },

  /** Admin: permanently delete one photo and remove it from Cloudinary. */
  async remove(id, actor = null, req = null) {
    const photo = await WorkGalleryPhoto.findByIdAndDelete(id).lean();
    if (!photo) throw AppError.notFound("Gallery photo");
    await mediaService.deleteByPublicId(photo.publicId, actor, req);
    invalidateGalleryCache();
  },
};
