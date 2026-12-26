/**
 * Named guide recipes: short walkthroughs the welcome surface (and the
 * sidebar Guides entry) can launch through the shared coachmark engine in
 * tour-provider. The classic value tour is the "tour" recipe; the others are
 * the "first win" guides, built at start time from a small context object so
 * routes and copy can use live data (the demo client, the demo patient) and
 * degrade gracefully once demo data is cleared.
 *
 * Voice: simple, fourth-grade, warm, no em dashes. Benefits first.
 */

import type { GuideId } from "@/lib/welcome/cards";
import { GUIDE_SIGNALS } from "./guide-signals";
import { TOUR_STEPS, type TourStep } from "./tour-steps";
import { tx } from "@/lib/i18n";

export interface GuideStep extends TourStep {
  /**
   * Guide signal that auto-advances past this step (see guide-signals.ts).
   * The Next button still works, so a step never blocks on the signal.
   */
  advanceOn?: string;
}

export interface GuideContext {
  /** Target client for the portal guide (demo client, else first real one). */
  portalClient?: { id: string; firstName: string } | null;
  /** First demo patient's name, e.g. "Biscuit", when demo data is present. */
  demoPatientName?: string | null;
  /** False when the AI agent has no platform key; the guide never blocks. */
  agentConfigured?: boolean;
}

export const AGENT_GUIDE_QUESTION = tx("Which pets are overdue for vaccines?");

export function buildGuideSteps(
  recipe: GuideId,
  ctx: GuideContext = {}
): GuideStep[] {
  switch (recipe) {
    case "tour":
      return TOUR_STEPS;

    case "ask-ai": {
      const ready = ctx.agentConfigured !== false;
      return [
        {
          id: "ask",
          route: `/agent?ask=${encodeURIComponent(AGENT_GUIDE_QUESTION)}`,
          anchor: "agent-input",
          title: tx("Ask about a pet"),
          body: ready
            ? tx("Your question is ready to go. Press send and watch the AI check every chart for you.")
            : tx("Your AI helper turns on once your workspace key is set. Here is where you will ask it questions in plain words."),
          advanceOn: ready ? GUIDE_SIGNALS.agentRunSucceeded : undefined,
        },
        {
          id: "done",
          // Spotlight the real answer so the win lands. requiresAnchor lets
          // the guide end quietly if the user never pressed send.
          ...(ready ? { anchor: "agent-reply", requiresAnchor: true } : {}),
          title: tx("That easy"),
          body: tx("The AI just read your charts so you did not have to. Ask it anything about your clinic, any time."),
        },
      ];
    }

    case "your-day": {
      const patient = ctx.demoPatientName;
      return [
        {
          id: "schedule",
          route: "/schedule",
          anchor: "schedule-calendar",
          title: tx("Your day sheet"),
          body: patient
            ? tx("Every booked visit lives here. {patient} is already on today's schedule.", { patient: patient })
            : tx("Every booked visit lives here, day by day. Click any open slot to book one."),
        },
        {
          id: "whiteboard",
          route: "/whiteboard",
          anchor: "whiteboard-board",
          title: tx("Who is here right now"),
          body: tx("When a pet checks in, the whole team sees it here. No sticky notes, no shouting down the hall."),
        },
        {
          id: "done",
          title: tx("That is your whole day"),
          body: tx("Front desk to exam room on one screen. Book a visit, check the pet in, and everyone stays in the loop."),
        },
      ];
    }

    case "client-portal": {
      if (!ctx.portalClient) {
        return [
          {
            id: "empty",
            route: "/clients",
            title: tx("Every client gets a portal"),
            body: tx("Add your first client and they get their own private link right away. Pet parents can see visits and bills without calling you."),
          },
        ];
      }
      const first = ctx.portalClient.firstName;
      return [
        {
          id: "copy",
          route: `/clients/${ctx.portalClient.id}`,
          anchor: "client-portal-link",
          title: tx("A private link for every client"),
          body: tx("{first} has a private portal link. Copy it here, then share it by text or email.", { first: first }),
          advanceOn: GUIDE_SIGNALS.portalLinkCopied,
        },
        {
          id: "done",
          title: tx("Fewer calls for you"),
          body: tx("Open the link to see what {first} sees: pets, visits, and bills. Clients help themselves, and your phone rings less.", { first: first }),
        },
      ];
    }

    case "calendar-feed":
      return [
        {
          id: "subscribe",
          route: "/schedule",
          anchor: "calendar-subscribe",
          title: tx("Your schedule, in your calendar"),
          body: tx("Click this button to get your calendar link. Paste it into Google, Apple, or Outlook and it stays up to date on its own."),
          advanceOn: GUIDE_SIGNALS.calendarUrlCopied,
        },
        {
          id: "done",
          title: tx("Set it and forget it"),
          body: tx("New visits now show up in your own calendar without any extra work."),
        },
      ];
  }
}
