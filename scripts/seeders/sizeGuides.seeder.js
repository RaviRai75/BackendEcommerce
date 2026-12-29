import mongoose from "mongoose";
import { SizeGuide } from "../../src/modules/sizeGuides/sizeGuide.model.js";
import { Category } from "../../src/modules/categories/category.model.js";

/*
 * DEMO DATA — one age-based size chart for the kidswear catalogue.
 * The measurements are a typical guide for Indian kidswear, not measured
 * from real garments; replace them in Admin → Size guides.
 */
const KIDS_GUIDE = {
  slug: "kids-age-size-chart",
  snapshot: {
    title: "Kids Size Chart (by age)",
    summary: "Approximate garment measurements in inches for langa blouse, pattu pavadai and frocks.",
    notes:
      "Children grow at different rates, so check her chest and length against the chart. If she is between two sizes, choose the larger one. We can also stitch to her measurements.",
    showOnStandalone: true,
    columns: [
      { key: "chest", label: "Chest (in)" },
      { key: "waist", label: "Waist (in)" },
      { key: "skirt-length", label: "Skirt length (in)" },
      { key: "blouse-length", label: "Blouse length (in)" },
    ],
    rows: [
      { sizeKey: "0-3-months", label: "0-3 Months", cells: ["16", "16", "12", "7"] },
      { sizeKey: "3-6-months", label: "3-6 Months", cells: ["17", "17", "13", "7.5"] },
      { sizeKey: "6-12-months", label: "6-12 Months", cells: ["18", "18", "15", "8"] },
      { sizeKey: "1-year", label: "1 Year", cells: ["19", "19", "17", "8.5"] },
      { sizeKey: "2-years", label: "2 Years", cells: ["20", "20", "19", "9"] },
      { sizeKey: "3-years", label: "3 Years", cells: ["21", "20.5", "21", "9.5"] },
      { sizeKey: "4-years", label: "4 Years", cells: ["22", "21", "23", "10"] },
      { sizeKey: "5-years", label: "5 Years", cells: ["23", "21.5", "25", "10.5"] },
      { sizeKey: "6-years", label: "6 Years", cells: ["24", "22", "27", "11"] },
      { sizeKey: "8-years", label: "8 Years", cells: ["26", "23", "30", "12"] },
      { sizeKey: "10-years", label: "10 Years", cells: ["28", "24", "33", "13"] },
      { sizeKey: "12-years", label: "12 Years", cells: ["30", "25", "36", "14"] },
    ],
  },
};

/** Old adult demo charts that do not fit a kidswear shop. */
const RETIRED_SLUGS = ["kurti-suit-size-chart", "saree-blouse-size-chart"];

/** Kids categories that should show the kids chart. */
const KIDS_CATEGORY_SLUGS = [
  "langa-blouse",
  "pattu-pavadai",
  "pattu-gowns",
  "langa-davani",
  "frocks",
];

async function isInUse(guideId) {
  const db = mongoose.connection.db;
  const [categories, products] = await Promise.all([
    Category.exists({ sizeGuide: guideId }),
    db.collection("products").findOne({
      $or: [{ sizeGuide: guideId }, { "sizeGuide.guide": guideId }, { "sizeGuide.sizeGuide": guideId }],
    }),
  ]);
  return Boolean(categories || products);
}

export const sizeGuidesSeeder = {
  name: "sizeGuides",
  kind: "demo",
  description: "Kids age-based size chart, linked to the kidswear categories",

  async run() {
    let created = 0;
    let updated = 0;
    let unchanged = 0;
    let removed = 0;

    // 1. Remove the old adult charts, but only if nothing uses them.
    for (const slug of RETIRED_SLUGS) {
      const old = await SizeGuide.findOne({ slug });
      if (old && !(await isInUse(old._id))) {
        await SizeGuide.deleteOne({ _id: old._id });
        removed++;
      }
    }

    // 2. Create the kids chart once. Never overwrite an edited chart.
    let guide = await SizeGuide.findOne({ slug: KIDS_GUIDE.slug });
    if (!guide) {
      guide = await SizeGuide.create({
        slug: KIDS_GUIDE.slug,
        draft: KIDS_GUIDE.snapshot,
        published: KIDS_GUIDE.snapshot,
        draftRevision: 1,
        publishedRevision: 1,
        draftUpdatedAt: new Date(),
        publishedAt: new Date(),
      });
      created++;
    } else {
      unchanged++;
    }

    // 3. Link kids categories that have no size chart yet.
    const result = await Category.updateMany(
      { slug: { $in: KIDS_CATEGORY_SLUGS }, sizeGuide: null },
      { $set: { sizeGuide: guide._id }, $inc: { __v: 1 } },
    );
    updated += result.modifiedCount;

    return { created, updated, unchanged, removed };
  },

  async purge() {
    const guide = await SizeGuide.findOne({ slug: KIDS_GUIDE.slug });
    if (!guide) return { removed: 0 };
    await Category.updateMany(
      { sizeGuide: guide._id },
      { $set: { sizeGuide: null }, $inc: { __v: 1 } },
    );
    await SizeGuide.deleteOne({ _id: guide._id });
    return { removed: 1 };
  },
};
