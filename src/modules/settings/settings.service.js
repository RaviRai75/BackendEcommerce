import { AppError } from "../../utils/AppError.js";
import { ErrorCode } from "../../utils/errorCodes.js";
import {
  invalidateSettingsCache,
  publicCache,
} from "../../utils/publicCache.js";
import { withCatalogueWrite, inSession } from "../catalogue/catalogueWrite.js";
import { MediaPurpose } from "../media/mediaAsset.model.js";
import { auditService } from "../system/audit.service.js";
import { AuditAction, AuditTargetType } from "../system/auditLog.model.js";
import { mediaService } from "../../services/media/media.service.js";
import {
  DEFAULT_ANNOUNCEMENT,
  DEFAULT_LOYALTY_PROGRAM,
  DEFAULT_REFERRAL_PROGRAM,
  loyaltyProgramIsValid,
  referralProgramIsValid,
  SETTINGS_SINGLETON_KEY,
  SiteSettings,
} from "./settings.model.js";
import { cloneDefaultHomePage } from "./homePageDefaults.js";

/** Value to use: the stored text when it has content, otherwise the default. */
const textOr = (stored, fallback) =>
  typeof stored === "string" && stored.trim() !== "" ? stored : fallback;

/** Section list: stored order first, then any section not stored yet. */
function mergeHomeSections(storedSections, defaultSections) {
  const byKey = new Map(defaultSections.map((item) => [item.key, item]));
  const result = [];
  const seen = new Set();
  for (const item of storedSections ?? []) {
    const base = byKey.get(item?.key);
    if (!base || seen.has(item.key)) continue;
    seen.add(item.key);
    result.push({
      key: base.key,
      enabled: item.enabled !== false,
      kicker: typeof item.kicker === "string" ? item.kicker : base.kicker,
      title: textOr(item.title, base.title),
      description:
        typeof item.description === "string"
          ? item.description
          : base.description,
    });
  }
  for (const base of defaultSections) {
    if (!seen.has(base.key)) result.push({ ...base });
  }
  return result;
}

/**
 * The home-page copy the storefront renders: whatever the admin saved, with
 * defaults filling every gap. Always complete, so the page never renders empty.
 */
function homePageDto(stored) {
  const defaults = cloneDefaultHomePage();
  const hero = stored?.hero;
  return {
    hero: hero
      ? {
          eyebrow:
            typeof hero.eyebrow === "string" ? hero.eyebrow : defaults.hero.eyebrow,
          headline: textOr(hero.headline, defaults.hero.headline),
          subtitle:
            typeof hero.subtitle === "string"
              ? hero.subtitle
              : defaults.hero.subtitle,
          primaryLabel: textOr(hero.primaryLabel, defaults.hero.primaryLabel),
          primaryLink: textOr(hero.primaryLink, defaults.hero.primaryLink),
          secondaryLabel:
            typeof hero.secondaryLabel === "string"
              ? hero.secondaryLabel
              : defaults.hero.secondaryLabel,
          secondaryLink:
            typeof hero.secondaryLink === "string"
              ? hero.secondaryLink
              : defaults.hero.secondaryLink,
          badges: Array.isArray(hero.badges) ? [...hero.badges] : defaults.hero.badges,
        }
      : defaults.hero,
    sections: mergeHomeSections(stored?.sections, defaults.sections),
    customStudio: {
      steps:
        stored?.customStudio?.steps?.length > 0
          ? [...stored.customStudio.steps]
          : defaults.customStudio.steps,
      buttonLabel: textOr(
        stored?.customStudio?.buttonLabel,
        defaults.customStudio.buttonLabel,
      ),
    },
    whyShop:
      stored?.whyShop?.length > 0
        ? stored.whyShop.map((item, index) => ({
            icon: item.icon ?? defaults.whyShop[index]?.icon ?? "stitch",
            title: item.title ?? "",
            body: item.body ?? "",
          }))
        : defaults.whyShop,
  };
}

/** Applies an admin patch (any subset of blocks) on top of what is stored. */
function nextHomePage(current, patch) {
  const base = homePageDto(current);
  return {
    hero: { ...base.hero, ...(patch.hero ?? {}) },
    sections: patch.sections
      ? mergeHomeSections(patch.sections, cloneDefaultHomePage().sections)
      : base.sections,
    customStudio: { ...base.customStudio, ...(patch.customStudio ?? {}) },
    whyShop: patch.whyShop ?? base.whyShop,
  };
}

function mediaDto(media, { includeManagement = false } = {}) {
  if (!media) return null;
  const dto = {
    type: media.type,
    url: media.url,
    publicId: media.publicId,
    altText: media.altText,
    delivery: mediaService.deliveryForMedia(media),
  };
  if (includeManagement) dto.assetId = media.assetId.toString();
  return dto;
}

function referralProgramDto(program) {
  return {
    enabled: program?.enabled ?? DEFAULT_REFERRAL_PROGRAM.enabled,
    friendDiscountPaise:
      program?.friendDiscountPaise ??
      DEFAULT_REFERRAL_PROGRAM.friendDiscountPaise,
    referrerRewardPaise:
      program?.referrerRewardPaise ??
      DEFAULT_REFERRAL_PROGRAM.referrerRewardPaise,
    minimumPurchasePaise:
      program?.minimumPurchasePaise ??
      DEFAULT_REFERRAL_PROGRAM.minimumPurchasePaise,
  };
}

function loyaltyProgramDto(program) {
  return {
    enabled: program?.enabled ?? DEFAULT_LOYALTY_PROGRAM.enabled,
    earningPoints:
      program?.earningPoints ?? DEFAULT_LOYALTY_PROGRAM.earningPoints,
    earningSpendPaise:
      program?.earningSpendPaise ?? DEFAULT_LOYALTY_PROGRAM.earningSpendPaise,
    redemptionPoints:
      program?.redemptionPoints ?? DEFAULT_LOYALTY_PROGRAM.redemptionPoints,
    redemptionValuePaise:
      program?.redemptionValuePaise ??
      DEFAULT_LOYALTY_PROGRAM.redemptionValuePaise,
    expiryDays: program?.expiryDays ?? DEFAULT_LOYALTY_PROGRAM.expiryDays,
  };
}

function publicSettings(settings) {
  const announcementWasAuthored = settings?.announcement?.authored === true;
  return {
    announcement: {
      enabled:
        announcementWasAuthored && settings?.announcement?.enabled === true,
      message: announcementWasAuthored
        ? (settings?.announcement?.message ?? "")
        : "",
      linkUrl: announcementWasAuthored
        ? (settings?.announcement?.linkUrl ?? "")
        : "",
      tone: settings?.announcement?.tone ?? DEFAULT_ANNOUNCEMENT.tone,
    },
    homeHeroMedia: mediaDto(settings?.homeHeroMedia),
    homeBackgroundMedia: mediaDto(settings?.homeBackgroundMedia),
    customStudioMedia: mediaDto(settings?.customStudioMedia),
    homePage: homePageDto(settings?.homePage),
  };
}

function adminSettings(settings) {
  return {
    ...publicSettings(settings),
    referralProgram: referralProgramDto(settings?.referralProgram),
    loyaltyProgram: loyaltyProgramDto(settings?.loyaltyProgram),
    homeHeroMedia: mediaDto(settings?.homeHeroMedia, {
      includeManagement: true,
    }),
    homeBackgroundMedia: mediaDto(settings?.homeBackgroundMedia, {
      includeManagement: true,
    }),
    customStudioMedia: mediaDto(settings?.customStudioMedia, {
      includeManagement: true,
    }),
    id: settings?._id?.toString() ?? null,
    createdAt: settings?.createdAt ?? null,
    updatedAt: settings?.updatedAt ?? null,
  };
}

function changedFieldPaths(input) {
  const fields = [];
  if (input.announcement) {
    for (const field of Object.keys(input.announcement)) {
      fields.push(`announcement.${field}`);
    }
  }
  if (input.referralProgram) {
    for (const field of Object.keys(input.referralProgram)) {
      fields.push(`referralProgram.${field}`);
    }
  }
  if (input.loyaltyProgram) {
    for (const field of Object.keys(input.loyaltyProgram)) {
      fields.push(`loyaltyProgram.${field}`);
    }
  }
  if (input.homePage) {
    for (const field of Object.keys(input.homePage)) {
      fields.push(`homePage.${field}`);
    }
  }
  if (Object.hasOwn(input, "homeHeroMedia")) fields.push("homeHeroMedia");
  if (Object.hasOwn(input, "homeBackgroundMedia")) {
    fields.push("homeBackgroundMedia");
  }
  if (Object.hasOwn(input, "customStudioMedia")) {
    fields.push("customStudioMedia");
  }
  return fields;
}

function mergedReferralProgram(current, patch) {
  return {
    enabled:
      patch?.enabled ?? current?.enabled ?? DEFAULT_REFERRAL_PROGRAM.enabled,
    friendDiscountPaise:
      patch?.friendDiscountPaise ??
      current?.friendDiscountPaise ??
      DEFAULT_REFERRAL_PROGRAM.friendDiscountPaise,
    referrerRewardPaise:
      patch?.referrerRewardPaise ??
      current?.referrerRewardPaise ??
      DEFAULT_REFERRAL_PROGRAM.referrerRewardPaise,
    minimumPurchasePaise:
      patch?.minimumPurchasePaise ??
      current?.minimumPurchasePaise ??
      DEFAULT_REFERRAL_PROGRAM.minimumPurchasePaise,
  };
}

function mergedLoyaltyProgram(current, patch) {
  return {
    enabled:
      patch?.enabled ?? current?.enabled ?? DEFAULT_LOYALTY_PROGRAM.enabled,
    earningPoints:
      patch?.earningPoints ??
      current?.earningPoints ??
      DEFAULT_LOYALTY_PROGRAM.earningPoints,
    earningSpendPaise:
      patch?.earningSpendPaise ??
      current?.earningSpendPaise ??
      DEFAULT_LOYALTY_PROGRAM.earningSpendPaise,
    redemptionPoints:
      patch?.redemptionPoints ??
      current?.redemptionPoints ??
      DEFAULT_LOYALTY_PROGRAM.redemptionPoints,
    redemptionValuePaise:
      patch?.redemptionValuePaise ??
      current?.redemptionValuePaise ??
      DEFAULT_LOYALTY_PROGRAM.redemptionValuePaise,
    expiryDays:
      patch?.expiryDays ??
      current?.expiryDays ??
      DEFAULT_LOYALTY_PROGRAM.expiryDays,
  };
}

export const settingsService = {
  async getPublic() {
    return publicCache.getOrLoad("settings:public", 300_000, async () => {
      const settings = await SiteSettings.findOne({
        key: SETTINGS_SINGLETON_KEY,
      }).lean();
      return publicSettings(settings);
    });
  },

  async getAdmin() {
    const settings = await SiteSettings.findOne({
      key: SETTINGS_SINGLETON_KEY,
    }).lean();
    return adminSettings(settings);
  },

  async update(input, actor, req) {
    const changedFields = changedFieldPaths(input);
    const previousAssetIds = [];
    const settings = await withCatalogueWrite(async (session) => {
      if (input.homeHeroMedia) {
        await mediaService.assertReadyMedia(input.homeHeroMedia, {
          purpose: MediaPurpose.HOME_HERO,
          session,
          label: "home hero media",
        });
      }
      if (input.homeBackgroundMedia) {
        await mediaService.assertReadyMedia(input.homeBackgroundMedia, {
          purpose: MediaPurpose.HOME_HERO,
          session,
          label: "home background media",
        });
      }
      if (input.customStudioMedia) {
        await mediaService.assertReadyMedia(input.customStudioMedia, {
          purpose: MediaPurpose.HOME_HERO,
          session,
          label: "custom studio photo",
        });
      }

      const current = await inSession(
        SiteSettings.findOne({ key: SETTINGS_SINGLETON_KEY }),
        session,
      );
      for (const field of [
        "homeHeroMedia",
        "homeBackgroundMedia",
        "customStudioMedia",
      ]) {
        const assetId = current?.[field]?.assetId?.toString();
        if (assetId && Object.hasOwn(input, field)) {
          previousAssetIds.push(assetId);
        }
      }
      const currentAnnouncement =
        current?.announcement?.authored === true
          ? current.announcement
          : DEFAULT_ANNOUNCEMENT;
      const announcement = {
        authored:
          input.announcement !== undefined ||
          current?.announcement?.authored === true,
        enabled: input.announcement?.enabled ?? currentAnnouncement.enabled,
        message: input.announcement?.message ?? currentAnnouncement.message,
        linkUrl:
          input.announcement?.linkUrl !== undefined
            ? input.announcement.linkUrl
            : (currentAnnouncement.linkUrl ?? ""),
        tone: input.announcement?.tone ?? currentAnnouncement.tone,
      };
      if (announcement.enabled && announcement.message.length === 0) {
        throw new AppError(ErrorCode.VALIDATION_ERROR, {
          message: "Enabled announcements require a message.",
          details: {
            "announcement.message":
              "Add a message before enabling the announcement.",
          },
        });
      }

      const referralProgram = mergedReferralProgram(
        current?.referralProgram,
        input.referralProgram,
      );
      if (!referralProgramIsValid(referralProgram)) {
        throw new AppError(ErrorCode.VALIDATION_ERROR, {
          message:
            "Enabled referral programs require positive discount and reward values.",
          details: {
            "referralProgram.friendDiscountPaise":
              "Enter a positive friend discount before enabling referrals.",
            "referralProgram.referrerRewardPaise":
              "Enter a positive referrer reward before enabling referrals.",
          },
        });
      }

      const loyaltyProgram = mergedLoyaltyProgram(
        current?.loyaltyProgram,
        input.loyaltyProgram,
      );
      if (!loyaltyProgramIsValid(loyaltyProgram)) {
        throw new AppError(ErrorCode.VALIDATION_ERROR, {
          message:
            "Enabled loyalty policies require positive earning, redemption, and expiry values.",
          details: {
            "loyaltyProgram.earningPoints":
              "Enter a positive earning-points value before enabling loyalty.",
            "loyaltyProgram.earningSpendPaise":
              "Enter a positive earning-spend value before enabling loyalty.",
            "loyaltyProgram.redemptionPoints":
              "Enter a positive redemption-points value before enabling loyalty.",
            "loyaltyProgram.redemptionValuePaise":
              "Enter a positive redemption value before enabling loyalty.",
            "loyaltyProgram.expiryDays":
              "Enter a positive expiry duration before enabling loyalty.",
          },
        });
      }

      const update = {
        $set: { announcement },
        $setOnInsert: { key: SETTINGS_SINGLETON_KEY },
      };
      if (input.referralProgram) {
        update.$set.referralProgram = referralProgram;
      }
      if (input.loyaltyProgram) {
        update.$set.loyaltyProgram = loyaltyProgram;
      }
      if (input.homePage) {
        update.$set.homePage = nextHomePage(
          current?.toObject?.().homePage,
          input.homePage,
        );
      }
      if (Object.hasOwn(input, "homeHeroMedia")) {
        update.$set.homeHeroMedia = input.homeHeroMedia;
      }
      if (Object.hasOwn(input, "homeBackgroundMedia")) {
        update.$set.homeBackgroundMedia = input.homeBackgroundMedia;
      }
      if (Object.hasOwn(input, "customStudioMedia")) {
        update.$set.customStudioMedia = input.customStudioMedia;
      }

      return SiteSettings.findOneAndUpdate(
        { key: SETTINGS_SINGLETON_KEY },
        update,
        {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
          ...(session ? { session } : {}),
        },
      );
    });

    await auditService.record({
      action: AuditAction.SETTINGS_UPDATED,
      actor,
      targetType: AuditTargetType.SETTINGS,
      targetId: settings._id,
      targetLabel: "Site settings",
      metadata: { changedFields },
      req,
    });

    const retainedAssetIds = new Set(
      [
        settings.homeHeroMedia?.assetId?.toString(),
        settings.homeBackgroundMedia?.assetId?.toString(),
        settings.customStudioMedia?.assetId?.toString(),
      ].filter(Boolean),
    );
    const detachedAssetIds = previousAssetIds.filter(
      (id) => !retainedAssetIds.has(id),
    );
    if (detachedAssetIds.length > 0) {
      await mediaService.deleteUnreferencedAssets(detachedAssetIds, actor, req);
    }

    invalidateSettingsCache();
    return adminSettings(settings);
  },
};
