import jsPDF from "jspdf";
import { soapSectionText } from "@/lib/records/soap-content";
import { preparePdfFont } from "@/lib/pdf-font-ja";
import { pt, ptv } from "@/lib/pdf-text";
import { wrapJapaneseText } from "@/lib/pdf-wrap-ja";
import { UI_LANGUAGE } from "@/lib/i18n";

// ---------------------------------------------------------------------------
// Shared constants
// ---------------------------------------------------------------------------

const COLOR_TEAL = "#0d9488";
const COLOR_DARK = "#333333";
const COLOR_GRAY = "#666666";
const COLOR_LIGHT_GRAY = "#eeeeee";
// この部品は使うときに import() で読み込まれるので、ここで書体を待てる
const FONT = await preparePdfFont("helvetica");
const PAGE_MARGIN = 20; // mm
const PAGE_WIDTH = 210; // A4 / letter approximate usable width
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16),
  ];
}

function setColor(doc: jsPDF, hex: string) {
  const [r, g, b] = hexToRgb(hex);
  doc.setTextColor(r, g, b);
}

function drawLine(doc: jsPDF, y: number) {
  const [r, g, b] = hexToRgb(COLOR_LIGHT_GRAY);
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.5);
  doc.line(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y);
}

/**
 * Check remaining space on page; add a new page if needed.
 * Returns the (potentially reset) y position.
 */
function ensureSpace(doc: jsPDF, y: number, needed: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + needed > pageHeight - 20) {
    doc.addPage();
    return PAGE_MARGIN;
  }
  return y;
}

function formatGeneratedDateUtc(): string {
  return UI_LANGUAGE === "ja"
    ? new Date().toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })
    : new Date().toLocaleDateString("en-US", { timeZone: "UTC" });
}

function wrapText(doc: jsPDF, text: string, width: number): string[] {
  return UI_LANGUAGE === "ja"
    ? wrapJapaneseText(doc, text, width)
    : (doc.splitTextToSize(text, width) as string[]);
}

/**
 * Brand mark: a white paw print on a teal rounded square, drawn with
 * primitives so PDFs need no image asset. Matches the in-app brand color.
 */
function drawPawMark(doc: jsPDF, x: number, y: number, size: number) {
  const [r, g, b] = hexToRgb(COLOR_TEAL);
  doc.setFillColor(r, g, b);
  doc.roundedRect(x, y, size, size, size * 0.22, size * 0.22, "F");

  doc.setFillColor(255, 255, 255);
  const cx = x + size / 2;
  const s = size / 12;
  // Main pad
  doc.ellipse(cx, y + 7.7 * s, 2.7 * s, 2.2 * s, "F");
  // Four toes
  doc.circle(cx - 3.3 * s, y + 4.7 * s, 1.15 * s, "F");
  doc.circle(cx - 1.15 * s, y + 3.5 * s, 1.15 * s, "F");
  doc.circle(cx + 1.15 * s, y + 3.5 * s, 1.15 * s, "F");
  doc.circle(cx + 3.3 * s, y + 4.7 * s, 1.15 * s, "F");
}

// ---------------------------------------------------------------------------
// 1. Invoice PDF
// ---------------------------------------------------------------------------

export interface InvoiceData {
  practiceName: string;
  practiceAddress?: string;
  practicePhone?: string;
  practiceEmail?: string;
  clientName: string;
  clientEmail?: string;
  clientAddress?: string;
  patientName?: string;
  invoiceDate: string;
  dueDate?: string;
  status: string;
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: string;
    total: string;
  }>;
  subtotal: string;
  tax: string;
  total: string;
  paidAmount: string;
  /** Pre-formatted balance due (region-aware currency). Falls back to total − paid. */
  balanceDue?: string;
}

export function generateInvoicePdf(data: InvoiceData): jsPDF {
  const doc = new jsPDF();
  let y = PAGE_MARGIN;

  // --- Header: Practice info -------------------------------------------------
  doc.setFont(FONT, "bold");
  doc.setFontSize(20);
  setColor(doc, COLOR_TEAL);
  doc.text(data.practiceName, PAGE_MARGIN, y);
  y += 7;

  doc.setFont(FONT, "normal");
  doc.setFontSize(9);
  setColor(doc, COLOR_GRAY);
  if (data.practiceAddress) {
    doc.text(data.practiceAddress, PAGE_MARGIN, y);
    y += 4;
  }
  if (data.practicePhone) {
    doc.text(data.practicePhone, PAGE_MARGIN, y);
    y += 4;
  }
  if (data.practiceEmail) {
    doc.text(data.practiceEmail, PAGE_MARGIN, y);
    y += 4;
  }

  // --- INVOICE title (right-aligned) -----------------------------------------
  doc.setFont(FONT, "bold");
  doc.setFontSize(28);
  setColor(doc, COLOR_DARK);
  doc.text(pt("INVOICE"), PAGE_WIDTH - PAGE_MARGIN, PAGE_MARGIN, {
    align: "right",
  });

  // Status badge
  doc.setFontSize(10);
  const statusLabel = ptv(data.status).toUpperCase();
  const statusWidth = doc.getTextWidth(statusLabel) + 8;
  const statusX = PAGE_WIDTH - PAGE_MARGIN - statusWidth;
  const statusY = PAGE_MARGIN + 6;
  const [tr, tg, tb] = hexToRgb(COLOR_TEAL);
  doc.setFillColor(tr, tg, tb);
  doc.roundedRect(statusX, statusY, statusWidth, 7, 1, 1, "F");
  doc.setTextColor(255, 255, 255);
  doc.text(statusLabel, statusX + statusWidth / 2, statusY + 5, {
    align: "center",
  });

  // Date info right side
  setColor(doc, COLOR_GRAY);
  doc.setFont(FONT, "normal");
  doc.setFontSize(9);
  let dateY = statusY + 12;
  doc.text(
    pt("Date: {date}", { date: data.invoiceDate }),
    PAGE_WIDTH - PAGE_MARGIN,
    dateY,
    {
      align: "right",
    },
  );
  if (data.dueDate) {
    dateY += 4;
    doc.text(
      pt("Due: {date}", { date: data.dueDate }),
      PAGE_WIDTH - PAGE_MARGIN,
      dateY,
      {
        align: "right",
      },
    );
  }

  y = Math.max(y, dateY) + 8;
  drawLine(doc, y);
  y += 8;

  // --- Bill To ---------------------------------------------------------------
  doc.setFont(FONT, "bold");
  doc.setFontSize(10);
  setColor(doc, COLOR_DARK);
  doc.text(pt("BILL TO"), PAGE_MARGIN, y);
  y += 5;

  doc.setFont(FONT, "normal");
  doc.setFontSize(10);
  setColor(doc, COLOR_GRAY);
  doc.text(data.clientName, PAGE_MARGIN, y);
  y += 5;
  if (data.clientAddress) {
    doc.text(data.clientAddress, PAGE_MARGIN, y);
    y += 5;
  }
  if (data.clientEmail) {
    doc.text(data.clientEmail, PAGE_MARGIN, y);
    y += 5;
  }
  if (data.patientName) {
    y += 2;
    doc.setFont(FONT, "italic");
    setColor(doc, COLOR_DARK);
    doc.text(pt("Patient: {name}", { name: data.patientName }), PAGE_MARGIN, y);
    y += 5;
  }

  y += 6;

  // --- Line Items Table ------------------------------------------------------
  const colX = {
    desc: PAGE_MARGIN,
    qty: PAGE_MARGIN + CONTENT_WIDTH * 0.55,
    unit: PAGE_MARGIN + CONTENT_WIDTH * 0.7,
    total: PAGE_WIDTH - PAGE_MARGIN,
  };

  // Table header
  const [lr, lg, lb] = hexToRgb(COLOR_LIGHT_GRAY);
  doc.setFillColor(lr, lg, lb);
  doc.rect(PAGE_MARGIN, y - 4, CONTENT_WIDTH, 8, "F");
  doc.setFont(FONT, "bold");
  doc.setFontSize(9);
  setColor(doc, COLOR_DARK);
  doc.text(pt("Description"), colX.desc + 2, y);
  doc.text(pt("Qty"), colX.qty, y, { align: "center" });
  doc.text(pt("Unit Price"), colX.unit, y, { align: "center" });
  doc.text(pt("Total"), colX.total - 2, y, { align: "right" });
  y += 8;

  // Table rows
  doc.setFont(FONT, "normal");
  doc.setFontSize(9);
  setColor(doc, COLOR_DARK);
  for (const item of data.items) {
    y = ensureSpace(doc, y, 8);
    doc.text(item.description, colX.desc + 2, y);
    doc.text(String(item.quantity), colX.qty, y, { align: "center" });
    doc.text(item.unitPrice, colX.unit, y, { align: "center" });
    doc.text(item.total, colX.total - 2, y, { align: "right" });
    y += 6;
  }

  y += 4;
  drawLine(doc, y);
  y += 8;

  // --- Totals ----------------------------------------------------------------
  const totalsX = PAGE_WIDTH - PAGE_MARGIN - 60;
  const totalsValX = PAGE_WIDTH - PAGE_MARGIN;

  doc.setFont(FONT, "normal");
  doc.setFontSize(10);
  setColor(doc, COLOR_GRAY);

  doc.text(pt("Subtotal:"), totalsX, y);
  doc.text(data.subtotal, totalsValX, y, { align: "right" });
  y += 6;

  doc.text(pt("Tax:"), totalsX, y);
  doc.text(data.tax, totalsValX, y, { align: "right" });
  y += 6;

  drawLine(doc, y);
  y += 6;

  doc.setFont(FONT, "bold");
  doc.setFontSize(12);
  setColor(doc, COLOR_DARK);
  doc.text(pt("Total:"), totalsX, y);
  doc.text(data.total, totalsValX, y, { align: "right" });
  y += 7;

  doc.setFont(FONT, "normal");
  doc.setFontSize(10);
  setColor(doc, COLOR_GRAY);
  doc.text(pt("Paid:"), totalsX, y);
  doc.text(data.paidAmount, totalsValX, y, { align: "right" });
  y += 6;

  // Balance due — prefer the caller's region-formatted value; otherwise derive
  // it from total − paid (legacy callers without a currency context).
  const balanceParts = [data.total, data.paidAmount].map((v) =>
    parseFloat(v.replace(/[^0-9.-]/g, "")),
  );
  const balance =
    data.balanceDue ?? `$${(balanceParts[0]! - balanceParts[1]!).toFixed(2)}`;
  doc.setFont(FONT, "bold");
  setColor(doc, COLOR_TEAL);
  doc.text(pt("Balance Due:"), totalsX, y);
  doc.text(balance, totalsValX, y, { align: "right" });

  // --- Footer ----------------------------------------------------------------
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont(FONT, "italic");
  doc.setFontSize(9);
  setColor(doc, COLOR_GRAY);
  doc.text(
    pt("Thank you for trusting us with your pet's care"),
    PAGE_WIDTH / 2,
    pageHeight - 15,
    { align: "center" },
  );

  return doc;
}

// ---------------------------------------------------------------------------
// 2. Prescription Label PDF
// ---------------------------------------------------------------------------

export interface PrescriptionLabelData {
  practiceName: string;
  practicePhone?: string;
  patientName: string;
  clientName: string;
  species: string;
  medicationName: string;
  dosage: string;
  frequency: string;
  instructions?: string;
  prescribedBy: string;
  startDate: string;
  quantity?: string;
  refillsRemaining?: number;
}

// 4" x 2" label stock, in mm (the unit jsPDF uses by default).
const LABEL_W = 101.6;
const LABEL_H = 50.8;
const LABEL_MARGIN = 4;

interface LabelRow {
  left: string;
  /** Drawn on the same line when both fit, otherwise on its own line. */
  right?: string;
  size: number;
  bold?: boolean;
  color?: string;
  center?: boolean;
  /** Distance to the next row, in mm. */
  gap: number;
  /** Draw a divider below this row. */
  rule?: boolean;
}

/** Wrap every row to the label width so nothing runs off the side. */
function layoutLabelRows(
  doc: jsPDF,
  rows: LabelRow[],
  scale: number,
): LabelRow[] {
  const width = LABEL_W - LABEL_MARGIN * 2;
  return rows.flatMap((row): LabelRow[] => {
    const size = row.size * scale;
    doc.setFont(FONT, row.bold ? "bold" : "normal");
    doc.setFontSize(size);
    const lineGap = size * 0.43;
    const line = { ...row, size, gap: lineGap, rule: false, right: undefined };
    const last = { gap: row.gap * scale, rule: row.rule };
    if (
      row.right &&
      doc.getTextWidth(row.left) + doc.getTextWidth(row.right) + 3 <= width
    ) {
      return [{ ...line, ...last, right: row.right }];
    }
    const texts = [row.left, ...(row.right ? [row.right] : [])].flatMap(
      (text) => wrapText(doc, text, width),
    );
    return texts.map((left, i) => ({
      ...line,
      left,
      ...(i === texts.length - 1 ? last : {}),
    }));
  });
}

export function generatePrescriptionLabelPdf(
  data: PrescriptionLabelData,
): jsPDF {
  const doc = new jsPDF({
    unit: "mm",
    format: [LABEL_H, LABEL_W],
    orientation: "landscape",
  });
  const M = LABEL_MARGIN;
  const top = M + 3;
  const bottom = LABEL_H - 4;

  const patient: LabelRow = {
    left: pt("Patient: {name} ({species})", {
      name: data.patientName,
      species: ptv(data.species),
    }),
    right: pt("Owner: {name}", { name: data.clientName }),
    size: 7,
    gap: 4,
  };
  const medication: LabelRow = {
    left: data.medicationName,
    size: 10,
    bold: true,
    gap: 4,
  };
  const extras: string[] = [];
  if (data.quantity) extras.push(pt("Qty: {n}", { n: data.quantity }));
  if (data.refillsRemaining !== undefined)
    extras.push(pt("Refills: {n}", { n: data.refillsRemaining }));

  const rows: LabelRow[] = [
    {
      left: data.practiceName,
      size: 9,
      bold: true,
      color: COLOR_TEAL,
      center: true,
      gap: 3.5,
      rule: !data.practicePhone,
    },
    ...(data.practicePhone
      ? [
          {
            left: data.practicePhone,
            size: 7,
            color: COLOR_GRAY,
            center: true,
            gap: 3,
            rule: true,
          },
        ]
      : []),
    patient,
    medication,
    {
      left: `${data.dosage}  —  ${data.frequency}`,
      size: 8,
      bold: true,
      gap: 4,
    },
    ...(data.instructions
      ? [{ left: data.instructions, size: 7, gap: 4 }]
      : []),
    {
      left: pt("Prescribed by: {name}", { name: data.prescribedBy }),
      right: pt("Date: {date}", { date: data.startDate }),
      size: 6.5,
      color: COLOR_GRAY,
      gap: 3,
    },
    ...(extras.length > 0
      ? [
          {
            left: extras.join("   |   "),
            size: 6.5,
            color: COLOR_GRAY,
            gap: 3,
          },
        ]
      : []),
  ];

  // Dosing instructions must never be cut off: tighten the type a little first,
  // and if that is not enough, continue on another label.
  const advance = (line: LabelRow) => line.gap + (line.rule ? 3 : 0);
  const fits = (lines: LabelRow[]) =>
    top + lines.slice(0, -1).reduce((sum, line) => sum + advance(line), 0) <=
    bottom;
  let scale = 1;
  let lines = layoutLabelRows(doc, rows, scale);
  for (const next of [0.95, 0.9]) {
    if (fits(lines)) break;
    scale = next;
    lines = layoutLabelRows(doc, rows, scale);
  }

  let y = top;
  const draw = (line: LabelRow) => {
    doc.setFont(FONT, line.bold ? "bold" : "normal");
    doc.setFontSize(line.size);
    setColor(doc, line.color ?? COLOR_DARK);
    if (line.center) {
      doc.text(line.left, LABEL_W / 2, y, { align: "center" });
    } else {
      doc.text(line.left, M, y);
    }
    if (line.right) doc.text(line.right, LABEL_W - M, y, { align: "right" });
    y += line.gap;
    if (line.rule) {
      const [r, g, b] = hexToRgb(COLOR_LIGHT_GRAY);
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(0.3);
      doc.line(M, y - 1, LABEL_W - M, y - 1);
      y += 3;
    }
  };
  for (const line of lines) {
    if (y > bottom) {
      doc.addPage([LABEL_H, LABEL_W], "landscape");
      y = top;
      // Repeat whose medication this is, so a separated label is never ambiguous.
      layoutLabelRows(doc, [patient, medication], scale).forEach(draw);
    }
    draw(line);
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; pages > 1 && page <= pages; page++) {
    doc.setPage(page);
    doc.setFont(FONT, "normal");
    doc.setFontSize(6);
    setColor(doc, COLOR_GRAY);
    doc.text(`${page} / ${pages}`, LABEL_W - M, LABEL_H - 1, {
      align: "right",
    });
  }

  return doc;
}

// ---------------------------------------------------------------------------
// 3. Medical Record Summary PDF
// ---------------------------------------------------------------------------

export interface MedicalSummaryData {
  practiceName: string;
  practiceAddress?: string;
  practicePhone?: string;
  patientName: string;
  species: string;
  breed?: string;
  sex?: string;
  dob?: string;
  color?: string;
  microchip?: string;
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  allergies: Array<{
    allergen: string;
    severity: string;
    reaction?: string;
  }>;
  problems: Array<{ description: string; status: string; onsetDate?: string }>;
  vaccinations: Array<{ name: string; date: string; nextDue?: string }>;
  recentNotes: Array<{
    date: string;
    subjective?: string;
    objective?: string;
    assessment?: string;
    plan?: string;
    imported?: boolean;
    authorName?: string;
    finalizerName?: string;
    finalizedAt?: string;
    replacementForLabel?: string;
    addenda?: Array<{ content: string; authorName: string; createdAt: string }>;
  }>;
  recordCorrections?: Array<{
    recordLabel: string;
    reason: string;
    correctedByName: string;
    correctedAt: string;
    replacementLabel?: string;
  }>;
  prescriptions: Array<{
    medication: string;
    dosage: string;
    frequency: string;
    status: string;
  }>;
  generatedDate?: string;
}

export function generateMedicalSummaryPdf(data: MedicalSummaryData): jsPDF {
  const doc = new jsPDF();
  let y = PAGE_MARGIN;

  function writeWrappedText(
    value: string,
    x: number,
    width: number,
    lineHeight = 4,
  ) {
    const lines = wrapText(doc, value, width);
    for (const line of lines) {
      y = ensureSpace(doc, y, lineHeight + 1);
      doc.text(line, x, y);
      y += lineHeight;
    }
  }

  // ---- Helper: section heading ---------------------------------------------
  function sectionHeading(title: string) {
    y = ensureSpace(doc, y, 16);
    y += 4;
    doc.setFont(FONT, "bold");
    doc.setFontSize(12);
    setColor(doc, COLOR_TEAL);
    doc.text(title, PAGE_MARGIN, y);
    y += 2;
    const [r, g, b] = hexToRgb(COLOR_TEAL);
    doc.setDrawColor(r, g, b);
    doc.setLineWidth(0.5);
    doc.line(PAGE_MARGIN, y, PAGE_WIDTH - PAGE_MARGIN, y);
    y += 6;
  }

  // ---- Header ---------------------------------------------------------------
  // Stacked top to bottom (logo, clinic name, document title) so any
  // clinic-name length fits without colliding with the title.
  const logoSize = 12;
  drawPawMark(doc, PAGE_MARGIN, y, logoSize);
  y += logoSize + 8;

  doc.setFont(FONT, "bold");
  doc.setFontSize(20);
  setColor(doc, COLOR_TEAL);
  const nameLines = wrapText(doc, data.practiceName, CONTENT_WIDTH);
  doc.text(nameLines, PAGE_MARGIN, y);
  y += nameLines.length * 8;

  doc.setFont(FONT, "normal");
  doc.setFontSize(9);
  setColor(doc, COLOR_GRAY);
  if (data.practiceAddress) {
    doc.text(data.practiceAddress, PAGE_MARGIN, y);
    y += 4;
  }
  if (data.practicePhone) {
    doc.text(data.practicePhone, PAGE_MARGIN, y);
    y += 4;
  }
  y += 4;

  doc.setFont(FONT, "bold");
  doc.setFontSize(16);
  setColor(doc, COLOR_DARK);
  doc.text(pt("MEDICAL RECORD SUMMARY"), PAGE_MARGIN, y);

  y += 3;
  drawLine(doc, y);
  y += 8;

  // ---- Patient Info ---------------------------------------------------------
  sectionHeading(pt("Patient Information"));

  doc.setFont(FONT, "normal");
  doc.setFontSize(10);
  setColor(doc, COLOR_DARK);

  const patientFields: [string, string | undefined][] = [
    ["Name", data.patientName],
    ["Species", ptv(data.species)],
    ["Breed", data.breed],
    ["Sex", data.sex === undefined ? undefined : ptv(data.sex)],
    ["Date of Birth", data.dob],
    ["Color", data.color],
    ["Microchip", data.microchip],
  ];

  const colMid = PAGE_MARGIN + CONTENT_WIDTH / 2;
  let col = 0;
  for (const [label, value] of patientFields) {
    if (value === undefined) continue;
    const xPos = col === 0 ? PAGE_MARGIN : colMid;
    const labelText = `${pt(label)}: `;
    doc.setFont(FONT, "bold");
    doc.text(labelText, xPos, y);
    const labelW = doc.getTextWidth(labelText);
    doc.setFont(FONT, "normal");
    doc.text(value, xPos + labelW, y);
    col++;
    if (col === 2) {
      col = 0;
      y += 6;
    }
  }
  if (col !== 0) y += 6;

  // ---- Owner Info -----------------------------------------------------------
  sectionHeading(pt("Owner Information"));

  doc.setFont(FONT, "normal");
  doc.setFontSize(10);
  setColor(doc, COLOR_DARK);

  doc.setFont(FONT, "bold");
  doc.text(pt("Name: "), PAGE_MARGIN, y);
  doc.setFont(FONT, "normal");
  doc.text(data.clientName, PAGE_MARGIN + doc.getTextWidth(pt("Name: ")), y);
  y += 6;

  if (data.clientPhone) {
    doc.setFont(FONT, "bold");
    doc.text(pt("Phone: "), PAGE_MARGIN, y);
    doc.setFont(FONT, "normal");
    doc.text(
      data.clientPhone,
      PAGE_MARGIN + doc.getTextWidth(pt("Phone: ")),
      y,
    );
    y += 6;
  }
  if (data.clientEmail) {
    doc.setFont(FONT, "bold");
    doc.text(pt("Email: "), PAGE_MARGIN, y);
    doc.setFont(FONT, "normal");
    doc.text(
      data.clientEmail,
      PAGE_MARGIN + doc.getTextWidth(pt("Email: ")),
      y,
    );
    y += 6;
  }

  // ---- Allergies ------------------------------------------------------------
  if (data.allergies.length > 0) {
    sectionHeading(pt("Allergies"));

    doc.setFontSize(10);
    for (const allergy of data.allergies) {
      y = ensureSpace(doc, y, 8);
      // Highlight background for allergies
      const [ar, ag, ab] = hexToRgb("#fef2f2"); // light red
      doc.setFillColor(ar, ag, ab);
      doc.rect(PAGE_MARGIN, y - 4, CONTENT_WIDTH, 7, "F");

      doc.setFont(FONT, "bold");
      setColor(doc, "#dc2626");
      doc.text(allergy.allergen, PAGE_MARGIN + 2, y);
      doc.setFont(FONT, "normal");
      setColor(doc, COLOR_GRAY);
      doc.text(
        `(${ptv(allergy.severity)})`,
        PAGE_MARGIN + 2 + doc.getTextWidth(allergy.allergen + " "),
        y,
      );
      y += 5;
      if (allergy.reaction) {
        doc.setFontSize(8);
        writeWrappedText(
          pt("Reaction: {text}", { text: allergy.reaction }),
          PAGE_MARGIN + 2,
          CONTENT_WIDTH - 4,
          3.5,
        );
        doc.setFontSize(10);
      }
      y += 3;
    }
  }

  // ---- Active Problems ------------------------------------------------------
  if (data.problems.length > 0) {
    sectionHeading(pt("Active Problems"));

    doc.setFontSize(10);
    for (const problem of data.problems) {
      y = ensureSpace(doc, y, 8);
      doc.setFont(FONT, "normal");
      setColor(doc, COLOR_DARK);
      let text = `• ${problem.description}`;
      if (problem.onsetDate)
        text += pt(" (onset: {date})", { date: problem.onsetDate });
      doc.text(text, PAGE_MARGIN + 2, y);
      doc.setFont(FONT, "italic");
      setColor(doc, COLOR_GRAY);
      doc.text(`[${ptv(problem.status)}]`, PAGE_WIDTH - PAGE_MARGIN, y, {
        align: "right",
      });
      y += 6;
    }
  }

  // ---- Vaccination History --------------------------------------------------
  if (data.vaccinations.length > 0) {
    sectionHeading(pt("Vaccination History"));

    // Table header
    const vColName = PAGE_MARGIN;
    const vColDate = PAGE_MARGIN + CONTENT_WIDTH * 0.5;
    const vColNext = PAGE_WIDTH - PAGE_MARGIN;

    const [lr, lg, lb] = hexToRgb(COLOR_LIGHT_GRAY);
    doc.setFillColor(lr, lg, lb);
    doc.rect(PAGE_MARGIN, y - 4, CONTENT_WIDTH, 8, "F");
    doc.setFont(FONT, "bold");
    doc.setFontSize(9);
    setColor(doc, COLOR_DARK);
    doc.text(pt("Vaccine"), vColName + 2, y);
    doc.text(pt("Date Given"), vColDate, y);
    doc.text(pt("Next Due"), vColNext - 2, y, { align: "right" });
    y += 8;

    doc.setFont(FONT, "normal");
    for (const vax of data.vaccinations) {
      y = ensureSpace(doc, y, 7);
      setColor(doc, COLOR_DARK);
      doc.text(vax.name, vColName + 2, y);
      doc.text(vax.date, vColDate, y);
      setColor(doc, COLOR_GRAY);
      doc.text(vax.nextDue ?? "—", vColNext - 2, y, { align: "right" });
      y += 6;
    }
  }

  // ---- Recent SOAP Notes ----------------------------------------------------
  if (data.recentNotes.length > 0) {
    sectionHeading(pt("Recent SOAP Notes"));

    const notesToShow = data.recentNotes.slice(0, 5);
    for (const note of notesToShow) {
      y = ensureSpace(doc, y, 30);

      doc.setFont(FONT, "bold");
      doc.setFontSize(10);
      setColor(doc, COLOR_DARK);
      doc.text(
        note.imported
          ? pt("{date}  (Finalized imported record)", { date: note.date })
          : pt("{date}  (Finalized)", { date: note.date }),
        PAGE_MARGIN,
        y,
      );
      y += 6;

      doc.setFont(FONT, "normal");
      doc.setFontSize(8);
      setColor(doc, COLOR_GRAY);
      const author = note.authorName ?? pt("Unknown clinician");
      const attribution = note.imported
        ? pt("Imported by {author}", { author })
        : pt("Authored by {author}; finalized by {finalizer}", {
            author,
            finalizer: note.finalizerName ?? pt("Unknown clinician"),
          }) +
          (note.finalizedAt
            ? pt(" on {date}", { date: note.finalizedAt })
            : "");
      writeWrappedText(attribution, PAGE_MARGIN, CONTENT_WIDTH);
      y += 2;
      if (note.replacementForLabel) {
        doc.setFont(FONT, "bold");
        setColor(doc, COLOR_TEAL);
        writeWrappedText(
          pt("Signed replacement for retained {label}", {
            label: note.replacementForLabel,
          }),
          PAGE_MARGIN,
          CONTENT_WIDTH,
        );
        y += 2;
      }

      doc.setFontSize(9);
      const soapSections: [string, string | undefined][] = [
        ["S: ", soapSectionText(note.subjective)],
        ["O: ", soapSectionText(note.objective)],
        ["A: ", soapSectionText(note.assessment)],
        ["P: ", soapSectionText(note.plan)],
      ];

      for (const [prefix, content] of soapSections) {
        if (!content) continue;
        y = ensureSpace(doc, y, 10);
        doc.setFont(FONT, "bold");
        setColor(doc, COLOR_TEAL);
        doc.text(prefix, PAGE_MARGIN + 4, y);
        doc.setFont(FONT, "normal");
        setColor(doc, COLOR_DARK);
        writeWrappedText(content, PAGE_MARGIN + 14, CONTENT_WIDTH - 14);
        y += 2;
      }

      for (const addendum of note.addenda ?? []) {
        y = ensureSpace(doc, y, 14);
        doc.setFont(FONT, "bold");
        setColor(doc, COLOR_TEAL);
        writeWrappedText(
          pt("Addendum - {author}, {date}", {
            author: addendum.authorName,
            date: addendum.createdAt,
          }),
          PAGE_MARGIN + 4,
          CONTENT_WIDTH - 8,
          5,
        );
        doc.setFont(FONT, "normal");
        setColor(doc, COLOR_DARK);
        writeWrappedText(
          soapSectionText(addendum.content),
          PAGE_MARGIN + 4,
          CONTENT_WIDTH - 8,
        );
        y += 2;
      }

      y += 4;
      drawLine(doc, y);
      y += 4;
    }
  }

  // Invalidated clinical content stays excluded, while its durable correction
  // evidence remains visible to a downstream clinician reviewing the summary.
  if ((data.recordCorrections?.length ?? 0) > 0) {
    sectionHeading(pt("Record Corrections"));
    for (const correction of data.recordCorrections ?? []) {
      y = ensureSpace(doc, y, 18);
      doc.setFont(FONT, "bold");
      doc.setFontSize(9);
      setColor(doc, COLOR_DARK);
      writeWrappedText(
        correction.recordLabel,
        PAGE_MARGIN + 4,
        CONTENT_WIDTH - 8,
      );
      doc.setFont(FONT, "normal");
      setColor(doc, COLOR_GRAY);
      writeWrappedText(
        pt("Entered in error by {name} on {date}", {
          name: correction.correctedByName,
          date: correction.correctedAt,
        }),
        PAGE_MARGIN + 4,
        CONTENT_WIDTH - 8,
      );
      setColor(doc, COLOR_DARK);
      writeWrappedText(
        pt("Reason: {text}", { text: soapSectionText(correction.reason) }),
        PAGE_MARGIN + 4,
        CONTENT_WIDTH - 8,
      );
      if (correction.replacementLabel) {
        doc.setFont(FONT, "bold");
        setColor(doc, COLOR_TEAL);
        writeWrappedText(
          pt("Signed replacement: {label}", {
            label: correction.replacementLabel,
          }),
          PAGE_MARGIN + 4,
          CONTENT_WIDTH - 8,
        );
      }
      y += 3;
    }
  }

  // ---- Current Prescriptions ------------------------------------------------
  if (data.prescriptions.length > 0) {
    sectionHeading(pt("Current Prescriptions"));

    // Table header
    const pColMed = PAGE_MARGIN;
    const pColDose = PAGE_MARGIN + CONTENT_WIDTH * 0.35;
    const pColFreq = PAGE_MARGIN + CONTENT_WIDTH * 0.6;
    const pColStat = PAGE_WIDTH - PAGE_MARGIN;

    const [lr2, lg2, lb2] = hexToRgb(COLOR_LIGHT_GRAY);
    doc.setFillColor(lr2, lg2, lb2);
    doc.rect(PAGE_MARGIN, y - 4, CONTENT_WIDTH, 8, "F");
    doc.setFont(FONT, "bold");
    doc.setFontSize(9);
    setColor(doc, COLOR_DARK);
    doc.text(pt("Medication"), pColMed + 2, y);
    doc.text(pt("Dosage"), pColDose, y);
    doc.text(pt("Frequency"), pColFreq, y);
    doc.text(pt("Status"), pColStat - 2, y, { align: "right" });
    y += 8;

    doc.setFont(FONT, "normal");
    for (const rx of data.prescriptions) {
      y = ensureSpace(doc, y, 7);
      setColor(doc, COLOR_DARK);
      doc.text(rx.medication, pColMed + 2, y);
      doc.text(rx.dosage, pColDose, y);
      doc.text(rx.frequency, pColFreq, y);
      setColor(doc, COLOR_GRAY);
      doc.text(ptv(rx.status), pColStat - 2, y, { align: "right" });
      y += 6;
    }
  }

  // ---- Footer ---------------------------------------------------------------
  const pageCount = doc.getNumberOfPages();
  const generatedDate = data.generatedDate ?? formatGeneratedDateUtc();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFont(FONT, "italic");
    doc.setFontSize(8);
    setColor(doc, COLOR_GRAY);
    doc.text(
      pt("Generated on {date} — This document is for reference only", {
        date: generatedDate,
      }),
      PAGE_WIDTH / 2,
      pageHeight - 10,
      { align: "center" },
    );
    doc.text(
      pt("Page {n} of {total}", { n: i, total: pageCount }),
      PAGE_WIDTH - PAGE_MARGIN,
      pageHeight - 10,
      {
        align: "right",
      },
    );
  }

  return doc;
}

// ---------------------------------------------------------------------------
// 4. Vaccination Certificate
// ---------------------------------------------------------------------------

export interface VaccinationCertificateData {
  practiceName: string;
  practiceAddress?: string;
  practicePhone?: string;
  practiceEmail?: string;
  patientName: string;
  species: string;
  breed?: string;
  sex?: string;
  dob?: string;
  color?: string;
  clientName: string;
  vaccineName: string;
  administeredAt: string;
  nextDueDate?: string;
  manufacturer?: string;
  lotNumber?: string;
  generatedDate?: string;
}

export function generateVaccinationCertificatePdf(
  data: VaccinationCertificateData,
): jsPDF {
  const doc = new jsPDF();
  let y = PAGE_MARGIN;

  doc.setFont(FONT, "bold");
  doc.setFontSize(20);
  setColor(doc, COLOR_TEAL);
  doc.text(data.practiceName || pt("Veterinary Practice"), PAGE_MARGIN, y);
  y += 7;

  doc.setFont(FONT, "normal");
  doc.setFontSize(9);
  setColor(doc, COLOR_GRAY);
  if (data.practiceAddress) {
    doc.text(data.practiceAddress, PAGE_MARGIN, y);
    y += 4;
  }
  if (data.practicePhone) {
    doc.text(data.practicePhone, PAGE_MARGIN, y);
    y += 4;
  }
  if (data.practiceEmail) {
    doc.text(data.practiceEmail, PAGE_MARGIN, y);
    y += 4;
  }

  doc.setFont(FONT, "bold");
  doc.setFontSize(16);
  setColor(doc, COLOR_DARK);
  doc.text(
    pt("VACCINATION CERTIFICATE"),
    PAGE_WIDTH - PAGE_MARGIN,
    PAGE_MARGIN,
    {
      align: "right",
    },
  );

  y = Math.max(y, PAGE_MARGIN + 14) + 4;
  drawLine(doc, y);
  y += 10;

  doc.setFont(FONT, "bold");
  doc.setFontSize(12);
  setColor(doc, COLOR_TEAL);
  doc.text(pt("Patient"), PAGE_MARGIN, y);
  doc.text(pt("Owner"), PAGE_MARGIN + CONTENT_WIDTH / 2, y);
  y += 6;

  doc.setFont(FONT, "normal");
  doc.setFontSize(10);
  setColor(doc, COLOR_DARK);
  const patientLines = [
    data.patientName,
    [data.breed, ptv(data.species)].filter(Boolean).join(" / "),
    data.sex ? ptv(data.sex) : undefined,
    data.dob ? pt("DOB: {date}", { date: data.dob }) : undefined,
    data.color ? pt("Color: {text}", { text: data.color }) : undefined,
  ].filter(Boolean) as string[];
  doc.text(patientLines, PAGE_MARGIN, y);
  doc.text(data.clientName, PAGE_MARGIN + CONTENT_WIDTH / 2, y);
  y += Math.max(patientLines.length, 1) * 5 + 10;

  doc.setFont(FONT, "bold");
  doc.setFontSize(12);
  setColor(doc, COLOR_TEAL);
  doc.text(pt("Vaccination Record"), PAGE_MARGIN, y);
  y += 6;

  const rows: [string, string | undefined][] = [
    ["Vaccine", data.vaccineName],
    ["Administered", data.administeredAt],
    ["Next due", data.nextDueDate],
    ["Manufacturer", data.manufacturer],
    ["Lot number", data.lotNumber],
  ];

  doc.setFontSize(10);
  for (const [label, value] of rows) {
    if (!value) continue;
    y = ensureSpace(doc, y, 8);
    doc.setFont(FONT, "bold");
    setColor(doc, COLOR_DARK);
    doc.text(`${pt(label)}:`, PAGE_MARGIN, y);
    doc.setFont(FONT, "normal");
    doc.text(value, PAGE_MARGIN + 36, y);
    y += 7;
  }

  y += 8;
  drawLine(doc, y);
  y += 8;

  doc.setFont(FONT, "normal");
  doc.setFontSize(9);
  setColor(doc, COLOR_GRAY);
  const note = pt(
    "This certificate reflects the vaccination record currently available in the client portal.",
  );
  doc.text(wrapText(doc, note, CONTENT_WIDTH), PAGE_MARGIN, y);

  const generatedDate = data.generatedDate ?? formatGeneratedDateUtc();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont(FONT, "italic");
  doc.setFontSize(8);
  setColor(doc, COLOR_GRAY);
  doc.text(
    pt("Generated on {date}", { date: generatedDate }),
    PAGE_WIDTH / 2,
    pageHeight - 10,
    {
      align: "center",
    },
  );

  return doc;
}

export interface StaffVaccinationCertificateData {
  certificateId: string;
  generatedDate: string;
  practice: {
    name: string;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
  };
  owner: {
    name: string;
    address?: string | null;
    phone?: string | null;
  };
  patient: {
    name: string;
    species: string;
    breed?: string | null;
    sex?: string | null;
    dob?: string | null;
    color?: string | null;
    microchipNumber?: string | null;
    weightKg?: string | null;
  };
  vaccinations: Array<{
    vaccineName: string;
    productName?: string | null;
    administeredAt: string;
    nextDueDate?: string | null;
    manufacturer?: string | null;
    lotNumber?: string | null;
    administeredByName?: string | null;
  }>;
}

export interface RabiesVaccinationCertificateData extends Omit<
  StaffVaccinationCertificateData,
  "vaccinations"
> {
  vaccination: {
    vaccineName: string;
    productName: string;
    manufacturer: string;
    lotNumber: string;
    productExpirationDate: string;
    doseType: "initial" | "booster";
    licensedDurationMonths: number;
    rabiesTagNumber?: string | null;
    administeredAt: string;
    nextDueDate: string;
    administeredByName?: string | null;
    veterinarianName: string;
    veterinarianLicenseNumber: string;
  };
}

function drawCertificateHeader(
  doc: jsPDF,
  data: Pick<StaffVaccinationCertificateData, "practice" | "certificateId">,
  title: string,
): number {
  let y = PAGE_MARGIN;
  drawPawMark(doc, PAGE_MARGIN, y - 5, 13);
  doc.setFont(FONT, "bold");
  doc.setFontSize(18);
  setColor(doc, COLOR_TEAL);
  const practiceNameLines = wrapText(
    doc,
    data.practice.name || pt("Veterinary Practice"),
    CONTENT_WIDTH - 18,
  );
  doc.text(practiceNameLines, PAGE_MARGIN + 18, y);
  y += Math.max(practiceNameLines.length, 1) * 6;
  doc.setFont(FONT, "normal");
  doc.setFontSize(8);
  setColor(doc, COLOR_GRAY);
  const practiceLines = [
    data.practice.address,
    [data.practice.phone, data.practice.email].filter(Boolean).join(" • "),
  ].filter(Boolean) as string[];
  if (practiceLines.length > 0) {
    doc.text(practiceLines, PAGE_MARGIN + 18, y);
  }
  y += Math.max(practiceLines.length, 1) * 4 + 5;

  doc.setFont(FONT, "bold");
  doc.setFontSize(15);
  setColor(doc, COLOR_DARK);
  doc.text(title, PAGE_MARGIN, y);
  doc.setFont(FONT, "normal");
  doc.setFontSize(8);
  setColor(doc, COLOR_GRAY);
  doc.text(
    pt("Certificate ID: {id}", { id: data.certificateId }),
    PAGE_WIDTH - PAGE_MARGIN,
    y,
    { align: "right" },
  );
  y += 6;
  drawLine(doc, y);
  return y + 8;
}

function drawCertificateIdentity(
  doc: jsPDF,
  data: Pick<StaffVaccinationCertificateData, "owner" | "patient">,
  y: number,
): number {
  const rightX = PAGE_MARGIN + CONTENT_WIDTH / 2 + 4;
  doc.setFont(FONT, "bold");
  doc.setFontSize(11);
  setColor(doc, COLOR_TEAL);
  doc.text(pt("Patient"), PAGE_MARGIN, y);
  doc.text(pt("Owner"), rightX, y);
  y += 5;

  const patientLines = [
    data.patient.name,
    [ptv(data.patient.species), data.patient.breed].filter(Boolean).join(" / "),
    data.patient.sex
      ? pt("Sex: {text}", { text: ptv(data.patient.sex) })
      : undefined,
    data.patient.dob
      ? pt("DOB: {date}", { date: data.patient.dob })
      : undefined,
    data.patient.color
      ? pt("Color/markings: {text}", { text: data.patient.color })
      : undefined,
    data.patient.microchipNumber
      ? pt("Microchip: {text}", { text: data.patient.microchipNumber })
      : undefined,
    data.patient.weightKg
      ? pt("Weight: {n} kg", { n: data.patient.weightKg })
      : undefined,
  ].filter(Boolean) as string[];
  const ownerLines = [
    data.owner.name,
    ...(data.owner.address?.split("\n") ?? []),
    data.owner.phone
      ? pt("Phone: {text}", { text: data.owner.phone })
      : undefined,
  ].filter(Boolean) as string[];
  doc.setFont(FONT, "normal");
  doc.setFontSize(9);
  setColor(doc, COLOR_DARK);
  doc.text(patientLines, PAGE_MARGIN, y);
  doc.text(ownerLines, rightX, y);
  return y + Math.max(patientLines.length, ownerLines.length, 1) * 4.5 + 8;
}

function drawCertificateFooter(
  doc: jsPDF,
  certificateId: string,
  generatedDate: string,
): void {
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFont(FONT, "italic");
    doc.setFontSize(7.5);
    setColor(doc, COLOR_GRAY);
    doc.text(
      pt("Generated {date} • Certificate {id}", {
        date: generatedDate,
        id: certificateId,
      }),
      PAGE_MARGIN,
      pageHeight - 9,
    );
    doc.text(
      pt("Page {n} of {total}", { n: page, total: pageCount }),
      PAGE_WIDTH - PAGE_MARGIN,
      pageHeight - 9,
      {
        align: "right",
      },
    );
  }
}

export function generateVaccinationHistoryCertificatePdf(
  data: StaffVaccinationCertificateData,
): jsPDF {
  const doc = new jsPDF();
  let y = drawCertificateHeader(doc, data, pt("VACCINATION CERTIFICATE"));
  y = drawCertificateIdentity(doc, data, y);

  doc.setFont(FONT, "bold");
  doc.setFontSize(11);
  setColor(doc, COLOR_TEAL);
  doc.text(pt("Vaccination history"), PAGE_MARGIN, y);
  y += 6;

  const columns = [PAGE_MARGIN, 64, 94, 121, 148];
  const widths = [42, 28, 25, 25, 42];
  const drawTableHeader = (headerY: number) => {
    const headings = [
      "Vaccine / product",
      "Given",
      "Next due",
      "Lot",
      "Administered by",
    ];
    doc.setFillColor(...hexToRgb(COLOR_LIGHT_GRAY));
    doc.rect(PAGE_MARGIN, headerY - 4, CONTENT_WIDTH, 7, "F");
    doc.setFont(FONT, "bold");
    doc.setFontSize(7.5);
    setColor(doc, COLOR_DARK);
    headings.forEach((heading, index) =>
      doc.text(pt(heading), columns[index]!, headerY),
    );
    return headerY + 6;
  };
  y = drawTableHeader(y);

  doc.setFontSize(8);
  for (const vaccination of data.vaccinations) {
    const rowCells = [
      [vaccination.vaccineName, vaccination.productName]
        .filter(Boolean)
        .join(" / "),
      vaccination.administeredAt,
      vaccination.nextDueDate || "—",
      vaccination.lotNumber || "—",
      vaccination.administeredByName || "—",
    ];
    const wrapped = rowCells.map((value, index) =>
      wrapText(doc, value, widths[index]!),
    );
    const rowHeight =
      Math.max(...wrapped.map((lines) => lines.length), 1) * 3.8 + 3;
    if (y + rowHeight + 3 > doc.internal.pageSize.getHeight() - 20) {
      doc.addPage();
      y = PAGE_MARGIN;
      doc.setFont(FONT, "bold");
      doc.setFontSize(11);
      setColor(doc, COLOR_TEAL);
      doc.text(pt("Vaccination history (continued)"), PAGE_MARGIN, y);
      doc.setFont(FONT, "normal");
      doc.setFontSize(8);
      setColor(doc, COLOR_GRAY);
      doc.text(
        pt("Certificate ID: {id}", { id: data.certificateId }),
        PAGE_WIDTH - PAGE_MARGIN,
        y,
        { align: "right" },
      );
      y += 6;
      drawLine(doc, y);
      y = drawTableHeader(y + 8);
    }
    doc.setFont(FONT, "normal");
    setColor(doc, COLOR_DARK);
    wrapped.forEach((lines, index) => doc.text(lines, columns[index]!, y));
    y += rowHeight;
    drawLine(doc, y - 3.4);
  }

  y = ensureSpace(doc, y + 5, 14);
  doc.setFont(FONT, "normal");
  doc.setFontSize(8);
  setColor(doc, COLOR_GRAY);
  doc.text(
    wrapText(
      doc,
      pt(
        "This document is a record of vaccinations entered in the patient's chart as of the generated date.",
      ),
      CONTENT_WIDTH,
    ),
    PAGE_MARGIN,
    y,
  );
  drawCertificateFooter(doc, data.certificateId, data.generatedDate);
  return doc;
}

export function generateRabiesVaccinationCertificatePdf(
  data: RabiesVaccinationCertificateData,
): jsPDF {
  const doc = new jsPDF();
  let y = drawCertificateHeader(
    doc,
    data,
    pt("RABIES VACCINATION CERTIFICATE"),
  );
  y = drawCertificateIdentity(doc, data, y);

  doc.setFont(FONT, "bold");
  doc.setFontSize(11);
  setColor(doc, COLOR_TEAL);
  doc.text(pt("Rabies vaccination"), PAGE_MARGIN, y);
  y += 6;

  const durationLabel =
    data.vaccination.licensedDurationMonths % 12 === 0
      ? pt("{n} year", { n: data.vaccination.licensedDurationMonths / 12 })
      : pt("{n} months", { n: data.vaccination.licensedDurationMonths });
  const details: Array<[string, string]> = [
    ["Vaccine", data.vaccination.vaccineName],
    ["Product", data.vaccination.productName],
    ["Manufacturer", data.vaccination.manufacturer],
    ["Lot number", data.vaccination.lotNumber],
    ["Product expiration", data.vaccination.productExpirationDate],
    [
      "Dose",
      data.vaccination.doseType === "initial" ? pt("Initial") : pt("Booster"),
    ],
    ["Licensed duration", durationLabel],
    ["Date administered", data.vaccination.administeredAt],
    ["Next due", data.vaccination.nextDueDate],
    [
      "Rabies tag",
      data.vaccination.rabiesTagNumber ||
        pt("Not assigned (microchip listed above)"),
    ],
    [
      "Administered by",
      data.vaccination.administeredByName || pt("Not recorded"),
    ],
  ];
  const half = Math.ceil(details.length / 2);
  const rightX = PAGE_MARGIN + CONTENT_WIDTH / 2 + 4;
  const drawDetailsColumn = (
    rows: Array<[string, string]>,
    x: number,
    startY: number,
  ) => {
    let columnY = startY;
    rows.forEach(([label, value]) => {
      doc.setFont(FONT, "bold");
      doc.setFontSize(7.5);
      setColor(doc, COLOR_GRAY);
      doc.text(pt(label).toUpperCase(), x, columnY);
      columnY += 3.8;
      doc.setFont(FONT, "normal");
      doc.setFontSize(9);
      setColor(doc, COLOR_DARK);
      const lines = wrapText(doc, value, CONTENT_WIDTH / 2 - 8);
      doc.text(lines, x, columnY);
      columnY += Math.max(lines.length, 1) * 4 + 3;
    });
    return columnY;
  };
  y = Math.max(
    drawDetailsColumn(details.slice(0, half), PAGE_MARGIN, y),
    drawDetailsColumn(details.slice(half), rightX, y),
  );

  y = ensureSpace(doc, y + 6, 40);
  drawLine(doc, y);
  y += 8;
  doc.setFont(FONT, "bold");
  doc.setFontSize(10);
  setColor(doc, COLOR_DARK);
  doc.text(data.vaccination.veterinarianName, PAGE_MARGIN, y);
  doc.setFont(FONT, "normal");
  doc.setFontSize(8.5);
  doc.text(
    pt("Veterinarian • License {text}", {
      text: data.vaccination.veterinarianLicenseNumber,
    }),
    PAGE_MARGIN,
    y + 5,
  );
  doc.line(PAGE_MARGIN + 94, y + 4, PAGE_WIDTH - PAGE_MARGIN, y + 4);
  doc.setFontSize(7.5);
  setColor(doc, COLOR_GRAY);
  doc.text(pt("Veterinarian signature"), PAGE_MARGIN + 94, y + 8);

  y += 18;
  doc.setFont(FONT, "bold");
  doc.setFontSize(8);
  setColor(doc, COLOR_DARK);
  doc.text(
    pt("Routine vaccination record — not a travel health certificate"),
    PAGE_MARGIN,
    y,
  );
  doc.setFont(FONT, "normal");
  doc.setFontSize(7.5);
  setColor(doc, COLOR_GRAY);
  doc.text(
    wrapText(
      doc,
      pt(
        "A handwritten veterinarian signature may be required by the receiving authority. Travel and import documents can require separate accreditation, endorsement, and submission workflows.",
      ),
      CONTENT_WIDTH,
    ),
    PAGE_MARGIN,
    y + 4,
  );
  drawCertificateFooter(doc, data.certificateId, data.generatedDate);
  return doc;
}

// ---------------------------------------------------------------------------
// 5. Generic Report PDF
// ---------------------------------------------------------------------------

export type ReportPdfCell = string | number | null | undefined;

export interface ReportPdfData {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: ReportPdfCell[][];
  emptyMessage?: string;
  generatedDate?: string;
}

export function generateReportPdf(data: ReportPdfData): jsPDF {
  const doc = new jsPDF({
    orientation: data.columns.length > 4 ? "landscape" : "portrait",
  });
  const margin = 16;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const colWidth = contentWidth / Math.max(data.columns.length, 1);
  let y = margin;

  function addPageIfNeeded(needed: number) {
    if (y + needed <= pageHeight - 18) return;
    doc.addPage();
    y = margin;
    drawTableHeader();
  }

  function drawTableHeader() {
    const [r, g, b] = hexToRgb(COLOR_LIGHT_GRAY);
    doc.setFillColor(r, g, b);
    doc.rect(margin, y - 4, contentWidth, 8, "F");
    doc.setFont(FONT, "bold");
    doc.setFontSize(8);
    setColor(doc, COLOR_DARK);
    data.columns.forEach((column, index) => {
      doc.text(pt(column), margin + index * colWidth + 2, y);
    });
    y += 8;
  }

  doc.setFont(FONT, "bold");
  doc.setFontSize(18);
  setColor(doc, COLOR_TEAL);
  doc.text(data.title, margin, y);
  y += 7;

  if (data.subtitle) {
    doc.setFont(FONT, "normal");
    doc.setFontSize(9);
    setColor(doc, COLOR_GRAY);
    doc.text(data.subtitle, margin, y);
    y += 5;
  }

  const [reportLineR, reportLineG, reportLineB] = hexToRgb(COLOR_LIGHT_GRAY);
  doc.setDrawColor(reportLineR, reportLineG, reportLineB);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 8;

  if (data.rows.length === 0) {
    doc.setFont(FONT, "italic");
    doc.setFontSize(10);
    setColor(doc, COLOR_GRAY);
    doc.text(data.emptyMessage ?? pt("No report data available."), margin, y);
  } else {
    drawTableHeader();
    doc.setFont(FONT, "normal");
    doc.setFontSize(8);

    for (const row of data.rows) {
      const cellLines = data.columns.map((_, index) =>
        wrapText(doc, String(row[index] ?? ""), colWidth - 4),
      );
      const rowHeight =
        Math.max(...cellLines.map((lines) => lines.length), 1) * 4 + 4;
      addPageIfNeeded(rowHeight);
      setColor(doc, COLOR_DARK);
      cellLines.forEach((lines, index) => {
        doc.text(lines, margin + index * colWidth + 2, y);
      });
      y += rowHeight;
    }
  }

  const generatedDate = data.generatedDate ?? formatGeneratedDateUtc();
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont(FONT, "italic");
    doc.setFontSize(8);
    setColor(doc, COLOR_GRAY);
    doc.text(
      pt("Generated on {date}", { date: generatedDate }),
      pageWidth / 2,
      pageHeight - 8,
      {
        align: "center",
      },
    );
    doc.text(
      pt("Page {n} of {total}", { n: i, total: pageCount }),
      pageWidth - margin,
      pageHeight - 8,
      {
        align: "right",
      },
    );
  }

  return doc;
}

// ---------------------------------------------------------------------------
// 6. Discharge Instructions
// ---------------------------------------------------------------------------

export interface DischargeInstructionsData {
  practiceName: string;
  practicePhone?: string;
  patientName: string;
  species: string;
  clientName: string;
  visitDate: string;
  doctorName?: string;
  diagnosis?: string;
  medications: Array<{
    name: string;
    dosage: string;
    frequency: string;
    instructions?: string;
  }>;
  instructions: string[];
  followUpDate?: string;
  followUpNotes?: string;
  restrictions?: string[];
  emergencyNotes?: string;
}

export function generateDischargeInstructions(
  data: DischargeInstructionsData,
): jsPDF {
  const doc = new jsPDF();
  let y = PAGE_MARGIN;

  // Header
  doc.setFont(FONT, "bold");
  doc.setFontSize(16);
  setColor(doc, COLOR_TEAL);
  doc.text(data.practiceName || pt("Veterinary Practice"), PAGE_MARGIN, y);
  y += 6;

  if (data.practicePhone) {
    doc.setFont(FONT, "normal");
    doc.setFontSize(9);
    setColor(doc, COLOR_GRAY);
    doc.text(data.practicePhone, PAGE_MARGIN, y);
    y += 4;
  }
  y += 4;

  // Title
  doc.setFont(FONT, "bold");
  doc.setFontSize(18);
  setColor(doc, COLOR_DARK);
  doc.text(pt("DISCHARGE INSTRUCTIONS"), PAGE_MARGIN, y);
  y += 10;
  drawLine(doc, y);
  y += 8;

  // Patient & Visit Info
  doc.setFontSize(10);
  doc.setFont(FONT, "bold");
  setColor(doc, COLOR_DARK);
  doc.text(pt("Patient:"), PAGE_MARGIN, y);
  doc.setFont(FONT, "normal");
  doc.text(`${data.patientName} (${ptv(data.species)})`, PAGE_MARGIN + 22, y);

  doc.setFont(FONT, "bold");
  doc.text(pt("Owner:"), PAGE_WIDTH / 2, y);
  doc.setFont(FONT, "normal");
  doc.text(data.clientName, PAGE_WIDTH / 2 + 20, y);
  y += 6;

  doc.setFont(FONT, "bold");
  doc.text(pt("Visit Date:"), PAGE_MARGIN, y);
  doc.setFont(FONT, "normal");
  doc.text(data.visitDate, PAGE_MARGIN + 28, y);

  if (data.doctorName) {
    doc.setFont(FONT, "bold");
    doc.text(pt("Doctor:"), PAGE_WIDTH / 2, y);
    doc.setFont(FONT, "normal");
    doc.text(data.doctorName, PAGE_WIDTH / 2 + 20, y);
  }
  y += 10;

  // Diagnosis
  if (data.diagnosis) {
    drawLine(doc, y);
    y += 6;
    doc.setFont(FONT, "bold");
    doc.setFontSize(12);
    setColor(doc, COLOR_DARK);
    doc.text(pt("Diagnosis"), PAGE_MARGIN, y);
    y += 6;
    doc.setFont(FONT, "normal");
    doc.setFontSize(10);
    const diagLines = wrapText(doc, data.diagnosis, CONTENT_WIDTH);
    doc.text(diagLines, PAGE_MARGIN, y);
    y += diagLines.length * 5 + 6;
  }

  // Medications
  if (data.medications.length > 0) {
    y = ensureSpace(doc, y, 30);
    drawLine(doc, y);
    y += 6;
    doc.setFont(FONT, "bold");
    doc.setFontSize(12);
    setColor(doc, COLOR_DARK);
    doc.text(pt("Medications"), PAGE_MARGIN, y);
    y += 8;

    for (const med of data.medications) {
      y = ensureSpace(doc, y, 20);
      doc.setFont(FONT, "bold");
      doc.setFontSize(10);
      doc.text(`${med.name} — ${med.dosage}`, PAGE_MARGIN + 4, y);
      y += 5;
      doc.setFont(FONT, "normal");
      setColor(doc, COLOR_GRAY);
      doc.text(
        pt("Frequency: {text}", { text: med.frequency }),
        PAGE_MARGIN + 4,
        y,
      );
      y += 5;
      if (med.instructions) {
        const instrLines = wrapText(doc, med.instructions, CONTENT_WIDTH - 8);
        setColor(doc, COLOR_DARK);
        doc.text(instrLines, PAGE_MARGIN + 4, y);
        y += instrLines.length * 5;
      }
      y += 4;
    }
  }

  // Care Instructions
  if (data.instructions.length > 0) {
    y = ensureSpace(doc, y, 20);
    drawLine(doc, y);
    y += 6;
    doc.setFont(FONT, "bold");
    doc.setFontSize(12);
    setColor(doc, COLOR_DARK);
    doc.text(pt("Care Instructions"), PAGE_MARGIN, y);
    y += 8;

    doc.setFont(FONT, "normal");
    doc.setFontSize(10);
    for (const instruction of data.instructions) {
      y = ensureSpace(doc, y, 10);
      const lines = wrapText(doc, `• ${instruction}`, CONTENT_WIDTH - 4);
      doc.text(lines, PAGE_MARGIN + 4, y);
      y += lines.length * 5 + 2;
    }
    y += 4;
  }

  // Restrictions
  if (data.restrictions && data.restrictions.length > 0) {
    y = ensureSpace(doc, y, 20);
    drawLine(doc, y);
    y += 6;
    doc.setFont(FONT, "bold");
    doc.setFontSize(12);
    setColor(doc, COLOR_DARK);
    doc.text(pt("Restrictions"), PAGE_MARGIN, y);
    y += 8;

    doc.setFont(FONT, "normal");
    doc.setFontSize(10);
    for (const restriction of data.restrictions) {
      y = ensureSpace(doc, y, 10);
      const lines = wrapText(doc, `• ${restriction}`, CONTENT_WIDTH - 4);
      doc.text(lines, PAGE_MARGIN + 4, y);
      y += lines.length * 5 + 2;
    }
    y += 4;
  }

  // Follow-up
  if (data.followUpDate || data.followUpNotes) {
    y = ensureSpace(doc, y, 20);
    drawLine(doc, y);
    y += 6;
    doc.setFont(FONT, "bold");
    doc.setFontSize(12);
    setColor(doc, COLOR_DARK);
    doc.text(pt("Follow-Up"), PAGE_MARGIN, y);
    y += 7;

    doc.setFontSize(10);
    if (data.followUpDate) {
      doc.setFont(FONT, "bold");
      doc.text(pt("Scheduled:"), PAGE_MARGIN + 4, y);
      doc.setFont(FONT, "normal");
      doc.text(data.followUpDate, PAGE_MARGIN + 30, y);
      y += 6;
    }
    if (data.followUpNotes) {
      doc.setFont(FONT, "normal");
      const lines = wrapText(doc, data.followUpNotes, CONTENT_WIDTH - 8);
      doc.text(lines, PAGE_MARGIN + 4, y);
      y += lines.length * 5;
    }
    y += 6;
  }

  // Emergency notes
  if (data.emergencyNotes) {
    y = ensureSpace(doc, y, 25);
    drawLine(doc, y);
    y += 6;
    const [r, g, b] = hexToRgb("#dc2626");
    doc.setTextColor(r, g, b);
    doc.setFont(FONT, "bold");
    doc.setFontSize(11);
    doc.text(pt("WHEN TO SEEK EMERGENCY CARE"), PAGE_MARGIN, y);
    y += 7;
    doc.setFont(FONT, "normal");
    doc.setFontSize(10);
    setColor(doc, COLOR_DARK);
    const emergLines = wrapText(doc, data.emergencyNotes, CONTENT_WIDTH);
    doc.text(emergLines, PAGE_MARGIN, y);
  }

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont(FONT, "italic");
  doc.setFontSize(8);
  setColor(doc, COLOR_GRAY);
  doc.text(
    pt("If you have any questions or concerns, please contact our office."),
    PAGE_WIDTH / 2,
    pageHeight - 15,
    { align: "center" },
  );
  if (data.practicePhone) {
    doc.text(data.practicePhone, PAGE_WIDTH / 2, pageHeight - 10, {
      align: "center",
    });
  }

  return doc;
}
