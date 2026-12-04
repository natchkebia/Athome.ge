"use client";

import { useState } from "react";
import { normalizeMediaUrl } from "@/lib/storefront/products";
import { img, imgSrcset } from "@/lib/media/img";

export const LOGO_FALLBACK = "/icons/Logo.svg";

// სურათის არარსებობის ან ჩატვირთვის შეცდომისას src ვცვლით ლოგოზე —
// რომ ემთხვეოდეს იმ პროდუქტებს, რომელთა კატალოგის სურათიც თვითონ ლოგოა.
export default function ProductThumb({
  src,
  alt,
  width = 200,
  fallbackSrc = LOGO_FALLBACK,
}: {
  src?: string;
  alt: string;
  width?: number;
  /** Shown when the product has no photo or it fails to load (e.g. the slot icon). */
  fallbackSrc?: string;
}) {
  const normalizedSrc = normalizeMediaUrl(src, fallbackSrc);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const optimizedSrc = img(normalizedSrc, width);
  const imgSrc = failedSrc === optimizedSrc ? fallbackSrc : optimizedSrc;
  const srcSet = imgSrc === fallbackSrc ? undefined : imgSrcset(normalizedSrc, width);

  return (
    <img
      src={imgSrc}
      srcSet={srcSet || undefined}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (imgSrc !== fallbackSrc) setFailedSrc(optimizedSrc);
      }}
    />
  );
}
