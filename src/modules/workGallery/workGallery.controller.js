import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendPublicCached } from "../../utils/publicCache.js";
import {
  sendCreated,
  sendNoContent,
  sendSuccess,
} from "../../utils/response.js";
import { workGalleryService } from "./workGallery.service.js";

/** GET /gallery/photos — public, visible photos only */
export const listPublic = asyncHandler(async (req, res) => {
  sendPublicCached(req, res, await workGalleryService.list(), {
    cacheControl: "public, max-age=60, stale-while-revalidate=300",
  });
});

/** GET /admin/gallery/photos — all photos including hidden */
export const listAdmin = asyncHandler(async (_req, res) => {
  sendSuccess(res, await workGalleryService.listAll());
});

/** POST /admin/gallery/photos — add a photo */
export const addPhoto = asyncHandler(async (req, res) => {
  sendCreated(res, await workGalleryService.add(req.user, req.body));
});

/** PATCH /admin/gallery/photos/:id — update altText or isVisible */
export const updatePhoto = asyncHandler(async (req, res) => {
  sendSuccess(res, await workGalleryService.update(req.params.id, req.body));
});

/** PUT /admin/gallery/photos/reorder — replace full sort sequence */
export const reorderPhotos = asyncHandler(async (req, res) => {
  sendSuccess(res, await workGalleryService.reorder(req.body.orderedIds));
});

/** DELETE /admin/gallery/photos/:id */
export const removePhoto = asyncHandler(async (req, res) => {
  await workGalleryService.remove(req.params.id, req.user, req);
  sendNoContent(res);
});
