# CLAUDE_LOG — სესიების ჟურნალი

> Claude ამ ფაილს კითხულობს **ყოველი სესიის დასაწყისში**. ახალი ჩანაწერი ემატება **ზემოთ** (ყველაზე ახალი პირველია).
> ფორმატი: თარიღი · რა გაკეთდა · რა შემოწმდა (ტესტები/build) · რა დარჩა ღია · შემდეგი ნაბიჯი.

---

## 2026-12-15 (28) — GTM ცოცხალ საიტზე არ იტვირთებოდა

- სპეკი `2026-12-15-STOREFRONT-gtm-not-loading.md`: პროდ build-ი `NEXT_PUBLIC_GTM_ID`-ის გარეშე აიწყო → კომპონენტმა არაფერი დაარენდერა.
- გასწორება build env-ზე დამოკიდებულების გარეშე: `getGtmId(host)` — layout-ში `x-forwarded-host ?? host`; GTM მხოლოდ `new.athome.ge`, `athome.ge`, `www.athome.ge`, `ithome.ge`, `www.ithome.ge`-ზე. ID = `NEXT_PUBLIC_GTM_ID` → fallback `GTM-5SP2NST5`; `off` → გამორთულია. test.ithome.ge/localhost/cp — არასდროს, თუნდაც build-ში ცვლადი იყოს.
- ლოკალურ `.env.production`-ს დაემატა `NEXT_PUBLIC_GTM_ID=GTM-5SP2NST5` (git-ში არ შედის; სპეკის მოთხოვნა — host-check-ის გამო ზედმეტია, მაგრამ უვნებელი).
- შემოწმდა: tsc, eslint ✔, build ✔; `next start` + Host header: new.athome.ge / athome.ge / www.ithome.ge / x-forwarded-host → GTM ✔; test.ithome.ge / localhost / cp.ithome.ge → არა ✔. test:security, test:storefront-contracts ✔. ⚠️ თუ nginx `Host`-ს არ გადასცემს (127.0.0.1 მოდის), GTM არ ჩაიტვირთება — deploy-ის შემდეგ `curl -s https://new.athome.ge/ | grep -o GTM-5SP2NST5`. commit არ გაკეთებულა.

## 2026-12-14 (27) — Google Tag Manager (GTM-5SP2NST5)

- სპეკი `2026-12-14-STOREFRONT-google-tag-manager.md` (§2–§4; §5 ecommerce მოვლენები — არ გაკეთებულა, ცალკე შესათანხმებელია).
- NEW `components/analytics/GoogleTagManager.tsx`: Google-ის სტანდარტული snippet `next/script`-ით (`afterInteractive`) + `<noscript>` iframe; root `layout.tsx`-ში ერთხელ. `@next/third-parties` არ დაყენებულა (ახალი dependency არ დაგვჭირდა). ID მოწმდება `^GTM-[A-Z0-9]{4,12}$`-ით; `NEXT_PUBLIC_GTM_ID` ცარიელი/არასწორი → არაფერი რენდერდება.
- **CSP ჩართულია** (სპეკი წერს, რომ არა): `next.config.ts` script-src += `www.googletagmanager.com`, `tagmanager.google.com` (Preview); style-src += იგივე; frame-src += `www.googletagmanager.com`. img-src/connect-src უკვე `https:`-ია (GA4 ფარავს). GTM-ში სხვა ვენდორის სკრიპტი (მაგ. Meta Pixel) თუ დაემატება → script-src-ს მისი დომენიც სჭირდება.
- შემოწმდა: tsc ✔, eslint ✔, build ID-ით → HTML-ში snippet + CSP header ✔; build ID-ის გარეშე → bundle-ში ID 0-ჯერ ✔; test:security ✔. ბრაუზერში/Tag Assistant-ით არ შემოწმებულა. deploy: build-მდე პროდ env-ში `NEXT_PUBLIC_GTM_ID=GTM-5SP2NST5` (backend owner), test-ზე არა. commit არ გაკეთებულა.

## 2026-12-12 (26) — checkout: 409 `PRODUCT_NOT_AVAILABLE`

- სპეკი `2026-12-12-STOREFRONT-checkout-product-not-available.md`: ბექი checkout-ს უარყოფს, თუ კალათაში საიტზე აღარ ჩანს პროდუქტი (გამორთული/დაარქივებული/ფასის გარეშე); `details.productIds`. შეკვეთა არ იქმნება.
- `CheckoutWizard`: იგივე გზა, რაც `OUT_OF_STOCK`-ს — ბექის `message` toast-ად, `writeStockShortfalls({detail, shortfalls: [], unavailableProductIds})`, გადასვლა `/basket`-ზე. კალათა/კუპონი/quote ხელუხლებელია.
- `stockShortfall.ts`: `StockShortfallState.unavailableProductIds?` + `parseUnavailableProductIds()` (ვალიდური დადებითი მთელი, უნიკალური).
- `CartTab`: მონიშნულ ხაზს წითელი ჩარჩო + პანელი „ეს პროდუქტი ამჟამად ვერ შეიძინება…“ და „წაშლა“ ღილაკი; ზედა summary ბექის ტექსტით; წაშლამდე „შეკვეთის გაფორმება“ გათიშულია („წაშალეთ მიუწვდომელი პროდუქტი“). წაშლა (პანელიდან ან ნაგვის ღილაკით) ნიშანს ხსნის.
- `test-checkout-conflicts.cjs`: ახალი სცენარი PRODUCT_NOT_AVAILABLE. tsc ✔, eslint 0 error, test:security ✔, test:storefront-contracts ✔, build ✔. ბრაუზერში და live ბექზე არ შემოწმებულა; commit არ გაკეთებულა.

## 2026-12-08 (25) — სტუმრის კალათა: ქეისის შეცვლისას ახალი ქეისის სურათი

- სპეკის დამატება (`2026-12-08-STOREFRONT-guest-cart-configured-image.md`, ბოლო სექცია): quote-ის `imageUrl` ქეისის შეცვლისას ახალი ქეისის სურათია → სტუმრის ხაზის `imageUrl` ყოველი quote-ის შემდეგ quote-იდან ახლდება.
- `replaceCartConfiguration(productId, swaps, { price, parts, name?, imageUrl?, slug? })` — `PrebuiltConfigurator` ორივე გამოძახებაში (ნაწილის შეცვლა / დამატება, `editingCart`) quote-ის `name/imageUrl/slug`-ს გადასცემს; `guestStore.replaceGuestCartConfiguration` NEW `info` არგუმენტით წერს ხაზზე, product-info cache-იც ახლდება.
- NEW `CommerceContext.syncConfiguredLineInfo(productId, info)` (მხოლოდ სტუმარი, მხოლოდ ცვლილებისას): prebuilt გვერდზე კალათის შენახული კონფიგურაციის აღდგენის quote-ის შემდეგ ხაზის სურათს/სახელს/slug-ს ასწორებს (ძველი, ქეისამდელი სურათით შენახული ხაზები).
- `fillConfiguredGuestLines` (სურათის გარეშე ძველი ხაზები): swaps-იან ხაზზე ახლა quote-ს ითხოვს (ქეისის სურათისთვის), fallback `GET prebuilt/{id}`.
- PDP-ზე შეუნახავი ცვლილებების quote კალათის ხაზს არ ეხება. შესული მომხმარებელი უცვლელია (სურათს ბექი აბრუნებს).
- შემოწმდა: tsc ✔, eslint 0 error, test-site-issues, test:security, test:storefront-contracts, test:daily-deals ✔, build ✔. ბრაუზერში და live ბექზე არ შემოწმებულა. commit არ გაკეთებულა.

## 2026-12-08 (24) — სტუმრის კალათა: შეცვლილი კონფიგურაციის სურათი და სახელი

- სპეკი `2026-12-08-STOREFRONT-guest-cart-configured-image.md` (ასლი რეპოშია). სტუმრის კალათაში შეცვლილ კომპიუტერს/სეტს სურათი არ ჰქონდა, სახელად კი ნაწილების ჩამონათვალი ეწერა.
- `lib/api/prebuilt.ts`: `PrebuiltConfiguration` += `slug`, `imageUrl`; `PrebuiltQuote` += `name`, `slug`, `imageUrl` (ძველ ბექზე არ მოდის → optional).
- `PrebuiltConfigurator.addConfigured`: `cacheProductInfo` ახლა `productName = quote.name || base.name` (აღარ აერთებს ნაწილებს), `imageUrl`/`slug` quote-იდან, fallback GET prebuilt-ზე. სურათი შენახული გზაა — კალათა მას ისევე ხსნის, როგორც სხვა ხაზებს.
- ძველი ხაზები: `CommerceContext` → NEW `fillConfiguredGuestLines()` (`isConfigured && !imageUrl` → თითო ხაზზე ერთხელ `GET /storefront/prebuilt/{id}`, შედეგი იწერება localStorage-ში NEW `patchGuestCartItemInfo()`-ით და product-info cache-ში). მუშაობს მხოლოდ სტუმრის გზაზე (`loadGuestCart()` — refreshCommerce/refreshCart). ბექი `imageUrl`-ს თუ არ აბრუნებს, ხაზი არ იცვლება და შემდეგ ჩატვირთვაზე ისევ სცდის.
- შესული მომხმარებლის კალათა უცვლელია.
- შემოწმდა: tsc ✔, eslint 0 error, test:security ✔, test:storefront-contracts ✔, test-site-issues ✔, build ✔. ბრაუზერში და live ბექზე არ შემოწმებულა (live-ზე `imageUrl` prebuilt-ის პასუხში ჯერ უნდა გადამოწმდეს). არ არის დაკომიტებული.

## 2026-12-08 (23) — უცხოელის საიდენტიფიკაციო ნომერი: სივრცე, ტირე, სიმბოლოები

- სპეკი `2026-12-08-STOREFRONT-foreign-id-symbols.md`. `lib/personalId.ts`: უცხოელზე `FOREIGN_PERSONAL_ID = /^[ -~]{4,30}$/` (ბეჭდვადი ASCII) + მინიმუმ 2 ასო/ციფრი; input `pattern="[ -~]{4,30}"`, `maxLength=30`, `autoCapitalize="characters"`. ქართველი უცვლელია (11 ციფრი).
- `sanitizePersonalId` უცხოელზე აღარ შლის ნიშნებს (ქართული/კირილიცა ასოები ველში რჩება → ჩანს ვალიდაციის შეტყობინება, ჩუმად აღარ იშლება). ახალი `normalizePersonalId` (trim, სივრცეები ერთად, დიდი ასოები — ისე, როგორც ბექი ინახავს) — გამოიყენება რეგისტრაციის, პროფილის და checkout-ის Step1-ის submit-ზე.
- `personalIdPlaceholder`: „პასპორტის ან ID-ის ნომერი (4–30 სიმბოლო)“ / „Passport or ID number (4–30 characters)“ — რეგისტრაცია (+„არასავალდებულო“), პროფილი, checkout. შეცდომის ტექსტი = ბექის `message`-ის ტექსტი; `details.expected` `4_30_latin_text` (ძველი `4_30_alnum`-იც იკითხება).
- შემოწმდა: `test-site-issues` (AB-123 456, X/12.3#A გადის; აბ123456, `-/.#` უარყოფილია; normalize), tsc, eslint (0 error), test:security, test:storefront-contracts, build ✔. ბრაუზერში არ შემოწმებულა; live ბექზე შეკვეთა არ შექმნილა. ლოკალური build deploy-ს არ ადასტურებს.

## 2026-12-08 (22) — 12-08 სპეკის განახლება: ბექის ზუსტი სახელები

- სპეკს დაემატა „✅ ბექენდი გაკეთებულია“ + პასუხები. live API-ზე ჯერ კიდევ არ არის (whatsapp-number, subcategories/{slug} → 404; `addableSlots`, `whatsAppNumber` არ მოდის).
- **#1** `citizenship` ახლა ISO კოდია: `GE` (ნაგულისხმევი) ან ქვეყანა. უცხოელს უჩნდება ქვეყნის select (`countryOptions` — Intl.DisplayNames, `FOREIGN_COUNTRY_CODES`), სავალდებულო. `parseCitizenship`/`citizenshipCode` (ძველ "georgian"/"foreign"-საც კითხულობს). 409-ზე ჩანს ბექის `message`.
- **#2** `not_available_same_day` = ნივთი ფილიალში არ არის (იგივე ტექსტი, რაც `supplier_stock_only`); `expressReason` alias-ადაც იკითხება. **#28** `estimatedDelivery` = ტექსტი (null → არაფერი).
- **#3** search → `{found, lat, lng}` (`found:false` → „შეიყვანეთ ხელით“), reverse `postcode` ავსებს ცარიელ ინდექსს, 400 `OUTSIDE_GEORGIA` → ცალკე ტექსტი.
- **#23** ცალკე `additions` მოიხსნა ყველგან: დამატება = `swaps: [{componentProductId, add: true, quantity 1–8}]` (quote, profile cart, guest store, checkout, cart quote). ვარიანტები `options?add=true`. ღილაკები `addableSlots`-იდან (+ `parts[].canAdd`), სლოტის შედარება case-insensitive. კალათიდან აღდგენისას add-swap-ები ჩანაცვლებად აღარ ითვლება.
- **#24** `configuredParts[].imageUrl` (thumbnailUrl fallback). **#16** კალათა `items[].stockLocations` ბექიდან (PDP fetch — მხოლოდ fallback), `label`-იც იკითხება. **#19** wishlist: `unitPrice` → ფასი, `compareAtPrice` → გადახაზული.
- **#25** ახალი proxy: `whatsapp-number`, `subcategories/[slug]`, `minicategories/[slug]` (route-ები 34→37). `WhatsAppContactLink` ახლა client-ია: ნომერი = პროდუქტი/კატეგორია → საერთო (`lib/api/whatsapp.ts`, ერთხელ) → ძველი fallback მხოლოდ ორივე null-ზე.
- **ღია (დადასტურებულია მომხმარებლის მიერ 2026-12-08):** WhatsApp ღილაკი არ იმალება; `whatsAppNumber: null` → `lib/whatsapp.ts`-ის `FALLBACK_WHATSAPP_NUMBER`. როცა ადმინში `defaultWhatsAppNumber` ჩაიწერება (ბექი null-ს აღარ დააბრუნებს), fallback ამოიღე.
- ტესტები: test-checkout-conflicts-ს დაემატა `lib/personalId` mock; test-site-issues — ახალი შემოწმებები. tsc ✔, eslint 0 error, ყველა test:* ✔, build ✔. ბრაუზერში არ შემოწმებულა; არ არის დაკომიტებული.

---

## 2026-12-08 (21) — „განსახორციელებელი საკითხები“: სტორფრონტის ნაწილი

- სპეკი: `2026-12-08-STOREFRONT-site-and-admin-requests.md`. live API-ზე (12-08) ახალი ველები/ენდპოინტები ჯერ არ არის (geo/* → 404, `canAdd`/`whatsAppNumber`/`estimatedDelivery`/`citizenship` არ მოდის, slots ძველი რიგით) — ყველაფერი fallback-ით დაიწერა, ძველ ბექზე ქცევა უცვლელია.
- **#1** `lib/personalId.ts` + `components/shared/CitizenshipChoice` — რეგისტრაცია (არასავალდებულო), პროფილი (`citizenship`+`personalNumber` ერთად), checkout (`citizenship` payload-ში, physical). 409 `INVALID_PERSONAL_NUMBER` → `details.expected`-ის ტექსტი.
- **#2/#16/#28** `lib/storefront/deliveryTexts.ts`: იმავე დღის/გატანის ტექსტები, `expressUnavailableReason` (`supplier_stock_only`, `after_cutoff` …), `estimatedDelivery` (string/number/{minDays,maxDays} — ფორმა ბექის დოკში არ ჩანდა). Step3Method, delivery-info, ფუტერი (თბილისი 2 / რეგიონები 3–5 დღე). PDP + კალათა: „გატანა დღესვე — {ფილიალი}“ / „მომდევნო დღეს“ `stockLocations`-იდან (კალათაში — hydration-ის დროს უკვე წამოღებული პროდუქტიდან).
- **#3** Nominatim ბრაუზერიდან ამოღებულია → ახალი proxy `api/storefront/geo/{reverse,search}`; search blur-ზე ან 800ms debounce, შეცდომა ჩანს („შეიყვანეთ ხელით“). Tile: `https://tile.openstreetmap.org` (`{s}` ქვედომენების გარეშე), `referrerPolicy`, OSM attribution. `next.config` Referrer-Policy უკვე `strict-origin-when-cross-origin` იყო.
- **#4** `BankTransferReceipt` (BankTransferInstructions-ში — შედეგის გვერდი, პროფილის შეკვეთა, Step5): ატვირთვა/შეცვლა, ≤10MB jpg/png/webp/pdf, ათვლა `bankTransferReceiptDeadline`-ით, სტატუსები uploaded/verified/rejected, cancelled → „ვადა ამოიწურა“. ბლოკი ჩანს მხოლოდ თუ payment-status-ში ველები არსებობს. ახალი proxy `orders/[orderNumber]/bank-transfer-receipt` (multipart pass-through, 413 ლიმიტი).
- **#19** `profileCommerce.ts` normalize: კალათა/wishlist `oldPrice` = მხოლოდ `compareAtPrice` (> ფასი); search card-იც იგივე წესით. ⚠️ wishlist-ზე გადახაზული ფასი გაქრება, თუ ბექი wishlist-ში `compareAtPrice`-ს არ აბრუნებს.
- **#23** PrebuiltConfigurator: „+ დამატება“ `canAdd`-იან სლოტებზე (`parts[].canAdd` ან `slots[].canAdd` — ფორმა ვარაუდია), ცარიელი სლოტის რიგი, quote body `{swaps, additions}` (additions-ის გარეშე ძველი მასივი), blocking → დამატება არ ინახება; additions გადის კალათაში (profile `AddToCartRequest.additions`, guest store, checkout `guestItems`, cart quote).
- **#24** კალათა: `configuredParts[].thumbnailUrl` (`img(…,200)`), `slug` ბმული, null → placeholder; ჩანაცვლების შემდეგ კალათა თავიდან GET-ით.
- **#25** WhatsApp: პროდუქტი/კატეგორია/ქვე/მინი `whatsAppNumber` (მინი→ქვე→კატეგორია fallback), ტექსტები სპეკით. საერთო ნომრის ბექის ველი უცნობია — ჯერ ძველი fallback ნომერი რჩება `lib/whatsapp.ts`-ში.
- **#27** უკვე სწორად იყო (`/products/deals` + `/deals/categories`, `dealsOnly` არ გამოიყენება). **#29** Configurator უკვე `displayOrder`-ით ალაგებდა; offline fallback სია ახალ რიგზე გადალაგდა. #21 — კოდი არ სჭირდება.
- ტესტები: proxy route-ების რიცხვი 31→34; test-storefront-contracts/test-site-issues mock-ები + ახალი შემოწმებები. tsc ✔, eslint 0 error, ყველა test:* ✔, `npm run build` ✔. ვიზუალურად/ბრაუზერში არ შემოწმებულა; ახალი ბექის deploy-მდე ახალი ფუნქციები ვერ გამოჩნდება. არ არის დაკომიტებული.

---

## 2026-12-04 (20) — prebuilt/სეტის ნაწილის შეცვლა: ბექის ფილტრები

- სპეკი: `2026-12-04-STOREFRONT-prebuilt-swap-filters.md`.
- `lib/api/prebuilt.ts`: `getPrebuiltSlotOptions(productId, slot, params)` — `search`, `brandSlugs` (მეორდება), `minPrice`/`maxPrice`, `attr=code:v1|v2`, `range=code:min:max`, `sortBy`, `page`/`pageSize`; პასუხის ტიპს დაემატა `filters`, `brands`, `page`, `pageSize`, `totalCount`, `totalPages`. ახალი `getAllPrebuiltSlotOptions` (ყველა გვერდი, max 20).
- `PrebuiltConfigurator.tsx`: გახსნისას ფილტრების გარეშე სრული სია + `filters`/`brands` → `initialFacets`. ყოველ ფილტრის ცვლილებაზე თავიდან იძახებს prebuilt endpoint-ს ფილტრებით (სია + facet-ები ბექიდან, მხოლოდ თავსებადი). ფასი იგზავნება მხოლოდ თუ slider საზღვრებს შიგნით გადაიწია. ფილტრების მოხსნისას — საწყისი სია/facet-ები ხელახალი მოთხოვნის გარეშე. ძიება ფანჯარაში ლოკალურია (სრული სია უკვე ჩატვირთულია).
- Fallback: თუ პასუხში `filters` არ არის (ბექი ჯერ არ არის deploy-ილი — live API 10814/monitor-ზე `filters`/`brands`/`totalCount` ჯერ არ მოდის) → ძველი გზა: configurator slot endpoint-ის facet-ები ∩ თავსებადი სია.
- ტესტი `test-site-issues.cjs`-ში (query ფორმატი, მეორებადი გასაღებები, ცარიელი attr/range გამოტოვება, ყველა გვერდი). tsc ✔, eslint 0 error, ტესტები ✔. UI-ში ახალი ბექით შემოწმება deploy-ის შემდეგ (სპეკის 1–4 პუნქტები). არ არის დაკომიტებული.

---

## 2026-12-04 (19) — /brands: layout გასწორება + ძიება და ასოების ფილტრი

- ბაგი (live new.athome.ge/brands): `<main class="site-wrapper">` — global `.site-wrapper` flex row/center → სათაური და ძიება 30000px სიმაღლის რიგის შუაში ქრებოდა, grid მარჯვნივ 2 სვეტად იჭყლიტებოდა. `brands.module.scss`: `main.page` flex column, min-width 0.
- `brands/page.tsx`: ძიება ხატულით + გასუფთავება (×, Esc); ძებნა ignores case/space/dash/dot („a4 tech“ → A4TECH), დასაწყისით დამთხვევა პირველი; ასოების ფილტრი (ყველა, 0-9, A–Z — მხოლოდ არსებული ასოები), „ნაპოვნია: N“, ცარიელზე „ყველა ბრენდის ნახვა“. მობილურზე ასოები horizontal scroll (`contain: inline-size`, რომ გვერდი არ გააფართოოს).
- localhost-ზე შემოწმდა 1440 და 390px-ზე (screenshot), შემდეგ გაითიშა. tsc ✔, eslint 0 error. არ არის დაკომიტებული.

---

## 2026-12-04 (18) — დალაგება: ფასი ზრდადობით / კლებადობით + სწორი „უახლესი“/„გაყიდვადი“

- ბაგი: desktop-ზე „უახლესი“ = `price-asc`, „გაყიდვადი“ = `price-desc` იყო (ფასით ალაგებდა).
- ახალი `src/lib/storefront/productSort.ts`: `PRODUCT_SORT_VALUES` (default, newest, best-selling, price-asc, price-desc, a-z, z-a), `sortProductCards()`. newest = `isNew` (isNewArrival) პირველი, შემდეგ id კლებით (ახალი ჩანაწერი); best-selling = backend `isTopSeller` პირველი, დანარჩენი თავის რიგში. ბარათს დაემატა `isTopSeller` (`mapStorefrontProductToCard`).
- `ProductSortBar`: ყველა/ნაგულისხმევი, უახლესი, გაყიდვადი, ფასი: ზრდადობით, ფასი: კლებადობით, A-Z, Z-A — desktop და mobile ერთნაირად. გამოყენებულია category, brand, gaming, discounts, search გვერდებზე (ყველა client-side ალაგებს სრულ სიას). category-ს `allowedSorts` = `PRODUCT_SORT_VALUES`.
- ტესტი `test-site-issues.cjs`-ში (sort რიგები + immutability). tsc ✔, eslint 0 error, ყველა ტესტი ✔. ვიზუალურად არ შემოწმებულა; არ არის დაკომიტებული.

---

## 2026-12-04 (17) — ფასდაკლების ბეჯი მხოლოდ „%“

- `DiscountCard.tsx`: წითელ რგოლში (grid) და list ბეჯში (SALE + …) ახლა მხოლოდ „%“; ზუსტი მნიშვნელობა `title`/`aria-label`-შია. ბეჯის ლოგიკა (backend `discountPercent`, null → ბეჯი არ ჩანს) უცვლელია. ფონტი 16px/700.
- `ProductGallery`: სურათის ჩარჩოში იგივე წითელი რგოლი 36px „%“-ით. ფასის ბლოკში (`pp.discountTag`) ზუსტი „-N%“ რჩება.
- `test-site-issues.cjs`: ბეჯის შემოწმება title/aria-label-ით (`titles()` helper). tsc ✔, eslint 0 error, ტესტები ✔. ვიზუალურად არ შემოწმებულა; არ არის დაკომიტებული.

---

## 2026-12-04 (16) — მოკლე აღწერა მოხსნილია; მოდელი → „ოფიციალური საიტი“

- `ProductDetail.tsx`: სათაურის ქვეშ `shortDescription` (lead + „მეტის ნახვა“) აღარ ჩანს — წაიშალა state/ref/effect და `.lead*` სტილები. ველი API-ში რჩება.
- მოდელის ჩიპი (`officialUrl`-ის არსებობისას): ფირუზისფერი ფონი + გლობუსის ხატულა + მოდელი + „ოფიციალური საიტი ↗“ (`.officialChip`, `.officialTag`); სრულ მახასიათებლებში მოდელის მნიშვნელობას ემატება pill „ოფიციალური საიტი ↗“ (`.officialLink`). title: „მწარმოებლის ოფიციალური გვერდის გახსნა“.
- tsc ✔, eslint 0 error, test-site-issues ✔. ვიზუალურად არ შემოწმებულა. არ არის დაკომიტებული.

---

## 2026-12-04 (15) — ტაბი „პროდუქტის მიმოხილვა“

- `ProductDetail.tsx`: ტაბი „მიმოხილვა“ (reviews, ცარიელი იყო) → `overview` „პროდუქტის მიმოხილვა“ / „Product overview“, მთვლელის გარეშე. მასში გადავიდა აღწერა + „ტექნიკური მიმოხილვა“. „პროდუქტის დეტალები“-ში დარჩა მთავარი მახასიათებლები (+ შეფუთვა) და სრული მახასიათებლები. ცარიელი მდგომარეობის ტექსტები ორივე ტაბზე. `.texts` margin-top 0.
- tsc ✔, eslint 0 error, test-site-issues ✔. ვიზუალურად არ შემოწმებულა (localhost გათიშულია). არ არის დაკომიტებული.

---

## 2026-12-04 (14) — პროდუქტის სათაური 22px

- `ProductPage.module.scss` `.title`: `clamp(30px, 3.2vw, 42px)` → `22px` (line-height 1.3) ყველა ეკრანზე; `.titleSub` 21px → 16px (სათაურზე პატარა რომ დარჩეს). commit `c5a01a5` უკვე push-ილია; ეს ცვლილება ჯერ არ არის დაკომიტებული.

---

## 2026-12-04 (13) — „აირჩიე დანიშნულებით“ კონსოლების გარეშე; „ნებისმიერი ბარათით გადახდა“

- `ComputerPurposes.tsx`: `HIDDEN_SLUGS = {"satamasho-konsolebi"}` — მთავარზე მხოლოდ საოფისე / გეიმინგ / კომპიუტერული სეტები (3 ბარათი = ერთი რიგი). subtitle → „მზა კომპიუტერები და სეტები“.
- `paymentSelection.ts`: card/tbc ვარიანტი → „ნებისმიერი ბარათით გადახდა“ / „Pay with any card“, ახალი ველი `extraIcons` (Visa, Mastercard). `ProductDetail.tsx` ასეთ ბარათზე ხატავს Flitt (TBC) + Visa + Mastercard ერთ რიგში (`.paymentLogos` `ProductPage.module.scss`-ში). checkout-ის `Step4Payment` თავისი ლეიბლებით რჩება („საბანკო ბარათები“).
- tsc ✔, eslint 0 error, test-site-issues ✔, storefront-contracts ✔. localhost გათიშულია — ვიზუალურად არ შემოწმებულა.

---

## 2026-12-04 (12) — ფასდაკლებების ფილტრი: „მხოლოდ მარაგში არსებული“

- `DealsCategoryFilter.tsx`: კატეგორიების თავზე მონიშნული, disabled checkbox „მხოლოდ მარაგში არსებული“ / „In stock only“ — ისევე როგორც `DynamicProductFilter`-ში სხვა კატეგორიებზე (ინფორმაციული; გვერდი უკვე მხოლოდ `isAvailable` deal-ებს აჩვენებს). სტილი deals ფილტრის checkbox-ის (`.stockOnly`, `.optionFixed`). მობილურ პანელშიც ჩანს (იგივე კომპონენტი).
- tsc ✔, eslint 0 error, test-site-issues ✔. localhost გათიშულია — ბრაუზერში არ შემოწმებულა.

---

## 2026-12-04 (11) — ფასდაკლებების გვერდი: რანდომული რიგი, ჩვენი მარაგი პირველი

- ახალი `src/lib/storefront/dealOrder.ts`: `randomizeDealsOwnStockFirst()` — ჯგუფები: `InStock`/`LowStock` (ჩვენი საწყობი, `warehouseQuantity > 0`) → `SupplierStock` (მხოლოდ მომწოდებელი) → დანარჩენი; თითო ჯგუფი Fisher–Yates-ით ირევა.
- API-ით გადამოწმდა (1333 deal, სინჯები): ბექის რიგი ჩვენი მარაგი → SupplierStock → OutOfStock; deals list-ში own-stock ველი არ არის, მაგრამ `stockStatus` ზუსტად ასახავს.
- `discounts/page.tsx`: ჩატვირთვისას ერთხელ ირევა (რეფრეშზე ახალი რიგი; გვერდებს/ფილტრს შორის სტაბილური). ფასით/სახელით სორტირება უცვლელია.
- ტესტი `scripts/test-site-issues.cjs`-ში (სინთეტური, seeded random). tsc ✔, eslint 0 error, storefront-contracts/daily-deals ✔. localhost გათიშულია — ბრაუზერში არ შემოწმებულა.

---

## 2026-12-04 (10) — „აირჩიე დანიშნულებით“: კომპიუტერული სეტები გაეშვა

- `ComputerPurposes.tsx`: `LAUNCHED_SLUGS` (`kompiuteruli-setebi`) — ყოველთვის ლინკია `/products/kompiuteruli-setebi`, მაშინაც კი თუ cache-ში count 0 წერია (მაშინ „კატეგორიის ნახვა“, არა „მალე დაემატება“). API-ში ახლა 20 სეტია მარაგში.
- სურათი: `category.imageUrl` → `img(url, 600)` + srcset; ბექში ჯერ `imageUrl: null`-ია — ატვირთვის შემდეგ ავტომატურად გამოჩნდება (categories cache 60 წმ).
- tsc ✔, eslint 0 error. localhost მომხმარებლის თხოვნით გათიშულია — ვიზუალურად არ შემოწმებულა.

---

## 2026-12-04 (9) — გადახდის ტაბები + ბარათები, დეტალების რიგი, „აირჩიე დანიშნულებით“ ცენტრირება

- პროდუქტის გვერდი, გადახდა: ტაბები დაბრუნდა, ბარათები (ლოგოებით) ტაბის მიხედვით იფილტრება (`paymentMethod` state). ტესტი ისევ „განვადებით“ ტაბზე აჭერს.
- „პროდუქტის დეტალები“: მთავარი მახასიათებლები (+ შეფუთვა გვერდით) → სრული მახასიათებლები → აღწერა და ტექნიკური მიმოხილვა (`.texts`).
- მთავარი გვერდი `ComputerPurposes.module.scss`: grid 6 track, ბარათი span 2 (≥1025px); ბოლო არასრული რიგი ცენტრშია (`:last-child:nth-child(3n+1)` → col 3, 2 ცალი → col 2 და 4). მობილური/ტაბლეტი 1 სვეტი უცვლელი.
- შემოწმება: tsc ✔, eslint 0 error, test-site-issues ✔, სქრინშოტები. ⚠ build ისევ გაეშვა dev-ის დროს (05:51) — dev გადაიტვირთა.

---

## 2026-12-04 (8) — პროდუქტის გვერდი: გადახდის ბარათები, მახასიათებლების რიგი, ჩასასვლელი ღილაკი

- გადახდის მეთოდი: ტაბები + ტექსტური chip-ები → **ძველი ბარათები ლოგოებით** (`.paymentOptions/.paymentOption` ProductPage.module.scss-ში, ძველი სტილის ასლი; 3 სვეტი, ≤560px 2). ქცევა იგივე (`handlePaymentChoice`, split < 50₾ disabled). ტესტი დაბრუნდა ტაბის დაჭერის გარეშე.
- „პროდუქტის დეტალები“: ჯერ „მთავარი მახასიათებლები“ ფილები (`#product-specs`), მერე აღწერა და ტექნიკური მიმოხილვა.
- „მახასიათებლები ↓“: `handleJumpDown` — ააქტიურებს დეტალების ტაბს და smooth scroll `#product-specs` → fallback `#product-full-specs` → `#product-details`; prebuilt-ზე `#build`. `scroll-margin-top` hydration-მდეც მუშაობს. შემოწმდა CDP-ით (target 140px-ზე ჩანს).
- ⚠ dev-ის დროს ისევ გაეშვა build (`.next/BUILD_ID` 5:41) → `vendor-chunks/pdf-lib.js` შეცდომა; dev გადაიტვირთა. build და dev ერთდროულად არ გაუშვათ.

---

## 2026-12-04 (7) — პროდუქტის გვერდის რედიზაინი (documents/at home — პროდუქტის გვერდის რედიზაინი.html)

**დიზაინის ფაილი:** bundler-ით შეფუთული HTML-ია (gzip+base64 manifest, შიგნით 2 ჩადგმული გვერდი: „პროდუქტის გვერდი“ 1440×1940 და „პროდუქტის დეტალები“ 1440×1340). ამოსაღებად: `__bundler/manifest` + `__bundler/template` script-ები → base64 → gzip.

**გაკეთდა** (ნავბარი/ჰედერი/breadcrumb ხელუხლებელია)
- ახალი `src/components/products/ProductPage.module.scss` — დიზაინის სტილები + self-hosted ფონტები `public/fonts/product/` (Space Grotesk, JetBrains Mono, Noto Sans Georgian; OFL — `OFL.txt`). CSP `font-src 'self'` საკმარისია.
- `ProductGallery`: წერტილოვანი ფონი, ბეჯი (აწყობილი კომპიუტერი / -%), ❤ wishlist (`toggleWishlist`), ისრები ქვედა მარჯვნივ, „1 / n“, thumbnail-ები ქვემოთ 76px. დაჭერაზე lightbox რჩება.
- `ProductDetail`: brand · ტიპი, h1 (prebuilt სახელი „ A / B / C / D“ → 2 ხაზი + subtitle), მოკლე აღწერა (მეტის ნახვა), chips (კოდი, SKU, მოდელი↗), „კომპლექტაცია ↓“ / „მახასიათებლები ↓“, მარაგი+StockCheck, ფასის ბარათი (რაოდენობა, „სულ“, ყიდვა, კალათა, შედარება), გადახდა: ტაბები ბარათით/განვადებით/ნაწილ-ნაწილ + ბანკის chip-ები (იგივე `handlePaymentChoice` → /delivery?method&bank; split < 50₾ disabled), მიწოდება (/delivery-info) / სერვისი (/services).
- ტაბები: „პროდუქტის დეტალები“ (აღწერა, მთავარი მახასიათებლების ფილები — ≤8 მოკლე მნიშვნელობა, ტექნიკური მიმოხილვა, შეფუთვის შემადგენლობა, სრული მახასიათებლები ჯგუფებად 2 სვეტად, კი/არა → ✓/—) + „მიმოხილვა (n)“. ძველი „დამატებითი ინფორმაცია“ ტაბი შეერწყა.
- `PrebuiltConfigurator`: „კომპლექტაცია“ სია (thumb, CPU/GPU კოდი + სლოტი, სახელი↗) + **„შეცვლა“ ღილაკი ყველა ნაწილზე** (მომხმარებლის მოთხოვნით), მუქი CTA → /configurator; ცვლილებები/ინვოისი/კალათის ღილაკი უცვლელი.
- მობილურზე fixed purchase bar უცვლელია; ფასის ბარათში ≤560px იმალება რაოდენობა/ყიდვა/კალათა/შედარება (ბარშია), გადახდის მეთოდი ჩანს.
- `ProductDetail.module.scss`-დან წაიშალა გამოუყენებელი წესები (1542 → 528 ხაზი); backup scratchpad-ში.
- `scripts/test-site-issues.cjs`: wishlist mock + განვადების ტაბზე დაჭერა; disabled შემოწმება ბანკის ღილაკებზე aria-label-ით.

**შემოწმება:** tsc ✔, eslint 0 error, test:security/storefront-contracts/daily-deals/server-api-routing ✔, test-site-issues ✔, test-slider-drag ✔. სქრინშოტები 1440 და 390 (prebuilt + ჩვეულებრივი პროდუქტი). `npm run build` არ გაშვებულა (dev server-თან ერთ `.next`-ს იყენებს).
- ⚠ dev server-მა `[project]/...` (Turbopack) manifest შეცდომა მისცა — `.next` სხვა build-მა გადაწერა; გადატვირთვა + `.next/server`, `.next/static/development`, `.next/cache/webpack` წაშლა უშველა.

---

## 2026-12-04 (6) — კონფიგურატორი მობილურზე; PC configurator ბანერი მთავარზე

**გაკეთდა**
- მთავარი გვერდი (`src/app/page.tsx`): `ConfiguratorBanner` გადავიდა `Discount`-ის შემდეგ, `ComputersSection`-მდე.
- კონფიგურატორი ≤720px: `.layout` → `minmax(0, 1fr)` (ადრე `1fr` შინაარსის სიგანეს იღებდა და გვერდი ეკრანს სცდებოდა); grid 2 სვეტად, ბარათის სიმაღლე `clamp(230px, 56vw, 400px)`; switch-ის წარწერები ორივე მხარეს სიმეტრიულად.
- ≤560px: კომპაქტური 2-სვეტიანი ბარათები (228px), არჩეული ბარათის meta იმალება (ფასი რჩება) რომ ფოტო არ დაპატარავდეს; power widget ერთ სვეტად (სახელი ↔ მნიშვნელობა ერთ ხაზზე); ≤340px — 1 სვეტი.
- არჩეული ბარათის ფოტო: drop-shadow → `mix-blend-mode: multiply` (კატალოგის ფოტოებს თეთრი ფონი აქვთ და გრადიენტზე თეთრ ყუთად ჩანდა) — ყველა ზომაზე.

**შემოწმება**
- ტელეფონის ემულაცია (CDP, 390×844, mobile) + 640px: `scrollWidth == innerWidth` (გადავსება აღარ არის), 3 არჩეული პროდუქტით სქრინშოტები გადამოწმდა. tsc ✔, lint 0 error.
- სკრიპტი: scratchpad `shot.mjs` (Chrome headless + DevTools Protocol). Chrome-ის extension-ის screenshot და `resize_window` ამ მანქანაზე არ მუშაობს; headless `--window-size` 500px-ზე ნაკლებს არ იღებს.
- ⚠ Turbopack dev Windows-ზე `.next/static/development/_buildManifest.js.tmp` ENOENT-ით ცვივდება → dev ახლა webpack-ით (`npx next dev -p 3123`). `npm run build` არ გაუშვა dev-თან ერთად (ერთი `.next`).

---

## 2026-12-04 (5) — პროდუქტის გვერდი: hover-zoom გათიშულია

- `ProductGallery`: მაუსის მიტანისას ფოტოს გადიდება (CSS `scale(1.65)` + 1600px-იანი zoom-ის ჩატვირთვა) მთლიანად წაიშალა. დარჩა მხოლოდ დაჭერა → lightbox. მთავარი ფოტო `?w=1200` (2x: 1600).
- tsc ✔, eslint 0 error (2 არსებული `<img>` warning ისრებზე).

---

## 2026-12-04 (4) — კონფიგურატორის ბარათი: დიზაინთან დამთხვევა, სურათების დაპატარავების ბაგი

**მიზეზი:** (3)-ში აქსესუარის სექციის CSS-ის წაშლისას შემთხვევით წაიშალა საბაზო `.categoryCard` წესიც (ფიქსირებული ზომა) → ბარათებს ზომა აღარ ჰქონდა და ფოტოები პატარავდებოდა/სხვადასხვა ზომის ხდებოდა.

**გაკეთდა**
- `.categoryCard` აღდგა; სიმაღლე 343→400px (დიზაინის სიმაღლე), სიგანე 314px დარჩა — builder-ის 990px-ში 3 სვეტი მხოლოდ ასე ეტევა (დიზაინის 330px ვერ ეტევა). 721–1050px: `clamp(330px, 46vw, 400px)`.
- სახელს ყოველთვის 2 ხაზის ადგილი აქვს (`min-height: 2.5em`), თავსებადობის შეტყობინება ფოტოზე ჩანს (absolute) → ერთ რიგში ყველა ფოტო ერთნაირია.
- dev-სერვერის `.next` კონფლიქტი (ENOENT `_buildManifest.js.tmp`) — build-ისა და dev-ის ერთ `.next`-ზე გაშვების შედეგი; სერვერის გადატვირთვამ გამოასწორა.

**შემოწმება**
- ბრაუზერში (localhost:3123): 3 პროდუქტი ერთ რიგში → სამივე ბარათი 314×400, ფოტო 276×189 ყველგან. computed style ემთხვევა `documents/product-card.html`-ს (ფერები, გრადიენტი, ×, label, სახელი 20px/800, dashed footer, ფასი 28px). Chrome-ის screenshot არ მუშაობდა (extension timeout), შემოწმება JS-ით.
- git diff-ით დადასტურდა, რომ HEAD-თან შედარებით სხვა წესი აღარ აკლია.

---

## 2026-12-04 (3) — დიზაინები `documents/`-დან: კონფიგურატორის ბარათი, აქსესუარები გადამრთველზე, კალათის ღილაკი

**გაკეთდა**
- `documents/product-card.html` → `ConfiguratorCategoryCard`-ის არჩეული მდგომარეობა (`.pcard*` კლასები): ფოტო ზემოთ ავსებს სივრცეს (გრადიენტი), × წაშლა ზედა კუთხეში, label „არჩეული მოდელი 1“, სახელი 20px/800 (2 ხაზი), dashed footer: „არჩეულია N პროდუქტი / სულ N ერთეული“ + ფასი 28px. ბარათზე დაჭერა მოდალს ხსნის (შეცვლა). ზომა დარჩა grid-ის 314×343.
- აქსესუარები ისევ გადამრთველზეა („მონიტორი და პერიფერია“ — ძველი წარწერა). გადართვისას ჩანს ბექის 6 აქსესუარის სლოტი; ძველი ბექის შემთხვევაში ლოკალური პერიფერია. ცალკე სექცია წაიშალა.
- `documents/add-to-cart-button.html` → prebuilt-ის ქვედა ზოლი `.cfgActions`: ინვოისის მეორეხარისხოვანი ღილაკი (download svg) + წითელი `#e8174b` ღილაკი კალათის svg-ით, „შეცვლილი კონფიგურაციის კალათაში დამატება“ | ფასი. ≤640px column-reverse. წინა sticky/fixed ზოლი მოიხსნა; ცვლილებების სია (±₾) ღილაკების ზემოთ დარჩა.

**შემოწმება**
- tsc ✔, lint 0 error ✔, build ✔, ყველა ტესტი PASS.
- ვიზუალური შემოწმება dev სერვერზე (port 3123) დაიწყო, მაგრამ შევწყვიტე — ლოგში ჩანდა, რომ ტაბში სხვა (სავარაუდოდ მომხმარებელი) მუშაობდა და კონფიგურაციაც შეინახა.

---

## 2026-12-04 (2) — STOREFRONT F1–F9 ინტეგრაცია (configurator / prebuilt / gallery / profile / checkout)

წყარო: `2026-12-04-STOREFRONT-configurator-ram-add-and-part-links.md` (F1, F2), `2026-12-04-STOREFRONT-saiti-F3-F9.md` (F3–F9).

**გაკეთდა**
- F1 `PrebuiltConfigurator`: ნაწილის სახელი → ლინკი ახალ ჩანართში (`parts[].slug`, `options[].product.slug`, `currentSlug`); მოდალში „მიმდინარე ნაწილი“. ლინკის ფორმატი საიტის არსებული `/products/search/{slug}` (დოკში `/product/{slug}` წერია — ასეთი route არ გვაქვს).
- F2 `ConfiguratorProductModal`: ღილაკი `addMode`-იდან (add/addSame/addAnother/replace/full); არჩეულ პროდუქტზე „კიდევ ერთის დამატება“ ზრდის რაოდენობას; `hiddenBySameModel` წარწერა; `RAM_MIXED_MODELS` თარგმანი; port-ების ქართული სახელები. `selectedIds` ახლა რაოდენობის მიხედვით მეორდება.
- F3 `Configurator`: 6 აქსესუარის სლოტი (`backend:monitor` … key-ებით) ცალკე სექციაში „სეტის აქსესუარები (არასავალდებულო)“. პროგრესში არ ითვლება. ძველი „მონიტორი და პერიფერია“ toggle რჩება მხოლოდ მაშინ, თუ ბექი ამ სლოტებს არ აბრუნებს.
- F4 `ProductGallery` + ახალი `ProductLightbox`: მთავარი ფოტო `?w=1200` (lazy-ის გარეშე, fetchpriority high), lightbox `?w=1600`, ←/→, swipe, Esc, ფონზე დაჭერა, მინიატურები, „3 / 8“, scroll lock, ფოკუსის დაბრუნება.
- F5 `ConfiguratorCategoryCard`: არჩეული ნაწილის ბარათი ნამდვილი ფოტოთი (`?w=200`, fallback = სლოტის იკონი), სახელი 2 ხაზი, ფასი, „შეცვლა“/„წაშლა“.
- F6 prebuilt: ახალი cart bar (ინვოისი + ცვლილებები ±₾, წითელი ღილაკი „კალათაში დამატება · X ₾“, blocking მიზეზი, მობილურზე fixed bottom nav-ის ზემოთ).
- F7 `InfoTab`: ფანქრის ხატულები ამოღებულია; იგზავნება მხოლოდ შეცვლილი ველები (ასე იყო).
- F8 ახალი proxy `api/storefront/orders/[orderNumber]/bank-transfer-invoice`, `downloadBankTransferInvoice()` (fetch→blob), ღილაკი `BankTransferInstructions`-ში (3 ადგილას ჩანს: Step5, payment/result, OrderDetail).
- F9 `AddressSelector`: შენახული მისამართის არჩევისას ქალაქის ველი ივსება (settlement ძებნა nameKa/nameEn-ით, ვერ პოვნისას ტექსტი რჩება).
- თანმდევი: `ConfiguratorSlot`-ს დაემატა 6 სლოტი, `configuratorSlotLabel()`/`configuratorPortLabel()`; SavedConfigurationsTab და printConfiguration აქსესუარებს იცნობს.
- ტესტები: `test-proxy-session` — route filter Windows-ზეც მუშაობს (ადრე Windows-ზე 0 route-ს ითვლიდა), მოლოდინი 30→31; `test-storefront-contracts` — orders mock + ინვოისის ღილაკის შემოწმება.

**შემოწმება**
- `tsc --noEmit` ✔, `npm run lint` 0 error ✔, `npm run build` ✔.
- `test:security`, `test:daily-deals`, `test:server-api-routing`, `test:storefront-contracts`, `test-site-issues`, `test-slider-drag` — ყველა PASS.
- ბრაუზერში ვიზუალურად **არ** შემოწმებულა; ბექის ახალი ველები (addMode, slug, აქსესუარის სლოტები, B5 endpoint) რეალურ API-ზე არ გადამოწმებულა.

**ღია საკითხები**
- F5/F6 „სურათზე ნაჩვენები დიზაინი“ — სურათი არ მქონდა, დიზაინი არსებული სტილით გავაკეთე; საჭიროა შედარება მაკეტთან.
- F1 დოკში endpoint `…/swap-options?slot=`, კოდი იყენებს `…/slots/{slot}/options` — ვინარჩუნებ არსებულს; ბექთან დასაზუსტებელია, ორივე აბრუნებს თუ არა `currentSlug`-ს.
- F8 Step5Complete-ზე ღილაკის ჩვენება გადახდის მეთოდიდან გამომდინარეობს (`bankTransfer`), არა payment-status-იდან.
- ცვლილებები commit-ში არ არის. root-ში დევს ორი handoff `.md` (untracked).

**შემდეგი ნაბიჯი**
- ვიზუალური შემოწმება dev სერვერზე/სატესტო საიტზე ბექის დეპლოის შემდეგ; დოკის „შემოწმების“ 3 სცენარი (F3, F8, F9).

---

## 2026-12-04 — პროექტის გაცნობა, CLAUDE.md და ჟურნალის შექმნა

**გაკეთდა**
- პროექტის სრული ანალიზი: README, package.json, next.config.ts, middleware, auth proxy, API client/upstream, i18n, contexts, lib მოდულები, docs/mobile-deals-backend.md, ტესტ-სკრიპტები, deploy-config შემოწმება.
- შეიქმნა `CLAUDE.md` (არქიტექტურა, ბრძანებები, auth/proxy/checkout წესები, უსაფრთხოება, deploy, თავისებურებები).
- შეიქმნა ეს ფაილი `CLAUDE_LOG.md`.
- კოდში არაფერი შეცვლილა.

**შემოწმება**
- ტესტები/build არ გაშვებულა (ამ ეტაპზე მხოლოდ ანალიზი და დოკუმენტაცია მოითხოვეს).

**მდგომარეობა**
- Branch `main`, ბოლო commit `a9cdcab fix: design`. სამუშაო ხე სუფთა იყო (ახალი ფაილები: CLAUDE.md, CLAUDE_LOG.md — ჯერ არ არის commit-ში).

**ღია საკითხები / შენიშვნები**
- `eslint.ignoreDuringBuilds: true` — checkout/StockCheck-ში არსებული lint შეცდომები გასასწორებელია.
- CSP-ში ჯერ `'unsafe-inline'` script-ებისთვის; nonce-ზე გადასვლა მომავლის გეგმაა.
- `outputs/` — არაკავშირში მყოფი xlsx git-ში tracked-ია; წაშლა/ignore მომხმარებელთან შესათანხმებელია.
- დღის შეთავაზების რეალური ინტეგრაცია backend deploy-ის შემდეგ უნდა გადამოწმდეს.

**შემდეგი ნაბიჯი**
- მომხმარებლის შემდეგი დავალების მოლოდინი.
