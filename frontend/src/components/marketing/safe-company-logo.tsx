"use client";

import { useState } from "react";

import { advanceLogoFallbackStep } from "@/lib/brand-logo-urls";

type SafeCompanyLogoProps = {
  name: string;
  urls: readonly string[];
  className?: string;
  imgClassName?: string;
  loading?: "eager" | "lazy";
};

/** A readable name stays visible until the current image has loaded. */
export function SafeCompanyLogo({
  name,
  urls,
  className = "",
  imgClassName = "",
  loading = "eager",
}: SafeCompanyLogoProps) {
  const [step, setStep] = useState(0);
  const [loadedSource, setLoadedSource] = useState<string | null>(null);
  const src = urls[step];
  const ready = Boolean(src) && loadedSource === src;

  return (
    <span
      className={`relative flex h-full w-full items-center justify-center ${className}`}
    >
      {!ready && (
        <span className="max-w-20 break-words text-center text-[10px] font-semibold leading-tight" aria-hidden>
          {name}
        </span>
      )}
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- external favicons; skip /_next/image proxy
        <img
          key={src}
          src={src}
          alt=""
          width={96}
          height={32}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          className={`max-h-full max-w-full object-contain object-center ${ready ? "opacity-100" : "absolute opacity-0"} ${imgClassName}`}
          onLoad={() => setLoadedSource(src)}
          onError={() => setStep(advanceLogoFallbackStep(step, urls.length) ?? urls.length)}
        />
      ) : null}
    </span>
  );
}
