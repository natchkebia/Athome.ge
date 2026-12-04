# CLAUDE_LOG — სესიების ჟურნალი

> Claude ამ ფაილს კითხულობს **ყოველი სესიის დასაწყისში**. ახალი ჩანაწერი ემატება **ზემოთ** (ყველაზე ახალი პირველია).
> ფორმატი: თარიღი · რა გაკეთდა · რა შემოწმდა (ტესტები/build) · რა დარჩა ღია · შემდეგი ნაბიჯი.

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
