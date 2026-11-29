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
