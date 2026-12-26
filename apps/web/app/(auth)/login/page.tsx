"use client";

import { Suspense, useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AUTH_EMAIL_MAX_LENGTH,
  isAuthEmailLengthValid,
} from "@/lib/auth-input-policy";
import { AUTH_PASSWORD_MAX_LENGTH } from "@/lib/auth-password-policy";
import { PawMark } from "@/components/brand/paw-mark";
import { isValidEmail } from "@/lib/utils";
import {
  buildCloudSignupUrl,
  cloudSignupAppOrigin,
  FUNNEL_EVENTS,
} from "@/lib/funnel-analytics";
import { trackFunnelEvent } from "@/lib/track-funnel-event";
import { getFunnelVisitorId, useFunnelVisitorId } from "@/lib/funnel-visitor";
import { safeAuthNextPath } from "@/lib/auth-redirect";
import { SourceNoticeJa } from "@/components/source-notice-ja";
import { tx } from "@/lib/i18n";

const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE?.trim() === "true";

// Shared sample-clinic accounts for a self-hosted public demo, as
// "label|email|password;label|email|password". Empty by default.
const SAMPLE_LOGINS = (process.env.NEXT_PUBLIC_SAMPLE_LOGINS ?? "")
  .split(";")
  .map((entry) => entry.split("|").map((part) => part.trim()))
  .filter((parts) => parts.length === 3 && parts.every(Boolean))
  .map(([label, email, password]) => ({ label: label!, email: email!, password: password! }));

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-surface">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }
    >
      <LoginPageInner />
    </Suspense>
  );
}

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const visitorId = useFunnelVisitorId();
  const nextPath = safeAuthNextPath(
    searchParams.get("next"),
    "/post-login",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const passwordMeetsPolicy =
    password.length > 0 && password.length <= AUTH_PASSWORD_MAX_LENGTH;
  const emailIsValid = isAuthEmailLengthValid(email) && isValidEmail(email);
  const canSubmit = emailIsValid && (DEMO_MODE || passwordMeetsPolicy);

  useEffect(() => {
    if (!DEMO_MODE) return;
    trackFunnelEvent(FUNNEL_EVENTS.demoLand);
    trackFunnelEvent(FUNNEL_EVENTS.demoGateViewed);
  }, []);

  async function signInWith(emailValue: string, passwordValue: string) {
    setError("");
    setLoading(true);
    setEmail(emailValue);
    setPassword(passwordValue);

    const result = await signIn("credentials", {
      email: emailValue,
      password: passwordValue,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setError(tx("Invalid email or password"));
    } else {
      router.push(nextPath);
      router.refresh();
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    if (DEMO_MODE) {
      setError("");
      setLoading(true);

      try {
        const gateResponse = await fetch("/api/demo-access", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            anonymousId: visitorId ?? getFunnelVisitorId() ?? undefined,
          }),
        });
        const gateResult = (await gateResponse.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;
        if (!gateResponse.ok || !gateResult?.ok) {
          setError(gateResult?.error ?? tx("The demo is temporarily unavailable."));
          return;
        }

        const result = await signIn("demo", {
          role: "admin",
          redirect: false,
        });
        if (result?.error) {
          setError(tx("The demo is temporarily unavailable."));
          return;
        }

        router.push(nextPath);
        router.refresh();
      } catch {
        setError(tx("The demo is temporarily unavailable."));
      } finally {
        setLoading(false);
      }
      return;
    }

    await signInWith(email.trim().toLowerCase(), password);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface p-4">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-8">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <PawMark className="h-6 w-6" />
          </span>
          <h1 className="font-heading text-2xl font-bold text-foreground">{tx("OpenVPM")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {DEMO_MODE
              ? tx("Explore the live product")
              : tx("Sign in to your practice")}
          </p>
        </div>

        {DEMO_MODE && (
          <div className="mb-6 rounded-md border border-primary/20 bg-primary/5 p-4">
            <p className="mb-1 text-sm font-semibold text-foreground">{tx("Immediate access to the live demo")}</p>
            <p className="text-xs leading-5 text-muted-foreground">{tx("No call, sales form, or credit card. We use your email to protect this shared sandbox from automated abuse. We may send one brief email asking what you thought; unsubscribe anytime.")}</p>
          </div>
        )}

        {!DEMO_MODE && SAMPLE_LOGINS.length > 0 && (
          <div className="mb-6 rounded-md border border-primary/20 bg-primary/5 p-4">
            <p className="mb-1 text-sm font-semibold text-foreground">{tx("Try the sample clinic")}</p>
            <p className="mb-3 text-xs leading-5 text-muted-foreground">{tx("Everything here is fictional sample data and is reset to the original sample regularly. Emails and text messages are not sent.")}</p>
            <div className="flex flex-col gap-2">
              {SAMPLE_LOGINS.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  disabled={loading}
                  onClick={() => void signInWith(account.email, account.password)}
                  className="min-h-11 w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                >
                  {account.label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              {SAMPLE_LOGINS.map((account) => `${account.label}: ${account.email} / ${account.password}`).join("　")}
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="mb-1.5 block text-sm font-medium text-foreground"
            >{tx("Email")}</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={AUTH_EMAIL_MAX_LENGTH}
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              placeholder="you@clinic.com"
              autoComplete="email"
            />
          </div>

          {!DEMO_MODE && (
            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-foreground"
              >{tx("Password")}</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                maxLength={AUTH_PASSWORD_MAX_LENGTH}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder={tx("Enter your password")}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={!canSubmit || loading}
            className="min-h-11 w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {loading
              ? DEMO_MODE
                ? tx("Opening demo...")
                : tx("Signing in...")
              : DEMO_MODE
                ? tx("Open the live demo")
                : tx("Sign in")}
          </button>
        </form>

        {!DEMO_MODE && (
          <p className="mt-4 text-center text-sm text-muted-foreground">
            <Link
              href="/forgot-password"
              className="text-primary hover:underline"
            >{tx("Forgot your password?")}</Link>
          </p>
        )}
        <p className="mt-2 text-center text-sm text-muted-foreground">{tx("Don't have an account?")}{" "}
          {DEMO_MODE ? (
            <a
              href={buildCloudSignupUrl({
                appOrigin: cloudSignupAppOrigin(),
                source: "demo",
                medium: "product",
                campaign: "demo_login",
                visitorId,
              })}
              onClick={() =>
                trackFunnelEvent(FUNNEL_EVENTS.demoCtaStartClinic, {
                  tool: "login",
                  path: "/login",
                })
              }
              className="text-primary hover:underline"
            >{tx("Start my clinic")}</a>
          ) : (
            <Link
              href={
                nextPath === "/post-login"
                  ? "/register"
                  : `/register?next=${encodeURIComponent(nextPath)}`
              }
              className="text-primary hover:underline"
            >{tx("Register your practice")}</Link>
          )}
        </p>
        <SourceNoticeJa />
      </div>
    </div>
  );
}
