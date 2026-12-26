import { tx } from "@/lib/i18n";
export type EmailSuppressionReason =
  | "manual"
  | "bounce"
  | "complaint"
  | "suppressed";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmailSuppressionAddress(
  value: string | null | undefined
): string | null {
  const normalized = value?.trim().toLowerCase();
  if (!normalized || normalized.length > 255) return null;
  return EMAIL_RE.test(normalized) ? normalized : null;
}

export function emailSuppressionSendBlockMessage(
  reason: EmailSuppressionReason | string | null | undefined
): string {
  const detail =
    reason === "complaint"
      ? tx("a spam complaint")
      : reason === "suppressed"
        ? tx("provider suppression")
        : reason === "manual"
          ? tx("manual suppression")
          : tx("a delivery bounce");
  return tx("Client email is suppressed after {detail}. Update the client email before sending.", { detail: detail });
}
