import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fullName, type Activity, type DashboardRecord, type TrainingRequest } from "./crm";
import { matchesCrmOwner } from "./crm-owner";
import { indiaDayBounds } from "./performance";

/** Display filtering only; every query remains subject to the existing database RLS. */
export function homeOwnerFilter(owner: string) {
  const labels =
    owner.trim().toLowerCase() === "nuzhat k" || owner.trim().toLowerCase() === "nuzhat"
      ? ["Nuzhat K", "Nuzhat"]
      : [owner.trim()];
  return labels
    .map((label) => `owner_name.ilike."${label.replace(/[\\%_]/g, "\\$&").replace(/"/g, '\\"')}"`)
    .join(",");
}
function scoped<T extends { or: (filters: string) => T }>(query: T, owner: string) {
  return owner === "all" ? query : query.or(homeOwnerFilter(owner));
}
export const homeCountsQuery = (owner: string) =>
  queryOptions({
    queryKey: ["dashboard", "home-counts", owner],
    queryFn: async () => {
      const results = await Promise.all(
        ["leads", "accounts", "contacts", "trainers"].map((table) =>
          scoped(
            supabase
              .from(table as "leads" | "accounts" | "contacts" | "trainers")
              .select("id", { count: "exact", head: true }),
            owner,
          ),
        ),
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
      return {
        leads: results[0]!.count ?? 0,
        clients: results[1]!.count ?? 0,
        contacts: results[2]!.count ?? 0,
        trainers: results[3]!.count ?? 0,
      };
    },
  });
export const homeActivitiesQuery = (owner: string) =>
  queryOptions({
    queryKey: ["activities", "home", owner],
    refetchInterval: 60000,
    queryFn: async () => {
      const rows: Activity[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await scoped(
          supabase.from("activities").select("*").neq("status", "Completed"),
          owner,
        )
          .order("due_date", { nullsFirst: false })
          .order("id")
          .range(from, from + 999);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) return rows;
      }
    },
  });
export function isHomeAction(a: Activity) {
  if (a.status === "Completed") return false;
  if (a.activity_type !== "Meeting") return a.activity_type === "Task";
  const details =
    a.service_details && typeof a.service_details === "object" && !Array.isArray(a.service_details)
      ? a.service_details
      : {};
  return (
    !["Held", "Cancelled"].includes(a.meeting_outcome ?? "") &&
    details["calendar_status"] !== "cancelled" &&
    !(a.meeting_outcome === "Rescheduled" && a.calendar_event_id)
  );
}
export function homeWork(activities: Activity[], owner: string, today: string) {
  const bounds = indiaDayBounds(today),
    start = Date.parse(bounds.start),
    end = Date.parse(bounds.end);
  const all = activities.filter((a) => matchesCrmOwner(owner, a.owner_name) && isHomeAction(a));
  const time = (a: Activity) => (a.due_date ? Date.parse(a.due_date) : Infinity);
  const tasksToday = all.filter(
    (a) => a.activity_type === "Task" && time(a) >= start && time(a) < end,
  );
  const overdueTasks = all.filter((a) => a.activity_type === "Task" && time(a) < start);
  const meetingsToday = all.filter(
    (a) => a.activity_type === "Meeting" && time(a) >= start && time(a) < end,
  );
  const attention = all
    .filter((a) => !a.due_date || time(a) < end)
    .sort((a, b) => {
      const group = (x: Activity) => (!x.due_date ? 2 : time(x) >= start ? 0 : 1);
      return group(a) - group(b) || time(a) - time(b) || a.id.localeCompare(b.id);
    });
  return { tasksToday, overdueTasks, meetingsToday, attention };
}
export function homeActivityState(a: Activity, today: string) {
  if (!a.due_date) return "No date set";
  const { start, end } = indiaDayBounds(today);
  const when = Date.parse(a.due_date);
  if (when < Date.parse(start))
    return a.activity_type === "Meeting" ? "Past meeting · update outcome" : "Overdue";
  return when < Date.parse(end) ? "Today" : "Upcoming";
}
export const homeRecentQuery = (owner: string) =>
  queryOptions({
    queryKey: ["dashboard", "home-recent", owner],
    queryFn: async () => {
      const [accounts, contacts, leads, trainers] = await Promise.all([
        scoped(supabase.from("accounts").select("id,name,industry,created_at,owner_name"), owner)
          .order("created_at", { ascending: false })
          .limit(4),
        scoped(
          supabase.from("contacts").select("id,first_name,last_name,email,created_at,owner_name"),
          owner,
        )
          .order("created_at", { ascending: false })
          .limit(4),
        scoped(
          supabase
            .from("leads")
            .select("id,contact_name,company_name,status,created_at,owner_name"),
          owner,
        )
          .order("created_at", { ascending: false })
          .limit(4),
        scoped(
          supabase.from("trainers").select("id,full_name,expertise,created_at,owner_name"),
          owner,
        )
          .order("created_at", { ascending: false })
          .limit(4),
      ]);
      const error = [accounts, contacts, leads, trainers].find((r) => r.error)?.error;
      if (error) throw error;
      const rows: DashboardRecord[] = [
        ...(accounts.data ?? [])
          .filter((r) => matchesCrmOwner(owner, r.owner_name))
          .map((r) => ({
            id: r.id,
            type: "Client" as const,
            title: r.name,
            detail: r.industry ?? "Client",
            created_at: r.created_at,
            to: "/accounts" as const,
          })),
        ...(contacts.data ?? [])
          .filter((r) => matchesCrmOwner(owner, r.owner_name))
          .map((r) => ({
            id: r.id,
            type: "Contact" as const,
            title: fullName(r.first_name, r.last_name),
            detail: r.email ?? "Contact",
            created_at: r.created_at,
            to: "/contacts" as const,
          })),
        ...(leads.data ?? [])
          .filter((r) => matchesCrmOwner(owner, r.owner_name))
          .map((r) => ({
            id: r.id,
            type: "Lead" as const,
            title: r.company_name,
            detail: r.contact_name ?? r.status,
            created_at: r.created_at,
            to: "/leads" as const,
          })),
        ...(trainers.data ?? [])
          .filter((r) => matchesCrmOwner(owner, r.owner_name))
          .map((r) => ({
            id: r.id,
            type: "Trainer" as const,
            title: r.full_name,
            detail: r.expertise ?? "Trainer",
            created_at: r.created_at,
            to: "/trainers" as const,
          })),
      ];
      return rows.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8);
    },
  });
export const homeTrainingQuery = (owner: string) =>
  queryOptions({
    queryKey: ["training_requests", "home", owner],
    queryFn: async () => {
      const rows: TrainingRequest[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await scoped(supabase.from("training_requests").select("*"), owner)
          .order("id")
          .range(from, from + 999);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) return rows;
      }
    },
  });
export const homeReferencesQuery = (owner: string, activities: Activity[]) => {
  const refs = [
    ...new Set(
      activities
        .filter((a) => a.related_to_id)
        .map((a) => `${a.related_to_type}|${a.related_to_id}`),
    ),
  ].sort();
  return queryOptions({
    queryKey: ["dashboard", "home-references", owner, ...refs],
    queryFn: async () => {
      const labels: Record<string, string> = {};
      const groups = [
        { types: ["Client"], table: "accounts" },
        { types: ["Lead", "Corporate Lead"], table: "leads" },
        { types: ["Client Contact"], table: "contacts" },
      ] as const;
      await Promise.all(
        groups.map(async (group) => {
          const ids = [
            ...new Set(
              activities
                .filter((a) => (group.types as readonly string[]).includes(a.related_to_type ?? ""))
                .map((a) => a.related_to_id)
                .filter((id): id is string => Boolean(id)),
            ),
          ];
          for (let from = 0; from < ids.length; from += 100) {
            const selected = ids.slice(from, from + 100);
            if (group.table === "accounts") {
              const { data, error } = await supabase
                .from("accounts")
                .select("id,name")
                .in("id", selected);
              if (error) throw error;
              for (const r of data ?? []) labels[`Client|${r.id}`] = r.name;
            } else if (group.table === "leads") {
              const { data, error } = await supabase
                .from("leads")
                .select("id,company_name,contact_name")
                .in("id", selected);
              if (error) throw error;
              for (const r of data ?? [])
                for (const type of group.types)
                  labels[`${type}|${r.id}`] = [r.company_name, r.contact_name]
                    .filter(Boolean)
                    .join(" · ");
            } else {
              const { data, error } = await supabase
                .from("contacts")
                .select("id,first_name,last_name,accounts(name)")
                .in("id", selected);
              if (error) throw error;
              for (const r of data ?? [])
                labels[`Client Contact|${r.id}`] = [
                  r.accounts?.name,
                  fullName(r.first_name, r.last_name),
                ]
                  .filter(Boolean)
                  .join(" · ");
            }
          }
        }),
      );
      return labels;
    },
  });
};
export function homeActivityLink(a: Activity) {
  return a.activity_type === "Meeting"
    ? "/meetings"
    : a.activity_type === "Task"
      ? "/tasks"
      : a.activity_type === "Call"
        ? "/calls"
        : "/meetings";
}
