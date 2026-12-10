import type { BankTransferDetails } from "./checkout";
import { apiRequest } from "./client";
import { authorizedRequest } from "./authorized";
import { getStoredAuthTokens } from "@/lib/auth/tokens";

// ---- Types (Swagger: /api/profile/orders, /api/storefront/orders/*) ----

export type OrderStatus =
  | "pending"
  | "awaitingPayment"
  | "paymentFailed"
  | "confirmed"
  | "processing"
  | "partiallyShipped"
  | "shipped"
  | "outForDelivery"
  | "delivered"
  | "completed"
  | "cancellationRequested"
  | "cancelled"
  | "returnRequested"
  | "returnApproved"
  | "returnReceived"
  | "refundRequested"
  | "partiallyRefunded"
  | "refunded";

export type DeliveryStatus =
  | "notDispatched"
  | "readyToShip"
  | "dispatched"
  | "inTransit"
  | "outForDelivery"
  | "delivered"
  | "deliveryAttemptFailed"
  | "returnedToSender"
  | "lost";

export type OrderListItem = {
  id: number;
  orderNumber?: string | null;
  totalAmount: number;
  currency?: string | null;
  itemCount: number;
  status: OrderStatus;
  state?: PaymentResultState;
  placedAt: string;
  shippingCity?: string | null;
  shippingCountry?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
};

export type OrdersPagedResult = {
  items: OrderListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
};

export type OrderItem = {
  productId: number;
  productName?: string | null;
  productSku?: string | null;
  productImageUrl?: string | null;
  brandName?: string | null;
  unitPrice: number;
  originalUnitPrice?: number | null;
  lineTotal: number;
  quantity: number;
};

export type OrderShipment = {
  deliveryStatus: DeliveryStatus;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  carrierName?: string | null;
  estimatedDeliveryDate?: string | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
};

export type OrderDetail = {
  isPickup?: boolean | null;
  pickupBranchCode?: string | null;
  pickupBranchName?: string | null;
  pickupBranchAddress?: string | null;
  id: number;
  orderNumber?: string | null;
  status: OrderStatus;
  state?: PaymentResultState;
  subtotalAmount: number;
  discountAmount: number;
  shippingAmount: number;
  taxAmount: number;
  totalAmount: number;
  currency?: string | null;
  shippingFullName?: string | null;
  shippingLine1?: string | null;
  shippingLine2?: string | null;
  shippingCity?: string | null;
  shippingRegion?: string | null;
  shippingPostalCode?: string | null;
  shippingCountry?: string | null;
  shippingPhone?: string | null;
  placedAt: string;
  confirmedAt?: string | null;
  cancelledAt?: string | null;
  completedAt?: string | null;
  customerNote?: string | null;
  items: OrderItem[];
  shipments: OrderShipment[];
};

export type GuestOrderTracking = {
  orderNumber?: string | null;
  status?: string | null;
  totalAmount: number;
  currency?: string | null;
  placedAt: string;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  carrierName?: string | null;
  estimatedDelivery?: string | null;
};

export type RetryPaymentResponse = {
  orderNumber?: string | null;
  paymentRedirectUrl?: string | null;
  cancelScheduledAt?: string | null;
};

export type PaymentResultState =
  | "paid"
  | "failed"
  | "pending"
  | "cancelled"
  | "awaitingBankTransfer"
  | "installmentPending";

export type BankTransferReceiptStatus = {
  status: "uploaded" | "verified" | "rejected" | string;
  rejectReason?: string | null;
  uploadedAt?: string | null;
};

export type OrderPaymentStatus = {
  orderNumber: string;
  state: PaymentResultState;
  orderStatus: string;
  paymentStatus: string;
  gateway?: string | null;
  totalAmount: number;
  currency: string;
  placedAt: string;
  paidAt?: string | null;
  canRetry: boolean;
  cancelScheduledAt?: string | null;
  refreshedFromGateway: boolean;
  bankTransfer?: BankTransferDetails | null;
  /** #4: UTC (`Z`) moment after which an order without a receipt is cancelled. */
  bankTransferReceiptDeadline?: string | null;
  /** #4: null/absent → nothing uploaded yet. */
  bankTransferReceipt?: BankTransferReceiptStatus | null;
  installment?: {
    provider?: string | null;
    status?: string | null;
    awaitingMerchantConfirmation?: boolean;
  } | null;
};

// ---- Functions ----

export function getProfileOrders(page = 1, pageSize = 10) {
  return authorizedRequest<OrdersPagedResult>("/api/profile/orders", {
    query: { Page: page, PageSize: pageSize },
  });
}

export function getProfileOrderDetail(orderId: number | string) {
  return authorizedRequest<OrderDetail>(
    `/api/profile/orders/${encodeURIComponent(orderId)}`
  );
}

export function trackGuestOrder(orderNumber: string, email: string) {
  return apiRequest<GuestOrderTracking>("/api/storefront/orders/track", {
    query: { orderNumber, email },
    useProxy: true,
  });
}

export function retryOrderPayment(orderNumber: string, email?: string) {
  const tokens = getStoredAuthTokens();
  return apiRequest<RetryPaymentResponse>(
    `/api/storefront/orders/${encodeURIComponent(orderNumber)}/retry-payment`,
    {
      method: "POST",
      body: JSON.stringify(tokens?.accessToken ? {} : { email: email ?? null }),
      token: tokens?.accessToken ?? null,
      useProxy: true,
    }
  );
}

export function getOrderPaymentStatus(orderNumber: string, email?: string) {
  const tokens = getStoredAuthTokens();
  return apiRequest<OrderPaymentStatus>(
    `/api/storefront/orders/${encodeURIComponent(orderNumber)}/payment-status`,
    {
      query: tokens?.accessToken ? undefined : { email },
      token: tokens?.accessToken ?? null,
      useProxy: true,
    },
  );
}

export const BANK_TRANSFER_RECEIPT_MAX_BYTES = 10 * 1024 * 1024;
export const BANK_TRANSFER_RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const BANK_TRANSFER_RECEIPT_ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf";

/** #4: multipart `file`; signed-in → JWT, guest → ?email=. */
export function uploadBankTransferReceipt(orderNumber: string, file: File, email?: string | null) {
  const tokens = getStoredAuthTokens();
  const body = new FormData();
  body.append("file", file);
  return apiRequest<unknown>(
    `/api/storefront/orders/${encodeURIComponent(orderNumber)}/bank-transfer-receipt`,
    {
      method: "POST",
      body,
      query: tokens?.accessToken ? undefined : { email: email ?? undefined },
      token: tokens?.accessToken ?? null,
      useProxy: true,
    },
  );
}

export type BankTransferInvoiceErrorReason =
  | "emailRequired"
  | "notFound"
  | "notBankTransfer"
  | "unavailable"
  | "failed";

export class BankTransferInvoiceError extends Error {
  reason: BankTransferInvoiceErrorReason;
  constructor(reason: BankTransferInvoiceErrorReason, status?: number) {
    super(`Bank transfer invoice download failed: ${reason}${status ? ` (${status})` : ""}`);
    this.name = "BankTransferInvoiceError";
    this.reason = reason;
  }
}

function invoiceFileName(disposition: string | null, orderNumber: string) {
  const fallback = `invoice-${orderNumber}.pdf`;
  if (!disposition) return fallback;
  const encoded = disposition.match(/filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i)?.[1];
  if (encoded) {
    try { return decodeURIComponent(encoded.trim().replace(/^"|"$/g, "")) || fallback; } catch { /* use plain name */ }
  }
  const plain = disposition.match(/filename\s*=\s*"?([^";]+)"?/i)?.[1]?.trim();
  return plain || fallback;
}

/**
 * Downloads the same bank-transfer invoice PDF that was emailed (B5).
 * Uses fetch → blob so the JWT is sent and a guest email never lands in browser history.
 */
export async function downloadBankTransferInvoice(orderNumber: string, email?: string | null) {
  const token = getStoredAuthTokens()?.accessToken ?? null;
  const guestEmail = email?.trim();
  if (!token && !guestEmail) throw new BankTransferInvoiceError("emailRequired");

  const url = new URL(
    `/api/storefront/orders/${encodeURIComponent(orderNumber)}/bank-transfer-invoice`,
    window.location.origin,
  );
  if (!token && guestEmail) url.searchParams.set("email", guestEmail);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/pdf",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      cache: "no-store",
    });
  } catch {
    throw new BankTransferInvoiceError("failed");
  }

  if (!response.ok) {
    let code = "";
    try {
      const body = await response.json() as Record<string, unknown>;
      code = String(body?.code ?? "");
    } catch { /* non-JSON error body */ }
    if (response.status === 400) throw new BankTransferInvoiceError("emailRequired", 400);
    if (response.status === 404) throw new BankTransferInvoiceError("notFound", 404);
    if (response.status === 409 && code === "NOT_A_BANK_TRANSFER_ORDER") {
      throw new BankTransferInvoiceError("notBankTransfer", 409);
    }
    if (response.status === 409) throw new BankTransferInvoiceError("unavailable", 409);
    throw new BankTransferInvoiceError("failed", response.status);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = invoiceFileName(response.headers.get("content-disposition"), orderNumber);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}
