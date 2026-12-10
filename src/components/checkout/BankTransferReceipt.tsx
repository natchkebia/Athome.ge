"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BANK_TRANSFER_RECEIPT_ACCEPT,
  BANK_TRANSFER_RECEIPT_MAX_BYTES,
  BANK_TRANSFER_RECEIPT_TYPES,
  getOrderPaymentStatus,
  uploadBankTransferReceipt,
  type OrderPaymentStatus,
} from "@/lib/api/orders";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import styles from "./BankTransferInstructions.module.scss";

type Props = {
  orderNumber: string;
  /** Guest checkout email; signed-in shoppers are identified by their token. */
  email?: string | null;
  /** Status the host page already loaded; otherwise it is fetched here. */
  status?: OrderPaymentStatus | null;
  onStatusChange?: (status: OrderPaymentStatus) => void;
};

/** The backend has the receipt feature when either field is present in payment-status (even as null). */
function supportsReceipt(status: OrderPaymentStatus | null | undefined) {
  return Boolean(status && ("bankTransferReceipt" in status || "bankTransferReceiptDeadline" in status));
}

function minutesLeft(deadline: string | null | undefined, now: number) {
  if (!deadline) return null;
  const at = Date.parse(deadline);
  if (!Number.isFinite(at)) return null;
  return Math.max(0, Math.ceil((at - now) / 60_000));
}

/**
 * #4: bank-transfer receipt — upload, re-upload and status. The receipt image is never shown back
 * (financial document); only its review status is.
 */
export default function BankTransferReceipt({ orderNumber, email, status: initialStatus, onStatusChange }: Props) {
  const en = useStorefrontLocale() === "en";
  const [status, setStatus] = useState<OrderPaymentStatus | null>(initialStatus ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [replacing, setReplacing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement>(null);
  const expiredRefreshDone = useRef(false);

  const guestEmail = useCallback(
    () => email || (typeof window !== "undefined" ? sessionStorage.getItem("pendingOrderEmail") : null) || undefined,
    [email],
  );

  const refresh = useCallback(async () => {
    try {
      const next = await getOrderPaymentStatus(orderNumber, guestEmail());
      setStatus(next);
      onStatusChange?.(next);
    } catch { /* keep the last known status */ }
  }, [guestEmail, onStatusChange, orderNumber]);

  useEffect(() => { if (initialStatus) setStatus(initialStatus); }, [initialStatus]);
  useEffect(() => { if (!initialStatus) void refresh(); }, [initialStatus, refresh]);

  const deadline = status?.bankTransferReceiptDeadline;
  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [deadline]);

  const remaining = minutesLeft(deadline, now);
  const receipt = status?.bankTransferReceipt ?? null;

  // When the deadline passes, read the status once more: the backend cancels the order.
  useEffect(() => {
    if (remaining !== 0 || receipt || expiredRefreshDone.current) return;
    expiredRefreshDone.current = true;
    void refresh();
  }, [receipt, refresh, remaining]);

  if (!supportsReceipt(status)) return null;

  if (status?.state === "cancelled") {
    return <div className={styles.receipt}>
      <p className={styles.receiptError} role="status">{en ? "The deadline has passed — the order was cancelled." : "ვადა ამოიწურა, შეკვეთა გაუქმდა."}</p>
    </div>;
  }
  if (status?.state === "paid" || receipt?.status === "verified") {
    return <div className={styles.receipt}>
      <p className={styles.receiptOk} role="status">{en ? "Payment confirmed." : "გადახდა დადასტურდა."}</p>
    </div>;
  }
  if (status?.state !== "awaitingBankTransfer") return null;

  function pick(next: File | null) {
    setError("");
    setSuccess("");
    if (!next) { setFile(null); return; }
    const typeOk = BANK_TRANSFER_RECEIPT_TYPES.includes(next.type)
      || /\.(jpe?g|png|webp|pdf)$/i.test(next.name);
    if (!typeOk) {
      setFile(null);
      setError(en ? "Allowed formats: JPG, PNG, WEBP or PDF." : "დასაშვები ფორმატები: JPG, PNG, WEBP ან PDF.");
      return;
    }
    if (next.size > BANK_TRANSFER_RECEIPT_MAX_BYTES) {
      setFile(null);
      setError(en ? "The file must not exceed 10 MB." : "ფაილის ზომა არ უნდა აღემატებოდეს 10 MB-ს.");
      return;
    }
    setFile(next);
  }

  async function upload() {
    if (!file) return;
    setUploading(true);
    setError("");
    setSuccess("");
    try {
      await uploadBankTransferReceipt(orderNumber, file, guestEmail());
      setFile(null);
      setReplacing(false);
      if (inputRef.current) inputRef.current.value = "";
      setSuccess(en ? "Receipt received." : "ქვითარი მიღებულია.");
      await refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error && uploadError.message
        ? uploadError.message
        : (en ? "The receipt could not be uploaded. Please try again." : "ქვითარი ვერ აიტვირთა. სცადეთ თავიდან."));
    } finally {
      setUploading(false);
    }
  }

  const showForm = !receipt || receipt.status === "rejected" || replacing;

  return <div className={styles.receipt}>
    <h4>{en ? "Upload the receipt" : "ქვითრის ატვირთვა"}</h4>
    <p>{en
      ? <>After the transfer, upload the bank receipt <strong>within 1 hour</strong> — otherwise the order is cancelled automatically. The order is confirmed once the receipt has been checked.</>
      : <>გადარიცხვის შემდეგ ატვირთეთ ბანკის ქვითარი <strong>1 საათის განმავლობაში</strong> — წინააღმდეგ შემთხვევაში შეკვეთა ავტომატურად გაუქმდება. შეკვეთა დადასტურდება ქვითრის შემოწმების შემდეგ.</>}</p>

    {remaining != null && !receipt && <p className={styles.receiptDeadline} role="timer">
      {remaining > 0
        ? (en ? `${remaining} minute${remaining === 1 ? "" : "s"} left` : `დარჩა ${remaining} წუთი`)
        : (en ? "The deadline has passed — the order was cancelled." : "ვადა ამოიწურა, შეკვეთა გაუქმდა.")}
    </p>}

    {receipt?.status === "uploaded" && <p className={styles.receiptOk} role="status">
      {en ? "Receipt received and being checked." : "ქვითარი მიღებულია, მოწმდება."}
    </p>}
    {receipt?.status === "rejected" && <p className={styles.receiptError} role="status">
      {en ? "Receipt rejected" : "ქვითარი უარყოფილია"}{receipt.rejectReason ? `: ${receipt.rejectReason}` : ""}
    </p>}

    {showForm ? <div className={styles.receiptForm}>
      <input
        ref={inputRef}
        type="file"
        accept={BANK_TRANSFER_RECEIPT_ACCEPT}
        aria-label={en ? "Receipt file" : "ქვითრის ფაილი"}
        disabled={uploading || remaining === 0}
        onChange={(event) => pick(event.target.files?.[0] ?? null)}
      />
      <button
        type="button"
        className={styles.invoiceButton}
        disabled={!file || uploading || remaining === 0}
        onClick={() => void upload()}
      >
        {uploading ? (en ? "Uploading…" : "იტვირთება…") : receipt ? (en ? "Replace receipt" : "ქვითრის შეცვლა") : (en ? "Upload receipt" : "ქვითრის ატვირთვა")}
      </button>
      <small>{en ? "JPG, PNG, WEBP or PDF, up to 10 MB." : "JPG, PNG, WEBP ან PDF, მაქსიმუმ 10 MB."}</small>
    </div> : (
      <button type="button" onClick={() => { setReplacing(true); setSuccess(""); }}>
        {en ? "Replace receipt" : "ქვითრის შეცვლა"}
      </button>
    )}

    {error && <p className={styles.receiptError} role="alert">{error}</p>}
    {success && !error && <span role="status" aria-live="polite" className={styles.receiptOk}>{success}</span>}
  </div>;
}
