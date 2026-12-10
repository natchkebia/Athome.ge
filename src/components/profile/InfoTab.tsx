"use client";
import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  changePassword,
  type AuthUser,
} from "@/lib/api/auth";
import {
  storeProfileGender,
  type ProfileGender,
} from "@/lib/auth/profilePreferences";
import { updateCheckoutProfile } from "@/lib/api/checkoutProfile";
import AtHomeLoader from "@/components/shared/AtHomeLoader";
import CitizenshipChoice from "@/components/shared/CitizenshipChoice";
import { useStorefrontLocale } from "@/lib/i18n/useStorefrontLocale";
import {
  citizenshipCode,
  countryRequiredText,
  normalizeCitizenship,
  parseCitizenship,
  personalIdApiErrorText,
  personalIdInputProps,
  personalIdLabel,
  personalIdPlaceholder,
  normalizePersonalId,
  sanitizePersonalId,
  validatePersonalId,
} from "@/lib/personalId";
import styles from "./InfoTab.module.scss";

const PROFILE_FIELD_LABELS = { firstName: "სახელი", lastName: "გვარი", email: "ელ.ფოსტა", phone: "ტელეფონი", additionalPhone: "დამატებითი ნომერი", personalNumber: "პირადი ნომერი", citizenship: "მოქალაქეობა", citizenshipCountry: "მოქალაქეობის ქვეყანა", accountType: "ანგარიშის ტიპი", companyName: "კომპანიის სახელი", identificationCode: "საიდენტიფიკაციო კოდი", representativeName: "წარმომადგენელი" };

type InfoTabProps = {
  user: AuthUser;
  gender: ProfileGender;
  avatar?: string | null;
  onGenderChange: (gender: ProfileGender) => void;
  onUserChange: (user: AuthUser) => void;
};

export default function InfoTab({
  user,
  gender,
  avatar,
  onGenderChange,
  onUserChange,
}: InfoTabProps) {
  const en = useStorefrontLocale() === "en";
  const [showPasswords, setShowPasswords] = useState({
    old: false,
    new: false,
    repeat: false,
  });
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone ?? "",
    additionalPhone: user.additionalPhone ?? "",
    personalNumber: user.personalNumber ?? "",
    citizenship: normalizeCitizenship(user.citizenship),
    citizenshipCountry: parseCitizenship(user.citizenship).country,
    accountType: user.accountType ?? "physical",
    companyName: user.companyName ?? "",
    identificationCode: user.identificationCode ?? "",
    representativeName: user.representativeName ?? "",
  });
  const [passwords, setPasswords] = useState({
    old: "",
    new: "",
    repeat: "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  useEffect(() => {
    setForm({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone ?? "",
      additionalPhone: user.additionalPhone ?? "",
      personalNumber: user.personalNumber ?? "",
      citizenship: normalizeCitizenship(user.citizenship),
      citizenshipCountry: parseCitizenship(user.citizenship).country,
      accountType: user.accountType ?? "physical",
      companyName: user.companyName ?? "",
      identificationCode: user.identificationCode ?? "",
      representativeName: user.representativeName ?? "",
    });
  }, [user]);

  const togglePassword = (field: "old" | "new" | "repeat") =>
    setShowPasswords((p) => ({ ...p, [field]: !p[field] }));

  const getErrorText = (error: unknown) =>
    personalIdApiErrorText(error, en) ?? (error instanceof Error ? error.message : "დაფიქსირდა შეცდომა");

  const handleChange =
    (field: keyof typeof form) => (event: ChangeEvent<HTMLInputElement>) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
    };

  const handlePasswordChange =
    (field: keyof typeof passwords) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      setPasswords((current) => ({
        ...current,
        [field]: event.target.value,
      }));
    };

  const hasPasswordInput = Boolean(
    passwords.old || passwords.new || passwords.repeat
  );

  const submitPasswordChange = async () => {
    if (!passwords.old || !passwords.new || !passwords.repeat) {
      throw new Error("პაროლის შესაცვლელად შეავსე სამივე ველი");
    }

    if (passwords.new !== passwords.repeat) {
      throw new Error("პაროლები ერთმანეთს არ ემთხვევა");
    }

    await changePassword({
      currentPassword: passwords.old,
      newPassword: passwords.new,
    });
    setPasswords({ old: "", new: "", repeat: "" });
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (hasPasswordInput) {
      setFeedback({
        type: "error",
        text: "პაროლის შესაცვლელად გამოიყენე ღილაკი „პაროლის შეცვლა“",
      });
      return;
    }

    setIsSaving(true);

    try {
      // Partial update: only changed fields are sent; "" clears a field on the backend.
      const changes: Record<string, string> = Object.fromEntries(Object.entries(form).filter(([key, value]) => key !== "email" && key !== "citizenship" && key !== "citizenshipCountry" && value !== (user[key as keyof AuthUser] ?? (key === "accountType" ? "physical" : ""))));
      // #1: citizenship decides how the backend validates the number, so they always travel together.
      if (form.accountType !== "legal" && form.citizenship === "foreign" && !form.citizenshipCountry) throw new Error(countryRequiredText(en));
      const nextCitizenship = citizenshipCode(form.citizenship, form.citizenshipCountry);
      const citizenshipChanged = nextCitizenship !== citizenshipCode(normalizeCitizenship(user.citizenship), parseCitizenship(user.citizenship).country);
      if (citizenshipChanged || "personalNumber" in changes) {
        changes.citizenship = nextCitizenship;
        changes.personalNumber = normalizePersonalId(form.personalNumber, form.citizenship);
      }
      if (!Object.keys(changes).length) return;
      if (changes.personalNumber) {
        const personalIdError = validatePersonalId(changes.personalNumber, form.citizenship, en);
        if (personalIdError) throw new Error(personalIdError);
      }
      const updatedUser = await updateCheckoutProfile(changes);
      storeProfileGender(gender);
      onUserChange(updatedUser);
      setFeedback({
        type: "success",
        text: "პროფილი წარმატებით განახლდა",
      });
    } catch (error) {
      setFeedback({ type: "error", text: getErrorText(error) });
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async () => {
    setFeedback(null);

    if (!passwords.old || !passwords.new) {
      setFeedback({ type: "error", text: "შეავსე პაროლის ველები" });
      return;
    }

    if (passwords.new !== passwords.repeat) {
      setFeedback({ type: "error", text: "პაროლები ერთმანეთს არ ემთხვევა" });
      return;
    }

    setIsChangingPassword(true);

    try {
      await submitPasswordChange();
      setFeedback({
        type: "success",
        text: "პაროლი წარმატებით შეიცვალა",
      });
    } catch (error) {
      setFeedback({ type: "error", text: getErrorText(error) });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const renderInput = (
    name: keyof typeof form,
    value: string,
    type = "text"
  ) => (
    <div className={styles.editableField}>
      <input
        type={type}
        aria-label={PROFILE_FIELD_LABELS[name]}
        placeholder={PROFILE_FIELD_LABELS[name]}
        value={value}
        onChange={handleChange(name)}
      />
    </div>
  );

  return (
    <form className={styles.infoTab} onSubmit={handleSaveProfile}>
      {(isSaving || isChangingPassword) && (
        <AtHomeLoader variant="overlay" label="იტვირთება" />
      )}

      <h4>პერსონალური ინფორმაცია</h4>
      {!!user.missingCheckoutFields?.length && <p role="status">შეავსეთ პროფილი — აკლია შეკვეთისთვის აუცილებელი მონაცემები.</p>}

      <div className={styles.profileWrapper}>
        <div>
          {avatar ? (
            <img className={styles.avatarPhoto} src={avatar} alt="profile" />
          ) : (
            <img
              src={
                gender === "female"
                  ? "/icons/profileWoman.svg"
                  : "/icons/profilePerson.svg"
              }
              alt="person"
            />
          )}
        </div>
        <span>პროფილის ფოტო</span>
      </div>

      <div className={styles.formGrid}>
        {renderInput("firstName", form.firstName)}
        {renderInput("lastName", form.lastName)}
        <div className={styles.editableField}><input type="email" aria-label="ელ.ფოსტა" value={form.email} readOnly /></div>
        {renderInput("phone", form.phone, "tel")}
        {renderInput("additionalPhone", form.additionalPhone, "tel")}
        <select aria-label="ანგარიშის ტიპი" value={form.accountType} onChange={e => setForm(current => ({ ...current, accountType: e.target.value }))}>
          <option value="physical">ფიზიკური პირი</option><option value="legal">იურიდიული პირი</option>
        </select>
        {form.accountType === "legal" ? <>
          {renderInput("companyName", form.companyName)}
          {renderInput("identificationCode", form.identificationCode)}
          {renderInput("representativeName", form.representativeName)}
        </> : <>
          <CitizenshipChoice
            name="profile-citizenship"
            value={form.citizenship}
            en={en}
            className={styles.citizenship}
            countryClassName={styles.citizenshipCountry}
            country={form.citizenshipCountry}
            onCountryChange={(country) => setForm((current) => ({ ...current, citizenshipCountry: country }))}
            onChange={(next) => setForm((current) => ({ ...current, citizenship: next, personalNumber: sanitizePersonalId(current.personalNumber, next) }))}
          />
          <div className={styles.editableField}>
            <input
              type="text"
              {...personalIdInputProps(form.citizenship)}
              aria-label={personalIdLabel(form.citizenship, en)}
              placeholder={personalIdPlaceholder(form.citizenship, en)}
              value={form.personalNumber}
              onChange={(event) => setForm((current) => ({ ...current, personalNumber: sanitizePersonalId(event.target.value, current.citizenship) }))}
            />
          </div>
        </>}
        <div className={styles.radioGroup}>
          <div>
            <input
              type="radio"
              name="gender"
              id="male"
              checked={gender === "male"}
              onChange={() => {
                storeProfileGender("male");
                onGenderChange("male");
              }}
            />
            <label htmlFor="male">მამრობითი</label>
          </div>
          <div>
            <input
              type="radio"
              name="gender"
              id="female"
              checked={gender === "female"}
              onChange={() => {
                storeProfileGender("female");
                onGenderChange("female");
              }}
            />
            <label htmlFor="female">მდედრობითი</label>
          </div>
        </div>
      </div>

      <div className={styles.passwordSection} id="change-password">
        <h4>პაროლის შეცვლა</h4>
        <p>მინიმუმ 12 სიმბოლო (მაქსიმუმ 128).</p>
        <div className={styles.passwordGrid}>
          {["old", "new", "repeat"].map((field, i) => (
            <div key={field} className={styles.passwordField}>
              <input
                type={
                  showPasswords[field as "old" | "new" | "repeat"]
                    ? "text"
                    : "password"
                }
                minLength={i === 0 ? undefined : 12}
                maxLength={i === 0 ? undefined : 128}
                placeholder={
                  i === 0
                    ? "ძველი პაროლი"
                    : i === 1
                    ? "ახალი პაროლი"
                    : "გაიმეორე პაროლი"
                }
                value={passwords[field as "old" | "new" | "repeat"]}
                onChange={handlePasswordChange(
                  field as "old" | "new" | "repeat"
                )}
              />
              <img
                src={
                  showPasswords[field as "old" | "new" | "repeat"]
                    ? "/icons/Eye.svg"
                    : "/icons/Closed-eye.svg"
                }
                alt="toggle"
                onClick={() =>
                  togglePassword(field as "old" | "new" | "repeat")
                }
              />
            </div>
          ))}
        </div>
      </div>

      <div className={styles.final}>ანგარიშის გაუქმება</div>

      {feedback && (
        <p
          className={`${styles.feedback} ${
            feedback.type === "error"
              ? styles.errorFeedback
              : styles.successFeedback
          }`}
        >
          {feedback.text}
        </p>
      )}

      <div className={styles.buttons}>
        <button className={styles.save} disabled={isSaving}>
          შენახვა
        </button>
        <button
          type="button"
          className={styles.switch}
          disabled={isChangingPassword}
          onClick={handleChangePassword}
        >
          პაროლის შეცვლა
        </button>
      </div>
    </form>
  );
}
