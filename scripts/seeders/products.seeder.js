import {
  Product,
  ProductStatus,
  ProductVariantStatus,
} from "../../src/modules/products/product.model.js";
import { Category } from "../../src/modules/categories/category.model.js";
import { Collection } from "../../src/modules/collections/collection.model.js";
import { SizeGuide } from "../../src/modules/sizeGuides/sizeGuide.model.js";
import { MediaPurpose } from "../../src/modules/media/mediaAsset.model.js";
import { CustomizationMode } from "../../src/modules/customization/customizationConfig.js";
import { SizeGuideMode } from "../../src/modules/sizeGuides/sizeGuide.model.js";
import { ensureMediaAsset, seedImagePath } from "./mediaHelper.js";

/*
 * DEMO DATA (§69) — placeholder kidswear products for development.
 * Flagged `isDemoData: true`; `npm run seed -- --fresh` removes only these.
 * Prices, stock and descriptions are illustrative, not real catalogue facts.
 */
const IMG = {
  pattu: {
    file: "kids-pattu-pavadai.jpg",
    tag: "kids-img-pattu-pavadai",
    altText: "Little girl wearing a silk pattu pavadai",
  },
  choli: {
    file: "kids-velvet-choli-set.png",
    tag: "kids-img-velvet-choli",
    altText: "Velvet choli with flared silk zari skirt",
  },
  festive: {
    file: "kids-festive-outfit.png",
    tag: "kids-img-festive-outfit",
    altText: "Festive silk outfit for girls",
  },
};

const image = (key, altText) => ({
  url: seedImagePath(IMG[key].file),
  tag: IMG[key].tag,
  altText: altText ?? IMG[key].altText,
});

/** One ACTIVE variant per age, e.g. sku DF-LB01-1Y. */
function ageVariants(code, colour, ages, stock = 8) {
  return ages.map((age) => ({
    sku: `DF-${code}-${age.replace(/[^A-Za-z0-9]+/g, "").toUpperCase()}`,
    size: age,
    colour,
    stock,
    lowStockThreshold: 2,
    status: ProductVariantStatus.ACTIVE,
  }));
}

const CARE =
  "Gentle hand wash in cold water or dry clean. Dry in shade. Iron on low heat on the reverse side.";

const PRODUCTS_DATA = [
  {
    name: "Silk Langa Blouse – Mango Yellow with Maroon Border",
    slug: "silk-langa-blouse-mango-yellow",
    categorySlug: "langa-blouse",
    collectionSlugs: ["festive-pattu-edit"],
    basePricePaise: 149900,
    compareAtPricePaise: 199900,
    fabric: "art silk with cotton lining",
    occasions: ["festival", "birthday", "pooja"],
    shortDescription: "Bright mango-yellow silk langa with a contrast maroon zari border and puff-sleeve blouse.",
    description: "A classic langa blouse set for little girls. The flared silk langa has a wide maroon zari border, and the blouse has soft puff sleeves and a back hook opening. Fully lined with cotton so it stays comfortable through long festival days.",
    isNewArrival: true,
    isBestseller: true,
    merchandisingRank: 100,
    images: [image("pattu", "Mango yellow silk langa blouse for girls"), image("choli")],
    variants: ageVariants("LB01", "mango yellow", ["1 Year", "2 Years", "3 Years", "4 Years", "5 Years"]),
  },
  {
    name: "Cotton Silk Langa Blouse – Parrot Green",
    slug: "cotton-silk-langa-blouse-parrot-green",
    categorySlug: "langa-blouse",
    collectionSlugs: ["festive-pattu-edit"],
    basePricePaise: 119900,
    compareAtPricePaise: 149900,
    fabric: "cotton silk",
    occasions: ["festival", "school function", "casual"],
    shortDescription: "Light, breathable parrot-green langa blouse with a golden temple border.",
    description: "Made in soft cotton silk that is easy to wear in warm weather. The parrot-green langa has a gold temple border and comes with a matching short-sleeve blouse. A good everyday festive set for growing girls.",
    isNewArrival: true,
    isBestseller: false,
    merchandisingRank: 90,
    images: [image("festive", "Parrot green cotton silk langa blouse"), image("pattu")],
    variants: ageVariants("LB02", "parrot green", ["1 Year", "2 Years", "3 Years", "4 Years", "5 Years", "6 Years"]),
  },
  {
    name: "Baby's First Langa Blouse – Soft Pink",
    slug: "babys-first-langa-blouse-soft-pink",
    categorySlug: "langa-blouse",
    collectionSlugs: ["first-ceremony"],
    basePricePaise: 99900,
    compareAtPricePaise: 129900,
    fabric: "soft silk with baby-safe cotton lining",
    occasions: ["naming ceremony", "first birthday", "temple visit"],
    shortDescription: "A gentle soft-pink langa blouse for a baby's naming ceremony or first birthday.",
    description: "Designed for the littlest ones. The langa has an elastic waist for easy dressing, and the blouse opens at the back with soft press buttons. A full cotton lining keeps the silk away from delicate skin.",
    isNewArrival: true,
    isBestseller: true,
    merchandisingRank: 95,
    images: [image("choli", "Soft pink langa blouse for babies"), image("pattu")],
    variants: ageVariants("LB03", "soft pink", ["0-3 Months", "3-6 Months", "6-12 Months", "1 Year"], 6),
  },
  {
    name: "Kanchi Border Pattu Pavadai Sattai – Royal Blue",
    slug: "kanchi-border-pattu-pavadai-royal-blue",
    categorySlug: "pattu-pavadai",
    collectionSlugs: ["festive-pattu-edit", "wedding-season"],
    basePricePaise: 189900,
    compareAtPricePaise: 239900,
    fabric: "semi silk with kanchi-style zari border",
    occasions: ["wedding", "festival", "family function"],
    shortDescription: "Royal-blue pattu pavadai with a broad kanchi-style zari border and a contrast sattai.",
    description: "A rich royal-blue pattu pavadai with a broad zari border in the kanchi style, paired with a contrast mustard sattai with zari-edged sleeves. Lined throughout and finished with generous seams so it can be let out as she grows.",
    isNewArrival: false,
    isBestseller: true,
    merchandisingRank: 98,
    images: [image("pattu", "Royal blue pattu pavadai sattai"), image("festive")],
    variants: ageVariants("PP01", "royal blue", ["2 Years", "3 Years", "4 Years", "5 Years", "6 Years", "8 Years"]),
  },
  {
    name: "Zari Butta Pattu Pavadai – Magenta",
    slug: "zari-butta-pattu-pavadai-magenta",
    categorySlug: "pattu-pavadai",
    collectionSlugs: ["festive-pattu-edit"],
    basePricePaise: 169900,
    compareAtPricePaise: 219900,
    fabric: "art silk with zari buttas",
    occasions: ["festival", "birthday"],
    shortDescription: "Magenta pattu pavadai scattered with small gold zari buttas.",
    description: "Small gold zari buttas are woven all over this magenta pavadai, finished with a green zari border. The matching sattai has elbow-length sleeves and a round neck.",
    isNewArrival: false,
    isBestseller: false,
    merchandisingRank: 80,
    images: [image("festive", "Magenta zari butta pattu pavadai"), image("choli")],
    variants: ageVariants("PP02", "magenta", ["1 Year", "2 Years", "3 Years", "4 Years", "5 Years", "6 Years"]),
  },
  {
    name: "Semi Silk Pattu Gown – Wine with Gold Yoke",
    slug: "semi-silk-pattu-gown-wine",
    categorySlug: "pattu-gowns",
    collectionSlugs: ["wedding-season"],
    basePricePaise: 249900,
    compareAtPricePaise: 319900,
    fabric: "semi silk",
    occasions: ["wedding", "reception", "family function"],
    shortDescription: "Floor-length wine pattu gown with a gold zari yoke and full flare.",
    description: "A floor-length gown in deep wine semi silk with a gold zari yoke and a full, twirl-friendly flare. Zip at the back and a soft cotton lining inside. Made for weddings and evening functions.",
    isNewArrival: true,
    isBestseller: false,
    merchandisingRank: 88,
    images: [image("choli", "Wine semi silk pattu gown"), image("festive")],
    variants: ageVariants("PG01", "wine", ["4 Years", "5 Years", "6 Years", "8 Years", "10 Years", "12 Years"], 5),
  },
  {
    name: "Langa Davani Half-Saree Set – Peach & Gold",
    slug: "langa-davani-half-saree-peach-gold",
    categorySlug: "langa-davani",
    collectionSlugs: ["wedding-season"],
    basePricePaise: 299900,
    compareAtPricePaise: 379900,
    fabric: "silk blend with zari border",
    occasions: ["wedding", "puberty ceremony", "festival"],
    shortDescription: "Three-piece peach and gold langa davani: langa, blouse and draped davani.",
    description: "A three-piece half-saree set with a peach langa, a gold brocade blouse and a sheer davani with a zari border. The blouse has extra seam margin so it can be adjusted for a better fit.",
    isNewArrival: false,
    isBestseller: true,
    merchandisingRank: 85,
    images: [image("festive", "Peach and gold langa davani for girls"), image("pattu")],
    variants: ageVariants("LD01", "peach", ["8 Years", "10 Years", "12 Years"], 4),
  },
  {
    name: "Festive Silk Frock – Red & Gold",
    slug: "festive-silk-frock-red-gold",
    categorySlug: "frocks",
    collectionSlugs: ["first-ceremony"],
    basePricePaise: 89900,
    compareAtPricePaise: 119900,
    fabric: "art silk with cotton lining",
    occasions: ["birthday", "festival", "party"],
    shortDescription: "Twirly red silk frock with a gold zari hem and puff sleeves.",
    description: "A knee-length red silk frock with a gold zari hem, puff sleeves and a sash bow at the back. Lined in cotton and finished with a back zip.",
    isNewArrival: true,
    isBestseller: false,
    merchandisingRank: 75,
    images: [image("pattu", "Red and gold festive silk frock"), image("choli")],
    variants: ageVariants("FR01", "red", ["1 Year", "2 Years", "3 Years", "4 Years", "5 Years"]),
  },
].map((item) => ({
  careInstructions: CARE,
  madeIn: "Karnataka, India",
  exchangeEligible: true,
  tags: ["kids", item.categorySlug],
  seo: {
    title: `${item.name.split(" – ")[0]} | Dhanalakshmi Fashion`.slice(0, 70),
    description: item.shortDescription.slice(0, 160),
  },
  ...item,
}));
export const productsSeeder = {
  name: "products",
  kind: "demo",
  description: "Kidswear demo catalogue: langa blouse, pattu pavadai, gowns, davani and frocks",

  async run() {
    let created = 0;
    let updated = 0;
    let unchanged = 0;

    const categories = await Category.find().lean();
    const categoryMap = new Map(categories.map((c) => [c.slug, c._id]));

    const collections = await Collection.find().lean();
    const collectionMap = new Map(collections.map((c) => [c.slug, c._id]));

    for (const item of PRODUCTS_DATA) {
      const categoryId = categoryMap.get(item.categorySlug);
      if (!categoryId) {
        console.warn(`Category "${item.categorySlug}" not found. Skipping product "${item.name}".`);
        continue;
      }

      const collectionIds = (item.collectionSlugs || [])
        .map((slug) => collectionMap.get(slug))
        .filter(Boolean);

      // Upload/ensure media assets
      const mediaList = [];
      for (let i = 0; i < item.images.length; i++) {
        const img = item.images[i];
        const media = await ensureMediaAsset({
          sourceUrl: img.url,
          purpose: MediaPurpose.PRODUCT,
          altText: img.altText,
          tag: img.tag,
        });

        mediaList.push({
          assetId: media.assetId,
          type: media.type,
          url: media.url,
          publicId: media.publicId,
          altText: img.altText,
          position: i,
        });
      }

      const productDoc = {
        name: item.name,
        slug: item.slug,
        shortDescription: item.shortDescription,
        description: item.description,
        category: categoryId,
        collections: collectionIds,
        basePricePaise: item.basePricePaise,
        compareAtPricePaise: item.compareAtPricePaise,
        fabric: item.fabric,
        occasions: item.occasions,
        careInstructions: item.careInstructions,
        madeIn: item.madeIn,
        tags: item.tags,
        seo: item.seo,
        variants: item.variants,
        media: mediaList,
        isNewArrival: item.isNewArrival,
        isBestseller: item.isBestseller,
        exchangeEligible: item.exchangeEligible,
        merchandisingRank: item.merchandisingRank,
        customizationMode: CustomizationMode.INHERIT,
        sizeGuideMode: SizeGuideMode.INHERIT,
        status: ProductStatus.PUBLISHED,
        publishedAt: new Date("2026-01-01"),
        isDemoData: true,
      };

      const existing = await Product.findOne({ slug: item.slug });
      if (!existing) {
        await Product.create(productDoc);
        created++;
      } else {
        const differs =
          existing.name !== item.name ||
          existing.basePricePaise !== item.basePricePaise ||
          existing.media.length !== mediaList.length;

        if (differs) {
          Object.assign(existing, productDoc);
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
    const result = await Product.deleteMany({ isDemoData: true });
    return { removed: result.deletedCount };
  },
};
