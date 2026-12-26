import type { VisitTreatmentPlanPresentationDecision } from "@openpims/db";
import {
  canonicalQuantity,
  quantityToThousandths,
} from "@/lib/treatment-plan-authoring/policy";
import {
  CONSENT_ELECTRONIC_SIGNATURE_INTENT,
  CONSENT_SIGNER_AUTHORITY_ATTESTATION,
  ELECTRONIC_SIGNATURE_INTENT_TEXT,
  SIGNER_AUTHORITY_ATTESTATION_TEXT,
} from "@/lib/consult/consent-template";
import { UI_LANGUAGE } from "@/lib/i18n";

export type OfferedTreatmentPlanLine = {
  id: string;
  sortOrder: number;
  description: string;
  offeredQuantity: string;
  unitPrice: string;
  lineSubtotal: string;
  taxAmount: string;
  lineTotal: string;
};

export type TreatmentPlanDecisionInput = {
  revisionLineId: string;
  decision: "accepted" | "declined";
  acceptedQuantity: string;
  declineReason?: string | null;
};

export const TREATMENT_PLAN_IN_FLIGHT_CONSENT_STATUSES = ["signing", "signed"];

export const TREATMENT_PLAN_CONSENT_FORM_SLUG =
  "system-treatment-plan-decision-v1";
export const TREATMENT_PLAN_CONSENT_FORM_TITLE = "Treatment plan decision";
export const TREATMENT_PLAN_CONSENT_FORM_BODY = [
  "System template for a treatment-plan decision tied to an immutable priced revision.",
  CONSENT_SIGNER_AUTHORITY_ATTESTATION,
  CONSENT_ELECTRONIC_SIGNATURE_INTENT,
  "The exact offered lines, selected quantities, totals, and response digest are snapshotted on each consent request.",
].join("\n\n");

export function treatmentPlanPresentationBlocksReplacement(
  presentation: {
    status: string;
    expiresAt: Date;
    consentStatus: string | null;
  },
  now = new Date(),
): boolean {
  return (
    presentation.status === "awaiting_signature" &&
    (presentation.expiresAt > now ||
      TREATMENT_PLAN_IN_FLIGHT_CONSENT_STATUSES.some(
        (status) => status === presentation.consentStatus,
      ))
  );
}

export function treatmentPlanDecisionsEqual(
  left: readonly VisitTreatmentPlanPresentationDecision[] | null,
  right: readonly VisitTreatmentPlanPresentationDecision[],
): boolean {
  if (!left || left.length !== right.length) return false;
  const leftByLine = new Map(
    left.map((decision) => [decision.revisionLineId, decision]),
  );
  if (leftByLine.size !== left.length) return false;
  const seen = new Set<string>();
  for (const decision of right) {
    if (seen.has(decision.revisionLineId)) return false;
    seen.add(decision.revisionLineId);
    const persisted = leftByLine.get(decision.revisionLineId);
    if (
      !persisted ||
      persisted.decision !== decision.decision ||
      persisted.acceptedQuantity !== decision.acceptedQuantity ||
      persisted.declineReason !== decision.declineReason
    ) {
      return false;
    }
  }
  return true;
}

export function canonicalTreatmentPlanDecisions(
  input: readonly TreatmentPlanDecisionInput[],
  lines: readonly OfferedTreatmentPlanLine[],
): VisitTreatmentPlanPresentationDecision[] | null {
  if (input.length !== lines.length) return null;
  const submitted = new Map(input.map((row) => [row.revisionLineId, row]));
  if (submitted.size !== lines.length) return null;
  const result: VisitTreatmentPlanPresentationDecision[] = [];
  for (const line of lines) {
    const row = submitted.get(line.id);
    if (!row) return null;
    if (row.decision === "declined") {
      if (row.acceptedQuantity !== "0" && row.acceptedQuantity !== "0.000") {
        return null;
      }
      result.push({
        revisionLineId: line.id,
        decision: "declined",
        acceptedQuantity: "0.000",
        declineReason: row.declineReason?.trim() || null,
      });
      continue;
    }
    let acceptedQuantity: string;
    try {
      acceptedQuantity = canonicalQuantity(row.acceptedQuantity);
      if (
        quantityToThousandths(acceptedQuantity) >
        quantityToThousandths(line.offeredQuantity)
      ) {
        return null;
      }
    } catch {
      return null;
    }
    result.push({
      revisionLineId: line.id,
      decision: "accepted",
      acceptedQuantity,
      declineReason: null,
    });
  }
  return result;
}

export function buildTreatmentPlanConsentBody(
  context: {
    patientName: string;
    revisionNumber: number;
    currency: string;
    subtotal: string;
    tax: string;
    total: string;
  },
  lines: readonly OfferedTreatmentPlanLine[],
  decisions: readonly VisitTreatmentPlanPresentationDecision[],
  responseSha256: string,
): string {
  const decisionByLine = new Map(
    decisions.map((decision) => [decision.revisionLineId, decision]),
  );
  if (UI_LANGUAGE === "ja") {
    return [
      `${context.patientName} の治療計画`,
      `第 ${context.revisionNumber} 版`,
      "",
      ...lines.flatMap((line) => {
        const decision = decisionByLine.get(line.id)!;
        const choice =
          decision.decision === "accepted"
            ? `受ける（数量 ${decision.acceptedQuantity}）`
            : `受けない${decision.declineReason ? `（理由：${decision.declineReason}）` : ""}`;
        return [
          line.description,
          `提案：${line.offeredQuantity} × ${context.currency} ${line.unitPrice} ＝ ${context.currency} ${line.lineTotal}`,
          `選択：${choice}`,
          "",
        ];
      }),
      `小計：${context.currency} ${context.subtotal}`,
      `消費税：${context.currency} ${context.tax}`,
      `提案の合計：${context.currency} ${context.total}`,
      "",
      SIGNER_AUTHORITY_ATTESTATION_TEXT,
      ELECTRONIC_SIGNATURE_INTENT_TEXT,
      "上の選択のとおりであることを確認し、署名したこの書面を患者の記録に残すことに同意します。この署名だけで、費用の請求や診療の予約が行われることはありません。",
      "",
      `治療計画への回答の SHA-256：${responseSha256}`,
    ].join("\n");
  }
  return [
    `Treatment plan for ${context.patientName}`,
    `Revision ${context.revisionNumber}`,
    "",
    ...lines.flatMap((line) => {
      const decision = decisionByLine.get(line.id)!;
      const choice =
        decision.decision === "accepted"
          ? `ACCEPTED, quantity ${decision.acceptedQuantity}`
          : `DECLINED${decision.declineReason ? `: ${decision.declineReason}` : ""}`;
      return [
        line.description,
        `Offered ${line.offeredQuantity} × ${context.currency} ${line.unitPrice} = ${context.currency} ${line.lineTotal}`,
        `Decision: ${choice}`,
        "",
      ];
    }),
    `Subtotal: ${context.currency} ${context.subtotal}`,
    `Tax: ${context.currency} ${context.tax}`,
    `Total offered: ${context.currency} ${context.total}`,
    "",
    CONSENT_SIGNER_AUTHORITY_ATTESTATION,
    CONSENT_ELECTRONIC_SIGNATURE_INTENT,
    "I confirm these choices and authorize the clinic to keep this signed treatment-plan decision in the patient record. This signature does not itself charge me or schedule care.",
    "",
    `Treatment plan response SHA-256: ${responseSha256}`,
  ].join("\n");
}
