"use client";

import { useMemo } from "react";
import styles from "./CitizenshipChoice.module.scss";
import { countryOptions, type Citizenship } from "@/lib/personalId";

type Props = {
  name: string;
  value: Citizenship;
  onChange: (value: Citizenship) => void;
  /** ISO alpha-2 of a foreign citizen; ignored for Georgian citizens. */
  country: string;
  onCountryChange: (country: string) => void;
  en: boolean;
  className?: string;
  countryClassName?: string;
};

/** #1: radio choice shown before the personal-number field of an individual (+ country for foreigners). */
export default function CitizenshipChoice({ name, value, onChange, country, onCountryChange, en, className, countryClassName }: Props) {
  const countries = useMemo(() => (value === "foreign" ? countryOptions(en ? "en" : "ka") : []), [en, value]);
  return (
    <>
      <div className={`${styles.choice} ${className ?? ""}`} role="radiogroup" aria-label={en ? "Citizenship" : "მოქალაქეობა"}>
        <label className={styles.option}>
          <input type="radio" name={name} value="georgian" checked={value === "georgian"} onChange={() => onChange("georgian")} />
          <span>{en ? "Citizen of Georgia" : "საქართველოს მოქალაქე"}</span>
        </label>
        <label className={styles.option}>
          <input type="radio" name={name} value="foreign" checked={value === "foreign"} onChange={() => onChange("foreign")} />
          <span>{en ? "Foreign citizen" : "უცხო ქვეყნის მოქალაქე"}</span>
        </label>
      </div>
      {value === "foreign" && (
        <select
          className={countryClassName}
          name={`${name}-country`}
          value={country}
          required
          aria-label={en ? "Country of citizenship" : "მოქალაქეობის ქვეყანა"}
          onChange={(event) => onCountryChange(event.target.value)}
        >
          <option value="">{en ? "Country of citizenship" : "მოქალაქეობის ქვეყანა"}</option>
          {countries.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
        </select>
      )}
    </>
  );
}
