import { tx } from "@/lib/i18n";
export type CommunicationStatus =
  | "pending"
  | "sent"
  | "delivered"
  | "read"
  | "failed";

export type CommunicationStatusInput = {
  status: string | null | undefined;
  channel?: string | null;
  direction?: string | null;
  readAt?: Date | string | null;
};

const communicationStatusLabels: Record<CommunicationStatus, string> = {
  pending: tx("Pending"),
  sent: tx("Sent"),
  delivered: tx("Delivered"),
  read: tx("Read"),
  failed: tx("Failed"),
};
const unreadInboundStatuses = new Set(["pending", "sent", "delivered"]);

export function communicationStatusLabel(
  input: CommunicationStatusInput
): string {
  const status = input.status?.trim();
  if (!status) return "";

  if (input.direction === "inbound") {
    if (input.readAt || status === "read") return tx("Read by clinic");
    if (unreadInboundStatuses.has(status)) return tx("Unread");
  }

  if (
    input.direction === "outbound" &&
    input.channel === "portal" &&
    status === "read"
  ) {
    return tx("Read by client");
  }

  if (
    input.direction === "outbound" &&
    input.channel === "portal" &&
    status === "delivered"
  ) {
    return tx("Delivered to portal");
  }

  return communicationStatusLabels[status as CommunicationStatus] ?? status;
}
