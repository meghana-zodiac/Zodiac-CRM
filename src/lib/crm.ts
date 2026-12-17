import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Account = Tables<"accounts">;
export type Contact = Tables<"contacts">;
export type Deal = Tables<"deals">;
export type Activity = Tables<"activities">;
export type Lead = Tables<"leads">;
export type Trainer = Tables<"trainers">;
export type TrainingRequest = Tables<"training_requests">;
export type TrainingBatch = Tables<"training_batches">;
export type ActivityRelatedRecord = {
  value: string;
  label: string;
};

export type ContactWithAccount = Contact & { accounts: { name: string } | null };
export type DealWithRefs = Deal & {
  accounts: { name: string } | null;
  contacts: { first_name: string | null; last_name: string } | null;
};
export type TrainingRequestWithRefs = TrainingRequest & {
  accounts: { name: string } | null;
  trainers: { full_name: string } | null;
};
export type TrainingBatchWithRefs = TrainingBatch & {
  trainers: { full_name: string } | null;
  training_requests: { course_topic: string; accounts: { name: string } | null } | null;
};

/* ---------------------------------- enums --------------------------------- */

/** Staffing / Consulting SLA pipeline */
export const BD_STAGES = [
  "New Lead",
  "Pitch Scheduled",
  "Proposal Sent",
  "SLA Negotiation",
  "SLA Signed",
] as const;

export function bdStageLabel(stage: string) {
  return stage === "New Lead" ? "New Opportunity" : stage;
}

/** L&D training pipeline */
export const TRAINING_STATUSES = [
  "Inquiry Received",
  "Curriculum & Quote Sent",
  "Trainer Assigned",
  "Batch Scheduled",
  "Completed & Invoiced",
] as const;

export const SERVICE_LINES = [
  "Recruitment & Staffing",
  "Executive Search",
  "RPO",
  "HR Consulting",
  "Technical Training",
  "Soft Skills / Leadership Training",
  "Background Verification (BGV)",
  "OD Interventions & Change Management",
  "Salary Benchmarking & Comp Structure",
] as const;

/** Service lines that unlock extra tracking fields on proposals & activities. */
export const BGV_SERVICE_LINE = "Background Verification (BGV)";
export const OD_SERVICE_LINE = "OD Interventions & Change Management";
export const COMP_SERVICE_LINE = "Salary Benchmarking & Comp Structure";

export const BGV_CHECK_TYPES = ["Employment", "Academic", "Criminal", "Address", "CIBIL"] as const;
export const BGV_VERIFICATION_STATUSES = [
  "Pending Docs",
  "In Progress",
  "Verified - Green",
  "Flagged - Red",
] as const;
export const OD_SCOPES = [
  "Leadership",
  "Performance Management",
  "Culture",
  "Restructuring",
] as const;
export const OD_DELIVERABLES = ["SOPs", "Diagnostic Report", "Policy Framework"] as const;
export const BENCHMARK_METRICS = ["Base Salary", "Variable", "ESOPs", "Benefits"] as const;
export const BENCHMARK_PERCENTILES = ["50th Percentile", "75th Percentile"] as const;

export const LEAD_STATUSES = ["New", "Contacted", "Converted", "Not Interested"] as const;

export const LEAD_PRIORITIES = ["Hot", "Warm", "Cold"] as const;
export type LeadPriority = (typeof LEAD_PRIORITIES)[number];

export const LEAD_SOURCES = [
  "Inbound Website",
  "Referral",
  "LinkedIn Outreach",
  "Cold Call",
  "Event",
  "Naukri Resdex",
] as const;

export function normalizeLeadSource(value: string): (typeof LEAD_SOURCES)[number] | null {
  const normalized = value.trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " ");

  if (!normalized) return null;
  if (["naukri", "naukri com", "naukri resdex"].includes(normalized)) {
    return "Naukri Resdex";
  }

  return LEAD_SOURCES.find((source) => source.toLowerCase() === normalized) ?? null;
}

export const TRAINING_TYPES = ["Technical", "Soft Skills"] as const;
export const BATCH_STATUSES = ["Scheduled", "In Progress", "Completed", "Cancelled"] as const;
export const ACTIVITY_STATUSES = ["Pending", "In Progress", "Completed"] as const;
export const ACTIVITY_TYPES = ["Task", "Meeting", "Call"] as const;
export const CLIENT_TYPES = [
  "Recruitment",
  "HR Consulting",
  "Training",
  "Multi-service",
  "Background Verification (BGV)",
  "OD Interventions & Change Management",
  "Salary Benchmarking & Comp Structure",
] as const;
export const DELIVERY_MODES = ["Onsite", "Virtual", "Hybrid"] as const;

export const TECHNICAL_COURSES = [
  "Advanced Excel",
  "Power BI",
  "Java Programming",
  "AI & Automation",
  "Data Analytics",
] as const;
export const SOFT_SKILL_COURSES = [
  "Leadership Development",
  "Sales Negotiation",
  "Communication Skills",
  "Business Etiquette",
  "Team Collaboration",
  "POSH Awareness",
] as const;
export const ALL_COURSES = [...TECHNICAL_COURSES, ...SOFT_SKILL_COURSES] as const;

export type BdStage = (typeof BD_STAGES)[number];
export type TrainingStatus = (typeof TRAINING_STATUSES)[number];
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/* --------------------------------- queries -------------------------------- */

function unwrap<T>({ data, error }: { data: unknown; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return (data ?? []) as T;
}

export const accountsQuery = () =>
  queryOptions({
    queryKey: ["accounts"],
    queryFn: async () =>
      unwrap<Account[]>(
        await supabase.from("accounts").select("*").order("created_at", { ascending: false }),
      ),
  });

export const contactsQuery = () =>
  queryOptions({
    queryKey: ["contacts"],
    queryFn: async () =>
      unwrap<ContactWithAccount[]>(
        await supabase
          .from("contacts")
          .select("*, accounts(name)")
          .order("created_at", { ascending: false }),
      ),
  });

const LEADS_PAGE_SIZE = 1000;

async function fetchAllLeads() {
  const leads: Lead[] = [];

  for (let from = 0; ; from += LEADS_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("leads")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + LEADS_PAGE_SIZE - 1);

    const page = unwrap<Lead[]>({ data, error });
    leads.push(...page);

    if (page.length < LEADS_PAGE_SIZE) break;
  }

  return leads;
}

export const leadsQuery = () =>
  queryOptions({
    queryKey: ["leads"],
    queryFn: fetchAllLeads,
  });

export const leadDashboardCountsQuery = () =>
  queryOptions({
    queryKey: ["dashboard", "lead-counts"],
    queryFn: async () => {
      const [all, active] = await Promise.all([
        supabase.from("leads").select("id", { count: "exact", head: true }),
        supabase
          .from("leads")
          .select("id", { count: "exact", head: true })
          .in("status", ["New", "Contacted"]),
      ]);

      if (all.error) throw new Error(all.error.message);
      if (active.error) throw new Error(active.error.message);
      return { total: all.count ?? 0, active: active.count ?? 0 };
    },
  });

export type DashboardRecord = {
  id: string;
  type: "Lead" | "Client" | "Contact" | "Proposal" | "Trainer";
  title: string;
  detail: string;
  created_at: string;
  to: "/leads" | "/accounts" | "/contacts" | "/deals" | "/trainers";
};

export const dashboardOverviewQuery = () =>
  queryOptions({
    queryKey: ["dashboard", "overview"],
    queryFn: async () => {
      const [
        accounts,
        contacts,
        leads,
        deals,
        trainers,
        recentAccounts,
        recentContacts,
        recentLeads,
        recentDeals,
        recentTrainers,
      ] = await Promise.all([
        supabase.from("accounts").select("id", { count: "exact", head: true }),
        supabase.from("contacts").select("id", { count: "exact", head: true }),
        supabase.from("leads").select("id", { count: "exact", head: true }),
        supabase.from("deals").select("id", { count: "exact", head: true }),
        supabase.from("trainers").select("id", { count: "exact", head: true }),
        supabase
          .from("accounts")
          .select("id,name,industry,created_at")
          .order("created_at", { ascending: false })
          .limit(4),
        supabase
          .from("contacts")
          .select("id,first_name,last_name,email,created_at")
          .order("created_at", { ascending: false })
          .limit(4),
        supabase
          .from("leads")
          .select("id,contact_name,company_name,status,created_at")
          .order("created_at", { ascending: false })
          .limit(4),
        supabase
          .from("deals")
          .select("id,deal_name,stage,created_at")
          .order("created_at", { ascending: false })
          .limit(4),
        supabase
          .from("trainers")
          .select("id,full_name,expertise,created_at")
          .order("created_at", { ascending: false })
          .limit(4),
      ]);

      const results = [accounts, contacts, leads, deals, trainers];
      const failed = results.find((result) => result.error);
      if (failed?.error) throw new Error(failed.error.message);

      const recentResults = [
        recentAccounts,
        recentContacts,
        recentLeads,
        recentDeals,
        recentTrainers,
      ];
      const recentFailed = recentResults.find((result) => result.error);
      if (recentFailed?.error) throw new Error(recentFailed.error.message);

      const records: DashboardRecord[] = [
        ...(recentAccounts.data ?? []).map((row) => ({
          id: row.id,
          type: "Client" as const,
          title: row.name,
          detail: row.industry || "Corporate client",
          created_at: row.created_at,
          to: "/accounts" as const,
        })),
        ...(recentContacts.data ?? []).map((row) => ({
          id: row.id,
          type: "Contact" as const,
          title: fullName(row.first_name, row.last_name),
          detail: row.email || "Client contact",
          created_at: row.created_at,
          to: "/contacts" as const,
        })),
        ...(recentLeads.data ?? []).map((row) => ({
          id: row.id,
          type: "Lead" as const,
          title: row.contact_name || row.company_name,
          detail: [row.company_name, row.status].filter(Boolean).join(" · ") || "Corporate lead",
          created_at: row.created_at,
          to: "/leads" as const,
        })),
        ...(recentDeals.data ?? []).map((row) => ({
          id: row.id,
          type: "Proposal" as const,
          title: row.deal_name,
          detail: row.stage,
          created_at: row.created_at,
          to: "/deals" as const,
        })),
        ...(recentTrainers.data ?? []).map((row) => ({
          id: row.id,
          type: "Trainer" as const,
          title: row.full_name,
          detail: row.expertise || "Trainer profile",
          created_at: row.created_at,
          to: "/trainers" as const,
        })),
      ]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 8);

      return {
        counts: {
          accounts: accounts.count ?? 0,
          contacts: contacts.count ?? 0,
          leads: leads.count ?? 0,
          deals: deals.count ?? 0,
          trainers: trainers.count ?? 0,
        },
        records,
      };
    },
  });

export const dealsQuery = () =>
  queryOptions({
    queryKey: ["deals"],
    queryFn: async () =>
      unwrap<DealWithRefs[]>(
        await supabase
          .from("deals")
          .select("*, accounts(name), contacts(first_name, last_name)")
          .order("created_at", { ascending: false }),
      ),
  });

const activityRows = () => supabase.from("activities").select("*");

async function readActivityPages(query: typeof activityRows) {
  const rows: Activity[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const page = unwrap<Activity[]>(
      await query()
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + pageSize - 1),
    );
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export const activitiesQuery = () =>
  queryOptions({
    queryKey: ["activities"],
    queryFn: async () =>
      unwrap<Activity[]>(await activityRows().order("created_at", { ascending: false })),
  });

export const taskActivitiesQuery = () =>
  queryOptions({
    queryKey: ["activities", "tasks"],
    queryFn: () => readActivityPages(() => activityRows().eq("activity_type", "Task")),
  });

export const activityAlertsQuery = () =>
  queryOptions({
    queryKey: ["activities", "alerts"],
    refetchInterval: 30_000,
    queryFn: () => {
      const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
      return readActivityPages(() =>
        activityRows().or(
          `and(status.neq.Completed,or(due_date.not.is.null,reminder_at.not.is.null)),and(activity_type.eq.Meeting,status.eq.Completed,due_date.gte.${weekAgo})`,
        ),
      );
    },
  });

export const activityRelatedRecordsQuery = () =>
  queryOptions({
    queryKey: ["activity-related-records"],
    staleTime: 60_000,
    queryFn: async (): Promise<ActivityRelatedRecord[]> => {
      const [accounts, contacts, leads] = await Promise.all([
        supabase
          .from("accounts")
          .select("id,name")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("contacts")
          .select("id,first_name,last_name")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("leads")
          .select("id,company_name,contact_name")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);
      const failed = [accounts, contacts, leads].find((result) => result.error);
      if (failed?.error) throw new Error(failed.error.message);
      return [
        ...(leads.data ?? []).map((row) => ({
          value: row.id,
          label: `[Lead] ${row.company_name}${row.contact_name ? ` · ${row.contact_name}` : ""}`,
        })),
        ...(accounts.data ?? []).map((row) => ({ value: row.id, label: `[Client] ${row.name}` })),
        ...(contacts.data ?? []).map((row) => ({
          value: row.id,
          label: `[Contact] ${fullName(row.first_name, row.last_name)}`,
        })),
      ];
    },
  });

export const trainersQuery = () =>
  queryOptions({
    queryKey: ["trainers"],
    queryFn: async () =>
      unwrap<Trainer[]>(
        await supabase.from("trainers").select("*").order("created_at", { ascending: false }),
      ),
  });

export const trainingRequestsQuery = () =>
  queryOptions({
    queryKey: ["training_requests"],
    queryFn: async () =>
      unwrap<TrainingRequestWithRefs[]>(
        await supabase
          .from("training_requests")
          .select("*, accounts(name), trainers(full_name)")
          .order("created_at", { ascending: false }),
      ),
  });

export const trainingBatchesQuery = () =>
  queryOptions({
    queryKey: ["training_batches"],
    queryFn: async () =>
      unwrap<TrainingBatchWithRefs[]>(
        await supabase
          .from("training_batches")
          .select("*, trainers(full_name), training_requests(course_topic, accounts(name))")
          .order("created_at", { ascending: false }),
      ),
  });

/* -------------------------------- mutations ------------------------------- */

export type CrmTable =
  | "accounts"
  | "contacts"
  | "leads"
  | "deals"
  | "activities"
  | "trainers"
  | "training_requests"
  | "training_batches";

export async function createRecord(
  table: CrmTable,
  values: Record<string, unknown>,
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase.from(table) as any).insert(values);
  if (error) throw new Error(error.message);
}

export async function updateRecord(
  table: CrmTable,
  id: string,
  values: Record<string, unknown>,
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase.from(table) as any).update(values).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteRecord(table: CrmTable, id: string): Promise<void> {
  const { data, error } = await supabase.from(table).delete().eq("id", id).select("id");
  if (error?.code === "23503") {
    throw new Error(
      table === "accounts"
        ? "This client cannot be deleted while it has linked records such as contracts or shared proposals. Its history has been preserved."
        : "This record cannot be deleted because other records are linked to it.",
    );
  }
  if (error) throw new Error(error.message);
  if (data?.length !== 1) {
    throw new Error("Nothing was deleted. The record may no longer exist, or you may not have permission to delete it.");
  }
}

/* -------------------------------- formatters ------------------------------ */

export function fullName(first: string | null | undefined, last: string | null | undefined) {
  return [first, last].filter(Boolean).join(" ") || "—";
}

export function currency(amount: number | null | undefined) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount ?? 0);
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const DATE_MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function dateOnlyParts(value: string) {
  const raw = value.trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return { day: Number(iso[3]), month: Number(iso[2]), year: Number(iso[1]) };
  const dmy = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) return { day: Number(dmy[1]), month: Number(dmy[2]), year: Number(dmy[3]) };
  const legacy = raw.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
  const month = legacy ? DATE_MONTHS[legacy[2].slice(0, 3).toLowerCase()] : undefined;
  if (legacy && month) return { day: Number(legacy[1]), month, year: Number(legacy[3]) };
  return null;
}

export function toDateInputValue(value: string | null | undefined) {
  if (!value) return "";
  const parts = dateOnlyParts(value);
  if (!parts) return "";
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  if (
    date.getUTCFullYear() !== parts.year ||
    date.getUTCMonth() !== parts.month - 1 ||
    date.getUTCDate() !== parts.day
  ) {
    return "";
  }
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function formatDateOnly(value: string | null | undefined) {
  const iso = toDateInputValue(value);
  if (!iso) return value?.trim() || "—";
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Dated activities first, nearest date/time first; undated records last. */
export function compareActivityDates(
  a: Pick<Activity, "due_date" | "created_at">,
  b: Pick<Activity, "due_date" | "created_at">,
) {
  const aDue = a.due_date ? new Date(a.due_date).getTime() : Number.POSITIVE_INFINITY;
  const bDue = b.due_date ? new Date(b.due_date).getTime() : Number.POSITIVE_INFINITY;
  if (aDue !== bDue) return aDue - bDue;
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

export function isToday(value: string | null | undefined) {
  if (!value) return false;
  return new Date(value).toDateString() === new Date().toDateString();
}

export function isThisMonth(value: string | null | undefined) {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
}

export function dueBadge(value: string | null | undefined) {
  if (!value) return { label: "No date", tone: "neutral" as const };
  const due = new Date(value);
  const today = new Date();
  const sameDay = due.toDateString() === today.toDateString();
  if (sameDay) return { label: "Today", tone: "warning" as const };
  if (due.getTime() < today.getTime()) return { label: "Overdue", tone: "danger" as const };
  return { label: "Upcoming", tone: "success" as const };
}
