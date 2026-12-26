import { describe, expect, it } from "vitest";
import { evaluatePrescriptionSafety, medicationNamesMatch } from "../prescription-safety";
import { isRabiesVaccineName } from "../vaccination-policy";

describe("Japanese medication names", () => {
  it.each([
    ["アモキシシリン", "アモキシシリン"],
    ["アモキシシリン錠250mg", "アモキシシリン"],
    ["ｱﾓｷｼｼﾘﾝ 250mg", "アモキシシリン"],
    ["あもきししりん", "アモキシシリン"],
    ["セファゾリンナトリウム注射用", "セファゾリン"],
    ["アモキシシリン（Amoxicillin）", "amoxicillin 250 mg"],
    ["ペニシリンG", "ペニシリン系抗生物質"],
    ["甘草エキス", "甘草"],
  ])("matches %s and %s", (a, b) => {
    expect(medicationNamesMatch(a, b)).toBe(true);
    expect(medicationNamesMatch(b, a)).toBe(true);
  });

  it.each([
    ["アモキシシリン 250 mg", "メロキシカム 250 mg"],
    ["アモキシシリン錠250mg", "ドキシサイクリン錠250mg"],
    ["Meloxicam 250", "Carprofen 250"],
    ["ゲンタマイシン軟膏", "ベタメタゾン軟膏"],
    ["エンロフロキサシン注射液", "マロピタント注射液"],
    ["アモキシシリン", ""],
    ["250", "250"],
    // Japanese and English names of one drug are not linked; both must be written.
    ["アモキシシリン", "Amoxicillin"],
  ])("does not match %s and %s", (a, b) => {
    expect(medicationNamesMatch(a, b)).toBe(false);
  });

  it("warns about a recorded allergy written in Japanese", () => {
    const result = evaluatePrescriptionSafety({
      medicationName: "アモキシシリン錠 250mg",
      allergies: [{ allergen: "アモキシシリン", severity: "severe" }],
      activePrescriptions: [],
      interactions: [],
    });
    expect(result.requiresOverride).toBe(true);
    expect(result.warnings).toHaveLength(1);
  });
});

describe("rabies vaccine names", () => {
  it("recognizes Japanese and English names", () => {
    for (const name of ["狂犬病", "狂犬病ワクチン", "犬用狂犬病ワクチン（不活化）", "Rabies", "Rabies 3-year"]) {
      expect(isRabiesVaccineName(name)).toBe(true);
    }
    for (const name of ["混合ワクチン", "DHPP", "rabiesx"]) expect(isRabiesVaccineName(name)).toBe(false);
  });
});
