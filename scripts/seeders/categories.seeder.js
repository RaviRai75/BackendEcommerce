import { Category, CategoryStatus } from "../../src/modules/categories/category.model.js";
import { MediaPurpose } from "../../src/modules/media/mediaAsset.model.js";
import { ensureMediaAsset, seedImagePath } from "./mediaHelper.js";

/** Demo photo for each category's round "Shop by category" tile. */
const CATEGORY_IMAGES = {
  "langa-blouse": { file: "kids-velvet-choli-set.png", alt: "Langa blouse set for a little girl" },
  "pattu-pavadai": { file: "kids-pattu-pavadai.jpg", alt: "Little girl in a silk pattu pavadai" },
  "pattu-gowns": { file: "kids-festive-outfit.png", alt: "Festive silk gown for girls" },
  "langa-davani": { file: "kids-festive-outfit.png", alt: "Langa davani half-saree set for girls" },
  frocks: { file: "kids-pattu-pavadai.jpg", alt: "Festive frock for a little girl" },
};

/*
 * DEMO DATA (§69) — placeholder kidswear categories for development.
 * Every record is flagged `isDemoData: true` so `npm run seed -- --fresh`
 * removes it without touching categories created in the admin.
 */

const KIDS_AGE_GROUPS = [
  { key: "infant", label: "0–12 months" },
  { key: "toddler", label: "1–3 years" },
  { key: "kids", label: "4–8 years" },
  { key: "girls", label: "9–14 years" },
];

const KIDS_SIZES = [
  { key: "age-0-3m", label: "0-3 Months" },
  { key: "age-3-6m", label: "3-6 Months" },
  { key: "age-6-12m", label: "6-12 Months" },
  { key: "age-1y", label: "1 Year" },
  { key: "age-2y", label: "2 Years" },
  { key: "age-3y", label: "3 Years" },
  { key: "age-4y", label: "4 Years" },
  { key: "age-5y", label: "5 Years" },
  { key: "age-6y", label: "6 Years" },
  { key: "age-8y", label: "8 Years" },
  { key: "age-10y", label: "10 Years" },
  { key: "age-12y", label: "12 Years" },
];

const KIDS_MEASUREMENTS = [
  { key: "chest", label: "Chest (inches)", unit: "IN", min: 14, max: 34, required: false },
  { key: "waist", label: "Waist (inches)", unit: "IN", min: 14, max: 32, required: false },
  { key: "skirt-length", label: "Skirt length (inches)", unit: "IN", min: 10, max: 40, required: false },
];

const customizable = {
  existingProductEnabled: true,
  ownDesignEnabled: true,
  optionGroups: [
    {
      key: "sleeve",
      label: "Sleeve style",
      choices: [
        { key: "puff", label: "Puff sleeves" },
        { key: "short", label: "Short sleeves" },
        { key: "elbow", label: "Elbow length" },
        { key: "sleeveless", label: "Sleeveless" },
      ],
    },
  ],
  ageGroups: KIDS_AGE_GROUPS,
  sizes: KIDS_SIZES,
  measurementFields: KIDS_MEASUREMENTS,
  referenceImageLimit: 5,
};

const CATEGORIES = [
  {
    name: "Langa Blouse",
    slug: "langa-blouse",
    description: "Traditional langa blouse sets for babies, toddlers and girls, with soft cotton linings.",
    seo: {
      title: "Kids Langa Blouse Sets | Dhanalakshmi Fashion",
      description: "Hand-stitched langa blouse sets for little girls, from newborn to 12 years.",
    },
    sortOrder: 1,
  },
  {
    name: "Pattu Pavadai",
    slug: "pattu-pavadai",
    description: "Silk pattu pavadai sattai with zari borders for festivals, birthdays and ceremonies.",
    seo: {
      title: "Kids Pattu Pavadai Sattai | Dhanalakshmi Fashion",
      description: "Silk pattu pavadai sets with zari borders for babies and girls.",
    },
    sortOrder: 2,
  },
  {
    name: "Pattu Gowns",
    slug: "pattu-gowns",
    description: "Floor-length silk gowns for girls, made for weddings and family functions.",
    seo: {
      title: "Kids Pattu Silk Gowns | Dhanalakshmi Fashion",
      description: "Festive silk gowns for girls in rich colours and zari work.",
    },
    sortOrder: 3,
  },
  {
    name: "Langa Davani",
    slug: "langa-davani",
    description: "Half-saree langa davani sets for older girls.",
    seo: {
      title: "Langa Davani for Girls | Dhanalakshmi Fashion",
      description: "Traditional half-saree sets for girls and young women.",
    },
    sortOrder: 4,
  },
  {
    name: "Frocks",
    slug: "frocks",
    description: "Party, festive and everyday frocks for little girls.",
    seo: {
      title: "Girls Frocks | Dhanalakshmi Fashion",
      description: "Comfortable party and festive frocks for babies and girls.",
    },
    sortOrder: 5,
  },
].map((item) => ({
  ...item,
  status: CategoryStatus.PUBLISHED,
  publishedAt: new Date("2026-01-01"),
  isDemoData: true,
  customization: customizable,
}));

export const categoriesSeeder = {
  name: "categories",
  kind: "demo",
  description: "Kidswear categories (langa blouse, pattu pavadai, gowns, davani, frocks)",

  async run() {
    let created = 0;
    let updated = 0;
    let unchanged = 0;

    for (const item of CATEGORIES) {
      const photo = CATEGORY_IMAGES[item.slug];
      const image = photo
        ? await ensureMediaAsset({
            sourceUrl: seedImagePath(photo.file),
            purpose: MediaPurpose.CATEGORY,
            altText: photo.alt,
            tag: `kids-cat-${item.slug}`,
          })
        : null;

      const existing = await Category.findOne({ slug: item.slug });
      if (!existing) {
        await Category.create({ ...item, image });
        created++;
      } else {
        const differs =
          existing.name !== item.name ||
          existing.status !== item.status ||
          existing.sortOrder !== item.sortOrder;
        // Fill a missing photo, but never replace one the admin uploaded.
        const needsImage = Boolean(image) && !existing.image?.url;

        if (differs || needsImage) {
          Object.assign(existing, item);
          if (needsImage) existing.image = image;
          await existing.save();
          updated++;
        } else {
          unchanged++;
        }
      }
    }

    return { created, updated, unchanged };
  },

  async purge() {
    const result = await Category.deleteMany({ isDemoData: true });
    return { removed: result.deletedCount };
  },
};
