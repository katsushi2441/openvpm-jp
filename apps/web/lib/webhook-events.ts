import { tx } from "@/lib/i18n";
export const WEBHOOK_EVENT_DEFINITIONS = [
  {
    event: "appointment.created",
    description: tx("New appointment created"),
  },
  {
    event: "appointment.checked_in",
    description: tx("Appointment checked in"),
  },
  {
    event: "appointment.rescheduled",
    description: tx("Appointment rescheduled"),
  },
  {
    event: "appointment.cancelled",
    description: tx("Appointment cancelled"),
  },
  {
    event: "client.created",
    description: tx("New client record created"),
  },
  {
    event: "patient.created",
    description: tx("New patient record created"),
  },
  {
    event: "soap_note.created",
    description: tx("SOAP note created"),
  },
  {
    event: "vaccination.recorded",
    description: tx("Vaccination recorded"),
  },
  {
    event: "problem.created",
    description: tx("Problem list item created"),
  },
  {
    event: "prescription.created",
    description: tx("Prescription created"),
  },
  {
    event: "prescription.refill_dispensed",
    description: tx("Prescription refill dispensed"),
  },
  {
    event: "prescription.refill_authorized",
    description: tx("External prescription refill authorized"),
  },
  {
    event: "prescription.completed",
    description: tx("Prescription completed"),
  },
  {
    event: "prescription.cancelled",
    description: tx("Prescription cancelled"),
  },
  {
    event: "prescription.expired",
    description: tx("Prescription expired"),
  },
  {
    event: "lab_result.created",
    description: tx("Lab result created"),
  },
  {
    event: "procedure.created",
    description: tx("Procedure created"),
  },
  {
    event: "invoice.paid",
    description: tx("Invoice marked paid"),
  },
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENT_DEFINITIONS)[number]["event"];

export const WEBHOOK_EVENTS = WEBHOOK_EVENT_DEFINITIONS.map(
  (definition) => definition.event
) as [WebhookEvent, ...WebhookEvent[]];
