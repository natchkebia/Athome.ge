// #25: numbers come from the API (product / category → GET whatsapp-number). This value is used
// only when both are null — the general number is not set in the admin yet.
const FALLBACK_WHATSAPP_NUMBER = "995595094209";

export function normalizeWhatsAppNumber(value?: string | null) {
  const digits = value?.replace(/\D/g, "") ?? "";
  return digits.length >= 8 ? digits : null;
}

function generalWhatsAppNumber() {
  return (
    normalizeWhatsAppNumber(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER) ??
    FALLBACK_WHATSAPP_NUMBER
  );
}

export function buildWhatsAppUrl(message?: string, number?: string | null) {
  const url = new URL(`https://wa.me/${normalizeWhatsAppNumber(number) ?? generalWhatsAppNumber()}`);
  const text = message?.trim();

  if (text) {
    url.searchParams.set("text", text);
  }

  return url.toString();
}

/** #25: PDP → „გამარჯობა, მაინტერესებს: {პროდუქტი} — {ბმული}“. */
export function productWhatsAppMessage(name: string, url: string, en: boolean) {
  return en ? `Hello, I am interested in: ${name} — ${url}` : `გამარჯობა, მაინტერესებს: ${name} — ${url}`;
}

/** #25: category page → „გამარჯობა, მაინტერესებს {კატეგორია}“. */
export function categoryWhatsAppMessage(name: string, en: boolean) {
  return en ? `Hello, I am interested in ${name}` : `გამარჯობა, მაინტერესებს ${name}`;
}
