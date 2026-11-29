import WhatsAppContactLink from "./WhatsAppContactLink";
import { CONTACT_REPLY_HOURS } from "@/lib/contactHours";
import styles from "./MessengerContactLink.module.scss";
import {
  buildMessengerUrl,
  type MessengerContext,
} from "@/lib/messenger";

type Props = {
  context?: MessengerContext;
  locale?: "ka" | "en";
  className?: string;
  showHours?: boolean;
  variant?: "inline" | "floating";
};

export default function MessengerContactLink({
  context,
  locale = "ka",
  className = "",
  showHours = true,
  variant = "inline",
}: Props) {
  const en = locale === "en";
  const floating = variant === "floating";

  return (
    <div
      className={`${styles.contact} ${floating ? styles.floating : ""} ${className}`.trim()}
    >
      <div className={styles.links}>
      <a
        className={styles.link}
        href={buildMessengerUrl(context)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={en ? "Message us on Messenger" : "დაგვიკავშირდით Messenger-ით"}
        title={en ? "Message us on Messenger" : "დაგვიკავშირდით Messenger-ით"}
      >
        <img
          src={floating ? "/icons/messenger-floating.svg" : "/icons/messenger.svg"}
          alt=""
          aria-hidden="true"
        />
        <span>{en ? "Message us on Messenger" : "დაგვიკავშირდით Messenger-ით"}</span>
      </a>
      {!floating && <WhatsAppContactLink locale={locale} variant="inline" message={context?.type === "order" ? `${en ? "Order" : "შეკვეთა"} ${context.value}` : undefined} />}
      </div>
      {showHours && !floating && (
        <span className={styles.hours}>
          {CONTACT_REPLY_HOURS[locale]}
        </span>
      )}
    </div>
  );
}
