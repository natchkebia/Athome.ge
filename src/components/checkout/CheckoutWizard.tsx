"use client";
import { parsePaymentHint, type PaymentHint } from "@/lib/commerce/paymentSelection";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Step1Contact from "./Step1Contact";
import Step2Delivery from "./Step2Delivery";
import Step3Method from "./Step3Method";
import Step4Payment, { type PaymentSelection } from "./Step4Payment";
import Step5Complete from "./Step5Complete";
import styles from "./checkoutWizard.module.scss";
import StepPagination from "./components/StepPagination";
import type { FormValues } from "./Step1Contact";
import { useCommerce } from "@/contexts/CommerceContext";
import { useToast } from "@/contexts/ToastContext";
import { retryOrderPayment } from "@/lib/api/orders";
import { ApiError } from "@/lib/api/client";
import { citizenshipCode, personalIdApiErrorText } from "@/lib/personalId";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import { useCartQuote } from "@/contexts/CartQuoteContext";
import {
  type StockShortfall,
  parseUnavailableProductIds,
  writeStockShortfalls,
} from "@/lib/commerce/stockShortfall";
import {
  submitCheckout,
  type CheckoutPayload,
  type CheckoutResponse,
  type PaymentMethod,
  type SelectedBank,
} from "@/lib/api/checkout";

type CheckoutWizardProps = {
  onStepChange?: (step: number) => void;
  onDeliverySummaryChange?: (summary: {
    mode: "unknown" | "pickup" | "courier";
    amount: number | null;
  }) => void;
};

type DeliverySelection = {
  method: string;
  expressDelivery?: boolean;
  address: {
    id?: string | number;
    savedAddressId?: number;
    city?: string;
    region?: string;
    line1?: string;
    line2?: string;
    postalCode?: string;
    coords?: { lat: number; lng: number };
  } | null;
};

const CHECKOUT_PROGRESS_KEY = "athomeCheckoutProgress";

type CheckoutProgress = {
  step: number;
  orderType: "store" | "delivery" | null;
  pickupBranchCode: string | null;
  shippingMethodId: number | null;
  contactData: FormValues | null;
  deliveryData: DeliverySelection | null;
};

function mapBank(bank: string): SelectedBank {
  if (bank === "boa" || bank === "bog") return "bog";
  if (bank === "tbc" || bank === "flitt") return "tbc";
  if (bank === "credo") return bank;
  return "bog";
}

export default function CheckoutWizard({ onStepChange, onDeliverySummaryChange }: CheckoutWizardProps) {
  const en = useStorefrontLocale() === "en";
  const { cart, clearCart } = useCommerce();
  const {
    quote,
    loading: quoteLoading,
    couponCode,
    clearCoupon,
    setCustomerEmail,
    setDeliverySelection,
    setCouponError,
    refreshQuote,
  } = useCartQuote();
  const { showToast } = useToast();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [paymentHint, setPaymentHint] = useState<PaymentHint | null>(null);
  useEffect(() => { setPaymentHint(parsePaymentHint(new URLSearchParams(window.location.search))); }, []);
  const wizardRef = useRef<HTMLDivElement>(null);
  const previousStep = useRef(1);
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    if (!window.matchMedia("(max-width: 560px)").matches) return;
    const frame = window.requestAnimationFrame(() => {
      const top = wizardRef.current?.getBoundingClientRect().top;
      if (top !== undefined) window.scrollTo({ top: Math.max(0, window.scrollY + top - 16), behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [step]);
  const [orderType, setOrderType] = useState<"store" | "delivery" | null>(null);
  const [pickupBranchCode, setPickupBranchCode] = useState<string | null>(null);
  const [shippingMethodId, setShippingMethodId] = useState<number | null>(null);
  const [contactData, setContactData] = useState<FormValues | null>(null);
  const [deliveryData, setDeliveryData] = useState<DeliverySelection | null>(
    null
  );
  const [checkoutResult, setCheckoutResult] = useState<CheckoutResponse | null>(
    null
  );
  const [orderItems, setOrderItems] = useState(cart.items);
  const [transferUnavailable, setTransferUnavailable] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [progressRestored, setProgressRestored] = useState(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(CHECKOUT_PROGRESS_KEY);
      if (saved && !parsePaymentHint(new URLSearchParams(window.location.search))) {
        const progress = JSON.parse(saved) as Partial<CheckoutProgress>;
        const savedStep = Number(progress.step);

        if (Number.isInteger(savedStep) && savedStep >= 1 && savedStep <= 4) {
          setStep(savedStep);
          onStepChange?.(savedStep);
        }
        setOrderType(progress.orderType ?? null);
        setPickupBranchCode(progress.pickupBranchCode ?? null);
        setShippingMethodId(progress.shippingMethodId ?? null);
        setContactData(progress.contactData ?? null);
        setDeliveryData(progress.deliveryData ?? null);

        if (progress.orderType) {
          onDeliverySummaryChange?.({
            mode: progress.orderType === "store" ? "pickup" : "courier",
            amount: null,
          });
        }
      }
    } catch {
      sessionStorage.removeItem(CHECKOUT_PROGRESS_KEY);
    } finally {
      setProgressRestored(true);
    }
  }, [onDeliverySummaryChange, onStepChange]);

  useEffect(() => {
    if (!progressRestored || step === 5) return;

    const progress: CheckoutProgress = {
      step,
      orderType,
      pickupBranchCode,
      shippingMethodId,
      contactData,
      deliveryData,
    };
    sessionStorage.setItem(CHECKOUT_PROGRESS_KEY, JSON.stringify(progress));
  }, [
    contactData,
    deliveryData,
    orderType,
    pickupBranchCode,
    progressRestored,
    shippingMethodId,
    step,
  ]);

  const handleStep2Next = () => {
    if (orderType === "store") {
      goToStep(4);
    } else {
      goToStep(3);
    }
  };

  const handleOrderTypeChange = useCallback((value: "store" | "delivery") => {
    setOrderType(value);
    setDeliverySelection({ deliveryType: value === "store" ? "pickup" : "courier" });
    onDeliverySummaryChange?.({
      mode: value === "store" ? "pickup" : "courier",
      amount: null,
    });
  }, [onDeliverySummaryChange, setDeliverySelection]);

  const handleDeliveryAmountChange = useCallback((amount: number | null) => {
    onDeliverySummaryChange?.({ mode: "courier", amount });
  }, [onDeliverySummaryChange]);

  const goToStep = (nextStep: number) => {
    setStep(nextStep);
    onStepChange?.(nextStep);
  };

  function buildPayload(payment: PaymentSelection): CheckoutPayload {
    const isCompany = contactData?.type === "company";
    const fullName = isCompany
      ? contactData?.companyName ?? ""
      : [contactData?.firstName, contactData?.lastName]
          .filter(Boolean)
          .join(" ");

    const paymentMethod: PaymentMethod = payment.method;
    const isCourier = orderType === "delivery";
    const address = deliveryData?.address;

    return {
      customerType: isCompany ? "legal" : "physical",
      fullName,
      email: payment.method === "bankTransfer"
        ? payment.email?.trim() || contactData?.email || ""
        : contactData?.email ?? "",
      phone: contactData?.phone ?? "",
      additionalPhone: contactData?.altPhone || null,
      personalId: (isCompany ? contactData?.companyId : contactData?.personalId) || null,
      citizenship: isCompany ? null : citizenshipCode(contactData?.citizenship ?? "georgian", contactData?.citizenshipCountry ?? ""),
      deliveryType: isCourier ? "Courier" : "Pickup",
      expressDelivery: isCourier ? deliveryData?.expressDelivery ?? false : false,
      pickupBranchCode: isCourier ? null : pickupBranchCode,
      shippingMethodId: isCourier ? shippingMethodId : null,
      shippingFullName: isCourier ? fullName : null,
      shippingLine1: isCourier
        ? address?.line1 || null
        : null,
      shippingLine2: isCourier ? address?.line2 || null : null,
      shippingCity: isCourier ? address?.city ?? null : null,
      shippingRegion: isCourier ? address?.region ?? null : null,
      shippingPostalCode: isCourier ? address?.postalCode || null : null,
      shippingCountry: isCourier ? "GE" : null,
      shippingPhone: isCourier ? contactData?.phone ?? null : null,
      deliveryLatitude: isCourier ? address?.coords?.lat ?? null : null,
      deliveryLongitude: isCourier ? address?.coords?.lng ?? null : null,
      savedAddressId: isCourier ? address?.savedAddressId ?? null : null,
      paymentMethod,
      selectedBank:
        paymentMethod === "bankTransfer" ? "bog" : mapBank(payment.bank),
      installmentMonths:
        paymentMethod === "installment" ? payment.installmentMonths : null,
      // უარყოფილი კოდი არ იგზავნება — თორემ checkout 409-ს დააბრუნებს.
      couponCode: couponCode && quote?.coupon?.applied ? couponCode : null,
      customerNote: null,
      termsAccepted: true,
      guestItems: cart.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        ...(item.swaps?.length ? { swaps: item.swaps } : {}),
      })),
    };
  }

  async function handlePlaceOrder(payment: PaymentSelection) {
    setSubmitting(true);
    setSubmitError(null);

    try {
      const payload = buildPayload(payment);
      const result = await submitCheckout(payload);

      if (typeof window !== "undefined") {
        sessionStorage.setItem("pendingOrderId", String(result.orderId));
        sessionStorage.setItem(
          "pendingOrderNumber",
          result.orderNumber ?? ""
        );
        sessionStorage.setItem(
          "pendingOrderEmail",
          payload.email
        );
        sessionStorage.setItem(
          "pendingCheckoutSummary",
          JSON.stringify({
            result,
            items: cart.items,
            contactData,
            orderType,
          })
        );
        sessionStorage.removeItem(CHECKOUT_PROGRESS_KEY);
      }

      // Keep the cart until payment is positively confirmed. Failed, cancelled
      // or timed-out payments must remain retryable without rebuilding the cart.
      setOrderItems(cart.items);
      setCheckoutResult(result);

      // Phase 3: redirect to bank when a payment URL is returned (happy path —
      // backend already returns the flitt/bank URL).
      if (payload.paymentMethod !== "bankTransfer" && result.paymentRedirectUrl) {
        window.location.href = result.paymentRedirectUrl;
        return;
      }

      // Payment initiation belongs to the public owner/guest retry endpoint.
      if (payload.paymentMethod !== "bankTransfer" && result.orderNumber) {
        const retry = await retryOrderPayment(result.orderNumber, payload.email);
        if (retry.paymentRedirectUrl) {
          window.location.href = retry.paymentRedirectUrl;
          return;
        }
      }

      if (payload.paymentMethod !== "bankTransfer") {
        setSubmitError(
          en
            ? "Payment could not be started. Please choose another bank or payment method."
            : "გადახდის დაწყება ვერ მოხერხდა. გთხოვთ, აირჩიოთ სხვა ბანკი ან გადახდის მეთოდი.",
        );
        return;
      }

      // The order already exists; a cart-refresh failure must not offer a second submission.
      await clearCart().catch(() => undefined);
      if (result.orderNumber) {
        router.push(`/payment/result?orderNumber=${encodeURIComponent(result.orderNumber)}`);
        return;
      }
      goToStep(5);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "შეკვეთის გაფორმება ვერ მოხერხდა";

      // სწრაფი მიწოდების ფანჯარა შეიძლება გადახდამდე დაიხუროს. არჩევანს ვხსნით,
      // მაგრამ ჩვეულებრივ მიწოდებაზე ჩუმად არ ვაგზავნით — მომხმარებელი თავიდან ადასტურებს.
      const code =
        error instanceof ApiError
          ? (error.details as { code?: string } | null)?.code
          : undefined;
      if (code === "BANK_TRANSFER_DISABLED" || code === "BANK_TRANSFER_NOT_CONFIGURED") {
        setTransferUnavailable(true);
        setSubmitError(`${message} ${en ? "Please pay by card." : "გთხოვთ, აირჩიოთ ბარათით გადახდა."}`);
        return;
      }
      if (code === "EXPRESS_NOT_AVAILABLE") {
        setDeliveryData((current) => current ? { ...current, expressDelivery: false } : current);
        setSubmitError(
          `${message} ${en ? "Express delivery was removed. Please review and confirm the order again." : "სწრაფი მიწოდების მონიშვნა მოიხსნა. გთხოვთ, გადაამოწმოთ და ხელახლა დაადასტუროთ შეკვეთა."}`,
        );
        return;
      }

      if (code === "INVALID_PERSONAL_NUMBER") {
        setSubmitError(personalIdApiErrorText(error, en) ?? message);
        return;
      }

      if (code === "COUPON_EXHAUSTED") {
        // Changing the context code triggers one fresh quote without the exhausted coupon.
        if (couponCode) clearCoupon();
        else await refreshQuote();
        setCouponError(message);
        setSubmitError(message);
        return;
      }
      if (code === "PROMOTION_EXHAUSTED") {
        setSubmitError(message);
        await refreshQuote();
        return;
      }

      if (code === "COUPON_NOT_APPLICABLE") {
        setCouponError(message);
        await refreshQuote();
        setSubmitError(message);
        return;
      }

      // მარაგის დეფიციტი (409 OUT_OF_STOCK) — ბექი აბრუნებს მზა ქართულ ტექსტს
      // ყველა დეფიციტური პროდუქტით. ვაჩვენებთ და ვაბრუნებთ კალათაზე, სადაც
      // მომხმარებელი რაოდენობას შეასწორებს (შეკვეთა საერთოდ არ იქმნება).
      if (code === "OUT_OF_STOCK") {
        const problem = error instanceof ApiError && error.details && typeof error.details === "object"
          ? error.details as { details?: { shortfalls?: StockShortfall[] } }
          : null;
        const shortfalls = Array.isArray(problem?.details?.shortfalls)
          ? problem.details.shortfalls
          : [];
        writeStockShortfalls({ detail: message, shortfalls });
        showToast(
          shortfalls.length > 0
            ? message
            : en
              ? "Some products are no longer available in the requested quantity. Please review your cart."
              : "ზოგი პროდუქტი მოთხოვნილი რაოდენობით აღარ არის მარაგში. გთხოვთ, გადაამოწმოთ კალათა.",
          "error",
        );
        router.push("/basket");
        return;
      }

      // 409 PRODUCT_NOT_AVAILABLE — კალათაში არის პროდუქტი, რომელიც საიტზე აღარ ჩანს
      // (გამორთული/დაარქივებული/ფასის გარეშე). შეკვეთა არ იქმნება; კალათაში ვნიშნავთ
      // `details.productIds`-ის ხაზებს და ვთავაზობთ წაშლას.
      if (code === "PRODUCT_NOT_AVAILABLE") {
        const productIds = parseUnavailableProductIds(error instanceof ApiError ? error.details : null);
        const detail = message.trim() || (en
          ? "Some products in your cart can no longer be purchased. Please remove them from the cart."
          : "კალათაში არის პროდუქტი, რომელიც ამჟამად ვერ შეიძინება. გთხოვთ, წაშალოთ კალათიდან.");
        writeStockShortfalls({ detail, shortfalls: [], unavailableProductIds: productIds });
        showToast(detail, "error");
        router.push("/basket");
        return;
      }

      setSubmitError(code ==="SPLIT_PAYMENT_BANK_NOT_SUPPORTED"
        ? (en ? "This bank does not support split payment. Please select another method." : "ამ ბანკს განაწილებით გადახდა არ აქვს. აირჩიეთ გადახდის სხვა მეთოდი.") : message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.container} ref={wizardRef}>
        <div className={styles.paginationWrapper}>
          <StepPagination currentStep={step} totalSteps={5} />
        </div>

        {step === 1 && (
          <Step1Contact
            initialData={contactData}
            onNext={(data) => {
              setContactData(data);
              setCustomerEmail(data.email ?? "");
              goToStep(2);
            }}
          />
        )}

        {step === 2 && (
          <Step2Delivery
            onOptionChange={handleOrderTypeChange}
            onPickupBranchChange={setPickupBranchCode}
            onShippingMethodChange={(methodId) => {
              setShippingMethodId(methodId);
              setDeliverySelection({
                deliveryType: orderType === "store" ? "pickup" : "courier",
                ...(methodId != null ? { shippingMethodId: methodId } : {}),
              });
            }}
            onNext={handleStep2Next}
            onPrev={() => goToStep(1)}
          />
        )}

        {step === 3 && (
          <Step3Method
            customerName={
              contactData?.type === "company"
                ? contactData.companyName
                : [contactData?.firstName, contactData?.lastName].filter(Boolean).join(" ")
            }
            customerPhone={contactData?.phone}
            shippingMethodId={shippingMethodId}
            onDeliveryAmountChange={handleDeliveryAmountChange}
            onNext={(data: DeliverySelection) => {
              setDeliveryData(data);
              setDeliverySelection({
                deliveryType: "courier",
                ...(shippingMethodId != null ? { shippingMethodId } : {}),
                city: data.address?.city,
                region: data.address?.region,
                expressDelivery: data.expressDelivery ?? false,
              });
              goToStep(4);
            }}
            onPrev={() => goToStep(2)}
          />
        )}

        {step === 4 && (
          <Step4Payment
            initialSelection={paymentHint}
            onNext={handlePlaceOrder}
            onPrev={() => goToStep(orderType === "store" ? 2 : 3)}
            submitting={submitting || quoteLoading}
            error={submitError}
            transferUnavailable={transferUnavailable}
            contactEmail={contactData?.email}
            orderTotal={quote?.total ?? cart.totalPrice}
          />
        )}

        {step === 5 && (
          <Step5Complete
            contactData={contactData}
            orderType={orderType}
            result={checkoutResult}
            items={orderItems}
          />
        )}
    </div>
  );
}
