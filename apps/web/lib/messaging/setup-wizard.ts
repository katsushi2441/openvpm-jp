import { tx } from "@/lib/i18n";
export type MessagingSetupMode = "host" | "buy";

export function defaultMessagingSetupMode(
  _existingPhone: string | null | undefined
): MessagingSetupMode {
  return "buy";
}

export function setupModeTitle(mode: MessagingSetupMode): string {
  return mode === "host"
    ? tx("Existing-number texting is not available")
    : tx("Get a new local number");
}
