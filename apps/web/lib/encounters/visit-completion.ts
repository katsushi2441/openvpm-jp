import { tx } from "@/lib/i18n";
export type VisitCompletionTarget =
  | "patient"
  | "soap"
  | "charge_capture"
  | "reconciliation"
  | "closeout"
  | "complete"
  | "blocked"
  | "loading";

export type VisitCompletionAction = {
  target: VisitCompletionTarget;
  title: string;
  description: string;
};

const PACKAGE_PRICED_MEDICATION_PATTERN =
  /(?:\(\s*\d+(?:\.\d+)?\s*(?:ct|count|ml|oz|g)\s*\)|\b(?:bottle|box|package)\b)/i;

export function requiresPrescriptionInventoryUnitReview(input: {
  description: string;
}): boolean {
  return PACKAGE_PRICED_MEDICATION_PATTERN.test(input.description);
}

export function getVisitCompletionAction(input: {
  appointmentStatus: string;
  hasPatient: boolean;
  closeoutStatus: string | null | undefined;
  stateReady: boolean;
  linkedSoapCount: number | undefined;
  hasActiveInvoice: boolean;
  unresolvedWorkCount: number | undefined;
  canCreateSoap: boolean;
  canManageBilling: boolean;
  canManageVisit: boolean;
}): VisitCompletionAction {
  if (
    input.appointmentStatus === "checked_out" ||
    input.closeoutStatus === "completed"
  ) {
    return {
      target: "complete",
      title: tx("Visit complete"),
      description:
        tx("Clinical handoff, billing disposition, and checkout are recorded."),
    };
  }

  if (!input.hasPatient) {
    return {
      target: "patient",
      title: tx("Attach the patient"),
      description:
        tx("Confirm the patient and client before documenting clinical care."),
    };
  }

  if (input.appointmentStatus !== "in_exam") {
    return {
      target: "blocked",
      title: tx("Start the exam"),
      description:
        tx("Use the visit status action above before documenting or billing this visit."),
    };
  }

  if (!input.stateReady) {
    return {
      target: "loading",
      title: tx("Confirming visit state"),
      description:
        tx("OpenVPM is verifying documentation, invoices, and performed work before suggesting the next action."),
    };
  }

  const clinicalRecordComplete =
    (input.linkedSoapCount ?? 0) > 0 ||
    input.closeoutStatus === "clinical_finalized";

  if (!clinicalRecordComplete) {
    return input.canCreateSoap
      ? {
          target: "soap",
          title: tx("Document the clinical visit"),
          description:
            tx("Write and finalize the SOAP note, or record a bounded documentation exception for an exempt visit."),
        }
      : {
          target: "blocked",
          title: tx("Clinical documentation needs a veterinarian"),
          description:
            tx("A veterinarian or administrator must complete the SOAP note or documented exception."),
        };
  }

  if (!input.hasActiveInvoice) {
    return input.canManageBilling
      ? {
          target: "charge_capture",
          title: tx("Capture the visit charges"),
          description:
            tx("Add performed services and dispensed products, then save the visit-linked draft invoice."),
        }
      : {
          target: "blocked",
          title: tx("Billing needs the front desk"),
          description:
            tx("An administrator or front desk teammate must capture charges or document the no-charge disposition."),
        };
  }

  if ((input.unresolvedWorkCount ?? 0) > 0) {
    return input.canManageVisit
      ? {
          target: "reconciliation",
          title: tx("Reconcile performed work"),
          description:
            tx("Link each performed item to its saved invoice line or record an attributable exception."),
        }
      : {
          target: "blocked",
          title: tx("Performed work needs reconciliation"),
          description:
            tx("A visit teammate must link each performed item to billing or record an attributable exception."),
        };
  }

  if (input.closeoutStatus !== "clinical_finalized") {
    return input.canManageVisit
      ? {
          target: "closeout",
          title: tx("Finalize the owner handoff"),
          description:
            tx("Confirm instructions, prescriptions, and follow-up before signing the durable discharge record."),
        }
      : {
          target: "blocked",
          title: tx("Owner handoff needs a clinical teammate"),
          description:
            tx("A permitted teammate must finish and finalize the discharge instructions."),
        };
  }

  return input.canManageVisit
    ? {
        target: "closeout",
        title: tx("Complete checkout"),
        description:
          tx("Confirm payment or pay-later disposition and record how the owner received the handoff."),
      }
    : {
        target: "blocked",
        title: tx("Checkout needs an authorized teammate"),
        description:
          tx("A permitted teammate must record the billing disposition and owner handoff."),
      };
}
