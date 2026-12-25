import { Router } from "express";
import { requireAdmin, requireAuth } from "../../middleware/auth.js";
import { privateNoStore as privateCache } from "../../middleware/cachePolicy.js";
import { uploadLimiter } from "../../middleware/rateLimiters.js";
import { validate } from "../../middleware/validate.js";
import * as controller from "./workGallery.controller.js";
import * as schemas from "./workGallery.validator.js";

export const workGalleryRoutes = Router();

/* ── Public ──────────────────────────────────────────────────────────────── */
workGalleryRoutes.get("/gallery/photos", controller.listPublic);

/* ── Admin ───────────────────────────────────────────────────────────────── */
workGalleryRoutes.use("/admin/gallery", privateCache, requireAuth, requireAdmin);

workGalleryRoutes.get("/admin/gallery/photos", controller.listAdmin);

workGalleryRoutes.post(
  "/admin/gallery/photos",
  uploadLimiter,
  validate({ body: schemas.addPhotoSchema }),
  controller.addPhoto,
);

/*
 * IMPORTANT: /reorder must be declared BEFORE /:id so Express does not
 * treat the literal string "reorder" as a dynamic segment.
 */
workGalleryRoutes.put(
  "/admin/gallery/photos/reorder",
  validate({ body: schemas.reorderPhotosSchema }),
  controller.reorderPhotos,
);

workGalleryRoutes.patch(
  "/admin/gallery/photos/:id",
  uploadLimiter,
  validate({
    params: schemas.photoIdParamSchema,
    body: schemas.updatePhotoSchema,
  }),
  controller.updatePhoto,
);

workGalleryRoutes.delete(
  "/admin/gallery/photos/:id",
  uploadLimiter,
  validate({ params: schemas.photoIdParamSchema }),
  controller.removePhoto,
);
