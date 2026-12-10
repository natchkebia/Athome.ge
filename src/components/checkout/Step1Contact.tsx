"use client";

import React, { useState, useEffect, ChangeEvent } from "react";
import styles from "./Step1Contact.module.scss";
import { useRouter } from "next/navigation";
import { getCheckoutProfile } from "@/lib/api/checkoutProfile";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import CitizenshipChoice from "@/components/shared/CitizenshipChoice";
import {
  countryRequiredText,
  normalizeCitizenship,
  parseCitizenship,
  personalIdInputProps,
  personalIdLabel,
  personalIdPlaceholder,
  normalizePersonalId,
  sanitizePersonalId,
  validatePersonalId,
  type Citizenship,
} from "@/lib/personalId";

function checkoutPhone(value?: string | null) {
  const digits = value?.replace(/\D/g, "") ?? "";
  return digits.length === 12 && digits.startsWith("995") ? digits.slice(3) : digits;
}

interface Step1Props {
  onNext?: (data: FormValues) => void;
  initialData?: FormValues | null;
}

export interface FormValues {
  type: "individual" | "company";
  firstName: string;
  lastName: string;
  phone: string;
  altPhone: string;
  personalId: string;
  /** #1: individuals only; decides how personalId is validated. Missing on old saved drafts → georgian. */
  citizenship?: Citizenship;
  /** ISO alpha-2 of a foreign citizen. */
  citizenshipCountry?: string;
  companyName: string;
  companyId: string;
  email: string;
}

interface FormErrors {
  firstName?: string;
  lastName?: string;
  phone?: string;
  altPhone?: string;
  personalId?: string;
  companyName?: string;
  companyId?: string;
  email?: string;
}

export default function Step1Contact({ onNext, initialData }: Step1Props) {
  const en = useStorefrontLocale() === "en";
  const router = useRouter();

  const [form, setForm] = useState<FormValues>(() => initialData ?? ({
    type: "individual",
    firstName: "",
    lastName: "",
    phone: "",
    altPhone: "",
    personalId: "",
    citizenship: "georgian",
    citizenshipCountry: "",
    companyName: "",
    companyId: "",
    email: "",
  }));

  const [missingFields, setMissingFields] = useState<string[]>([]);
  const touched = React.useRef(new Set<string>());
  const [errors, setErrors] = useState<FormErrors>({});

  // დარეგისტრირებულ მომხმარებელს ცნობილი მონაცემები ავტომატურად ეწერება —
  // თავიდან აღარ აკრეფინებს. სტუმარს ფორმა ცარიელი რჩება.
  useEffect(() => {
    let active = true;

    getCheckoutProfile()
      .then((user) => {
        if (!active || !user) return;

        // ბექი ხშირად სრულ სახელს firstName-ში ინახავs (lastName ცარიელია) —
        // გავყოფთ: პირველი სიტყვა = სახელი, დანარჩენი = გვარი.
        let first = (user.firstName || "").trim();
        let last = (user.lastName || "").trim();
        if (!last && first.includes(" ")) {
          const parts = first.split(/\s+/);
          first = parts[0];
          last = parts.slice(1).join(" ");
        }

        setMissingFields(user.missingCheckoutFields ?? []);
        setForm((prev) => ({
          ...prev,
          type: (initialData || touched.current.has("type")) ? prev.type : (user.accountType?.toLowerCase() === "legal" || user.accountType?.toLowerCase() === "company" ? "company" : prev.type),
          firstName: touched.current.has("firstName") ? prev.firstName : prev.firstName || first,
          lastName: touched.current.has("lastName") ? prev.lastName : prev.lastName || last,
          email: touched.current.has("email") ? prev.email : prev.email || user.email || "",
          phone: touched.current.has("phone") ? prev.phone : prev.phone || checkoutPhone(user.phone) || "",
          altPhone: touched.current.has("altPhone") ? prev.altPhone : prev.altPhone || checkoutPhone(user.additionalPhone) || "",
          personalId: touched.current.has("personalId") ? prev.personalId : prev.personalId || user.personalNumber || "",
          ...((touched.current.has("citizenship") || touched.current.has("personalId") || prev.personalId)
            ? {}
            : (() => {
                const parsed = parseCitizenship(user.citizenship);
                return { citizenship: parsed.citizenship, citizenshipCountry: parsed.country };
              })()),
          companyName: touched.current.has("companyName") ? prev.companyName : prev.companyName || user.companyName || "",
          companyId: touched.current.has("companyId") ? prev.companyId : prev.companyId || user.identificationCode || "",
        }));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    touched.current.add(e.target.name);
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors({ ...errors, [e.target.name]: "" });
  };

  const handleNext = () => {
    const validationErrors: FormErrors = {};

    const phoneRegex = /^\d{9}$/;
    if (!phoneRegex.test(form.phone))
      validationErrors.phone = en ? "Phone number must contain 9 digits" : "ტელეფონი უნდა იყოს 9 ციფრი";

    // დამატებითი ტელეფონი არასავალდებულოა — ვამოწმებთ მხოლოდ თუ შევსებულია.
    if (form.altPhone.trim() && !phoneRegex.test(form.altPhone)) {
      validationErrors.altPhone = en ? "Additional phone number must contain 9 digits" : "დამატებითი ტელეფონი უნდა იყოს 9 ციფრი";
    }

    if (!form.email.includes("@"))
      validationErrors.email = en ? "Enter a valid email address" : "ელ. ფოსტა უნდა შეიცავდეს '@'";

    if (form.type === "individual") {
      if (!form.firstName.trim())
        validationErrors.firstName = en ? "Enter your first name" : "შეავსეთ სახელი";

      if (!form.lastName.trim())
        validationErrors.lastName = en ? "Enter your last name" : "შეავსეთ გვარი";

      const personalIdError = normalizeCitizenship(form.citizenship) === "foreign" && !form.citizenshipCountry
        ? countryRequiredText(en)
        : validatePersonalId(form.personalId, normalizeCitizenship(form.citizenship), en);
      if (personalIdError) validationErrors.personalId = personalIdError;
    }

    if (form.type === "company") {
      if (!form.companyName.trim())
        validationErrors.companyName = en ? "Enter the company name" : "შეავსეთ კომპანიის სახელი";

      const companyIdRegex = /^\d{9}$/;
      if (!companyIdRegex.test(form.companyId))
        validationErrors.companyId = en ? "Company ID must contain 9 digits" : "საიდენტიფიკაციო კოდი უნდა იყოს 9 ციფრი";
    }

    setErrors(validationErrors);

    if (Object.keys(validationErrors).length === 0) {
      onNext?.(form.type === "company"
        ? form
        : { ...form, personalId: normalizePersonalId(form.personalId, normalizeCitizenship(form.citizenship)) });
    }
  };

  const inputClass = (field: keyof FormErrors) =>
    errors[field] ? `${styles.input} ${styles.errorInput}` : styles.input;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <img
          src="/icons/passwordArrow.svg"
          alt="Arrow"
          className={styles.backArrow}
          onClick={() => router.push("/basket")}
        />
        <h2 className={styles.title}>{en ? "Contact details" : "საკონტაქტო დეტალები"}</h2>
      </div>

      {missingFields.length > 0 && <p role="status">{en ? "Complete your profile. Required contact fields must be filled before continuing." : "შეავსეთ პროფილი — გაგრძელებამდე შეავსეთ სავალდებულო საკონტაქტო ველები."}</p>}
      <div className={styles.row}>
        <div className={`${styles.inputGroup} ${styles.fullWidth}`}>
          <select
            name="type"
            value={form.type}
            className={styles.select}
            onChange={handleChange}
          >
            <option value="individual">{en ? "Individual" : "ფიზიკური პირი"}</option>
            <option value="company">{en ? "Company" : "იურიდიული პირი"}</option>
          </select>
        </div>
      </div>

      {form.type === "individual" && (
        <>
          <div className={styles.row}>
            <div style={{ flex: 1 }}>
              <input
                name="firstName"
                value={form.firstName}
                onChange={handleChange}
                placeholder={en ? "First name" : "სახელი"}
                className={inputClass("firstName")}
              />
              {errors.firstName && <div className={styles.error}>{errors.firstName}</div>}
            </div>

            <div style={{ flex: 1 }}>
              <input
                name="lastName"
                value={form.lastName}
                onChange={handleChange}
                placeholder={en ? "Last name" : "გვარი"}
                className={inputClass("lastName")}
              />
              {errors.lastName && <div className={styles.error}>{errors.lastName}</div>}
            </div>
          </div>
        </>
      )}

      {form.type === "company" && (
        <>
          <div className={styles.row}>
            <div className={`${styles.company} ${styles.fullWidth}`}>
              <input
                name="companyName"
                value={form.companyName}
                onChange={handleChange}
                placeholder={en ? "Company name" : "კომპანიის სახელი"}
                className={inputClass("companyName")}
              />
              {errors.companyName && <div className={styles.error}>{errors.companyName}</div>}
            </div>
          </div>
        </>
      )}

      <div className={styles.row}>
        <div style={{ flex: 1 }}>
          <input
            name="phone"
            required aria-required="true"
            value={form.phone}
            onChange={handleChange}
            placeholder={en ? "Phone number" : "ტელეფონის ნომერი"}
            className={inputClass("phone")}
          />
          {errors.phone && <div className={styles.error}>{errors.phone}</div>}
        </div>

        <div style={{ flex: 1 }}>
          <input
            name="altPhone"
            value={form.altPhone}
            onChange={handleChange}
            placeholder={en ? "Additional phone number" : "დამატებითი საკონტაქტო ნომერი"}
            className={inputClass("altPhone")}
          />
          {errors.altPhone && <div className={styles.error}>{errors.altPhone}</div>}
        </div>
      </div>

      <div className={styles.row}>
        <div style={{ flex: 1 }}>
          {form.type === "individual" && (
            <>
              <CitizenshipChoice
                name="checkout-citizenship"
                value={normalizeCitizenship(form.citizenship)}
                country={form.citizenshipCountry ?? ""}
                countryClassName={inputClass("personalId")}
                onCountryChange={(country) => {
                  touched.current.add("citizenship");
                  setForm((current) => ({ ...current, citizenshipCountry: country }));
                  setErrors((current) => ({ ...current, personalId: "" }));
                }}
                en={en}
                onChange={(next) => {
                  touched.current.add("citizenship");
                  setForm((current) => ({ ...current, citizenship: next, personalId: sanitizePersonalId(current.personalId, next) }));
                  setErrors((current) => ({ ...current, personalId: "" }));
                }}
              />
              <input
                name="personalId"
                required aria-required="true"
                {...personalIdInputProps(normalizeCitizenship(form.citizenship))}
                value={form.personalId}
                onChange={(event) => {
                  touched.current.add("personalId");
                  const value = sanitizePersonalId(event.target.value, normalizeCitizenship(form.citizenship));
                  setForm((current) => ({ ...current, personalId: value }));
                  setErrors((current) => ({ ...current, personalId: "" }));
                }}
                aria-label={personalIdLabel(normalizeCitizenship(form.citizenship), en)}
                placeholder={personalIdPlaceholder(normalizeCitizenship(form.citizenship), en)}
                className={inputClass("personalId")}
              />
              {errors.personalId && <div className={styles.error}>{errors.personalId}</div>}
            </>
          )}

          {form.type === "company" && (
            <>
              <input
                name="companyId"
                required aria-required="true"
                value={form.companyId}
                onChange={handleChange}
                placeholder={en ? "Company ID" : "საიდენტიფიკაციო კოდი"}
                className={inputClass("companyId")}
              />
              {errors.companyId && <div className={styles.error}>{errors.companyId}</div>}
            </>
          )}
        </div>

        <div style={{ flex: 1 }}>
          <input
            name="email"
            value={form.email}
            onChange={handleChange}
            placeholder={en ? "Email" : "ელ. ფოსტა"}
            className={inputClass("email")}
          />
          {errors.email && <div className={styles.error}>{errors.email}</div>}
        </div>
      </div>

      <div className={styles.footer}>
        <button className={styles.submit} onClick={handleNext}>
          {en ? "Continue" : "გაგრძელება"}
        </button>
      </div>
    </div>
  );
}
