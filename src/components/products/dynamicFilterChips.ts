import type { StorefrontCategoryFilterSet } from "@/lib/api/storefront";
import type { DynamicFilterValues } from "./DynamicProductFilter";
import type { FilterChip } from "./MobileFilterToolbar";

export function dynamicFilterChips(schema: StorefrontCategoryFilterSet | null, values: DynamicFilterValues,
  bounds: [number, number], onChange: (next: DynamicFilterValues) => void, en = false) {
  const applied: FilterChip[] = [];
  const quick: FilterChip[] = [];
  if (values.price[0] !== bounds[0] || values.price[1] !== bounds[1]) applied.push({
    id: "price", label: `${values.price[0]}–${values.price[1]} ₾`, onClick: () => onChange({ ...values, price: bounds }),
  });
  const discount = { id: "discount", label: en ? "Discounted" : "ფასდაკლებული",
    onClick: () => onChange({ ...values, discountedOnly: !values.discountedOnly }) };
  (values.discountedOnly ? applied : quick).push(discount);
  for (const slug of values.brandSlugs) applied.push({ id: `brand:${slug}`, label: schema?.brands.find(b => b.slug === slug)?.name ?? slug,
    onClick: () => onChange({ ...values, brandSlugs: values.brandSlugs.filter(s => s !== slug) }) });
  for (const [key, options] of Object.entries(values.attributes)) for (const value of options) {
    const filter = schema?.filters.find(f => f.fieldKey === key);
    applied.push({ id: `${key}:${value}`, label: filter?.options?.find(o => o.value === value)?.label ?? value,
      onClick: () => onChange({ ...values, attributes: { ...values.attributes, [key]: options.filter(o => o !== value) } }) });
  }
  for (const [key, range] of Object.entries(values.ranges)) {
    const filter = schema?.filters.find(f => f.fieldKey === key);
    applied.push({ id: `range:${key}`, label: `${filter?.displayName ?? key}: ${range.join("–")}${filter?.unit ? ` ${filter.unit}` : ""}`,
      onClick: () => { const next = { ...values.ranges }; delete next[key]; onChange({ ...values, ranges: next }); } });
  }
  // Quick choices come from this page's real facets, never from the reference's sample data.
  for (const brand of (schema?.brands ?? []).filter(b => b.productCount > 0 && !values.brandSlugs.includes(b.slug)).slice(0, 3)) {
    quick.push({ id: `brand:${brand.slug}`, label: brand.name,
      onClick: () => onChange({ ...values, brandSlugs: [...values.brandSlugs, brand.slug] }) });
  }
  for (const filter of schema?.filters ?? []) {
    const option = filter.options?.find(o => o.productCount > 0 && !values.attributes[filter.fieldKey]?.includes(o.value));
    if (option) quick.push({ id: `${filter.fieldKey}:${option.value}`, label: option.label,
      onClick: () => onChange({ ...values, attributes: { ...values.attributes, [filter.fieldKey]: [...(values.attributes[filter.fieldKey] ?? []), option.value] } }) });
    if (quick.length >= 7) break;
  }
  return { applied, quick };
}
