"use client";

import { useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, splitLink } from "@trpc/client";
import { SessionProvider } from "next-auth/react";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { tx } from "@/lib/i18n";
import superjson from "superjson";
import { Analytics } from "@vercel/analytics/next";
import { filterVercelAnalyticsEvent } from "./analytics-privacy";
import { createAppQueryClient } from "./query-client";
import { trpc } from "./trpc";
import { BASE_PATH, installBasePathFetch } from "./base-path";

installBasePathFetch();

export const ACTIVE_THEME = "light";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => createAppQueryClient());
  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [
        splitLink({
          condition: (operation) =>
            [
              "records.searchPatientHistory",
              "visitTreatmentPlans.searchCatalog",
              "visitTreatmentPlans.quote",
            ].includes(operation.path),
          true: httpBatchLink({
            url: `${BASE_PATH}/api/trpc`,
            transformer: superjson,
            methodOverride: "POST",
          }),
          false: httpBatchLink({
            url: `${BASE_PATH}/api/trpc`,
            transformer: superjson,
          }),
        }),
      ],
    }),
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <SessionProvider basePath={BASE_PATH ? `${BASE_PATH}/api/auth` : undefined}>
          <ThemeProvider
            attribute="class"
            defaultTheme={ACTIVE_THEME}
            forcedTheme={ACTIVE_THEME}
            enableSystem={false}
          >
            {children}
            <Toaster
              richColors
              position="bottom-right"
              containerAriaLabel={tx("Notifications")}
            />
            <Analytics beforeSend={filterVercelAnalyticsEvent} />
          </ThemeProvider>
        </SessionProvider>
      </QueryClientProvider>
    </trpc.Provider>
  );
}
