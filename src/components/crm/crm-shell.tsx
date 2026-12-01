import { CallDraftRecovery } from "./call-draft-recovery";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronsLeft,
  Menu,
  Plus,
  Search,
  Layers,
  LogOut,
  Home,
  FileSignature,
  Sparkles,
  ShieldCheck,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { navGroups } from "./nav-data";
import { RecordDialog } from "./record-dialog";
import { ScheduleDrawer } from "./schedule-drawer";
import { NotificationsDrawer, useNotifications } from "./notifications-drawer";
import { contactFields, dealFields, leadFields } from "./field-defs";
import { supabase } from "@/integrations/supabase/client";
import { AccessManagement } from "./access-management";
import { GlobalOwnerTabs } from "./owner-filter";
import { logCrmUsageEvent, trackCrmSession } from "@/lib/crm-usage";
import { installCallLogging, type CallLogAttempt } from "@/lib/call-logging";
import { CallUpdateDialog } from "./call-update-dialog";
import { UpdateBanner } from "./update-banner";
import type { ReviewCall } from "@/lib/call-updates";

import { accountsQuery, contactsQuery, currency, dealsQuery, fullName } from "@/lib/crm";

type QuickCreate = "lead" | "contact" | "deal" | null;

function userInitials(name: string | undefined, email: string | undefined) {
  const source =
    name?.trim() ||
    email
      ?.split("@")[0]
      ?.replace(/[._-]+/g, " ")
      .trim() ||
    "User";
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length > 1) {
    return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

const mobileNavItems = [
  { label: "Home", to: "/", icon: Home },
  { label: "Leads", to: "/leads", icon: Sparkles },
  { label: "Clients", to: "/accounts", icon: Building2 },
  { label: "Deals", to: "/deals", icon: FileSignature },
] as const;

function NavList({
  collapsed,
  isAdmin,
  onNavigate,
  onOpenAccessManagement,
}: {
  collapsed: boolean;
  isAdmin: boolean;
  onNavigate?: () => void;
  onOpenAccessManagement?: () => void;
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-4 scrollbar-thin">
      {navGroups.map((group) => (
        <div key={group.label}>
          {!collapsed ? (
            <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-nav-muted">
              {group.label}
            </p>
          ) : (
            <div className="mx-2 mb-2 h-px bg-nav-border" />
          )}
          <ul className="space-y-0.5">
            {group.items
              .filter((item) => !item.adminOnly || isAdmin)
              .map((item) => {
                const active = pathname === item.to;
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      onClick={onNavigate}
                      title={item.label}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-nav-foreground/85 transition-colors hover:bg-nav-accent hover:text-nav-foreground",
                        active && "bg-nav-accent font-medium text-nav-foreground",
                        collapsed && "justify-center px-0",
                      )}
                    >
                      <item.icon className="size-4 shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
      {isAdmin ? (
        <div className="border-t border-nav-border pb-[max(0.25rem,env(safe-area-inset-bottom))] pt-3">
          {!collapsed ? (
            <p className="px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-nav-muted">
              Administration
            </p>
          ) : (
            <div className="mx-2 mb-2 h-px bg-nav-border" />
          )}
          <button
            type="button"
            title="Access Management"
            onClick={onOpenAccessManagement}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-nav-foreground/85 transition-colors hover:bg-nav-accent hover:text-nav-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            <ShieldCheck className="size-4 shrink-0" />
            {!collapsed && <span className="truncate">Access Management</span>}
          </button>
        </div>
      ) : null}
    </nav>
  );
}

function SidebarBrand({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="flex h-14 items-center gap-2.5 border-b border-nav-border px-4">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-gradient text-primary-foreground shadow-raised">
        <Layers className="size-4" />
      </span>
      <div
        aria-hidden={collapsed}
        className={cn(
          "min-w-0 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-200 ease-out",
          collapsed ? "max-w-0 opacity-0" : "max-w-48 opacity-100",
        )}
      >
        <p className="truncate text-sm font-semibold text-nav-foreground">Zodiac HR Consultants</p>
        <p className="truncate text-[11px] text-nav-muted">BD &amp; L&amp;D CRM</p>
      </div>
    </div>
  );
}

function RouteProgress() {
  const isLoading = useRouterState({ select: (state) => state.isLoading });

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden transition-opacity duration-150",
        isLoading ? "opacity-100" : "opacity-0",
      )}
    >
      <div className="h-full w-2/5 animate-route-progress bg-brand-accent shadow-[0_0_10px_var(--color-brand-accent)]" />
    </div>
  );
}

function GlobalSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const contacts = useQuery({ ...contactsQuery(), enabled: open });
  const accounts = useQuery({ ...accountsQuery(), enabled: open });
  const deals = useQuery({ ...dealsQuery(), enabled: open });

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput aria-label="Search records" />
      <CommandList>
        <CommandEmpty>No records found.</CommandEmpty>
        <CommandGroup heading="Contacts">
          {(contacts.data ?? []).slice(0, 6).map((contact) => (
            <CommandItem
              key={contact.id}
              value={`${fullName(contact.first_name, contact.last_name)} ${contact.email ?? ""}`}
              asChild
            >
              <Link to="/contacts" onClick={() => onOpenChange(false)}>
                {fullName(contact.first_name, contact.last_name)}
                <span className="ml-auto text-xs text-muted-foreground">{contact.email}</span>
              </Link>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Accounts">
          {(accounts.data ?? []).slice(0, 6).map((account) => (
            <CommandItem key={account.id} value={account.name} asChild>
              <Link to="/accounts" onClick={() => onOpenChange(false)}>
                {account.name}
                <span className="ml-auto text-xs text-muted-foreground">{account.industry}</span>
              </Link>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Deals">
          {(deals.data ?? []).slice(0, 6).map((deal) => (
            <CommandItem key={deal.id} value={deal.deal_name} asChild>
              <Link to="/deals" onClick={() => onOpenChange(false)}>
                {deal.deal_name}
                <span className="ml-auto text-xs text-muted-foreground">
                  {currency(deal.amount)}
                </span>
              </Link>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

export function CrmShell({
  children,
  isAdmin = false,
}: {
  children: React.ReactNode;
  isAdmin?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [quickCreate, setQuickCreate] = useState<QuickCreate>(null);
  const [accessManagementOpen, setAccessManagementOpen] = useState(false);
  const [accountInitials, setAccountInitials] = useState("—");
  const queryClient = useQueryClient();
  const [reviewCall, setReviewCall] = useState<ReviewCall | null>(null);
  const accounts = useQuery({
    ...accountsQuery(),
    enabled: quickCreate === "contact" || quickCreate === "deal",
  });
  const contacts = useQuery({ ...contactsQuery(), enabled: quickCreate === "deal" });
  const notifications = useNotifications(true);
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    if (!notifications.userId || !notifications.items.length) return;

    const timer = window.setTimeout(() => {
      const storageKey = `zodiac-crm.popup-notifications.v1.${notifications.userId}`;
      let shownIds: string[] = [];
      try {
        const stored = window.localStorage.getItem(storageKey);
        shownIds = stored ? (JSON.parse(stored) as string[]) : [];
      } catch {
        shownIds = [];
      }

      const unread = new Set(notifications.unreadIds);
      const next = notifications.items.find(
        (item) => unread.has(item.id) && !shownIds.includes(item.id),
      );
      if (!next) return;

      const updated = [...shownIds, next.id].slice(-250);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {
        /* The pop-up can still be displayed when storage is unavailable. */
      }

      toast(next.title, {
        description: next.detail,
        duration: 12_000,
        action: {
          label: "Open",
          onClick: () => window.location.assign(next.href),
        },
        cancel: {
          label: "Dismiss",
          onClick: () => notifications.dismiss(next.id),
        },
      });
    }, 800);

    return () => window.clearTimeout(timer);
  }, [notifications.dismiss, notifications.items, notifications.unreadIds, notifications.userId]);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem("zodiac-crm-sidebar") === "collapsed");
    void supabase.auth.getUser().then(({ data }) => {
      const user = data.user;
      const name =
        typeof user?.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name
          : typeof user?.user_metadata?.name === "string"
            ? user.user_metadata.name
            : undefined;
      setAccountInitials(userInitials(name, user?.email));
    });
  }, []);

  useEffect(() => {
    void trackCrmSession(pathname);
    const heartbeat = window.setInterval(
      () => {
        void trackCrmSession(pathname, false);
      },
      3 * 60 * 1000,
    );

    return () => window.clearInterval(heartbeat);
  }, [pathname]);

  useEffect(() => {
    const trackCommunication = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;

      const href = anchor.getAttribute("href") ?? "";
      if (/web\.whatsapp\.com|wa\.me/i.test(href)) {
        void logCrmUsageEvent("whatsapp_opened", "Opened WhatsApp from CRM");
        return;
      }
      if (/mail\.google\.com|^mailto:/i.test(href)) {
        void logCrmUsageEvent("email_opened", "Opened email from CRM");
        return;
      }
    };

    document.addEventListener("click", trackCommunication, true);
    const onSaved = (attempt: CallLogAttempt) => {
      void queryClient.invalidateQueries({ queryKey: ["call-logs"] });
      void logCrmUsageEvent("call_initiated", "Started phone call from CRM", {
        metadata: { phone_number: attempt.phone, device: attempt.device.toLowerCase() },
      });
    };
    const onError = (attempt: CallLogAttempt) => {
      toast.error("Call log could not be auto-saved. Tap Retry to save it.", {
        duration: Infinity,
        action: {
          label: "Retry",
          onClick: () => {
            void attempt.save().then(
              () => {
                onSaved(attempt);
                toast.success("Call log saved");
              },
              () => onError(attempt),
            );
          },
        },
      });
    };
    const stopCallLogging = installCallLogging({
      onSaved,
      onError,
      onReturn: (attempt, returnedAt) =>
        setReviewCall({
          id: attempt.id,
          phone: attempt.phone,
          startedAt: attempt.startedAt,
          returnedAt,
          attempt,
        }),
    });
    return () => {
      document.removeEventListener("click", trackCommunication, true);
      stopCallLogging();
    };
  }, [queryClient]);

  const toggleSidebar = () => {
    setCollapsed((previous) => {
      const next = !previous;
      window.localStorage.setItem("zodiac-crm-sidebar", next ? "collapsed" : "expanded");
      return next;
    });
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <div className="flex min-h-dvh w-full bg-background">
      <RouteProgress />

      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col overflow-hidden bg-nav will-change-[width] transition-[width] duration-200 ease-out md:flex",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <SidebarBrand collapsed={collapsed} />
        <NavList
          collapsed={collapsed}
          isAdmin={isAdmin}
          onOpenAccessManagement={() => setAccessManagementOpen(true)}
        />
        <button
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="flex items-center gap-2 border-t border-nav-border px-4 py-3 text-xs text-nav-muted transition-colors hover:text-nav-foreground"
        >
          <ChevronsLeft className={cn("size-4 transition-transform", collapsed && "rotate-180")} />
          {!collapsed && "Collapse"}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1.5 border-b border-border bg-surface/95 px-2 backdrop-blur sm:gap-2 sm:px-5">
          <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="left"
              className="flex w-72 max-w-[85vw] flex-col overflow-hidden border-nav-border bg-nav p-0"
            >
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <SidebarBrand collapsed={false} />
              <NavList
                collapsed={false}
                isAdmin={isAdmin}
                onNavigate={() => setMobileNavOpen(false)}
                onOpenAccessManagement={() => {
                  setMobileNavOpen(false);
                  setAccessManagementOpen(true);
                }}
              />
            </SheetContent>
          </Sheet>

          <div className="min-w-0 flex-1 md:hidden">
            <p className="truncate text-sm font-semibold text-foreground">Zodiac CRM</p>
            <p className="truncate text-[10px] text-muted-foreground">BD &amp; L&amp;D workspace</p>
          </div>

          <button
            onClick={() => setSearchOpen(true)}
            aria-label="Search records"
            className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-all hover:bg-muted hover:text-foreground md:flex md:h-9 md:min-w-0 md:flex-1 md:justify-start md:gap-2 md:rounded-lg md:border md:border-input md:bg-background md:px-3 md:text-sm md:hover:border-brand-accent/60 md:hover:shadow-card sm:max-w-md"
          >
            <Search className="size-4 shrink-0" />
            <span className="hidden truncate md:inline">Search records</span>
          </button>

          <div className="ml-auto flex items-center gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" className="gap-1.5">
                  <Plus className="size-4" />
                  <span className="hidden sm:inline">Create</span>
                  <ChevronDown className="hidden size-3.5 opacity-70 sm:inline" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Quick create</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setQuickCreate("lead")}>
                  Corporate Lead
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setQuickCreate("contact")}>
                  Contact
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setQuickCreate("deal")}>
                  BD Proposal
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="ghost"
              size="icon"
              className="inline-flex size-9 shrink-0"
              aria-label="Open follow-ups and schedule"
              onClick={() => setScheduleOpen(true)}
            >
              <CalendarDays className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="relative inline-flex size-9 shrink-0"
              aria-label={
                notifications.unreadCount > 0
                  ? `Open notifications, ${notifications.unreadCount} unread`
                  : "Open notifications"
              }
              onClick={() => setNotificationsOpen(true)}
            >
              <Bell className="size-4" />
              {notifications.unreadCount > 0 && (
                <span className="absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground">
                  {notifications.unreadCount > 9 ? "9+" : notifications.unreadCount}
                </span>
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="hidden rounded-full sm:inline-flex"
                  aria-label="Account menu"
                >
                  <span className="grid size-8 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                    {accountInitials}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Signed-in account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {isAdmin ? (
                  <DropdownMenuItem onClick={() => setAccessManagementOpen(true)} className="gap-2">
                    <ShieldCheck className="size-4" />
                    Access Management
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onClick={signOut} className="gap-2">
                  <LogOut className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <UpdateBanner />
        <CallDraftRecovery onResume={setReviewCall} />

        {pathname !== "/usage" && pathname !== "/calls" ? (
          <GlobalOwnerTabs
            isAdmin={isAdmin}
            bdOnly={["/daily-performance", "/team-performance"].includes(pathname)}
          />
        ) : null}

        <main key={pathname} className="crm-route-enter min-w-0 flex-1 pb-20 md:pb-0">
          {children}
        </main>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(4rem+env(safe-area-inset-bottom))] grid-cols-5 border-t border-border bg-surface/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur md:hidden"
      >
        {mobileNavItems.map((item) => {
          const active = pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium text-muted-foreground transition-colors",
                active && "text-primary",
              )}
            >
              {active ? (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />
              ) : null}
              <item.icon className={cn("size-5", active && "stroke-[2.4]")} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <Menu className="size-5" />
          <span>More</span>
        </button>
      </nav>

      {reviewCall ? (
        <CallUpdateDialog
          key={reviewCall.id}
          call={reviewCall}
          onClose={() => setReviewCall(null)}
        />
      ) : null}

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />

      {isAdmin ? (
        <AccessManagement open={accessManagementOpen} onOpenChange={setAccessManagementOpen} />
      ) : null}

      <ScheduleDrawer open={scheduleOpen} onOpenChange={setScheduleOpen} />

      <NotificationsDrawer
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        items={notifications.items}
        unreadIds={notifications.unreadIds}
        markAllRead={notifications.markAllRead}
        clearAll={notifications.clearAll}
        dismiss={notifications.dismiss}
      />

      <RecordDialog
        open={quickCreate === "lead"}
        onOpenChange={(open) => !open && setQuickCreate(null)}
        table="leads"
        title="New Corporate Lead"
        fields={leadFields}
      />
      <RecordDialog
        open={quickCreate === "contact"}
        onOpenChange={(open) => !open && setQuickCreate(null)}
        table="contacts"
        title="Create Contact"
        fields={contactFields(accounts.data ?? [])}
      />
      <RecordDialog
        open={quickCreate === "deal"}
        onOpenChange={(open) => !open && setQuickCreate(null)}
        table="deals"
        title="New BD Proposal"
        fields={dealFields(accounts.data ?? [], contacts.data ?? [])}
      />
    </div>
  );
}
