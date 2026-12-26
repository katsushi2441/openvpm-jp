"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  AUTH_PASSWORD_MAX_LENGTH,
  AUTH_PASSWORD_MIN_LENGTH,
} from "@/lib/auth-password-policy";
import { tx } from "@/lib/i18n";

function ResetPasswordInner() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);

  const reset = trpc.auth.resetPassword.useMutation({
    onSuccess: () => setDone(true),
    onError: (err) => toast.error(err.message),
  });
  const canSubmit =
    password.length >= AUTH_PASSWORD_MIN_LENGTH &&
    password.length <= AUTH_PASSWORD_MAX_LENGTH;

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-8">
        <div className="mb-6 text-center">
          <h1 className="font-heading text-2xl font-bold text-foreground">{tx("OpenVPM")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{tx("Choose a new password")}</p>
        </div>

        {done ? (
          <div className="text-center">
            <p className="text-sm text-foreground">{tx("Your password has been reset.")}</p>
            <Link
              href="/login"
              className="mt-6 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >{tx("Sign in")}</Link>
          </div>
        ) : !token ? (
          <p className="text-center text-sm text-destructive">{tx("This reset link is invalid. Request a new one from the sign-in page.")}</p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!canSubmit) {
                toast.error(
                  tx("Use {AUTH_PASSWORD_MIN_LENGTH}-{AUTH_PASSWORD_MAX_LENGTH} characters.", { AUTH_PASSWORD_MIN_LENGTH: AUTH_PASSWORD_MIN_LENGTH, AUTH_PASSWORD_MAX_LENGTH: AUTH_PASSWORD_MAX_LENGTH })
                );
                return;
              }
              reset.mutate({ token, password });
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-foreground">{tx("New password")}</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={AUTH_PASSWORD_MIN_LENGTH}
                maxLength={AUTH_PASSWORD_MAX_LENGTH}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder={tx("At least {AUTH_PASSWORD_MIN_LENGTH} characters", { AUTH_PASSWORD_MIN_LENGTH: AUTH_PASSWORD_MIN_LENGTH })}
              />
            </div>
            <button
              type="submit"
              disabled={!canSubmit || reset.isPending}
              className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            >
              {reset.isPending ? tx("Resetting…") : tx("Reset password")}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordInner />
    </Suspense>
  );
}
