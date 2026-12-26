import {
  CalendarCheck2,
  Check,
  CreditCard,
  Globe2,
  PawPrint,
  ReceiptText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { FirstGoal } from "@/lib/onboarding/clinic-profile";
import { tx } from "@/lib/i18n";

type RecommendationTone = "primary" | "violet" | "coral";

const RECOMMENDATION_TONES: Record<
  RecommendationTone,
  { picture: string; tag: string }
> = {
  primary: {
    picture: "from-emerald-50 to-teal-50",
    tag: "bg-primary/10 text-primary",
  },
  violet: {
    picture: "from-violet-50 to-sky-50",
    tag: "bg-violet-100 text-violet-700",
  },
  coral: {
    picture: "from-orange-50 to-rose-50",
    tag: "bg-orange-100 text-orange-700",
  },
};

const FIRST_GOAL_RECOMMENDATIONS: Record<
  FirstGoal,
  { title: string; body: string; pictureLabel: string; rowLabel: string }
> = {
  run_visit: {
    title: tx("Run one real visit"),
    body: tx("Add one owner and pet, then work from check-in through the client handoff."),
    pictureLabel: tx("Your clinic day"),
    rowLabel: tx("New patient"),
  },
  import_records: {
    title: tx("Plan a safe first import"),
    body: tx("Inventory an export and review one representative chart before anything goes live."),
    pictureLabel: tx("Migration preview"),
    rowLabel: tx("Review one chart"),
  },
  start_fresh: {
    title: tx("Build your first real visit"),
    body: tx("Set your clinic basics, add one owner and pet, then book the first appointment."),
    pictureLabel: tx("Your clinic day"),
    rowLabel: tx("First appointment"),
  },
  explore_sample: {
    title: tx("Explore a ready-made clinic"),
    body: tx("Open a sample schedule and patient timeline without using real clinic data."),
    pictureLabel: tx("Sample clinic"),
    rowLabel: tx("Guided visit"),
  },
  self_host: {
    title: tx("Review the self-hosted path"),
    body: tx("Confirm deployment and data-ownership controls before moving any live work."),
    pictureLabel: tx("Self-hosted setup"),
    rowLabel: tx("Deployment plan"),
  },
};

function RecommendationCard({
  title,
  body,
  tag,
  tone,
  tilt,
  children,
}: {
  title: string;
  body: string;
  tag: string;
  tone: RecommendationTone;
  tilt: string;
  children: React.ReactNode;
}) {
  const palette = RECOMMENDATION_TONES[tone];
  return (
    <li
      className={cn(
        "group flex min-h-[292px] min-w-0 flex-col rounded-sm bg-white p-3 pb-5 shadow-[0_18px_40px_-24px_rgba(15,23,42,0.55)] ring-1 ring-black/5",
        "transition duration-300 ease-out hover:z-10 hover:-translate-y-1.5 hover:rotate-0 hover:shadow-xl",
        "motion-reduce:transform-none motion-reduce:transition-none",
        tilt,
      )}
    >
      <div
        className={cn(
          "flex min-h-36 flex-col justify-between overflow-hidden rounded-[3px] bg-gradient-to-br p-4",
          palette.picture,
        )}
      >
        {children}
      </div>
      <h4 className="mt-3 font-heading text-base font-semibold leading-snug text-slate-950">
        {title}
      </h4>
      <p className="mt-1 text-xs leading-5 text-slate-600">{body}</p>
      <span
        className={cn(
          "mt-3 w-fit rounded-full px-2.5 py-1 text-[10px] font-semibold",
          palette.tag,
        )}
      >
        {tag}
      </span>
    </li>
  );
}

export function FirstDayRecommendations({
  hasImportedData = false,
  primaryGoal = "run_visit",
}: {
  hasImportedData?: boolean;
  primaryGoal?: FirstGoal;
}) {
  const primaryRecommendation = hasImportedData
    ? {
        title: tx("Book one real appointment"),
        body: tx("Choose a patient from your reviewed records and put one visit on the schedule."),
        pictureLabel: tx("Your clinic day"),
        rowLabel: tx("First visit"),
      }
    : FIRST_GOAL_RECOMMENDATIONS[primaryGoal];

  return (
    <section aria-label={tx("Your first-day recommendations")}>
      <ul className="grid gap-6 sm:grid-cols-3 sm:gap-5">
        <RecommendationCard
          title={primaryRecommendation.title}
          body={primaryRecommendation.body}
          tag={tx("Best next step")}
          tone="primary"
          tilt="sm:-rotate-1"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-primary">
            <CalendarCheck2 className="h-4 w-4" />
            {primaryRecommendation.pictureLabel}
          </span>
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-lg bg-white/90 px-3 py-2 text-xs text-slate-700 shadow-sm">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <PawPrint className="h-3.5 w-3.5" />
              </span>
              <span>{primaryRecommendation.rowLabel}</span>
              <Check className="ml-auto h-3.5 w-3.5 text-primary" />
            </div>
          </div>
        </RecommendationCard>

        <RecommendationCard
          title={tx("Make getting paid easy")}
          body={tx("Send an online invoice and let clients pay by card from their private link.")}
          tag={tx("Get paid faster")}
          tone="violet"
          tilt="sm:rotate-1"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-violet-700">
            <ReceiptText className="h-4 w-4" />{" "}{tx("Client billing")}</span>
          <div className="rounded-lg bg-white/90 px-3 py-2.5 shadow-sm">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{tx("Invoice total")}</span>
              <span className="font-semibold text-slate-900">$68.00</span>
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-violet-700">
              <CreditCard className="h-3.5 w-3.5" />{" "}{tx("Pay securely online")}</div>
          </div>
        </RecommendationCard>

        <RecommendationCard
          title={tx("Give clients one simple place")}
          body={tx("Share visits, vaccine history, and bills through a private client portal.")}
          tag={tx("Fewer status calls")}
          tone="coral"
          tilt="sm:-rotate-1"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-orange-700">
            <Globe2 className="h-4 w-4" />{" "}{tx("Client portal")}</span>
          <div className="flex items-center gap-2 rounded-lg bg-white/90 px-3 py-2.5 shadow-sm">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-100 text-orange-700">
              <PawPrint className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900">{tx("Everything in one link")}</p>
              <p className="text-[10px] text-slate-500">{tx("Visits · Vaccines · Bills")}</p>
            </div>
          </div>
        </RecommendationCard>
      </ul>
    </section>
  );
}
