import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { jsPDF } from "jspdf";

/**
 * Renders every PDF of the Japanese build. Set PDF_JA_OUT=<dir> to keep the
 * files and look at them.
 */
const OUT = process.env.PDF_JA_OUT;
const practice = {
  name: "みほん動物病院",
  address: "愛知県名古屋市中区見本町1-2-3",
  phone: "052-000-0000",
  email: "info@example.jp",
};
let pdf: typeof import("@/lib/pdf");
const drawn: string[] = [];

function finish(name: string, doc: jsPDF): string {
  const bytes = Buffer.from(doc.output("arraybuffer"));
  expect(bytes.toString("latin1")).toContain("IPAexGothic");
  if (OUT) {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `${name}.pdf`), bytes);
  }
  const text = drawn.join("\n");
  drawn.length = 0;
  return text;
}

/** Latin words that belong on a Japanese page (data, units, abbreviations). */
const ALLOWED =
  /^(SOAP|SKU|ID|kg|mg|ml|mL|https?|info|example|jp|ABC|S|O|A|P|ALT|SNS|JPY)$/;
function expectNoEnglish(text: string) {
  const words = (text.match(/[A-Za-z]{2,}/g) ?? []).filter(
    (word) => !ALLOWED.test(word),
  );
  expect(words).toEqual([]);
}

describe("PDFs of the Japanese build", () => {
  beforeAll(async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_OPENVPM_LANGUAGE", "ja");
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("fetch", async () => {
      const font = readFileSync(join(process.cwd(), "public/fonts/ipaexg.ttf"));
      return new Response(new Uint8Array(font));
    });
    const { jsPDF: Ctor } = await import("jspdf");
    pdf = await import("@/lib/pdf");
    // jsPDF adds text() per instance; observe it through the addFonts hook.
    (Ctor.API as unknown as { events: unknown[] }).events.push([
      "addFonts",
      function (this: jsPDF) {
        const original = this.text.bind(this) as (...args: unknown[]) => jsPDF;
        (this as unknown as { text: unknown }).text = (...args: unknown[]) => {
          drawn.push(...([] as string[]).concat(args[0] as string | string[]));
          return original(...args);
        };
      },
    ]);
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("invoice and estimate", () => {
    for (const status of [
      "sent",
      "paid",
      "partial",
      "overdue",
      "void",
      "draft",
      "estimate",
    ]) {
      const text = finish(
        `invoice-${status}`,
        pdf.generateInvoicePdf({
          practiceName: practice.name,
          practiceAddress: practice.address,
          practicePhone: practice.phone,
          clientName: "佐藤 花子",
          clientAddress: "愛知県名古屋市千種区見本2-3",
          patientName: "ポチ",
          invoiceDate: "2026/12/27",
          dueDate: "2027/01/10",
          status,
          items: [
            {
              description: "再診料",
              quantity: 1,
              unitPrice: "￥800",
              total: "￥800",
            },
            {
              description: "血液検査（生化学10項目）",
              quantity: 1,
              unitPrice: "￥6,500",
              total: "￥6,500",
            },
          ],
          subtotal: "￥7,300",
          tax: "￥730",
          total: "￥8,030",
          paidAmount: "￥3,000",
          balanceDue: "￥5,030",
        }),
      );
      expectNoEnglish(text);
      expect(text).toContain("消費税");
      expect(text).not.toContain("税区分");
    }
  });

  it("prescription label", () => {
    const text = finish(
      "label",
      pdf.generatePrescriptionLabelPdf({
        practiceName: practice.name,
        practicePhone: practice.phone,
        patientName: "ポチ",
        clientName: "佐藤 花子",
        species: "canine",
        medicationName: "アモキシシリン 100mg 錠",
        dosage: "1錠",
        frequency: "1日2回",
        instructions:
          "食後に与えてください。症状がよくなっても、処方された分は最後まで飲ませてください。吐いたときは病院へ連絡してください。",
        prescribedBy: "鈴木 一郎",
        startDate: "2026/12/27",
        quantity: "14",
        refillsRemaining: 1,
      }),
    );
    expectNoEnglish(text);
  });

  it("keeps the whole label on 4 x 2 inch stock, however long the directions are", () => {
    const instructions =
      "食後に与えてください。症状がよくなっても、処方された分は最後まで飲ませてください。吐いたときは病院へ連絡してください。".repeat(
        5,
      ) + "ここまで読めること。";
    const doc = pdf.generatePrescriptionLabelPdf({
      practiceName: "みほん動物病院・みほん動物医療センター名古屋中央分院・夜間救急窓口",
      practicePhone: practice.phone,
      patientName: "ジョセフィーヌ・ド・ラ・ポンパドゥール三世",
      clientName: "勅使河原 小百合",
      species: "canine",
      medicationName:
        "アモキシシリン・クラブラン酸カリウム配合錠 250mg（動物用・犬猫用チュアブル）",
      dosage: "1錠",
      frequency: "1日2回",
      instructions,
      prescribedBy: "鈴木 一郎",
      startDate: "2026/12/27",
      quantity: "14",
      refillsRemaining: 1,
    });
    expect(doc.internal.pageSize.getWidth()).toBeCloseTo(101.6, 1);
    expect(doc.internal.pageSize.getHeight()).toBeCloseTo(50.8, 1);
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    const text = finish("label-long", doc);
    expect(text.replace(/\n/g, "")).toContain("ここまで読めること。");
    // Every sheet says whose medication it is.
    expect(text.match(/ジョセフィーヌ/g)?.length).toBe(doc.getNumberOfPages());
  });

  it("medical summary", () => {
    const text = finish(
      "summary",
      pdf.generateMedicalSummaryPdf({
        practiceName: practice.name,
        practicePhone: practice.phone,
        patientName: "ポチ",
        species: "canine",
        breed: "柴犬",
        sex: "male_neutered",
        dob: "2020-04-01",
        color: "赤",
        microchip: "392000000000001",
        clientName: "佐藤 花子",
        clientPhone: "090-0000-0000",
        clientEmail: "info@example.jp",
        allergies: [
          {
            allergen: "ペニシリン",
            severity: "severe",
            reaction: "じんましんと顔の腫れ",
          },
        ],
        problems: [
          {
            description: "アトピー性皮膚炎",
            status: "active",
            onsetDate: "2024-05-01",
          },
        ],
        vaccinations: [
          {
            name: "混合ワクチン5種",
            date: "2026年4月1日",
            nextDue: "2027年4月1日",
          },
        ],
        recentNotes: [
          {
            date: "2026年12月20日",
            subjective:
              "2日前から耳をかゆがる。食欲はあり、元気もある。散歩のときに頭を振ることが増えたとのこと。",
            objective: "体温 38.6度。左の外耳道に発赤と耳垢。",
            assessment: "外耳炎（左）",
            plan: "耳の洗浄と点耳薬。2週間後に再診。",
            authorName: "鈴木 一郎",
            finalizerName: "鈴木 一郎",
            finalizedAt: "2026年12月20日 15:10",
            replacementForLabel: "2026年12月19日 の診療記録",
            addenda: [
              {
                content: "電話で経過を確認。かゆみは減った。",
                authorName: "田中 恵",
                createdAt: "2026年12月23日 10:00",
              },
            ],
          },
          {
            date: "2026年11月1日",
            subjective: "定期の健診",
            imported: true,
            authorName: "田中 恵",
          },
        ],
        recordCorrections: [
          {
            recordLabel: "2026年12月19日 の診療記録",
            reason: "別の患者の記録を入力した",
            correctedByName: "鈴木 一郎",
            correctedAt: "2026年12月20日 15:00",
            replacementLabel: "2026年12月20日 の診療記録",
          },
        ],
        prescriptions: [
          {
            medication: "点耳薬",
            dosage: "3滴",
            frequency: "1日2回",
            status: "active",
          },
        ],
      }),
    );
    expectNoEnglish(text);
  });

  it("vaccination certificates", () => {
    expectNoEnglish(
      finish(
        "portal-certificate",
        pdf.generateVaccinationCertificatePdf({
          practiceName: practice.name,
          practiceAddress: practice.address,
          practicePhone: practice.phone,
          patientName: "ポチ",
          species: "canine",
          breed: "柴犬",
          sex: "male neutered",
          dob: "2020年4月1日",
          color: "赤",
          clientName: "佐藤 花子",
          vaccineName: "混合ワクチン5種",
          administeredAt: "2026年4月1日",
          nextDueDate: "2027年4月1日",
          manufacturer: "見本製薬",
          lotNumber: "ABC-123",
        }),
      ),
    );
    const base = {
      certificateId: "12345678",
      generatedDate: "2026年12月27日",
      practice,
      owner: {
        name: "佐藤 花子",
        address: "愛知県名古屋市千種区見本2-3",
        phone: "090-0000-0000",
      },
      patient: {
        name: "ポチ",
        species: "canine",
        breed: "柴犬",
        sex: "オス（去勢済み）",
        dob: "2020年4月1日",
        color: "赤",
        microchipNumber: "392000000000001",
        weightKg: "9.8",
      },
    };
    expectNoEnglish(
      finish(
        "history-certificate",
        pdf.generateVaccinationHistoryCertificatePdf({
          ...base,
          vaccinations: Array.from({ length: 32 }, (_, i) => ({
            vaccineName: `混合ワクチン5種（${i + 1}回目）`,
            productName: "見本ワクチン",
            administeredAt: "2026年4月1日",
            nextDueDate: "2027年4月1日",
            lotNumber: "ABC-123",
            administeredByName: "鈴木 一郎",
          })),
        }),
      ),
    );
    expectNoEnglish(
      finish(
        "rabies-certificate",
        pdf.generateRabiesVaccinationCertificatePdf({
          ...base,
          vaccination: {
            vaccineName: "狂犬病ワクチン",
            productName: "見本狂犬病ワクチン",
            manufacturer: "見本製薬",
            lotNumber: "ABC-123",
            productExpirationDate: "2027年12月31日",
            doseType: "booster",
            licensedDurationMonths: 12,
            administeredAt: "2026年4月1日",
            nextDueDate: "2027年4月1日",
            administeredByName: "鈴木 一郎",
            veterinarianName: "鈴木 一郎",
            veterinarianLicenseNumber: "00000",
          },
        }),
      ),
    );
  });

  it("report and discharge instructions", () => {
    expectNoEnglish(
      finish(
        "report",
        pdf.generateReportPdf({
          title: "在庫アラートレポート",
          columns: [
            "Section",
            "Product",
            "SKU",
            "Stock",
            "Reorder Point",
            "Expiration",
          ],
          rows: [["在庫が少ない", "点耳薬", "ABC-1", 2, 10, ""]],
        }),
      ),
    );
    expectNoEnglish(
      finish(
        "report-empty",
        pdf.generateReportPdf({
          title: "売上",
          columns: ["Metric", "Period", "Amount"],
          rows: [],
        }),
      ),
    );
    expectNoEnglish(
      finish(
        "discharge",
        pdf.generateDischargeInstructions({
          practiceName: practice.name,
          practicePhone: practice.phone,
          patientName: "ポチ",
          species: "canine",
          clientName: "佐藤 花子",
          visitDate: "12月27日(日) 10:00",
          doctorName: "鈴木 一郎",
          diagnosis:
            "外耳炎（左）。耳の中が赤く、耳垢がたまっていました。洗浄をして、薬を入れています。",
          medications: [
            {
              name: "点耳薬",
              dosage: "3滴",
              frequency: "1日2回",
              instructions: "耳の付け根を軽くもんでください。",
            },
          ],
          instructions: [
            "耳に水が入らないようにしてください。",
            "首輪は、かゆみが治まるまで着けたままにしてください。外すと耳をかいて、傷が広がることがあります。",
          ],
          restrictions: ["シャンプーは2週間控えてください。"],
          followUpDate: "2027年1月10日",
          followUpNotes: "耳の中の状態を確認します。",
          emergencyNotes:
            "頭が傾いたまま戻らない、ふらつく、強く痛がるときは、すぐに連絡してください。",
        }),
      ),
    );
  });
});
