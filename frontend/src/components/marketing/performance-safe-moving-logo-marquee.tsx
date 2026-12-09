"use client";

import type { CSSProperties } from "react";

import { useTranslation } from "@/components/language-provider";
import { PerformanceSafeLogoMark } from "@/components/marketing/performance-safe-logo-mark";
import { usePageVisibility } from "@/hooks/use-page-visibility";
import { useReducedMotionPreference } from "@/hooks/use-reduced-motion-preference";
import type { Brand } from "@/lib/brand-logo-urls";
import {
  PERFORMANCE_SAFE_MARQUEE_BRANDS,
  PERFORMANCE_SAFE_MARQUEE_SEGMENTS,
} from "@/lib/marquee-brand-subset";
import type { TranslationKey } from "@/lib/i18n";
import {
  PARTNER_LOGO_CARD_CLASS,
  PARTNER_LOGO_MARQUEE_BAND_CLASS,
  PARTNER_LOGO_PLATE_CLASS,
  PARTNER_LOGO_ROW_GAP_CLASS,
} from "@/lib/partner-logo-styles";
import {
  getPerformanceSafeCuratedLogoSpec,
  isPerformanceSafeCuratedLogoSlug,
} from "@/lib/performance-safe-curated-logos";

/** Fixed card — partner-logo-card sizing; SVG band in globals.css. */
const MARK_CARD_CLASS = PARTNER_LOGO_CARD_CLASS;

function BrandMark({
  brand,
  linkSuffix,
  tabIndex,
}: {
  brand: Brand;
  linkSuffix: string;
  tabIndex?: number;
}) {
  const spec = getPerformanceSafeCuratedLogoSpec(brand.slug);
  const a11y = spec?.ariaLabel ? `${spec.ariaLabel}${linkSuffix}` : `${brand.name}${linkSuffix}`;
  const plateClass = `${MARK_CARD_CLASS} ${PARTNER_LOGO_PLATE_CLASS} relative flex shrink-0 items-center justify-center rounded-md`;

  if (!spec || !isPerformanceSafeCuratedLogoSlug(brand.slug)) {
    return null;
  }

  return (
    <span
      data-brand={brand.slug}
      role="img"
      tabIndex={tabIndex}
      aria-label={a11y}
      title={a11y}
      className={`${plateClass} snap-center`}
      data-performance-safe-logo-card={brand.slug}
      data-quality-status={spec.qualityStatus}
    >
      <span className="relative flex h-full w-full items-center justify-center">
        <PerformanceSafeLogoMark slug={brand.slug} />
      </span>
    </span>
  );
}

function LogoRow({
  segmentIndex,
  ariaHidden,
  linkSuffixKey,
}: {
  segmentIndex: number;
  ariaHidden?: boolean;
  linkSuffixKey: TranslationKey;
}) {
  const { t } = useTranslation();
  const linkSuffix = t(linkSuffixKey);
  return (
    <div
      className={`performance-safe-marquee-segment inline-flex shrink-0 items-center ${PARTNER_LOGO_ROW_GAP_CLASS}`}
      aria-hidden={ariaHidden}
    >
      {PERFORMANCE_SAFE_MARQUEE_BRANDS.map((brand) => (
        <BrandMark
          key={`${segmentIndex}-${brand.slug}`}
          brand={brand}
          linkSuffix={linkSuffix}
          tabIndex={ariaHidden ? -1 : undefined}
        />
      ))}
    </div>
  );
}

/**
 * Bounded DOM marquee for workspace/auth — ≤27 logo nodes (9×3 segments),
 * inline curated wordmarks only, CSS transform loop; pauses when tab
 * hidden or motion reduced.
 */
export function PerformanceSafeMovingLogoMarquee() {
  const reducedMotion = useReducedMotionPreference();
  const { hidden } = usePageVisibility();
  const linkSuffixKey: TranslationKey = "site.marqueeBrandLinkSuffix";
  const staticMarquee = reducedMotion || hidden;

  if (staticMarquee) {
    return (
      <div
        className={`performance-safe-logo-marquee ${PARTNER_LOGO_MARQUEE_BAND_CLASS}`}
        role="presentation"
      >
        <div className="performance-safe-logo-marquee__viewport overflow-x-auto snap-x snap-mandatory [-webkit-overflow-scrolling:touch] px-3 sm:px-5">
          <div className="flex w-max items-center py-1">
            <LogoRow segmentIndex={0} ariaHidden={false} linkSuffixKey={linkSuffixKey} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`performance-safe-logo-marquee ${PARTNER_LOGO_MARQUEE_BAND_CLASS}`}
      role="presentation"
    >
      <div className="performance-safe-logo-marquee__viewport overflow-x-clip px-3 sm:px-5">
        <div
          className="performance-safe-marquee-track flex w-max items-center py-0.5"
          style={
            {
              "--performance-safe-marquee-segments": PERFORMANCE_SAFE_MARQUEE_SEGMENTS,
            } as CSSProperties
          }
        >
          {Array.from({ length: PERFORMANCE_SAFE_MARQUEE_SEGMENTS }, (_, segmentIndex) => (
            <LogoRow
              key={segmentIndex}
              segmentIndex={segmentIndex}
              ariaHidden={segmentIndex > 0}
              linkSuffixKey={linkSuffixKey}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
