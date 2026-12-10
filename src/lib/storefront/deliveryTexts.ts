/**
 * Shared delivery / pickup wording (2026-12-08 requests #2, #16, #28).
 * Texts only — whether express is available is decided by the backend
 * (`shipping-quote` → expressAvailable / expressUnavailableReason), never by the clock here.
 */

export function sameDayDeliveryText(en: boolean) {
  return en
    ? "Same-day delivery applies only to items available in our branches and ordered before 15:00. Items held in the warehouse are not eligible for same-day delivery."
    : "იმავე დღეს მიწოდება შესაძლებელია მხოლოდ იმ ნივთებზე, რომლებიც ხელმისაწვდომია ფილიალებში და რომელთა შეკვეთაც გაფორმებულია 15:00 საათამდე. საწყობში არსებული ნივთების შემთხვევაში იმავე დღეს მიწოდება არ ვრცელდება.";
}

export function storePickupText(en: boolean) {
  return en
    ? "Items available in a branch can be picked up the same day; items held in the warehouse can be picked up the next day."
    : "ფილიალში არსებული ნივთების მაღაზიიდან გატანა შესაძლებელია იმავე დღეს, ხოლო საწყობში არსებული ნივთების გატანა — მომდევნო დღეს.";
}

export function deliveryTermLines(en: boolean) {
  return en
    ? [
        { label: "Tbilisi", text: "delivery within 2 business days." },
        { label: "Regions", text: "delivery within 3–5 business days." },
      ]
    : [
        { label: "თბილისში", text: "მიწოდება 2 სამუშაო დღის განმავლობაში." },
        { label: "რეგიონებში", text: "მიწოდება 3–5 სამუშაო დღის განმავლობაში." },
      ];
}

export function expressUnavailableText(reason: string | null | undefined, en: boolean): string | null {
  switch (reason) {
    // Backend (12-08): "not_available_same_day" = an item is not in a branch (supplier stock no longer counts).
    case "not_available_same_day":
    case "supplier_stock_only":
      return en
        ? "An item in your cart is not available in our branches — express delivery does not apply to it."
        : "კალათაში არის ნივთი, რომელიც ფილიალებში არ არის — სწრაფი მიწოდება მასზე არ ვრცელდება";
    case "after_cutoff":
      return en ? "Today's express delivery window (15:00) has closed." : "დღევანდელი სწრაფი მიწოდების დრო (15:00) ამოიწურა";
    case "non_working_day":
      return en ? "Available on business days only." : "ხელმისაწვდომია მხოლოდ სამუშაო დღეებში.";
    case "zone_not_eligible":
      return en ? "Express delivery is available only in Tbilisi." : "სწრაფი მიწოდება მხოლოდ თბილისშია ხელმისაწვდომი.";
    default:
      return null;
  }
}

type EstimatedDeliveryObject = {
  minDays?: number | null;
  maxDays?: number | null;
  days?: number | null;
  businessDays?: boolean | null;
  text?: string | null;
  label?: string | null;
  labelKa?: string | null;
  labelEn?: string | null;
};

export type EstimatedDelivery = string | number | EstimatedDeliveryObject | null | undefined;

/**
 * #28: `shipping-quote.estimatedDelivery` → "მიწოდება: 2 სამუშაო დღე".
 * Backend sends localized text (`string | null`, null → show nothing); number/object forms are kept only as tolerance.
 */
export function estimatedDeliveryText(value: EstimatedDelivery, en: boolean): string | null {
  const prefix = en ? "Delivery" : "მიწოდება";
  if (value == null) return null;
  if (typeof value === "string") return value.trim() ? `${prefix}: ${value.trim()}` : null;
  const days = (min: number, max: number) => {
    const range = min === max ? `${min}` : `${min}–${max}`;
    if (en) return `${range} business day${max === 1 ? "" : "s"}`;
    return `${range} სამუშაო დღე`;
  };
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? `${prefix}: ${days(value, value)}` : null;
  const label = (en ? value.labelEn : value.labelKa) ?? value.label ?? value.text;
  if (label?.trim()) return `${prefix}: ${label.trim()}`;
  const min = Number(value.minDays ?? value.days ?? value.maxDays);
  const max = Number(value.maxDays ?? value.days ?? value.minDays);
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= 0) return null;
  return `${prefix}: ${days(Math.min(min, max), Math.max(min, max))}`;
}

type StockLocationLike = { code: string; name?: string | null; label?: string | null; quantity: number };

const PICKUP_BRANCH_NAMES: Record<string, { ka: string; en: string }> = {
  tsereteli: { ka: "წერეთელი", en: "Tsereteli" },
  saburtalo: { ka: "საბურთალო", en: "Saburtalo" },
};

/**
 * #16: product-level pickup hint from `stockLocations`.
 * In a branch → "გატანა დღესვე — {ფილიალი}"; only in the warehouse → "გატანა მომდევნო დღეს"; otherwise null.
 */
export function pickupAvailabilityText(locations: StockLocationLike[] | null | undefined, en: boolean): string | null {
  const list = locations ?? [];
  const branches = list.filter((location) => location.code in PICKUP_BRANCH_NAMES && location.quantity > 0);
  if (branches.length) {
    const names = branches.map((location) => {
      const known = PICKUP_BRANCH_NAMES[location.code];
      return (en ? known.en : location.name?.trim() || location.label?.trim() || known.ka);
    });
    return en ? `Pickup today — ${names.join(", ")}` : `გატანა დღესვე — ${names.join(", ")}`;
  }
  if (list.some((location) => location.code === "warehouse" && location.quantity > 0)) {
    return en ? "Pickup next day" : "გატანა მომდევნო დღეს";
  }
  return null;
}
