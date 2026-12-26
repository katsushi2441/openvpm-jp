import { tx, txv } from "@/lib/i18n";
export type SafetySeverity = "minor" | "moderate" | "major";

export type PrescriptionSafetyWarning = {
  type: "allergy" | "interaction";
  severity: SafetySeverity;
  title: string;
  message: string;
  requiresOverride: boolean;
};

export type AllergyForSafety = {
  allergen: string;
  severity: string | null;
  reaction?: string | null;
};

export type ActivePrescriptionForSafety = {
  medicationName: string;
};

export type DrugInteractionForSafety = {
  drugA: string;
  drugB: string;
  severity: SafetySeverity;
  description?: string | null;
};

const LETTER = /\p{L}/u;

/**
 * Lowercase words separated by single spaces. Letters of every script are kept,
 * so a Japanese name is compared the same way as an English one. Full-width
 * characters and hiragana are folded ("ｱﾓｷｼｼﾘﾝ" and "あもきししりん" are "アモキシシリン").
 */
export function normalizeMedicationName(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u3041-\u3096]/g, (kana) =>
      String.fromCharCode(kana.charCodeAt(0) + 0x60),
    )
    .replace(/[^\p{L}\p{M}\p{N}ー]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// Dose forms and salts: sharing only one of these does not make two drugs the same.
const JAPANESE_GENERIC_WORDS = new Set([
  "ワクチン", "シロップ", "カプセル", "ドライシロップ", "クリーム", "ローション", "スプレー", "シャンプー", "ゲル", "チュアブル",
  "ナトリウム", "カリウム", "カルシウム", "マグネシウム", "エステル", "アレルギー", "アレルゲン", "ジェネリック",
  "注射", "注射液", "注射用", "点眼", "点眼液", "点耳", "点耳薬", "軟膏", "錠剤", "細粒", "顆粒", "散剤", "内服", "内服液", "液剤", "外用", "外用薬", "粉末",
  "塩酸", "塩酸塩", "硫酸", "硫酸塩", "酢酸", "酢酸塩", "酒石酸塩", "水和物", "動物用", "犬用", "猫用", "犬猫用", "抗生物質", "抗菌薬", "系抗生物質", "系抗菌薬", "配合", "製剤", "薬", "剤",
]);

function tokens(value: string): string[] {
  const latin: string[] = [];
  const japanese: string[] = [];
  for (const word of normalizeMedicationName(value).split(" ")) {
    // Japanese is written without spaces ("アモキシシリン錠250mg"), so split where the script changes.
    for (const run of word.match(
      /[\p{Script=Katakana}ー]+|\p{Script=Han}+|[^\p{Script=Katakana}\p{Script=Han}ー]+/gu,
    ) ?? []) {
      // A strength alone ("250", "250mg") is not a drug name.
      if (!LETTER.test(run) || /^\d+[a-z]*$/.test(run)) continue;
      if (/^[\p{Script=Katakana}\p{Script=Han}ー]/u.test(run)) {
        if (run.length >= 2 && !JAPANESE_GENERIC_WORDS.has(run)) japanese.push(run);
      } else if (run.length >= 3) {
        latin.push(run);
      }
    }
  }
  return [...latin, ...japanese];
}

/** "セファゾリン" and "セファゾリンナトリウム" are the same ingredient written with and without the salt. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return (
    /^[\p{Script=Katakana}ー]{4,}$/u.test(short) && long.startsWith(short)
  );
}

export function medicationNamesMatch(candidate: string, known: string): boolean {
  const a = normalizeMedicationName(candidate);
  const b = normalizeMedicationName(known);
  if (!LETTER.test(a) || !LETTER.test(b)) return false;
  if (a === b) return true;
  if (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)) {
    return true;
  }

  const candidateTokens = tokens(candidate);
  return tokens(known).some((token) =>
    candidateTokens.some((other) => sameWord(token, other)),
  );
}

function allergySeverity(severity: string | null | undefined): SafetySeverity {
  if (severity === "severe") return "major";
  if (severity === "mild") return "minor";
  return "moderate";
}

function severityRank(severity: SafetySeverity): number {
  switch (severity) {
    case "major":
      return 3;
    case "moderate":
      return 2;
    case "minor":
      return 1;
  }
}

export function evaluatePrescriptionSafety(input: {
  medicationName: string;
  allergies: readonly AllergyForSafety[];
  activePrescriptions: readonly ActivePrescriptionForSafety[];
  interactions: readonly DrugInteractionForSafety[];
}): {
  warnings: PrescriptionSafetyWarning[];
  requiresOverride: boolean;
} {
  const medicationName = input.medicationName.trim();
  const warnings: PrescriptionSafetyWarning[] = [];

  for (const allergy of input.allergies) {
    if (!medicationNamesMatch(medicationName, allergy.allergen)) continue;
    const severity = allergySeverity(allergy.severity);
    const reaction = allergy.reaction ? tx(" Reaction: {reaction}", { reaction: allergy.reaction }) : "";
    warnings.push({
      type: "allergy",
      severity,
      title: tx("{allergen} allergy", { allergen: allergy.allergen }),
      message: tx("{medicationName} matches a recorded {allergy} allergy.{reaction}", { medicationName: medicationName, allergy: txv(allergy.severity ?? "moderate"), reaction: reaction }),
      requiresOverride: true,
    });
  }

  const seenInteractions = new Set<string>();
  for (const currentRx of input.activePrescriptions) {
    for (const interaction of input.interactions) {
      const matchedForward =
        medicationNamesMatch(medicationName, interaction.drugA) &&
        medicationNamesMatch(currentRx.medicationName, interaction.drugB);
      const matchedReverse =
        medicationNamesMatch(medicationName, interaction.drugB) &&
        medicationNamesMatch(currentRx.medicationName, interaction.drugA);

      if (!matchedForward && !matchedReverse) continue;

      const otherDrug = matchedForward ? interaction.drugB : interaction.drugA;
      const key = `${currentRx.medicationName}:${interaction.drugA}:${interaction.drugB}`;
      if (seenInteractions.has(key)) continue;
      seenInteractions.add(key);

      warnings.push({
        type: "interaction",
        severity: interaction.severity,
        title: tx("{severity} interaction with {medicationName}", { severity: txv(interaction.severity), medicationName: currentRx.medicationName }),
        message:
          interaction.description ||
          tx("{medicationName} may interact with active {otherDrug} therapy.", { medicationName: medicationName, otherDrug: otherDrug }),
        requiresOverride: interaction.severity !== "minor",
      });
    }
  }

  warnings.sort((a, b) => severityRank(b.severity) - severityRank(a.severity));

  return {
    warnings,
    requiresOverride: warnings.some((warning) => warning.requiresOverride),
  };
}
