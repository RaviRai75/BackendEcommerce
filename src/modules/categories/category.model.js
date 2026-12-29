import mongoose from "mongoose";
import { customizationDefinitionSchema } from "../customization/customizationConfig.js";
import { ProductMediaType } from "../products/product.model.js";
import { cloudinaryMediaError } from "../products/cloudinaryMedia.js";
import {
  createSchema,
  demoFlag,
  longText,
  ref,
  registerModel,
  shortText,
  slug,
} from "../../utils/schema.js";

export const CategoryStatus = {
  DRAFT: "DRAFT",
  PUBLISHED: "PUBLISHED",
  ARCHIVED: "ARCHIVED",
};

// Same shape as a collection's editorial image: a verified, server-owned
// Cloudinary asset shown on the storefront "Shop by category" tiles.
const categoryImageSchema = new mongoose.Schema(
  {
    assetId: ref("MediaAsset", { required: true }),
    type: {
      type: String,
      required: true,
      enum: [ProductMediaType.IMAGE],
    },
    url: shortText({ required: true, max: 1000 }),
    publicId: shortText({ required: true, max: 255 }),
    altText: shortText({ required: true, max: 180 }),
  },
  { strict: "throw", _id: false, versionKey: false },
);

categoryImageSchema.pre("validate", function validateCloudinaryMetadata() {
  const message = cloudinaryMediaError(this);
  if (message) this.invalidate("url", message);
});

const categorySchema = createSchema(
  {
    name: shortText({ required: true, max: 100 }),
    slug: { ...slug(), unique: true },
    description: longText({ max: 2000 }),
    seo: {
      title: shortText({ max: 70 }),
      description: shortText({ max: 180 }),
    },
    customization: {
      type: customizationDefinitionSchema,
      default: () => ({
        existingProductEnabled: false,
        ownDesignEnabled: false,
        optionGroups: [],
        ageGroups: [],
        sizes: [],
        measurementFields: [],
        referenceImageLimit: 0,
      }),
    },
    sizeGuide: {
      ...ref("SizeGuide"),
      default: null,
    },
    image: { type: categoryImageSchema, default: null },
    status: {
      type: String,
      required: true,
      enum: Object.values(CategoryStatus),
      default: CategoryStatus.DRAFT,
    },
    sortOrder: {
      type: Number,
      required: true,
      min: 0,
      max: 100_000,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "Sort order must be a whole number.",
      },
    },
    publishedAt: Date,
    archivedAt: Date,
    isDemoData: demoFlag(),
  },
  { collection: "categories" },
);

categorySchema.index({ status: 1, sortOrder: 1, name: 1 });
categorySchema.index({ "image.assetId": 1 });

export const Category = registerModel("Category", categorySchema);
