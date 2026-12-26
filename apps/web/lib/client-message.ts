import { personName, txFrom, UI_LANGUAGE, uiLocale } from "@/lib/i18n";
import messagesJa from "@/lib/i18n/messages/client-messages-ja.json";

/**
 * Text of the emails and SMS a clinic sends, and of the matching entries in
 * the message history. It has its own catalog because a letter to a pet owner
 * needs different wording from the same English words on a staff screen.
 * `context` separates one English label with several meanings: "Due Date" is a
 * payment deadline on an invoice and a planned shot on a vaccination notice.
 */
const CATALOG: Record<string, string> = UI_LANGUAGE === "ja" ? messagesJa : {};

export function mt(
  message: string,
  vars?: Record<string, string | number>,
  context?: string,
): string {
  const key = context ? `${message}|${context}` : message;
  return Object.prototype.hasOwnProperty.call(CATALOG, key)
    ? txFrom(CATALOG, key, vars)
    : txFrom(CATALOG, message, vars);
}

/** How a letter to the owner refers to the pet ("ポチちゃん" in Japanese). */
export function petInMessage(name: string): string {
  const trimmed = name.trim();
  if (UI_LANGUAGE !== "ja") return name;
  if (!trimmed || trimmed === "Unknown") return "ペット";
  return /(ちゃん|くん|君|さん|様)$/.test(trimmed)
    ? trimmed
    : `${trimmed}ちゃん`;
}

/** Owner's name for the greeting; `fallback` is used when none is on file. */
export function ownerInMessage(
  first?: string | null,
  last?: string | null,
): string {
  return personName(first, last) || mt("Client");
}

/** Date of a visit as written in a message, e.g. "2026年12月28日(月)". */
export function visitDate(date: Date, timeZone?: string): string {
  return date.toLocaleDateString(uiLocale(), {
    weekday: UI_LANGUAGE === "ja" ? "short" : "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone,
  });
}

export function visitTime(date: Date, timeZone?: string): string {
  return date.toLocaleTimeString(uiLocale(), {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}

/**
 * Care reminder as shown in the preview and kept in the message history. The
 * screen and the server build it from here so that they cannot drift apart.
 */
export function careReminderMessage(data: {
  clientName: string;
  patientName: string;
  title: string;
  dueDate: string;
}): { subject: string; content: string } {
  const vars = {
    name: data.clientName,
    patient: petInMessage(data.patientName),
    title: data.title,
    date: data.dueDate,
  };
  return {
    subject: mt("Care Reminder for {patient}", vars),
    content: mt(
      "Hello {name},\n\nThis is a reminder from our veterinary team about {patient}: {title}. The reminder date is {date}. Please contact us if you have questions or would like to schedule.",
      vars,
    ),
  };
}
