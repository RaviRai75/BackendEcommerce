import {
  Collection,
  CollectionStatus,
} from "../../src/modules/collections/collection.model.js";
import { MediaPurpose } from "../../src/modules/media/mediaAsset.model.js";
import { ensureMediaAsset, seedImagePath } from "./mediaHelper.js";

/*
 * DEMO DATA (§69) — placeholder kidswear collections. Flagged `isDemoData`
 * so `npm run seed -- --fresh` removes them and nothing else.
 */
const COLLECTIONS = [
  {
    name: "Festive Pattu Edit",
    slug: "festive-pattu-edit",
    description: "Silk pattu pavadai and langa sets in rich festive colours, ready for every celebration.",
    featured: true,
    sortOrder: 1,
    image: "kids-pattu-pavadai.jpg",
    tag: "kids-coll-festive-pattu",
    altText: "A little girl in a silk pattu pavadai",
    seo: {
      title: "Festive Pattu Edit | Dhanalakshmi Fashion",
      description: "Silk pattu pavadai and langa blouse sets for festivals.",
    },
  },
  {
    name: "First Ceremony",
    slug: "first-ceremony",
    description: "Soft, gentle outfits for naming ceremonies, first birthdays and temple visits.",
    featured: true,
    sortOrder: 2,
    image: "kids-velvet-choli-set.png",
    tag: "kids-coll-first-ceremony",
    altText: "Velvet choli with silk zari skirt for a baby girl",
    seo: {
      title: "First Ceremony Outfits | Dhanalakshmi Fashion",
      description: "Traditional outfits for a baby's naming ceremony and first birthday.",
    },
  },
  {
    name: "Wedding Season",
    slug: "wedding-season",
    description: "Pattu gowns and grand langa sets for weddings and family functions.",
    featured: true,
    sortOrder: 3,
    image: "kids-festive-outfit.png",
    tag: "kids-coll-wedding-season",
    altText: "Festive silk outfit for girls",
    seo: {
      title: "Wedding Season for Kids | Dhanalakshmi Fashion",
      description: "Silk gowns and langa sets for girls attending weddings.",
    },
  },
].map((item) => ({
  ...item,
  status: CollectionStatus.PUBLISHED,
  publishedAt: new Date("2026-01-01"),
  isDemoData: true,
}));

export const collectionsSeeder = {
  name: "collections",
  kind: "demo",
  description: "Kidswear collections with local demo imagery",

  async run() {
    let created = 0;
    let updated = 0;
    let unchanged = 0;

    for (const item of COLLECTIONS) {
      const media = await ensureMediaAsset({
        sourceUrl: seedImagePath(item.image),
        purpose: MediaPurpose.COLLECTION,
        altText: item.altText,
        tag: item.tag,
      });

      const docData = {
        name: item.name,
        slug: item.slug,
        description: item.description,
        featured: item.featured,
        sortOrder: item.sortOrder,
        status: item.status,
        publishedAt: item.publishedAt,
        isDemoData: item.isDemoData,
        seo: item.seo,
        editorialMedia: media,
      };

      const existing = await Collection.findOne({ slug: item.slug });
      if (!existing) {
        await Collection.create(docData);
        created++;
      } else {
        const differs =
          existing.name !== item.name ||
          existing.featured !== item.featured ||
          existing.sortOrder !== item.sortOrder ||
          !existing.editorialMedia?.url;

        if (differs) {
          Object.assign(existing, docData);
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
    const result = await Collection.deleteMany({ isDemoData: true });
    return { removed: result.deletedCount };
  },
};
