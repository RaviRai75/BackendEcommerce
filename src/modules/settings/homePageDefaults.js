/**
 * Editable home-page copy.
 *
 * The admin edits these in Admin → Home page. Whatever has not been edited
 * falls back to the values below, so the storefront always has sensible
 * kidswear wording. The same object is used as the demo content by the
 * settings seeder.
 */

/** Sections below the hero. The array order is the order on the page. */
export const HOME_SECTION_KEYS = [
  "categories",
  "age",
  "newArrivals",
  "collections",
  "customStudio",
  "ourWork",
  "bestSellers",
  "testimonials",
  "whyShop",
];

export const DEFAULT_HOME_PAGE = Object.freeze({
  hero: Object.freeze({
    eyebrow: "Dhanalakshmi Kids Collection",
    headline: "Traditional wear, made for little ones",
    subtitle:
      "Langa blouse, pattu pavadai and festive outfits for babies and girls, hand-stitched with soft linings.",
    primaryLabel: "Shop now",
    primaryLink: "/shop",
    secondaryLabel: "Custom order",
    secondaryLink: "/account/custom-orders/new",
    badges: ["Hand-stitched", "Soft cotton lining", "Made to measure"],
  }),
  sections: Object.freeze([
    {
      key: "categories",
      enabled: true,
      kicker: "The little wardrobe",
      title: "Shop by category",
      description: "",
    },
    {
      key: "age",
      enabled: true,
      kicker: "Find her fit",
      title: "Shop by age",
      description: "From first steps to festive twirls.",
    },
    {
      key: "newArrivals",
      enabled: true,
      kicker: "Fresh from the atelier",
      title: "New arrivals",
      description: "",
    },
    {
      key: "collections",
      enabled: true,
      kicker: "Dressed for the occasion",
      title: "Featured collections",
      description: "",
    },
    {
      key: "customStudio",
      enabled: true,
      kicker: "The custom studio",
      title: "Want it made just for her?",
      description:
        "Send us a photo or an idea with her age or measurements. We reply with a quote, and you pay only after you approve it.",
    },
    {
      key: "ourWork",
      enabled: true,
      kicker: "The lookbook",
      title: "Our work",
      description: "Dresses we've stitched. Tap any photo to see it full size.",
    },
    {
      key: "bestSellers",
      enabled: true,
      kicker: "The boutique edit",
      title: "Best sellers",
      description: "",
    },
    {
      key: "testimonials",
      enabled: true,
      kicker: "Little moments, big feelings",
      title: "What parents say",
      description: "",
    },
    {
      key: "whyShop",
      enabled: true,
      kicker: "The Dhanalakshmi touch",
      title: "Why shop with us",
      description: "",
    },
  ]),
  customStudio: Object.freeze({
    steps: ["Share your idea", "Get a quote", "We stitch and deliver"],
    buttonLabel: "Start a custom order",
  }),
  whyShop: Object.freeze([
    {
      icon: "stitch",
      title: "Hand-stitched",
      body: "Neat, durable finishing by our own tailors.",
    },
    {
      icon: "soft",
      title: "Soft on little skin",
      body: "Breathable inner linings for children.",
    },
    {
      icon: "secure",
      title: "Secure payment",
      body: "Safe checkout with clear pricing.",
    },
    {
      icon: "delivery",
      title: "Delivered to your door",
      body: "Packed with care and shipped to you.",
    },
  ]),
});

/** Icon keys the storefront knows how to draw for "Why shop with us". */
export const WHY_SHOP_ICONS = [
  "stitch",
  "soft",
  "secure",
  "delivery",
  "quality",
  "measure",
  "fast",
  "support",
  "exchange",
  "rated",
  "packed",
  "tradition",
  "outfit",
  "local",
  "check",
  "whatsapp",
];

/** Most reasons the home page shows in "Why shop with us". */
export const WHY_SHOP_MAX = 8;

/** Deep copy so callers can never mutate the frozen defaults. */
export function cloneDefaultHomePage() {
  return JSON.parse(JSON.stringify(DEFAULT_HOME_PAGE));
}
