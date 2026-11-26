"use client";

import { useState } from "react";
import type { BankTransferDetails } from "@/lib/api/checkout";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import styles from "./BankTransferInstructions.module.scss";

export default function BankTransferInstructions({ details, orderNumber, amount, currency }: {
  details?: BankTransferDetails | null;
  orderNumber: string;
  amount: number;
  currency: string;
}) {
  const en = useStorefrontLocale() === "en";
  const [notice, setNotice] = useState("");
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
    <span role="status" aria-live="polite">{notice}</span>
  </section>;
}
