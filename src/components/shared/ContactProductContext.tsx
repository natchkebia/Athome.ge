"use client";

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ContactProduct = {
  name: string;
  sku: string;
  url: string;
  /** #25: product's category WhatsApp number (API `whatsAppNumber`). */
  whatsAppNumber?: string | null;
};

/** #25: category / subcategory / mini-category page context for the WhatsApp button. */
export type ContactCategory = {
  name: string;
  whatsAppNumber?: string | null;
};

type ContactProductContextValue = {
  product: ContactProduct | null;
  setProduct: (product: ContactProduct | null) => void;
  category: ContactCategory | null;
  setCategory: (category: ContactCategory | null) => void;
};

const ContactProductContext = createContext<ContactProductContextValue | null>(
  null,
);

export function ContactProductProvider({ children }: { children: ReactNode }) {
  const [product, setProduct] = useState<ContactProduct | null>(null);
  const [category, setCategory] = useState<ContactCategory | null>(null);
  const value = useMemo(
    () => ({ product, setProduct, category, setCategory }),
    [category, product],
  );

  return (
    <ContactProductContext.Provider value={value}>
      {children}
    </ContactProductContext.Provider>
  );
}

export function useContactProduct() {
  const context = useContext(ContactProductContext);

  if (!context) {
    throw new Error("useContactProduct must be used inside ContactProductProvider");
  }

  return context;
}
