# CLAUDE.md — Athome.ge storefront

> **ყოველი სესიის დასაწყისში:** ჯერ წაიკითხე `CLAUDE_LOG.md` (ბოლო ჩანაწერები ზემოთაა), შემდეგ ეს ფაილი.
> **ყოველი სესიის ბოლოს / მნიშვნელოვანი ცვლილების შემდეგ:** დაამატე ახალი ჩანაწერი `CLAUDE_LOG.md`-ის თავში.

## პროექტი

Athome.ge — ქართული კომპიუტერული ტექნიკის ონლაინ მაღაზიის **frontend (storefront)**.
Backend ცალკე პროექტია (.NET-ის სტილის API, RFC7807 problem+json შეცდომები) და მას სხვა ადამიანი (backend owner) მართავს/აქვეყნებს.
ამ რეპოში მხოლოდ Next.js აპია; backend-ის კოდი აქ არ არის.

- დომენები: production `ithome.ge` / `athome.ge`, სატესტო `new.athome.ge`; API: `https://api.ithome.ge`.
- SEO/canonical origin: `NEXT_PUBLIC_SITE_URL`, fallback `https://ithome.ge`. ძველი `https://athome.ge` canonical-ად **არ** უნდა დაბრუნდეს (ამას prebuild ამოწმებს).
- ენები: ქართული (default, prefix-ის გარეშე `/…`) და ინგლისური (`/en/…`).

## Stack

- Next.js **15.5.29** (App Router, Turbopack, `output: "standalone"`), React 19.1, TypeScript strict.
- სტილები: SCSS modules (`*.module.scss`), ფერები `src/styles/_colors.scss` (blue `#4abcc4`, red `#c83255`, ნაცრისფერი სკალა). Tailwind არ გამოიყენება.
- Swiper 12 (სლაიდერები), Leaflet / react-leaflet (checkout რუკა), pdf-lib + fontkit (ინვოისის/კონფიგურაციის PDF, ქართული ფონტი `public/fonts-noto-sans-georgian.ttf`), isomorphic-dompurify (HTML sanitize), react-icons / react-bootstrap-icons.
- Node: `^20.19.0 || ^22.13.0 || >=24.0.0`; ინსტალაცია `npm ci`.
- path alias: `@/*` → `src/*`.

## ბრძანებები

```bash
npm run dev                       # next dev --turbopack
npm run build                     # prebuild → scripts/verify-deploy-config.mjs, შემდეგ next build
npm run lint                      # eslint (build-ზე lint ignored-ია, ცალკე გაუშვი)
npm run test:security             # 6 სკრიპტი: auth, email verification, proxy cookie, session, checkout conflicts, cart quote
npm run test:daily-deals
npm run test:server-api-routing
npm run test:storefront-contracts
npm audit --omit=dev              # release-მდე
```

ტესტები არის plain Node `.cjs` სკრიპტები `scripts/`-ში (არანაირი test framework): TS ფაილებს `typescript.transpileModule` + `vm`-ით ტვირთავენ და იმპორტებს ხელით mock-ავენ. **ყველა მონაცემი სინთეტურია** — არასდროს შექმნა რეალური შეკვეთა/გადახდა/ანგარიში.
`scripts/test-site-issues.cjs` და `test-slider-drag.cjs` npm script-ში არ არის — პირდაპირ `node scripts/...`.

## არქიტექტურა

```
src/
  middleware.ts          # HTTPS redirect (cf-visitor), Flitt POST→303 PRG, /ka canonicalize, /en rewrite + X-Lang
  app/
    layout.tsx           # server: locale X-Lang header-დან, კატეგორიები SSR-ით → ClientLayout
    ClientLayout.tsx     # client: providers (Toast, Loading, Commerce, CartQuote, Compare, ContactProduct), header/footer, token refresh
    page.tsx             # მთავარი გვერდი (SSR fetch storefrontServer-ით)
    (pages)/…            # ყველა გვერდი: products/[category]/[slug], brand, basket, checkout, profile, configurator, compare, wishlist, search, news, legal...
    api/…                # 29 proxy route → backend (იხ. ქვემოთ)
    auth/social-callback # Google/Facebook OAuth callback
  components/            # ფიჩერების მიხედვით (checkout/, products/, profile/, configurator/, discount/, header/ ...)
  contexts/              # CommerceContext (კალათა/wishlist, guest + auth, 781 ხაზი), CartQuoteContext, Compare (max 4), Loading, Toast
  lib/
    api/                 # client.ts (apiRequest/ApiError), storefront.ts (client fetch-ები + ტიპები), storefrontServer.ts (SSR), upstream.ts, auth.ts, checkout.ts, orders.ts, configurator.ts ...
    auth/                # tokens.ts (localStorage access token), socialAuth.ts
    commerce/            # guestStore (localStorage guest cart/wishlist), invoice PDF, paymentSelection, stockShortfall ...
    storefront/          # dailyDeals, discount, products, blog, mergedProduct
    i18n/                # locale.ts, useStorefrontLocale
    media/img.ts         # ?w= resize allow-list (100…1600) backend-ის /uploads/ სურათებისთვის
```

### API / proxy მოდელი
- ბრაუზერი ურეკავს Next-ის `/api/...` route-ებს (`useProxy`), route-ები კი backend-ს `UPSTREAM_API_URL`-ით (`src/lib/api/upstream.ts`): `INTERNAL_API_URL` (server-only, prod-ზე `http://127.0.0.1:5001`) → fallback `NEXT_PUBLIC_API_URL`.
- `upstreamHeaders(request)` გადასცემს კლიენტის IP-ს (`cf-connecting-ip` / ბოლო XFF) **მხოლოდ** loopback upstream-ზე. ყველა ახალ proxy route-ში გამოიყენე იგი.
- SSR/metadata/invoice-image fetch-ებს 5 წამის timeout აქვს და შეცდომისას ცარიელ მონაცემს/fallback სათაურს აბრუნებენ.
- `apiRequest` `/api/storefront/*` და `/api/profile/*` მოთხოვნებს ავტომატურად ამატებს `lang` query-ს და `X-Lang` header-ს.
- შეცდომები: `ApiError` (status, code, details, retryAfter). problem+json-ში `detail` > `title`. 429 → backend-ის `Retry-After` შენარჩუნდება, auto-retry არა.

### Auth
- Access token → `localStorage` (`athome.accessToken`, `athome.accessTokenExpiresAt`).
- Refresh token → **მხოლოდ** HttpOnly cookie `athome_rt` (Secure, SameSite=Strict, Path `/api/auth`, 7 დღე), ამას `src/app/api/auth/[...segments]/route.ts` აყენებს. JSON-ში refresh token არასდროს ჩანს.
- Cookie refresh-ს სჭირდება `X-Athome-Refresh: 1`; cross-origin refresh/logout → 403. ძველი localStorage refresh token ერთჯერ მიგრირდება.
- Login შეცდომის ტექსტი ერთნაირია ყველა შემთხვევაში (account enumeration-ის თავიდან ასაცილებლად).
- Email verification flow: `EMAIL_NOT_VERIFIED` → email + „კოდის გაგზავნა“; კოდის ველი მხოლოდ resend-ის წარმატების შემდეგ. Email გადაეცემა sessionStorage-ით, არა URL-ით.

### i18n
- ტექსტები ინლაინაა კომპონენტებში: `const en = useStorefrontLocale() === "en"; en ? "..." : "..."`. ცალკე translation ფაილები არ არის. ახალ UI ტექსტს **ორივე ენაზე** წერ.
- locale cookie `athome-locale`; middleware-ის `/en` rewrite-ს აქვს loop guard (`isRewrittenPass`) — prebuild ამას ამოწმებს, არ შეცვალო.
- კოდის კომენტარები ხშირად ქართულადაა — ეს ნორმალურია.

### Checkout / გადახდა
- 5-ნაბიჯიანი wizard (`components/checkout/`): Contact → Delivery → Method → Payment → Complete. გადახდის პროვაიდერი **Flitt** (+ საბანკო გადარიცხვა).
- Flitt აბრუნებს POST-ით `/payment/result`-ზე → middleware აკეთებს 303 redirect-ს `flittOrderId`-ით; სტატუსი მოწმდება API-ით, არა form-ის მონაცემით.
- Fallback გადახდა: `orders/{orderNumber}/retry-payment`. Admin payment endpoint-ები **არ** უნდა დაბრუნდეს.
- `COUPON_EXHAUSTED` → კუპონი იშლება და quote თავიდან; `PROMOTION_EXHAUSTED` → quote refresh. საბოლოო ფასი/მარაგი ყოველთვის backend-ის quote-ია.

### კონფიგურატორი
- სლოტები ბექიდან (`GET /configurator/slots`); PC ნაწილები + 6 არასავალდებულო აქსესუარი (`monitor, keyboard, mouse, headset, speaker, mousepad`) — frontend key `backend:<slot>`. აქსესუარებზე თავსებადობა არ მოწმდება (`unchecked` → არაფერი არ ჩანს).
- დამატების ღილაკი ბექის `addMode`-ით; RAM — ერთი მოდელი ერთ ბილდში (`RAM_MIXED_MODELS`). `selectedIds` = თითო ერთეული ცალკე.
- სლოტის/პორტის სახელები: `configuratorSlotLabel()`, `configuratorPortLabel()` (`lib/api/configurator.ts`).
- პროდუქტის ლინკი საიტზე: `/products/search/{slug}` (ახალ ჩანართში, რომ არჩევანი არ დაიკარგოს).

### პროდუქტის გვერდი
- დიზაინი: `documents/at home — პროდუქტის გვერდის რედიზაინი.html`; სტილები `components/products/ProductPage.module.scss` (+ ფონტები `public/fonts/product/`), ძველი `ProductDetail.module.scss` მხოლოდ მობილური ბარის, prebuilt ცვლილებების/ღილაკებისა და compat ბლოკისთვისაა.
- გადახდა: ტაბები (ბარათით / განვადებით / ნაწილ-ნაწილ) + ქვემოთ ძველი ბარათები ლოგოებით, არჩეული მეთოდის მიხედვით (`PRODUCT_PAYMENT_OPTIONS`). ტაბები: „პროდუქტის დეტალები“ (მთავარი მახასიათებლები → სრული მახასიათებლები) და „პროდუქტის მიმოხილვა“ (აღწერა + ტექნიკური მიმოხილვა). prebuilt ნაწილებს „შეცვლა“ ღილაკი აუცილებლად უნდა ჰქონდეს.
- prebuilt/სეტის ნაწილის შეცვლის ფანჯარა = `ConfiguratorProductModal` + ფილტრები (`2026-12-04-STOREFRONT-prebuilt-swap-filters.md`): `GET prebuilt/{id}/slots/{slot}/options` იღებს `brandSlugs`/`attr`/`range`/`minPrice`/`maxPrice` (მეორდება, მძიმით არა) და აბრუნებს `filters`/`brands`/paging — მხოლოდ თავსებად ნაწილებზე. თუ `filters` არ მოდის (ძველი ბექი) → fallback configurator slot endpoint-ის facet-ებზე.

### დღის შეთავაზება
იხ. `docs/mobile-deals-backend.md`: `isDealOfDay` + `dealOfDayEndsAt` (ISO, `+04:00`/`Z`); ტაიმერი მხოლოდ ამ ველით; ვადაგასული ბარათი ფრონტზე იმალება.

## უსაფრთხოება / კონფიგურაცია
- CSP და security headers `next.config.ts`-შია (`frame-ancestors 'none'` და ა.შ.). nginx/Cloudflare-ში დუბლირებული header-ები უნდა მოიხსნას, აპისა დარჩეს.
- `images.unoptimized: true` — `/_next/image` არ გამოიყენება; ზომებისთვის `img()` helper.
- `eslint.ignoreDuringBuilds: true` — არსებული lint შეცდომები (checkout/StockCheck) ცალკე გასასწორებელია.
- `.env*` git-ში არ შედის. ცვლადები: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_FACEBOOK_APP_ID`, `NEXT_PUBLIC_SITE_URL` (prod), `INTERNAL_API_URL` (მხოლოდ სერვერზე, runtime). GTM (`components/analytics/GoogleTagManager.tsx`, root layout): ჩაიტვირთება **მხოლოდ** პროდაქშენის host-ებზე (`new.athome.ge`, `athome.ge`, `ithome.ge` + www) — მოთხოვნის დროს `x-forwarded-host`/`host`-ით; test/localhost/cp-ზე არასდროს. ID: `NEXT_PUBLIC_GTM_ID` ან default `GTM-5SP2NST5`; `off` → გამორთვა. დეველოპერის მანქანაზე `INTERNAL_API_URL` არ დააყენო.
- package.json `overrides` (postcss, sharp, minimatch) განზრახაა — README-ში აღწერილი მიზეზებით; Next-ის განახლებისას გადახედე. `npm audit fix` უბრალოდ არ გაუშვა.

## Deploy (ინფორმაციისთვის — ჩვენ არ ვაქვეყნებთ)
- მომხმარებელი push-ავს GitHub-ზე, backend owner აქვეყნებს. სერვერზე PM2 პროცესები `athome-frontend` და `athome-frontend-test`, standalone bundle + `.next/static` + `public`.
- ლოკალური ტესტი/build deploy-ის წარმატებას **არ** ადასტურებს — ასე უნდა ითქვას ანგარიშში.
- სერვერის env, nginx, Cloudflare, backend ჩანაწერები ამ სესიიდან არ იცვლება.

## სამუშაო წესები
- Commit/push მხოლოდ მომხმარებლის თხოვნით. Commit message-ები მოკლე, ხშირად `fix: ...` ფორმატით.
- ცვლილების შემდეგ: `npm run lint`, შესაბამისი `npm run test:*`, საჭიროებისას `npm run build`.
- ახალი proxy route → `UPSTREAM_API_URL` + `upstreamHeaders()`, `cache: "no-store"`. `scripts/test-proxy-session.cjs` ითვლის ასეთ route-ებს (ახლა 37) — ახალი route-ის დამატებისას რიცხვი განაახლე.
- ახალი სურათი backend-იდან → `img(url, width)`.
- არ შეცვალო verify-deploy-config-ის მიერ დაცული ნიმუშები middleware-სა და metadata ფაილებში.

## ცნობილი თავისებურებები
- საქაღალდე `src/components/ breadcrumb/` სახელის **დასაწყისში space-ით** — იმპორტისას ყურადღება.
- typo-იანი სახელები: `categorSection/Categori*`, `computersSectio/` — არსებულია, ნუ "გაასწორებ" თხოვნის გარეშე.
- `components/discount/DiscountSlider` და `components/discountSlider/DiscountSlider` — ორი სხვადასხვა კომპონენტი.
- `ConfiguratorBanner.jsx` — ერთადერთი JSX (არა TSX) ფაილი.
- README-ის თავი create-next-app-ის შაბლონია; რეალური ინფორმაცია მის ქვედა სექციებშია (security hardening, proxy/session, server API routing).
- `outputs/` შეიცავს არაკავშირში მყოფ ფაილს (სასკოლო ცხრილი xlsx) და git-ში tracked-ია — პროექტის ნაწილი არ არის.
- `TestModeBadge` — სატესტო საიტის ბანერი, ლინკით `https://athome.ge/`.
