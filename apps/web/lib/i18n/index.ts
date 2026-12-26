/**
 * UI message catalog (see docs/I18N.md).
 *
 * - English is the canonical source language: the English text itself is the
 *   message id, so untranslated or missing messages render exactly as before.
 * - The UI language is chosen per deployment with NEXT_PUBLIC_OPENVPM_LANGUAGE
 *   (default "en"). It is independent of the clinic's country, currency and
 *   formatting locale.
 * - Catalogs contain user-facing text only — no tax, legal or clinical rules.
 */
import ja from "./messages/ja.json";

type Catalog = Record<string, string>;

const CATALOGS: Record<string, Catalog> = {
  ja: ja as Catalog,
};

export const UI_LANGUAGE = (process.env.NEXT_PUBLIC_OPENVPM_LANGUAGE ?? "en")
  .trim()
  .toLowerCase();

/** BCP 47 tag for <html lang>. */
export function htmlLang(): string {
  return CATALOGS[UI_LANGUAGE] ? UI_LANGUAGE : "en";
}

/**
 * Locale for dates, times and numbers shown in the UI. Follows the UI language
 * so a Japanese UI does not mix in US-formatted dates ("Sep 29, 2026").
 */
export function uiLocale(): string {
  return UI_LANGUAGE === "ja" ? "ja-JP" : "en-US";
}

/**
 * Translate a UI message. `{name}` placeholders are filled from `vars`.
 * Falls back to the English message when no translation exists.
 */
export function tx(message: string, vars?: Record<string, unknown>): string {
  return txFrom({}, message, vars);
}

/** Like `tx`, but looks in a smaller, purpose-specific catalog first. */
export function txFrom(
  own: Catalog,
  message: string,
  vars?: Record<string, unknown>,
): string {
  // An explicitly empty translation is allowed (e.g. the English plural suffix "s" has no Japanese equivalent).
  const catalog = [own, CATALOGS[UI_LANGUAGE]].find(
    (c) => c && Object.prototype.hasOwnProperty.call(c, message),
  );
  const out = catalog ? catalog[message]! : message;
  if (!vars) return out;
  return out.replace(/\{(\w+)\}/g, (whole, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : whole,
  );
}

/**
 * Translate a message whose English text means different things in different
 * places (e.g. "Open" as a status and as a button). The catalog key is
 * "message|context"; without one, the plain message is used.
 */
export function txc(message: string, context: string): string {
  const own = CATALOGS[UI_LANGUAGE]?.[`${message}|${context}`];
  return own ?? tx(message);
}

/**
 * Translate a value that is displayed as-is but may not be a string
 * (e.g. `{tab.label}` from an `as const` array, or a status value).
 * Non-strings are returned unchanged.
 */
export function txv<T>(value: T): T | string {
  if (typeof value !== "string") return value;
  const exact = tx(value);
  if (exact !== value) return exact;
  // "In exam" / "in exam" / "in_exam" / "inExam" are the same stored value shown in different ways.
  const stored = value.trim().replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase().replace(/\s+/g, "_");
  const known = tx(stored);
  return known !== stored ? known : value;
}

/**
 * A person's display name in the order the UI language uses:
 * "Given Family" in English, "Family Given" in Japanese.
 */
export function personName(first?: string | null, last?: string | null): string {
  const parts = UI_LANGUAGE === "ja" ? [last, first] : [first, last];
  return parts.filter((p) => p && p.trim().length > 0).join(" ");
}

/** An hour of the day on a schedule axis: "9 AM" in English, "9時" in Japanese. */
export function hourLabel(hour: number): string {
  if (UI_LANGUAGE === "ja") return `${hour}時`;
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 ? "AM" : "PM"}`;
}

/** A time of the day: "1:30 PM" in English, "13:30" in Japanese. */
export function timeLabel(hour: number, minute: number): string {
  const mm = String(minute).padStart(2, "0");
  if (UI_LANGUAGE === "ja") return `${hour}:${mm}`;
  return `${hour % 12 === 0 ? 12 : hour % 12}:${mm} ${hour < 12 ? "AM" : "PM"}`;
}

/** "Dr. Chen" in English, "佐藤 先生" in Japanese (names already saved with 先生 are left alone). */
export function doctorLabel(name?: string | null): string {
  const bare = (name ?? "").trim();
  if (UI_LANGUAGE !== "ja") return `Dr. ${bare}`;
  return /先生$/.test(bare) ? bare : `${bare} 先生`;
}
