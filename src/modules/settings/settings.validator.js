import { z } from "zod";
import { strictObject } from "../../validators/common.js";
import { verifiedImageAttachmentSchema } from "../media/media.validator.js";
import {
  HOME_SECTION_KEYS,
  WHY_SHOP_ICONS,
  WHY_SHOP_MAX,
} from "./homePageDefaults.js";
import { AnnouncementTone } from "./settings.model.js";

const announcementPatchSchema = strictObject({
  enabled: z.boolean().optional(),
  message: z.string().trim().max(200).optional(),
  linkUrl: z.string().trim().max(500).optional().or(z.literal("")),
  tone: z.enum(Object.values(AnnouncementTone)).optional(),
})
  .superRefine((value, context) => {
    if (value.enabled === true && value.message === "") {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["message"],
        message: "Enabled announcements require a message.",
      });
    }
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one announcement field to update.",
  });

const paiseSchema = z
  .number()
  .int("Amount must be a whole number of paise.")
  .min(0, "Amount cannot be negative.")
  .max(1_000_000_000, "Amount is implausibly large.");

const referralProgramPatchSchema = strictObject({
  enabled: z.boolean().optional(),
  friendDiscountPaise: paiseSchema.optional(),
  referrerRewardPaise: paiseSchema.optional(),
  minimumPurchasePaise: paiseSchema.optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one referral-program field to update.",
});

const pointCountSchema = z
  .number()
  .int("Points must be a whole number.")
  .min(0, "Points cannot be negative.")
  .max(1_000_000, "Points value is implausibly large.");

const expiryDaysSchema = z
  .number()
  .int("Expiry must be a whole number of days.")
  .min(0, "Expiry cannot be negative.")
  .max(3650, "Expiry cannot exceed 3650 days.");

const loyaltyProgramPatchSchema = strictObject({
  enabled: z.boolean().optional(),
  earningPoints: pointCountSchema.optional(),
  earningSpendPaise: paiseSchema.optional(),
  redemptionPoints: pointCountSchema.optional(),
  redemptionValuePaise: paiseSchema.optional(),
  expiryDays: expiryDaysSchema.optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one loyalty-program field to update.",
});

// Links on the home page must stay inside the site: "/shop", never
// "https://…", "//host" or "javascript:".
const internalLinkSchema = z
  .string()
  .trim()
  .max(300)
  .regex(/^\/(?!\/)[^\s]*$/, "Use a link inside the site, such as /shop.");

const label = (max) => z.string().trim().min(1, "Required.").max(max);
const optionalText = (max) => z.string().trim().max(max);

const homeHeroSchema = strictObject({
  eyebrow: optionalText(60),
  headline: label(120),
  subtitle: optionalText(260),
  primaryLabel: label(30),
  primaryLink: internalLinkSchema,
  secondaryLabel: optionalText(30),
  secondaryLink: internalLinkSchema.or(z.literal("")),
  badges: z.array(label(40)).max(4),
}).partial();

const homeSectionSchema = strictObject({
  key: z.enum(HOME_SECTION_KEYS),
  enabled: z.boolean(),
  kicker: optionalText(60),
  title: label(100),
  description: optionalText(260),
});

const homeSectionsSchema = z
  .array(homeSectionSchema)
  .max(HOME_SECTION_KEYS.length)
  .refine(
    (sections) => new Set(sections.map((item) => item.key)).size === sections.length,
    { message: "Each section can appear only once." },
  );

const homeCustomStudioSchema = strictObject({
  steps: z.array(label(40)).min(1).max(4),
  buttonLabel: label(30),
}).partial();

const homeWhyShopSchema = z
  .array(
    strictObject({
      icon: z.enum(WHY_SHOP_ICONS),
      title: label(40),
      body: optionalText(120),
    }),
  )
  .min(1)
  .max(WHY_SHOP_MAX);

const homePagePatchSchema = strictObject({
  hero: homeHeroSchema.optional(),
  sections: homeSectionsSchema.optional(),
  customStudio: homeCustomStudioSchema.optional(),
  whyShop: homeWhyShopSchema.optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one home page block to update.",
});

export const updateSettingsSchema = strictObject({
  announcement: announcementPatchSchema.optional(),
  homePage: homePagePatchSchema.optional(),
  referralProgram: referralProgramPatchSchema.optional(),
  loyaltyProgram: loyaltyProgramPatchSchema.optional(),
  homeHeroMedia: verifiedImageAttachmentSchema.nullable().optional(),
  homeBackgroundMedia: verifiedImageAttachmentSchema.nullable().optional(),
  customStudioMedia: verifiedImageAttachmentSchema.nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, {
  message: "Provide at least one field to update.",
});
