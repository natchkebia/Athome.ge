"use client";

import { useState } from "react";
import type { BankTransferDetails } from "@/lib/api/checkout";
import { BankTransferInvoiceError, downloadBankTransferInvoice } from "@/lib/api/orders";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import styles from "./BankTransferInstructions.module.scss";
import BankTransferReceipt from "./BankTransferReceipt";
import type { OrderPaymentStatus } from "@/lib/api/orders";

export default function BankTransferInstructions({ details, orderNumber, amount, currency, email, status, onStatusChange }: {
  details?: BankTransferDetails | null;
  orderNumber: string;
  amount: number;
  currency: string;
  /** Guest checkout email; signed-in shoppers are identified by their token. */
  email?: string | null;
  /** #4: payment-status already loaded by the host page (receipt deadline/state). */
  status?: OrderPaymentStatus | null;
  onStatusChange?: (status: OrderPaymentStatus) => void;
}) {
  const en = useStorefrontLocale() === "en";
  const [notice, setNotice] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [invoiceError, setInvoiceError] = useState("");

  async function downloadInvoice() {
    setDownloading(true);
    setInvoiceError("");
    try {
      const guestEmail = email || sessionStorage.getItem("pendingOrderEmail");
      await downloadBankTransferInvoice(orderNumber, guestEmail);
    } catch (error) {
      const reason = error instanceof BankTransferInvoiceError ? error.reason : "failed";
      setInvoiceError(
        reason === "unavailable"
          ? (en ? "The invoice cannot be generated right now. Please use the invoice we emailed you." : "ინვოისი ახლა ვერ იქმნება. გამოიყენეთ მეილზე მიღებული ინვოისი.")
          : reason === "emailRequired"
            ? (en ? "Your order email is required to download the invoice. Please use the invoice we emailed you." : "ინვოისის ჩამოსატვირთად შეკვეთის ელფოსტაა საჭირო. გამოიყენეთ მეილზე მიღებული ინვოისი.")
            : reason === "notFound"
              ? (en ? "The order was not found." : "შეკვეთა ვერ მოიძებნა.")
              : reason === "notBankTransfer"
                ? (en ? "This order is not paid by bank transfer." : "ეს შეკვეთა გადარიცხვით არ არის.")
                : (en ? "Could not download the invoice. Please try again." : "ინვოისის ჩამოტვირთვა ვერ მოხერხდა. სცადეთ თავიდან."),
      );
    } finally {
      setDownloading(false);
    }
  }
  const reference = details?.paymentReference || orderNumber;
  const total = details?.amount ?? amount;
  const code = details?.currency || currency;
  const formatted = `${total.toFixed(2)} ${code === "GEL" ? "₾" : code}`;
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(en ? "Copied" : "დაკოპირებულია");
    } catch {
      setNotice(en ? "Could not copy. Select and copy the value manually." : "კოპირება ვერ მოხერხდა. მონიშნეთ და დააკოპირეთ ხელით.");
    }
  }
  return <section className={styles.panel} aria-label={en ? "Bank transfer details" : "გადარიცხვის დეტალები"}>
    <h3>{en ? "Awaiting bank transfer" : "ელოდება გადარიცხვას"}</h3>
    {details && <p>{en
      ? `Order received. Transfer ${formatted} to one of the accounts below and include ${reference} as the payment reference. Your invoice has been emailed. We will confirm the order after receiving payment.`
      : `შეკვეთა მიღებულია. გადარიცხეთ ${formatted} ქვემოთ მოცემულ რომელიმე ანგარიშზე. დანიშნულებაში მიუთითეთ ${reference}. ინვოისი გამოგზავნილია თქვენს ელფოსტაზე. შეკვეთას თანხის ჩარიცხვის შემდეგ დავადასტურებთ.`}</p>}
    <div className={styles.row}><span>{en ? "Amount" : "თანხა"}: <strong>{formatted}</strong></span><button type="button" onClick={() => copy(`${total.toFixed(2)} ${code}`)}>{en ? "Copy amount" : "თანხის კოპირება"}</button></div>
    <div className={styles.row}><span>{en ? "Reference" : "დანიშნულება"}: <strong>{reference}</strong></span><button type="button" onClick={() => copy(reference)}>{en ? "Copy reference" : "დანიშნულების კოპირება"}</button></div>
    {details?.accounts?.map(account => <div className={styles.account} key={`${account.bank}-${account.iban}`}>
      <strong>{account.bank}</strong><span>{en ? "Beneficiary" : "მიმღები"}: {account.accountName}</span>
      <div className={styles.row}><code>{account.iban}</code><button type="button" onClick={() => copy(account.iban)}>{en ? "Copy IBAN" : "IBAN-ის კოპირება"}</button></div>
    </div>)}
    {details?.instructions && <p>{details.instructions}</p>}
    <div className={styles.invoiceRow}>
      <button type="button" className={styles.invoiceButton} disabled={downloading} onClick={() => void downloadInvoice()}>
        {downloading ? (en ? "Loading…" : "იტვირთება…") : (en ? "Download invoice" : "ინვოისის ჩამოტვირთვა")}
      </button>
      {invoiceError && <span className={styles.invoiceError} role="alert">{invoiceError}</span>}
    </div>
    <BankTransferReceipt orderNumber={orderNumber} email={email} status={status} onStatusChange={onStatusChange} />
    <span role="status" aria-live="polite">{notice}</span>
  </section>;
}
