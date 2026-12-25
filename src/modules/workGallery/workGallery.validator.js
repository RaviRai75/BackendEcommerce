import { z } from "zod";
import { objectIdSchema, strictObject } from "../../validators/common.js";

const compactText = (max) => z.string().trim().min(1).max(max);

const cloudinaryUrlSchema = z
  .string()
  .url()
  .max(1000)
  .refine(
    (value) => value.startsWith("https://"),
    "URL must be a secure HTTPS address.",
  );

const cloudinaryPublicIdSchema = compactText(255).refine(
  (value) =>
    /^[A-Za-z0-9][A-Za-z0-9_./-]*$/.test(value) && !value.includes(".."),
  "Not a valid Cloudinary public ID.",
);

/** POST /admin/gallery/photos */
export const addPhotoSchema = strictObject({
  publicId: cloudinaryPublicIdSchema,
  url: cloudinaryUrlSchema,
  altText: compactText(180),
});

/** PATCH /admin/gallery/photos/:id */
export const updatePhotoSchema = strictObject({
  altText: compactText(180).optional(),
  isVisible: z.boolean().optional(),
}).refine(
  (body) => body.altText !== undefined || body.isVisible !== undefined,
  { message: "Provide at least one field to update." },
);

/** PUT /admin/gallery/photos/reorder */
export const reorderPhotosSchema = strictObject({
  orderedIds: z
    .array(objectIdSchema)
    .min(1, "Provide at least one photo ID.")
    .max(100, "Too many photo IDs."),
});

/** URL param :id */
export const photoIdParamSchema = strictObject({ id: objectIdSchema });
