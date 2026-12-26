import { tx } from "@/lib/i18n";
export const PATIENT_SPECIES = [
  "canine",
  "feline",
  "avian",
  "rabbit",
  "reptile",
  "equine",
  "bovine",
  "ovine",
  "caprine",
  "porcine",
  "poultry",
  "camelid",
  "other",
] as const;

export type PatientSpecies = (typeof PATIENT_SPECIES)[number];

export const PATIENT_SPECIES_OPTIONS: ReadonlyArray<{
  value: PatientSpecies;
  label: string;
}> = [
  { value: "canine", label: tx("Canine") },
  { value: "feline", label: tx("Feline") },
  { value: "avian", label: tx("Avian") },
  { value: "rabbit", label: tx("Rabbit") },
  { value: "reptile", label: tx("Reptile") },
  { value: "equine", label: tx("Equine") },
  { value: "bovine", label: tx("Bovine") },
  { value: "ovine", label: tx("Ovine") },
  { value: "caprine", label: tx("Caprine") },
  { value: "porcine", label: tx("Porcine") },
  { value: "poultry", label: tx("Poultry") },
  { value: "camelid", label: tx("Camelid") },
  { value: "other", label: tx("Other") },
];

export const PATIENT_SPECIES_LABELS: Record<PatientSpecies, string> =
  Object.fromEntries(
    PATIENT_SPECIES_OPTIONS.map(({ value, label }) => [value, label]),
  ) as Record<PatientSpecies, string>;

export const PATIENT_SPECIES_EMOJI: Record<PatientSpecies, string> = {
  canine: "🐶",
  feline: "🐱",
  avian: "🐦",
  rabbit: "🐰",
  reptile: "🦎",
  equine: "🐴",
  bovine: "🐄",
  ovine: "🐑",
  caprine: "🐐",
  porcine: "🐖",
  poultry: "🐓",
  camelid: "🦙",
  other: "🐾",
};
