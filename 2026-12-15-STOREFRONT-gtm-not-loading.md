# STOREFRONT — GTM არ იტვირთება new.athome.ge-ზე (გასწორება)

**ვისთვის:** სთორფრონტის ფრონტენდ-დეველოპერი / ვინც build-ს და deploy-ს აკეთებს.
**ბექენდი:** ცვლილება არ სჭირდება.

## რა შემოწმდა (2026-12-15, ცოცხალ საიტზე)

| | შედეგი |
|---|---|
| new.athome.ge-ის `Content-Security-Policy` | ✅ ახალია — შეიცავს `https://www.googletagmanager.com` — ანუ ახალი build **დადეპლოებულია** |
| new.athome.ge-ის HTML (Cloudflare cache არა, `DYNAMIC`) | ❌ `GTM-`, `gtm.js`, `googletagmanager` — **არცერთი** |
| საიტის 18 JS chunk | ❌ GTM-ის კოდი არცერთში არ არის |
| GTM კონტეინერი `GTM-5SP2NST5` | ✅ გამოქვეყნებულია (`gtm.js?id=GTM-5SP2NST5` → 200, ~397 KB) |
| repo: `src/components/analytics/GoogleTagManager.tsx`, `layout.tsx` | ✅ კოდი სწორია |
| `.env`, `.env.local`, `.env.production` | ❌ **`NEXT_PUBLIC_GTM_ID` არცერთში არ არის** |

## მიზეზი

კომპონენტი სწორად არის დაწერილი: `getGtmId()` ცარიელ `NEXT_PUBLIC_GTM_ID`-ზე `null`-ს აბრუნებს და არაფერს არენდერებს —
ზუსტად ისე, როგორც სპეკი ითხოვდა სატესტო build-ებისთვის. **პროდაქშენის build-იც ცვლადის გარეშე აიწყო**, ამიტომ
კოდი build-ში აღარ მოხვდა.

`NEXT_PUBLIC_*` ცვლადი **build-ის (`next build`) დროს** ჩაიწერება bundle-ში. PM2-ის `env`-ში ან სერვერზე
build-ის **შემდეგ** დაყენება არაფერს შეცვლის.

## რა უნდა გაკეთდეს

1. პროდაქშენის build-ის გარემოში დაამატეთ:
   ```
   NEXT_PUBLIC_GTM_ID=GTM-5SP2NST5
   ```
   ყველაზე მარტივი: `.env.production`-ში ერთი ხაზი (საიდუმლო არ არის — ID ისედაც ყველა გვერდზე ჩანს).
   ⚠️ test.ithome.ge-ის build-ში **არ** დაამატოთ.
2. ხელახლა `next build` და deploy (standalone bundle).
3. დაკომიტეთ: `src/components/analytics/`, `src/app/layout.tsx`, `next.config.ts` ამჟამად **დაუკომიტებელია**
   (`git status` — `M` / `??`). შემდეგი deploy სხვა ასლიდან რომ გაკეთდეს, GTM და CSP ცვლილება დაიკარგება.

## შემოწმება deploy-ის შემდეგ

1. `curl -s https://new.athome.ge/ | grep -o 'GTM-5SP2NST5'` → უნდა დაბეჭდოს.
2. ბრაუზერში DevTools → Network → `gtm.js?id=GTM-5SP2NST5` → 200; Console-ში `window.dataLayer` → მასივი `gtm.js` event-ით.
3. GTM-ში **Preview** (Tag Assistant) → `https://new.athome.ge` → „Connected“.
4. Console-ში CSP-ის შეცდომა (`Refused to load…`) არ უნდა იყოს. ⚠️ თუ GTM-ში დაემატება Custom HTML თეგი სხვა დომენის
   სკრიპტით (Facebook Pixel, Hotjar და ა.შ.), მისი დომენი `script-src`-ში უნდა დაემატოს, თორემ CSP დაბლოკავს.

## ცალკე შენიშვნა

ძველ WordPress-ის **athome.ge**-ზე უკვე დგას იგივე `GTM-5SP2NST5`, პლუს `GTM-NBRQC4HJ` და `GT-PL9THHBC` (gtag).
ორივე საიტი ერთ კონტეინერში რომ აგზავნის მონაცემებს, ანალიტიკაში ერთად ჩაითვლება — GA4-ში ჰოსტნეიმით
გაფილტრეთ, ან ძველ საიტზე ეს კონტეინერი მოხსენით. ეს ფრონტის ამოცანის ნაწილი არ არის — მარკეტინგის გადასაწყვეტია.
