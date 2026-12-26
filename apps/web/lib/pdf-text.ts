import { txFrom, UI_LANGUAGE } from "@/lib/i18n";
import pdfJa from "@/lib/i18n/messages/pdf-ja.json";

/**
 * Text printed in PDFs. Uses its own small catalog first, because a printed
 * label often needs different wording from the same English word on screen
 * ("Tax" on an invoice is the tax amount, not a tax category). Falls back to
 * the UI catalog, then to English.
 */
const PDF_CATALOG: Record<string, string> = UI_LANGUAGE === "ja" ? pdfJa : {};

export function pt(
  message: string,
  vars?: Record<string, string | number>,
): string {
  return txFrom(PDF_CATALOG, message, vars);
}

/** Translate a stored value such as a status or species; unknown values stay as entered. */
export function ptv(value: string): string {
  return pt(value);
}
