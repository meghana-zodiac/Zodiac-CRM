import { CrmDisplayNameProvider } from "@/components/crm/crm-display-name";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Clock3, LogOut, ShieldX } from "lucide-react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { CrmShell } from "@/components/crm/crm-shell";
import { OwnerScopeProvider } from "@/components/crm/owner-filter";
import { Toaster } from "@/components/ui/sonner";
import { GoogleLogin } from "@/components/auth/google-login";
import { DeviceRegistration } from "@/components/auth/device-registration";
import { supabase } from "@/integrations/supabase/client";
import { ORGANIZATION_EMAIL_DOMAIN, isOrganizationGoogleUser } from "@/lib/organization-auth";
import { checkCrmDevice } from "@/lib/device-access.functions";
import { getCrmDeviceToken } from "@/lib/device-access";
import { useServerFn } from "@tanstack/react-start";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#0f2d6b" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { title: "Zodiac CRM" },
      {
        name: "description",
        content:
          "A modern Sales CRM application for managing leads, contacts, accounts, deals, and activities.",
      },
      { property: "og:title", content: "Zodiac CRM" },
      {
        property: "og:description",
        content:
          "A modern Sales CRM application for managing leads, contacts, accounts, deals, and activities.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Zodiac CRM" },
      {
        name: "twitter:description",
        content:
          "A modern Sales CRM application for managing leads, contacts, accounts, deals, and activities.",
      },
      {
        property: "og:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/5daff42464c13ac8e53cd00cdc9a5997/id-preview-aaf5b953--c26f2ca1-1043-4d47-ae1b-94a200d2b67d.lovable.app-1786434475090.png",
      },
      {
        name: "twitter:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/5daff42464c13ac8e53cd00cdc9a5997/id-preview-aaf5b953--c26f2ca1-1043-4d47-ae1b-94a200d2b67d.lovable.app-1786434475090.png",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/favicon.ico" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&display=swap",
      },
    ],
  }),

  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const [isLoading, setIsLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [accessStatus, setAccessStatus] = useState<
    "pending" | "approved" | "rejected" | "suspended" | null
  >(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [deviceApproved, setDeviceApproved] = useState(false);
  const [deviceRequired, setDeviceRequired] = useState(false);
  const checkDevice = useServerFn(checkCrmDevice);

  useEffect(() => {
    let mounted = true;
    let accountId: string | null | undefined;

    const applyUser = async (user: Parameters<typeof isOrganizationGoogleUser>[0]) => {
      if (!mounted) return;
      const nextAccountId = user?.id ?? null;
      if (accountId !== nextAccountId) {
        accountId = nextAccountId;
        queryClient.clear();
        setIsLoading(true);
      }

      const isAllowed = isOrganizationGoogleUser(user);
      setIsSignedIn(Boolean(user) && isAllowed);
      setAccessError(
        user && !isAllowed
          ? `Access is limited to Google Workspace accounts ending in @${ORGANIZATION_EMAIL_DOMAIN}.`
          : null,
      );
      if (user && !isAllowed) {
        void supabase.auth.signOut();
        setIsLoading(false);
        return;
      }

      if (!user) {
        setAccessStatus(null);
        setIsAdmin(false);
        setIsLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("bd_team_members")
        .select("access_status,access_role,device_access_required")
        .eq("id", user.id)
        .maybeSingle();

      if (!mounted) return;
      if (error) {
        setAccessError("We could not check your CRM access. Please try again.");
        setAccessStatus("pending");
      } else {
        setAccessStatus((data?.access_status as typeof accessStatus) ?? "pending");
        setIsAdmin(data?.access_role === "primary_admin" && data?.access_status === "approved");
        if (data?.access_status === "approved") {
          try {
            const device = await checkDevice({ data: { token: getCrmDeviceToken() } });
            if (mounted) {
              setDeviceRequired(device.required);
              setDeviceApproved(device.approved);
            }
          } catch {
            if (mounted) {
              setDeviceRequired(Boolean(data.device_access_required));
              setDeviceApproved(!data.device_access_required);
            }
          }
        }
      }
      setIsLoading(false);
    };

    // Wait for Supabase to process OAuth tokens from the callback URL before
    // deciding whether to show the CRM or the login screen.
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        if (mounted) {
          setAccessError(error.message);
          setIsLoading(false);
        }
        return;
      }

      void applyUser(data.session?.user ?? null);
    });

    // Calling another async auth method inside this callback can deadlock on
    // Supabase's internal auth lock. The event already contains the session.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void applyUser(session?.user ?? null);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [checkDevice, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {isLoading ? (
        <main className="grid min-h-screen place-items-center bg-background text-sm text-muted-foreground">
          Checking your session…
        </main>
      ) : isSignedIn && accessStatus === "approved" && deviceApproved ? (
        <CrmDisplayNameProvider>
          <OwnerScopeProvider>
            <CrmShell isAdmin={isAdmin}>
              {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
              <Outlet />
            </CrmShell>
          </OwnerScopeProvider>
        </CrmDisplayNameProvider>
      ) : isSignedIn && accessStatus === "approved" && deviceRequired ? (
        <DeviceRegistration onApproved={() => setDeviceApproved(true)} />
      ) : isSignedIn && accessStatus ? (
        <AccessWaiting status={accessStatus} />
      ) : (
        <GoogleLogin accessError={accessError} />
      )}
      <Toaster position="top-right" richColors />
    </QueryClientProvider>
  );
}

function AccessWaiting({ status }: { status: "pending" | "rejected" | "suspended" | "approved" }) {
  const pending = status === "pending";
  return (
    <main className="grid min-h-screen place-items-center bg-muted/30 px-4">
      <section className="w-full max-w-md rounded-2xl border bg-card p-7 text-center shadow-lg">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
          {pending ? <Clock3 className="size-7" /> : <ShieldX className="size-7" />}
        </span>
        <h1 className="mt-5 text-xl font-semibold">
          {pending ? "Access request pending" : `CRM access ${status}`}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {pending
            ? "Your Zodiac account has been registered. Preetam Sanil or Meghana must approve it before you can open CRM records."
            : "Your account cannot currently access the CRM. Please contact Preetam Sanil or Meghana if you believe this should be changed."}
        </p>
        <button
          onClick={() => void supabase.auth.signOut()}
          className="mt-6 inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted"
        >
          <LogOut className="size-4" />
          Sign out
        </button>
      </section>
    </main>
  );
}
