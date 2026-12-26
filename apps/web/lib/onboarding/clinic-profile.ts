import type { OnboardingIntent } from "@/lib/onboarding/intent";
import { tx } from "@/lib/i18n";

export const CLINIC_MODELS = [
  "companion",
  "mobile",
  "equine",
  "specialty",
  "shelter",
  "exploring",
] as const;

export type ClinicModel = (typeof CLINIC_MODELS)[number];

export const DEFAULT_CLINIC_MODEL: ClinicModel = "companion";

export const FIRST_GOALS = [
  "run_visit",
  "import_records",
  "start_fresh",
  "explore_sample",
  "self_host",
] as const;

export type FirstGoal = (typeof FIRST_GOALS)[number];

export const DEFAULT_FIRST_GOAL: FirstGoal = "run_visit";

export type ClinicModelOption = {
  value: ClinicModel;
  label: string;
  shortLabel: string;
  tone: "emerald" | "coral" | "lavender" | "blue" | "rose" | "amber";
  readiness: "pilot" | "design_partner" | "explore";
};

export const CLINIC_MODEL_OPTIONS: readonly ClinicModelOption[] = [
  {
    value: "companion",
    label: tx("Companion animal clinic"),
    shortLabel: tx("Companion animal"),
    tone: "emerald",
    readiness: "pilot",
  },
  {
    value: "mobile",
    label: tx("Mobile or house-call practice"),
    shortLabel: tx("Mobile or house-call"),
    tone: "coral",
    readiness: "design_partner",
  },
  {
    value: "equine",
    label: tx("Equine or farm practice"),
    shortLabel: tx("Equine or farm"),
    tone: "lavender",
    readiness: "design_partner",
  },
  {
    value: "specialty",
    label: tx("Specialty or wellness"),
    shortLabel: tx("Specialty or wellness"),
    tone: "blue",
    readiness: "design_partner",
  },
  {
    value: "shelter",
    label: tx("Shelter or nonprofit"),
    shortLabel: tx("Shelter or nonprofit"),
    tone: "rose",
    readiness: "design_partner",
  },
  {
    value: "exploring",
    label: tx("I’m exploring"),
    shortLabel: tx("Exploring"),
    tone: "amber",
    readiness: "explore",
  },
];

export type FirstGoalOption = {
  value: FirstGoal;
  label: string;
  onboardingIntent: OnboardingIntent;
};

export const FIRST_GOAL_OPTIONS: readonly FirstGoalOption[] = [
  {
    value: "run_visit",
    label: tx("Run one real visit"),
    onboardingIntent: "alongside",
  },
  {
    value: "import_records",
    label: tx("Bring records from my current PIMS"),
    onboardingIntent: "replace",
  },
  {
    value: "start_fresh",
    label: tx("Start fresh"),
    onboardingIntent: "alongside",
  },
  {
    value: "explore_sample",
    label: tx("Explore with sample data"),
    onboardingIntent: "explore",
  },
];

export const SELF_HOST_GOAL: FirstGoalOption = {
  value: "self_host",
  label: tx("Evaluate self-hosting"),
  onboardingIntent: "self_host",
};

export function onboardingIntentForGoal(goal: FirstGoal): OnboardingIntent {
  if (goal === "self_host") return "self_host";
  return (
    FIRST_GOAL_OPTIONS.find((option) => option.value === goal)
      ?.onboardingIntent ?? "alongside"
  );
}

const MODEL_FIRST_DAY_TASKS: Record<ClinicModel, readonly string[]> = {
  companion: [
    tx("Review today’s schedule"),
    tx("Add your first real client"),
    tx("Complete one visit"),
    tx("Review the client handoff"),
  ],
  mobile: [
    tx("Map one house-call workflow"),
    tx("Add a real client and patient"),
    tx("Test a visit from your phone"),
    tx("Review the field handoff"),
  ],
  equine: [
    tx("Map one farm-call workflow"),
    tx("Add an owner, animal, and location"),
    tx("Test one low-risk visit"),
    tx("Review the ambulatory gaps together"),
  ],
  specialty: [
    tx("Choose your first consult type"),
    tx("Capture the history you rely on"),
    tx("Complete one specialty visit"),
    tx("Plan the next follow-up"),
  ],
  shelter: [
    tx("Map one intake workflow"),
    tx("Add a real animal record"),
    tx("Complete one care handoff"),
    tx("Review team access together"),
  ],
  exploring: [
    tx("Meet the sample clinic"),
    tx("Open a patient timeline"),
    tx("Walk through one visit"),
    tx("Choose what to make yours"),
  ],
};

const GOAL_FIRST_DAY_TASKS: Partial<Record<FirstGoal, readonly string[]>> = {
  import_records: [
    tx("Inventory your current export"),
    tx("Preview supported record counts"),
    tx("Review a representative chart"),
    tx("Plan your first live visit"),
  ],
  start_fresh: [
    tx("Set your clinic basics"),
    tx("Add your first real client"),
    tx("Book the first appointment"),
    tx("Review the client handoff"),
  ],
  explore_sample: [
    tx("Meet the sample clinic"),
    tx("Review today’s schedule"),
    tx("Open a patient timeline"),
    tx("Choose what to make yours"),
  ],
  self_host: [
    tx("Confirm your deployment path"),
    tx("Make the workspace yours"),
    tx("Review data ownership controls"),
    tx("Plan your first local workflow"),
  ],
};

export function firstDayTasks(
  model: ClinicModel,
  goal: FirstGoal,
): readonly string[] {
  return GOAL_FIRST_DAY_TASKS[goal] ?? MODEL_FIRST_DAY_TASKS[model];
}

export function clinicModelOption(value: ClinicModel): ClinicModelOption {
  return (
    CLINIC_MODEL_OPTIONS.find((option) => option.value === value) ??
    CLINIC_MODEL_OPTIONS[0]!
  );
}
