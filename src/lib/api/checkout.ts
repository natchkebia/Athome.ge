import { apiRequest } from "./client";
import { getStoredAuthTokens } from "@/lib/auth/tokens";
import type { EstimatedDelivery } from "@/lib/storefront/deliveryTexts";

// ---- Types (Swagger: /api/storefront/checkout, /api/storefront/shipping-methods, /api/payments/*) ----

export type CustomerType = "physical" | "legal";
export type DeliveryType = "Pickup" | "Courier";
export type PaymentMethod = "card" | "installment" | "splitPayment" | "bankTransfer";
export type SelectedBank = "bog" | "tbc" | "credo";

export type CheckoutGuestItem = {
  productId: number;
  quantity: number;
  swaps?: { componentProductId: number; add?: boolean; quantity?: number }[];
};

export type CheckoutPayload = {
  customerType: CustomerType;
  fullName: string;
  email: string;
  phone: string;
  additionalPhone?: string | null;
  personalId?: string | null;
  /** #1: physical customers only; ISO alpha-2 ("GE" default). Without it the backend assumes GE (11 digits). */
  citizenship?: string | null;
  deliveryType: DeliveryType;
  expressDelivery?: boolean;
  pickupBranchCode?: string | null;
  shippingMethodId?: number | null;
  shippingFullName?: string | null;
  shippingLine1?: string | null;
  shippingLine2?: string | null;
  shippingCity?: string | null;
  shippingRegion?: string | null;
  shippingPostalCode?: string | null;
  shippingCountry?: string | null;
  shippingPhone?: string | null;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  savedAddressId?: number | null;
  paymentMethod: PaymentMethod;
  selectedBank: SelectedBank;
  installmentMonths?: number | null;
  couponCode?: string | null;
  customerNote?: string | null;
  termsAccepted: boolean;
  guestItems?: CheckoutGuestItem[];
};

export type PickupBranch = {
  code: string;
  name: string;
  address: string;
};

export type BankTransferAccount = {
  bank: string;
  accountName: string;
  iban: string;
};

export type BankTransferDetails = {
  accounts: BankTransferAccount[];
  paymentReference: string;
  amount: number;
  currency: string;
  instructions?: string | null;
};

export type PaymentOptions = {
  bankTransfer: {
    enabled: boolean;
    instructions?: string | null;
    accounts: BankTransferAccount[];
  };
};

export function getPaymentOptions() {
  return apiRequest<PaymentOptions>("/api/storefront/payment-options", { useProxy: true });
}

export type CheckoutResponse = {
  isPickup?: boolean;
  pickupBranchName?: string | null;
  pickupBranchAddress?: string | null;
  orderId: number;
  orderNumber?: string | null;
  totalAmount: number;
  currency?: string | null;
  paymentRedirectUrl?: string | null;
  bankTransferDetails?: BankTransferDetails | null;
  paymentMethod: PaymentMethod;
  selectedBank: SelectedBank;
  shippingAmount?: number;
  shippingTierCode?: string | null;
  shippingZoneName?: string | null;
};

export type ShippingMethod = {
  id: number;
  name?: string | null;
  carrierName?: string | null;
  description?: string | null;
  baseRate: number;
  estimatedMinDays: number;
  estimatedMaxDays: number;
  isPickup: boolean;
};

export type ShippingQuoteItem = {
  productId: number;
  quantity: number;
};

export type ShippingQuotePayload = {
  items: ShippingQuoteItem[];
  city?: string | null;
  region?: string | null;
};

export type ShippingQuote = {
  amount: number;
  tierCode?: string | null;
  tierName?: string | null;
  tierPrice: number;
  zoneName?: string | null;
  zoneSurcharge: number;
  zoneMatched: boolean;
  requiresManualPricing: boolean;
  productsWithoutTier: number[];
  expressAvailable: boolean;
  expressAmount?: number;
  expressClosesAtUtc?: string;
  expressUnavailableReason?:
    | "after_cutoff"
    | "non_working_day"
    | "zone_not_eligible"
    | "not_available_same_day"
    | "supplier_stock_only"
    | "disabled"
    | string;
  /** Alias some backend builds use for expressUnavailableReason. */
  expressReason?: string | null;
  /** #28: zone text in the request language, e.g. "2 სამუშაო დღე"; null → nothing to show. */
  estimatedDelivery?: EstimatedDelivery;
};

export type PaymentInitiateResponse = {
  paymentId: number;
  sessionId?: string | null;
  redirectUrl?: string | null;
  amount: number;
  currency?: string | null;
  gateway?: string | null;
};

// poll response is untyped in Swagger; spec doc uses `bogStatus`.
export type PaymentPollResponse = {
  bogStatus?: string;
  status?: string;
  [key: string]: unknown;
};

// ---- Functions ----

export function getShippingMethods() {
  return apiRequest<ShippingMethod[]>("/api/storefront/shipping-methods", {
    useProxy: true,
  });
}

export function getPickupBranches() {
  return apiRequest<PickupBranch[]>("/api/storefront/pickup-branches", {
    useProxy: true,
  });
}

export function getShippingQuote(payload: ShippingQuotePayload) {
  return apiRequest<ShippingQuote>("/api/storefront/shipping-quote", {
    method: "POST",
    body: JSON.stringify(payload),
    useProxy: true,
  });
}

export async function submitCheckout(payload: CheckoutPayload) {
  // token optional — backend accepts both guest and authenticated checkout.
  const tokens = getStoredAuthTokens();
  const result = await apiRequest<CheckoutResponse>("/api/storefront/checkout", {
    method: "POST",
    body: JSON.stringify(payload.paymentMethod === "bankTransfer"
      ? { ...payload, paymentMethod: 3, selectedBank: "BOG" }
      : payload),
    token: tokens?.accessToken ?? null,
    useProxy: true,
  });
  return { ...result, paymentMethod: payload.paymentMethod };
}
