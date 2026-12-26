import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SIGNATURE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const input = {
  documentId: "11111111-1111-4111-8111-111111111111",
  practiceId: "22222222-2222-4222-8222-222222222222",
  patientId: "33333333-3333-4333-8333-333333333333",
  title: "手術・麻酔の同意書",
  bodyText:
    "私はこのペットの飼い主です。\n\n手術・処置の内容：避妊手術（高橋・﨑山・邊見）\n" +
    "途中で予想していなかったことが見つかったときは、獣医師の判断で治療することに同意します。待っても安全なときは、病院は先に私へ連絡します。",
  signerName: "渡邊 花子",
  signedAtIso: "2026-12-26T15:04:05.000Z",
  signaturePngDataUrl: SIGNATURE,
};
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

describe("Japanese deployment", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_OPENVPM_LANGUAGE", "ja");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("claims new signings with the Japanese renderer and embeds the typeface", async () => {
    const m = await import("../consent-pdf-ja");
    expect(m.CURRENT_CONSENT_PDF_RENDERER).toBe("consent-pdf-v3-ja");
    const pdf = m.buildConsentPdfForVersion("consent-pdf-v3-ja", {
      ...input,
      signerAttestation: m.signerAttestationForVersion("consent-pdf-v3-ja"),
    });
    const raw = pdf.toString("latin1");
    expect(raw).toContain("IPAexGothic");
    expect(raw).toContain("/FontFile2");
    expect(raw).toContain("D:20261226150405+00'00'");
  });

  it("renders identical bytes on a retry", async () => {
    const m = await import("../consent-pdf-ja");
    const args = { ...input, signerAttestation: "確認" };
    const first = sha(m.buildConsentPdfV3Ja(args));
    vi.resetModules();
    const again = await import("../consent-pdf-ja");
    expect(sha(again.buildConsentPdfV3Ja(args))).toBe(first);
  });

  it("keeps v2 bytes and English attestation for signings already claimed as v2", async () => {
    const m = await import("../consent-pdf-ja");
    const attestation = m.signerAttestationForVersion("consent-pdf-v2");
    expect(attestation).toMatch(/^I confirm that I am this pet's owner/);
    const args = {
      ...input,
      title: "Consent",
      bodyText: "Body",
      signerName: "A B",
      signerAttestation: attestation,
    };
    const before = sha(m.buildConsentPdfForVersion("consent-pdf-v2", args));
    m.buildConsentPdfV3Ja(args);
    expect(sha(m.buildConsentPdfForVersion("consent-pdf-v2", args))).toBe(
      before,
    );
    vi.stubEnv("NEXT_PUBLIC_OPENVPM_LANGUAGE", "en");
    vi.resetModules();
    const en = await import("../consent-pdf-ja");
    expect(sha(en.buildConsentPdfForVersion("consent-pdf-v2", args))).toBe(
      before,
    );
    expect(en.CURRENT_CONSENT_PDF_RENDERER).toBe("consent-pdf-v2");
  });

  it("seeds Japanese starter forms and blocks unfilled ones", async () => {
    const lib = await import("../consent-form-library");
    const tpl = await import("../consent-template");
    expect(lib.STARTER_CONSENT_FORMS.map((f) => f.slug)).toEqual(
      lib.CONSENT_FORM_LIBRARY.map((f) => f.slug),
    );
    for (const form of lib.STARTER_CONSENT_FORMS) {
      expect(form.title.length).toBeLessThanOrEqual(
        tpl.CONSENT_TITLE_MAX_LENGTH,
      );
      expect(tpl.hasUnresolvedConsentPlaceholders(form.body)).toBe(
        /____|スタッフ：/.test(form.body),
      );
      // every blank is filled but the staff note is left: still blocked
      if (form.body.includes("スタッフ：")) {
        expect(
          tpl.hasUnresolvedConsentPlaceholders(
            form.body.replaceAll("____", "記入済み"),
          ),
        ).toBe(true);
      }
    }
  });

  it("replaces only untouched English starter forms", async () => {
    const lib = await import("../consent-form-library");
    const seed = lib.CONSENT_FORM_LIBRARY[1]!;
    expect(lib.untouchedEnglishStarterReplacement(seed)?.title).toBe(
      "手術・麻酔の同意書",
    );
    expect(
      lib.untouchedEnglishStarterReplacement({
        ...seed,
        body: seed.body + "\nOur clinic",
      }),
    ).toBeNull();
    expect(
      lib.untouchedEnglishStarterReplacement({
        slug: "own",
        title: "a",
        body: "b",
      }),
    ).toBeNull();
  });

  it("wraps without stranding punctuation at the start of a line", async () => {
    const { jsPDF } = await import("jspdf");
    const { loadConsentPdfFont } = await import("../consent-pdf-ja");
    const { wrapJapaneseText } = await import("@/lib/pdf-wrap-ja");
    const doc = new jsPDF();
    doc.addFileToVFS("f.ttf", loadConsentPdfFont());
    doc.addFont("f.ttf", "F", "normal");
    doc.setFont("F", "normal");
    doc.setFontSize(11);
    const text =
      "麻酔と手術には危険があり、まれに命にかかわることを、理解しています。（説明を受けました。）".repeat(
        4,
      );
    for (let width = 30; width < 120; width += 7) {
      const lines = wrapJapaneseText(doc, text, width);
      expect(lines.join("")).toBe(text);
      for (const line of lines) {
        expect("、。）").not.toContain(line[0]);
        expect(doc.getTextWidth(line)).toBeLessThanOrEqual(width + 0.01);
      }
    }
  });
});
