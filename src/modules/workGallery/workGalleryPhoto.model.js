/**
 * WorkGalleryPhoto
 *
 * One photo in the public "Our Work" gallery.  The strip on the customization
 * wizard page reads these; admins manage them through /admin/gallery/photos.
 *
 * Fields
 *   publicId   — Cloudinary public ID (not the MongoDB _id)
 *   url        — optimised Cloudinary delivery URL
 *   altText    — screen-reader / caption text
 *   sortOrder  — integer; smaller values appear first; reorder by patching the
 *                whole array in one request so there is no interleaving window
 *   isVisible  — soft-toggle; hidden photos still exist for restoration
 *   uploadedBy — ref to the admin User who added the photo
 */
import {
  createSchema,
  ref,
  registerModel,
  shortText,
} from "../../utils/schema.js";

const workGalleryPhotoSchema = createSchema(
  {
    publicId: {
      ...shortText({ required: true, max: 255 }),
    },
    url: shortText({ required: true, max: 1000 }),
    altText: shortText({ required: true, max: 180 }),
    sortOrder: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "Sort order must be a whole number.",
      },
    },
    isVisible: { type: Boolean, required: true, default: true },
    uploadedBy: ref("User", { required: true, index: true }),
  },
  {
    collection: "workGalleryPhotos",
    privateFields: [],
  },
);

workGalleryPhotoSchema.index({ sortOrder: 1, _id: 1 });
workGalleryPhotoSchema.index({ isVisible: 1, sortOrder: 1, _id: 1 });

export const WorkGalleryPhoto = registerModel(
  "WorkGalleryPhoto",
  workGalleryPhotoSchema,
);
