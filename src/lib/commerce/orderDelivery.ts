type Delivery = {
  isPickup?: boolean | null;
  pickupBranchCode?: string | null;
  pickupBranchName?: string | null;
  pickupBranchAddress?: string | null;
  shippingLine1?: string | null;
};
export function isPickupOrder(order: Delivery) {
  return order.isPickup ?? Boolean(order.pickupBranchCode || /მაღაზიიდან (?:გაყვანა|გატანა)|store pickup/i.test(order.shippingLine1 ?? ""));
}
export function pickupAddress(order: Delivery) {
  return order.pickupBranchName
    ? [order.pickupBranchName, order.pickupBranchAddress].filter(Boolean).join(" — ")
    : "";
}
