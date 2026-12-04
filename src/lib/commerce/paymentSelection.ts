export type PaymentHint = { method: "card" | "installment" | "splitPayment"; bank: "tbc" | "bog" | "credo" };
export const PRODUCT_PAYMENT_OPTIONS: (PaymentHint & { labelKa: string; labelEn: string; icon: string; extraIcons?: string[] })[] = [
  { method: "card", bank: "tbc", labelKa: "ნებისმიერი ბარათით გადახდა", labelEn: "Pay with any card", icon: "/icons/flitt-payment.png", extraIcons: ["/icons/visa-mark.svg", "/icons/mastercard-mark.svg"] },
  { method: "card", bank: "bog", labelKa: "საქართველოს ბანკის ბარათი", labelEn: "Bank of Georgia card", icon: "/icons/Bank_of_Georgia.svg" },
  { method: "installment", bank: "bog", labelKa: "საქართველოს ბანკის განვადება", labelEn: "Bank of Georgia installment", icon: "/icons/Bank_of_Georgia.svg" },
  { method: "installment", bank: "tbc", labelKa: "თიბისი განვადება", labelEn: "TBC installment", icon: "/icons/Tbc.svg" },
  { method: "installment", bank: "credo", labelKa: "კრედო განვადება", labelEn: "Credo installment", icon: "/icons/kredo.svg" },
  { method: "splitPayment", bank: "tbc", labelKa: "თიბისი ნაწილ-ნაწილ", labelEn: "TBC split payment", icon: "/icons/flitt-payment.png" },
  { method: "splitPayment", bank: "bog", labelKa: "საქართველოს ბანკის ნაწილ-ნაწილ", labelEn: "Bank of Georgia split payment", icon: "/icons/bog-split-payment.png" },
];
export function parsePaymentHint(params: URLSearchParams): PaymentHint | null {
  const method = params.get("method"), bank = params.get("bank");
  const option = PRODUCT_PAYMENT_OPTIONS.find(option => option.method === method && option.bank === bank);
  return option ? { method: option.method, bank: option.bank } : null;
}
// Wallet logos require explicit confirmation that the live merchant supports them.
export const FLITT_WALLETS_ENABLED = process.env.NEXT_PUBLIC_FLITT_WALLETS_ENABLED === "true";
