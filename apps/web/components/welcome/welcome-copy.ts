/**
 * Copy deck for the welcome surface and its Polaroid guide cards, kept as
 * data so tests can hold the voice: fourth-grade reading level, benefits
 * before features, warm, and never an em or en dash.
 */

import type { WelcomeCardId } from "@/lib/welcome/cards";
import { tx } from "@/lib/i18n";

export const WELCOME_COPY = {
  headlineAdmin: (practiceName: string) =>
    tx("Welcome to OpenVPM, {practiceName}!", { practiceName: practiceName }),
  headlineStaff: (firstName: string) => tx("Welcome, {firstName}!", { firstName: firstName }),
  headlineFallback: tx("Welcome to OpenVPM!"),
  subline:
    tx("Here is what OpenVPM can do for your clinic today. Pick a card and we will show you in about a minute."),
  skip: tx("Skip for now"),
  reopenHint: tx("You can come back any time from Guides in the sidebar."),
  setupInstead: tx("Set up my clinic instead"),
  doneBadge: tx("Done"),
  allDone: {
    title: tx("You tried them all!"),
    body: tx("That was every guide. Ready to make OpenVPM yours? Add your logo, your team, and your real clients."),
    accept: tx("Make it mine"),
    later: tx("Later"),
  },
} as const;

export interface WelcomeCardCopy {
  caption: string;
  sub: string;
  chip: string;
}

export const WELCOME_CARD_COPY: Record<WelcomeCardId, WelcomeCardCopy> = {
  "ask-ai": {
    caption: tx("Ask the AI about a pet"),
    sub: tx("Stop digging through charts. Just ask."),
    chip: tx("About 1 minute"),
  },
  "your-day": {
    caption: tx("See your day at a glance"),
    sub: tx("Every visit and every pet on one screen."),
    chip: tx("About 2 minutes"),
  },
  "client-portal": {
    caption: tx("Give clients their own portal"),
    sub: tx("Pet parents see visits and bills without calling you."),
    chip: tx("About 1 minute"),
  },
  "calendar-feed": {
    caption: tx("See your schedule in your own calendar"),
    sub: tx("Your clinic's day, right inside Google, Apple, or Outlook."),
    chip: tx("About 1 minute"),
  },
};

/** The animated AI vignette's scripted exchange. */
export const AI_VIGNETTE = {
  question: tx("Which pets are overdue for vaccines?"),
  answer: tx("Biscuit is 5 days past due for the DHPP shot."),
} as const;
