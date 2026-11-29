/** Undefined is the pre-B1 API contract; explicit null/zero means no percentage. */
export function discountLabel(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? `-${value}%` : "";
}
