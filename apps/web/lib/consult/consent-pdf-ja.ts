import { readFileSync } from "node:fs";
import { join } from "node:path";
import { jsPDF } from "jspdf";
import { UI_LANGUAGE } from "@/lib/i18n";
import { PDF_FONT_JA } from "@/lib/pdf-font-ja";
import { wrapJapaneseText } from "@/lib/pdf-wrap-ja";
import {
  buildConsentPdfForVersion as buildFrozenConsentPdfForVersion,
  CONSENT_PDF_RENDERER_V1,
  CONSENT_PDF_RENDERER_V2,
  type ConsentPdfInput,
  type ConsentPdfRendererVersion as FrozenConsentPdfRendererVersion,
} from "./consent-pdf";
import {
  CONSENT_ELECTRONIC_SIGNATURE_INTENT,
  CONSENT_ELECTRONIC_SIGNATURE_INTENT_JA,
  CONSENT_SIGNER_AUTHORITY_ATTESTATION,
  CONSENT_SIGNER_AUTHORITY_ATTESTATION_JA,
} from "./consent-template";

/**
 * Renderer selection for signed consent PDFs, including the Japanese renderer.
 * consent-pdf.ts (v1 and v2) stays untouched so its historical bytes cannot
 * change by accident.
 */

const PAGE_MARGIN = 20; // mm
const PAGE_WIDTH = 210;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;
const SIGNATURE_WIDTH_MM = 70;
const SIGNATURE_HEIGHT_MM = 26;

/** Japanese labels and an embedded Japanese typeface. */
export const CONSENT_PDF_RENDERER_V3_JA = "consent-pdf-v3-ja";
export type ConsentPdfRendererVersion =
  | FrozenConsentPdfRendererVersion
  | typeof CONSENT_PDF_RENDERER_V3_JA;

/** Renderer recorded on signing claims made by this deployment. */
export const CURRENT_CONSENT_PDF_RENDERER: ConsentPdfRendererVersion =
  UI_LANGUAGE === "ja" ? CONSENT_PDF_RENDERER_V3_JA : CONSENT_PDF_RENDERER_V2;

export function isConsentPdfRendererVersion(
  value: string | null | undefined,
): value is ConsentPdfRendererVersion {
  return (
    value === CONSENT_PDF_RENDERER_V1 ||
    value === CONSENT_PDF_RENDERER_V2 ||
    value === CONSENT_PDF_RENDERER_V3_JA
  );
}

function ensureSpace(doc: jsPDF, y: number, needed: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + needed > pageHeight - PAGE_MARGIN) {
    doc.addPage();
    return PAGE_MARGIN;
  }
  return y;
}

function canonicalPdfCreationDate(signedAtIso: string): string {
  // The explicit PDF date string bypasses jsPDF's timezone-sensitive Date
  // overload while retaining the persisted signing instant as metadata.
  const utcDigits = new Date(signedAtIso)
    .toISOString()
    .replace(/\D/g, "")
    .slice(0, 14);
  return `D:${utcDigits}+00'00'`;
}

let japaneseFontBase64: string | null = null;

/**
 * Load the typeface used by consent-pdf-v3-ja. Throws when the file is absent,
 * so a signing can be refused before the claim instead of storing a document
 * whose Japanese text cannot be read.
 */
export function loadConsentPdfFont(): string {
  japaneseFontBase64 ??= readFileSync(
    join(process.cwd(), "public", "fonts", "ipaexg.ttf"),
  ).toString("base64");
  return japaneseFontBase64;
}

/** Japan has a single time zone without daylight saving time (UTC+9). */
function japaneseSignedAt(signedAtIso: string): string {
  const jst = new Date(new Date(signedAtIso).getTime() + 9 * 60 * 60 * 1000);
  const two = (value: number) => String(value).padStart(2, "0");
  return (
    `${jst.getUTCFullYear()}年${jst.getUTCMonth() + 1}月${jst.getUTCDate()}日 ` +
    `${two(jst.getUTCHours())}:${two(jst.getUTCMinutes())}:${two(jst.getUTCSeconds())}（日本時間）`
  );
}

/**
 * Japanese renderer. Frozen once released, like v1 and v2: a retry must
 * reproduce the reserved bytes. Change the layout, wording, wrapping rules or
 * typeface file only together with a new renderer version.
 */
export function buildConsentPdfV3Ja(input: ConsentPdfInput): Buffer {
  const doc = new jsPDF();
  doc.setFileId(input.documentId.replaceAll("-", "").toUpperCase());
  doc.setCreationDate(canonicalPdfCreationDate(input.signedAtIso));
  // Registered on this document only, so v1 and v2 bytes are not affected.
  doc.addFileToVFS("ipaexg.ttf", loadConsentPdfFont());
  doc.addFont("ipaexg.ttf", PDF_FONT_JA, "normal");
  doc.setFont(PDF_FONT_JA, "normal");

  let y = PAGE_MARGIN;
  const write = (
    text: string,
    size: number,
    color: number,
    lineHeight: number,
  ) => {
    doc.setFontSize(size);
    for (const line of wrapJapaneseText(doc, text, CONTENT_WIDTH)) {
      y = ensureSpace(doc, y, lineHeight);
      doc.setFontSize(size);
      doc.setTextColor(color, color, color);
      if (line) doc.text(line, PAGE_MARGIN, y);
      y += lineHeight;
    }
  };

  write(input.title, 16, 51, 8);
  write(`病院の記録番号：${input.practiceId}`, 9, 102, 5);
  write(`患者の記録番号：${input.patientId}`, 9, 102, 5);
  doc.setDrawColor(238, 238, 238);
  doc.setLineWidth(0.5);
  doc.line(PAGE_MARGIN, y - 1, PAGE_WIDTH - PAGE_MARGIN, y - 1);
  y += 7;

  write(input.bodyText, 11, 51, 6.5);

  y = ensureSpace(doc, y + 6, SIGNATURE_HEIGHT_MM + 36);
  y += 6;
  write("署名", 10, 102, 6);
  doc.addImage(
    input.signaturePngDataUrl,
    "PNG",
    PAGE_MARGIN,
    y - 2,
    SIGNATURE_WIDTH_MM,
    SIGNATURE_HEIGHT_MM,
  );
  y += SIGNATURE_HEIGHT_MM;
  doc.setDrawColor(102, 102, 102);
  doc.line(PAGE_MARGIN, y, PAGE_MARGIN + SIGNATURE_WIDTH_MM, y);
  y += 6;

  write(`署名した人：${input.signerName}`, 11, 51, 6);
  write(input.signerAttestation, 9, 51, 5);
  write(`署名した日時：${japaneseSignedAt(input.signedAtIso)}`, 10, 102, 5);

  return Buffer.from(doc.output("arraybuffer"));
}

/** The attestation wording that belongs to a renderer generation. */
export function signerAttestationForVersion(
  version: ConsentPdfRendererVersion,
): string {
  return version === CONSENT_PDF_RENDERER_V3_JA
    ? `${CONSENT_SIGNER_AUTHORITY_ATTESTATION_JA}${CONSENT_ELECTRONIC_SIGNATURE_INTENT_JA}`
    : `${CONSENT_SIGNER_AUTHORITY_ATTESTATION} ${CONSENT_ELECTRONIC_SIGNATURE_INTENT}`;
}

export function buildConsentPdfForVersion(
  version: ConsentPdfRendererVersion,
  input: ConsentPdfInput,
): Buffer {
  return version === CONSENT_PDF_RENDERER_V3_JA
    ? buildConsentPdfV3Ja(input)
    : buildFrozenConsentPdfForVersion(version, input);
}
