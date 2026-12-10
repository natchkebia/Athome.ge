import Breadcrumb from "@/components/ breadcrumb/Breadcrumb";
import styles from "./page.module.scss";
import { headers } from "next/headers";
import { deliveryTermLines, sameDayDeliveryText, storePickupText } from "@/lib/storefront/deliveryTexts";

const deliveryItems = [
  {
    icon: "/icons/Moped.svg",
    title: "მიწოდება თბილისის მასშტაბით იმავე დღეს (მხოლოდ სადარბაზომდე)",
    text: sameDayDeliveryText(false),
    bold: "ტარიფი: მიწოდების ღირებულებას შეკვეთის გვერდზე ავტომატურად დაგიგენერირებთ საიტი ადგილდმებარეობის და ნივთის ზომის მიხედვით.",
  },
  {
    icon: "/icons/gift.svg",
    title: "მიწოდება მთელი საქართველოს მასშტაბით",
    text: deliveryTermLines(false).map((line) => `${line.label}: ${line.text}`).join(" "),
    bold: "ტარიფი: დაითვლება შეკვეთის დროს ავტომატურად ",
  },
  {
    icon: "/icons/logoo.svg",
    title: "გატანა მაღაზიიდან",
    text: `${storePickupText(false)} მისამართები: ქ. თბილისი, აკაკი წერეთლის გამზ. #115; ქ. თბილისი, მერაბ კოსტავას ქ. #73.`,
    price: "ტარიფი: უფასო",
  },
];

const breadcrumbs = [
  { label: "მთავარი გვერდი", href: "/" },
  { label: "მიწოდება" },
];

export default async function DeliveryInfoPage() {
  const locale = (await headers()).get("x-lang") === "en" ? "en" : "ka";
  const localizedItems = locale === "en"
    ? [
        {
          icon: "/icons/Moped.svg",
          title: "Same-day delivery within Tbilisi (to the building entrance only)",
          text: sameDayDeliveryText(true),
          bold: "Rate: The delivery fee is calculated automatically at checkout based on the location and item size.",
        },
        {
          icon: "/icons/gift.svg",
          title: "Delivery throughout Georgia",
          text: deliveryTermLines(true).map((line) => `${line.label}: ${line.text}`).join(" "),
          bold: "Rate: Calculated automatically during checkout.",
        },
        {
          icon: "/icons/logoo.svg",
          title: "Store pickup",
          text: `${storePickupText(true)} Addresses: 115 Akaki Tsereteli Ave and 73 Merab Kostava St, Tbilisi.`,
          price: "Rate: Free",
        },
      ]
    : deliveryItems;
  const localizedBreadcrumbs = locale === "en"
    ? [{ label: "Home", href: "/" }, { label: "Delivery" }]
    : breadcrumbs;
  return (
    <>
      <div style={{ marginLeft: "30px" }}>
        <Breadcrumb items={localizedBreadcrumbs} />
      </div>
      <main className={styles.deliveryPage}>
        <header className={styles.hero}>
          <span>{locale === "en" ? "Flexible delivery" : "მოქნილი მიწოდება"}</span>
          <h1>{locale === "en" ? "Choose the delivery option that suits you" : "აირჩიეთ თქვენზე მორგებული მიწოდება"}</h1>
          <p>{locale === "en" ? "Same-day delivery in Tbilisi, express service, regional delivery, or free pickup from one of our branches." : "იმავე დღის მიწოდება თბილისში, ექსპრეს სერვისი, რეგიონებში გაგზავნა ან უფასო გატანა ჩვენი ფილიალებიდან."}</p>
        </header>
        <section className={styles.deliveryLayout}>
          <div className={styles.cards}>
            {localizedItems.map((item, index) => (
              <article className={styles.card} key={index}>
                <div className={styles.iconBox}>
                  <img src={item.icon} alt={item.title} />
                </div>

                <div className={styles.content}>
                  <h2>{item.title}</h2>
                  <p>{item.text}</p>

                  {item.bold && <p className={styles.bold}>{item.bold}</p>}
                  {item.price && <p className={styles.price}>{item.price}</p>}
                </div>
              </article>
            ))}
          </div>

          <aside className={styles.sidebar}>
            <div className={styles.sideCard}>
              <span>{locale === "en" ? "Our branches" : "ჩვენი ფილიალები"}</span>
              <h2>{locale === "en" ? "Free store pickup" : "უფასო გატანა მაღაზიიდან"}</h2>
              <div className={styles.branch}>
                <strong>{locale === "en" ? "Tsereteli" : "წერეთელი"}</strong>
                <p>{locale === "en" ? "115 Akaki Tsereteli Ave, Tbilisi" : "თბილისი, აკაკი წერეთლის გამზირი #115"}</p>
                <a href="tel:+995599093209">+995 599 09 32 09</a>
              </div>
              <div className={styles.branch}>
                <strong>{locale === "en" ? "Saburtalo" : "საბურთალო"}</strong>
                <p>{locale === "en" ? "73 Merab Kostava St, Tbilisi" : "თბილისი, მერაბ კოსტავას ქუჩა #73"}</p>
                <a href="tel:+995595094209">+995 595 09 42 09</a>
              </div>
            </div>
            <div className={styles.hours}>
              <strong>{locale === "en" ? "Working hours" : "სამუშაო საათები"}</strong>
              <p>{locale === "en" ? "Mon–Sat · 11:00–20:00 (both branches)" : "ორშ–შაბ · 11:00–20:00 (ორივე ფილიალი)"}</p>
              <p>{locale === "en" ? "Sun · 11:00–18:00 (Saburtalo only)" : "კვირა · 11:00–18:00 (მხოლოდ საბურთალო)"}</p>
            </div>
          </aside>
        </section>
      </main>
    </>
  );
}
