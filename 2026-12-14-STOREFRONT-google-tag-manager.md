# STOREFRONT — Google Tag Manager-ის ჩასმა (GTM-5SP2NST5)

**ვისთვის:** სთორფრონტის (Next.js, `new.athome.ge`) ფრონტენდ-დეველოპერი.
**ბექენდი:** ცვლილება არ სჭირდება.
**წყარო:** `Docs/GTM Code.txt`

---

## 1. სად ჩაისვას და სად — არა

| საიტი | ჩაისვას? | მიზეზი |
|---|---|---|
| **new.athome.ge** (Next.js სთორფრონტი, პროდაქშენი) | ✅ **კი** | მყიდველების საიტი — ამისთვისაა GTM |
| athome.ge (როცა ახალი საიტი მასზე გადავა) | ✅ კი, იგივე კოდი | იგივე აპლიკაციაა, სხვა დომენზე |
| test.ithome.ge, localhost, preview build-ები | ❌ **არა** | სატესტო ვიზიტები ანალიტიკას აბინძურებს |
| cp.ithome.ge (ადმინ პანელი) | ❌ **არა** | თანამშრომლების პანელია, Cloudflare Access-ის მიღმა; იქ თრექინგი არაფერს იძლევა |
| api.ithome.ge | ❌ არა | API-ა, HTML გვერდები არ აქვს |

⚠️ ძველ WordPress-ის athome.ge-ზე თუ უკვე დგას რაიმე Google tag / GTM — ცალკე გადასაწყვეტია; ამ დავალების ნაწილი არ არის.

## 2. როგორ ჩაისვას Next.js-ში

Google-ის ინსტრუქცია („ჩასვით ყველა გვერდზე `<head>`-ის შემდეგ“) ზოგადი HTML საიტისთვისაა. Next.js-ში ეს ნიშნავს **ერთხელ, root layout-ში** — არა ცალკეულ გვერდებზე.

**რეკომენდებული ვარიანტი** — Next-ის ოფიციალური კომპონენტი:

```bash
npm i @next/third-parties
```

```tsx
// app/layout.tsx
import { GoogleTagManager } from '@next/third-parties/google'

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ka">
      {GTM_ID && <GoogleTagManager gtmId={GTM_ID} />}
      <body>{children}</body>
    </html>
  )
}
```

**ალტერნატივა** — თუ `@next/third-parties` არ გინდათ, `Docs/GTM Code.txt`-ის კოდი სიტყვასიტყვით, `next/script`-ით (`strategy="afterInteractive"`), იგივე root layout-ში და იგივე `NEXT_PUBLIC_GTM_ID` პირობით. ორივე ერთად **არ** ჩასვათ.

## 3. გარემოს ცვლადი

| გარემო | `NEXT_PUBLIC_GTM_ID` |
|---|---|
| პროდაქშენი (new.athome.ge / athome.ge) | `GTM-5SP2NST5` |
| test.ithome.ge, ლოკალური, preview | **ცარიელი** (არ დააყენოთ) → კოდი არ ჩაიტვირთება |

⚠️ `NEXT_PUBLIC_*` build-ის დროს ჩაიწერება, ამიტომ ცვლადი build-მდე უნდა იყოს დაყენებული, არა მხოლოდ PM2-ის `env`-ში.

## 4. წესები

1. **ერთი tag გვერდზე.** Google-იც ამას წერს. root layout-ში ერთხელ — ესაა ყველაფერი. ცალკე `gtag.js` / GA4 სკრიპტი **არ** დაამატოთ; GA4 და სხვა თეგები GTM-ის შიგნით იმართება.
2. **SPA ნავიგაცია.** Next-ში გვერდებს შორის გადასვლა სრულ ჩატვირთვას არ იწვევს. page view-ების სწორად დასათვლელად GTM-ში (არა კოდში) GA4-ის თეგს უნდა ჰქონდეს **History Change** ტრიგერი ან GA4-ის enhanced measurement-ის „page changes based on browser history“ ჩართული. ეს GTM-ის ადმინისტრატორის საქმეა — ამ დავალების მიმღებმა უბრალოდ შეამოწმოს (§6).
3. **პერსონალური მონაცემები `dataLayer`-ში არ გაიგზავნოს** — ელფოსტა, ტელეფონი, პირადი ნომერი, მისამართი. მხოლოდ შეკვეთის ნომერი, თანხა, SKU, რაოდენობა.

## 5. (არასავალდებულო, მეორე ეტაპი) ecommerce მოვლენები

თუ მარკეტინგს გაყიდვების ანალიტიკა სჭირდება, `dataLayer.push`-ით GA4-ის სტანდარტული მოვლენები:

| მოვლენა | სად |
|---|---|
| `view_item` | პროდუქტის გვერდი |
| `add_to_cart` | „კალათაში დამატება“ |
| `begin_checkout` | checkout-ის გახსნა |
| `purchase` | **მხოლოდ** გადახდის შედეგის გვერდზე, როცა `GET /api/storefront/orders/{orderNumber}/payment-status` აბრუნებს `state: "paid"` — **არა** უბრალოდ `/payment/result`-ზე მოსვლისას (იქ გადახდა შეიძლება ჯერ `pending` ან `failed` იყოს). გვერდის განახლებაზე ორჯერ არ გაიგზავნოს (`transaction_id` = შეკვეთის ნომერი; sessionStorage-ში მონიშნეთ, რომ უკვე გაიგზავნა). |

ეს ეტაპი ცალკე შეთანხმდეს GTM-ის მფლობელთან — ჯერ §2-ის ჩასმა.

## 6. შემოწმება

1. პროდაქშენზე გვერდის წყარო / DevTools → Network: `googletagmanager.com/gtm.js?id=GTM-5SP2NST5` იტვირთება **ერთხელ**.
2. Console-ში `window.dataLayer` — მასივია და შეიცავს `gtm.js` მოვლენას.
3. test.ithome.ge-ზე და ლოკალურად `gtm.js` მოთხოვნა **არ** ჩანს.
4. GTM → **Preview** (Tag Assistant) → new.athome.ge: კონტეინერი დაკავშირებულია; 2–3 გვერდზე კლიენტური ნავიგაციისას ახალი page view ჩნდება.
5. cp.ithome.ge-ზე `gtm.js` არ იტვირთება.

ⓘ CSP ამჟამად არ არის ჩართული, ამიტომ სკრიპტი არაფერს დაბლოკავს. როცა CSP ჩაირთვება, `script-src`/`connect-src`/`img-src`-ში დაემატება `https://www.googletagmanager.com` და GTM-ის შიგნით გამოყენებული სერვისების დომენები (მაგ. `*.google-analytics.com`).
