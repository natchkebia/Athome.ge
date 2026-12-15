import Script from "next/script";

// Google Tag Manager (სპეკები: 2026-12-14-STOREFRONT-google-tag-manager.md,
// 2026-12-15-STOREFRONT-gtm-not-loading.md).
//
// რატომ host-ით და არა მხოლოდ build env-ით: NEXT_PUBLIC_* build-ის დროს ჩაიწერება და
// პროდაქშენის build-ი ერთხელ უკვე ცვლადის გარეშე აიწყო (GTM საერთოდ არ ჩაიტვირთა).
// ახლა გადაწყვეტილება ყოველ მოთხოვნაზე ხდება: GTM რენდერდება მხოლოდ პროდაქშენის დომენებზე,
// test.ithome.ge / localhost / preview-ზე — არასდროს, build env-ის მიუხედავად.
//
// NEXT_PUBLIC_GTM_ID: არ არის დაყენებული → DEFAULT_GTM_ID; "off" → გამორთულია ყველგან;
// სხვა ვალიდური GTM-XXXX → ის გამოიყენება.
// GA4 და სხვა თეგები GTM-ის შიგნით იმართება — ცალკე gtag.js აქ არ დაამატო.
// dataLayer-ში პერსონალური მონაცემები (ელფოსტა, ტელეფონი, პირადი ნომერი, მისამართი) არ გაიგზავნოს.

const DEFAULT_GTM_ID = "GTM-5SP2NST5";
const GTM_ID_PATTERN = /^GTM-[A-Z0-9]{4,12}$/;
const PRODUCTION_HOSTS = new Set([
  "new.athome.ge",
  "athome.ge",
  "www.athome.ge",
  "ithome.ge",
  "www.ithome.ge",
]);

function configuredGtmId(): string | null {
  const raw = process.env.NEXT_PUBLIC_GTM_ID?.trim();
  if (!raw) return DEFAULT_GTM_ID;
  if (raw.toLowerCase() === "off") return null;
  const id = raw.toUpperCase();
  return GTM_ID_PATTERN.test(id) ? id : null;
}

function normalizeHost(host: string | null | undefined): string | null {
  // x-forwarded-host შეიძლება სიით მოვიდეს ("a, b") — პირველი არის კლიენტის მოთხოვნილი.
  const first = host?.split(",")[0]?.trim().toLowerCase();
  if (!first) return null;
  return first.replace(/:\d+$/, "").replace(/\.$/, "");
}

export function getGtmId(host: string | null | undefined): string | null {
  const normalized = normalizeHost(host);
  if (!normalized || !PRODUCTION_HOSTS.has(normalized)) return null;
  return configuredGtmId();
}

export default function GoogleTagManager({ gtmId }: { gtmId: string | null }) {
  if (!gtmId) return null;

  return (
    <Script id="google-tag-manager" strategy="afterInteractive">
      {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${gtmId}');`}
    </Script>
  );
}

export function GoogleTagManagerNoScript({ gtmId }: { gtmId: string | null }) {
  if (!gtmId) return null;

  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
        height="0"
        width="0"
        style={{ display: "none", visibility: "hidden" }}
        title="Google Tag Manager"
      />
    </noscript>
  );
}
