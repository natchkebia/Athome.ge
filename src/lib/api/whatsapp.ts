import { apiRequest } from "./client";

let generalNumber: Promise<string | null> | null = null;

/** #25: `GET /api/storefront/whatsapp-number` → { whatsAppNumber } — fetched once per page load. */
export function getGeneralWhatsAppNumber() {
  generalNumber ??= apiRequest<{ whatsAppNumber?: string | null }>("/api/storefront/whatsapp-number", { useProxy: true })
    .then((response) => response?.whatsAppNumber ?? null)
    .catch(() => {
      generalNumber = null; // retry on the next page that needs it
      return null;
    });
  return generalNumber;
}

/** #25: sub-/mini-category detail; its whatsAppNumber is already final (own → category → general). */
export function getCategoryLevelWhatsAppNumber(level: "subcategories" | "minicategories", slug: string) {
  return apiRequest<{ whatsAppNumber?: string | null }>(
    `/api/storefront/${level}/${encodeURIComponent(slug)}`,
    { useProxy: true },
  ).then((response) => response?.whatsAppNumber ?? null);
}
