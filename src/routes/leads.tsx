import { LinkedInLink } from "@/components/crm/linkedin-link";
import { linkedinUrl, validateLinkedInUrl } from "@/lib/linkedin-url";
import { notifyCrmEmailOpened } from "@/lib/crm-email-confirmation";
import {
  LEAD_FOLLOW_UP_FIELDS,
  leadFollowUpValues,
  findPendingLeadFollowUp,
} from "@/lib/lead-follow-up";
import { CALL_STATUSES, CALL_STATUS_STYLE, isCallStatus, type CallStatus } from "@/lib/call-status";
import { ConvertLeadButton } from "@/components/crm/convert-lead-button";
import { useCrmIdentity } from "@/components/crm/use-crm-identity";
import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Clock3,
  FileSpreadsheet,
  Mail,
  MessageCircle,
  NotebookPen,
  Phone,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

import { ListModule, type Column } from "@/components/crm/list-module";
import { ModuleTabs, type ModuleTab } from "@/components/crm/module-tabs";
import { ApolloProspector } from "@/components/crm/apollo-prospector";
import { StatusPill } from "@/components/crm/status-pill";
import { leadFields } from "@/components/crm/field-defs";
import { LeadImportDialog } from "@/components/crm/lead-import-dialog";
import { RecordDialog } from "@/components/crm/record-dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { activityFields } from "@/components/crm/field-defs";
import {
  LEAD_PRIORITIES,
  type LeadPriority,
  currency,
  formatDateOnly,
  updateRecord,
  type ActivityType,
  type Activity,
  type Lead,
} from "@/lib/crm";
import { syncCeipalLeadContacts, syncCeipalLeads } from "@/lib/ceipal.functions";
import { supabase } from "@/integrations/supabase/client";
import { whatsappNumber, telephoneUrl, dialNumbers } from "@/lib/phone-links";
import { leadPriorityStyle, LEAD_PRIORITY_STYLES } from "@/lib/lead-priority";
import { ownerMatches, useOwnerScope } from "@/components/crm/owner-filter";
import {
  leadCountryKey,
  leadCountryName,
  leadMarket,
  matchesLeadGeography,
  UNKNOWN_COUNTRY,
  type LeadMarket,
} from "@/lib/lead-geography";

export const Route = createFileRoute("/leads")({
  head: () => ({
    meta: [
      { title: "Corporate Leads — Zodiac HR Consultants" },
      {
        name: "description",
        content:
          "Qualify inbound and outbound corporate leads for staffing, executive search, RPO, HR consulting and training engagements.",
      },
      { property: "og:title", content: "Corporate Leads — Zodiac HR Consultants" },
      {
        property: "og:description",
        content:
          "Qualify inbound and outbound corporate leads for staffing, executive search, RPO, HR consulting and training engagements.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LeadsPage,
});

const CLEAR_CALL_STATUS = "__clear_call_status__";
const UNASSIGNED_PRIORITY = "__unassigned_priority__";

function PrioritySelect({
  value,
  onChange,
  disabled,
}: {
  value: string | null;
  onChange: (priority: LeadPriority | null) => void;
  disabled?: boolean;
}) {
  const style = leadPriorityStyle(value);
  return (
    <div onClick={(event) => event.stopPropagation()}>
      <Select
        value={value ?? UNASSIGNED_PRIORITY}
        onValueChange={(priority) =>
          onChange(priority === UNASSIGNED_PRIORITY ? null : (priority as LeadPriority))
        }
        disabled={disabled}
      >
        <SelectTrigger
          className={`h-9 w-full min-w-0 ${style?.pill ?? "bg-surface"}`}
          aria-label="Lead priority"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={UNASSIGNED_PRIORITY}>Not set</SelectItem>
          {LEAD_PRIORITIES.map((priority) => (
            <SelectItem key={priority} value={priority}>
              <span className="flex items-center gap-2">
                <span
                  className={`size-2.5 rounded-full ${LEAD_PRIORITY_STYLES[priority].dot}`}
                  aria-hidden="true"
                />
                {priority}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function whatsappUrl(value: string) {
  return `https://wa.me/${whatsappNumber(value)}`;
}

function gmailComposeUrl(email: string, subject?: string) {
  const subjectParameter = subject ? `&su=${encodeURIComponent(subject)}` : "";
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}${subjectParameter}`;
}

function leadCompanyKey(row: Lead) {
  const company = row.company_name?.trim().toLocaleLowerCase();
  return company ? `${leadCountryKey(row.country)}:${company}` : `lead:${row.id}`;
}

type InlineLeadField =
  | "contact_name"
  | "company_name"
  | "industry"
  | "city"
  | "country"
  | "linkedin_url"
  | "designation"
  | "phone"
  | "phone_2"
  | "email"
  | "landline"
  | "age_or_dob"
  | "notes";

function CallStatusSelect({
  value,
  onChange,
  disabled,
}: {
  value: string | null;
  onChange: (status: CallStatus | null) => void;
  disabled?: boolean;
}) {
  const selected = isCallStatus(value) ? value : null;
  return (
    <div onClick={(event) => event.stopPropagation()}>
      <Select
        value={value || CLEAR_CALL_STATUS}
        onValueChange={(status) =>
          onChange(status === CLEAR_CALL_STATUS ? null : (status as CallStatus))
        }
        disabled={disabled}
      >
        <SelectTrigger
          className={`h-9 w-full min-w-0 border ${selected ? CALL_STATUS_STYLE[selected].pill : "bg-surface"}`}
          aria-label="Call status"
        >
          <SelectValue placeholder="Select status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={CLEAR_CALL_STATUS}>
            <span className="text-muted-foreground">Select status</span>
          </SelectItem>
          {value && !selected ? (
            <SelectItem value={value} disabled>
              {value} (saved previously)
            </SelectItem>
          ) : null}
          {CALL_STATUSES.map((status) => (
            <SelectItem key={status} value={status}>
              <span className="flex items-center gap-2">
                <span className={`size-2.5 rounded-full ${CALL_STATUS_STYLE[status].dot}`} />
                {status}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function InlineLeadCell({
  value,
  displayValue,
  required = false,
  actionHref,
  actionLabel,
  recordId,
  recordCountry,
  onSave,
}: {
  value: string | null;
  displayValue?: string | undefined;
  required?: boolean;
  actionHref?: string | undefined;
  actionLabel?: string | undefined;
  recordId?: string;
  recordCountry?: string | null;
  onSave: (value: string | null) => Promise<void>;
}) {
  const initialValue = value ?? "";
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const cancelRef = useRef(false);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!editing) setDraft(initialValue);
  }, [editing, initialValue]);

  const save = async () => {
    if (cancelRef.current) {
      cancelRef.current = false;
      return;
    }
    const normalized = draft.trim();
    if (required && !normalized) {
      toast.error("This field cannot be left empty.");
      return;
    }
    if (normalized === initialValue.trim()) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onSave(normalized || null);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    const isPhoneLink = Boolean(actionHref?.startsWith("tel:") && value);
    const DisplayValue = isPhoneLink ? "a" : "span";
    return (
      <DisplayValue
        href={isPhoneLink ? actionHref : undefined}
        data-call-record-id={isPhoneLink ? recordId : undefined}
        data-call-record-type={isPhoneLink ? "Lead" : undefined}
        data-call-country={isPhoneLink ? (recordCountry ?? undefined) : undefined}
        className={`block min-h-5 ${actionHref && value ? "cursor-pointer text-primary hover:underline" : "cursor-text"}`}
        title={
          actionHref && value
            ? `${actionLabel ?? "Open"} (double-click to edit)`
            : `${displayValue ?? value ?? "—"} (double-click to edit)`
        }
        onClick={(event) => {
          event.stopPropagation();
          if (isPhoneLink || !actionHref || !value) return;
          if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
          clickTimerRef.current = setTimeout(() => {
            if (/^https:\/\/mail\.google\.com\//i.test(actionHref)) {
              const recipient = new URL(actionHref).searchParams.get("to");
              if (recipient) notifyCrmEmailOpened(recipient, recordId, "Lead");
            }
            window.open(actionHref, "_blank", "noopener,noreferrer");
            clickTimerRef.current = null;
          }, 250);
        }}
        onDoubleClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (clickTimerRef.current) {
            clearTimeout(clickTimerRef.current);
            clickTimerRef.current = null;
          }
          setEditing(true);
        }}
      >
        {displayValue ?? value ?? "—"}
      </DisplayValue>
    );
  }

  return (
    <input
      autoFocus
      value={draft}
      disabled={saving}
      className="h-8 w-full min-w-0 rounded-md border border-primary bg-surface px-2 text-sm text-foreground outline-none ring-2 ring-primary/20"
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => void save()}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") {
          event.preventDefault();
          void save();
        } else if (event.key === "Escape") {
          event.preventDefault();
          cancelRef.current = true;
          setDraft(initialValue);
          setEditing(false);
        }
      }}
      aria-label="Edit lead field"
    />
  );
}

const LEADS_PAGE_SIZE = 500;
type LeadOrigin = "uploaded" | "ceipal";

async function fetchLeadsByOrigin(origin: LeadOrigin) {
  const records: Lead[] = [];

  for (let from = 0; ; from += LEADS_PAGE_SIZE) {
    let request = supabase.from("leads").select("*");
    request =
      origin === "ceipal"
        ? request.or("ceipal_id.not.is.null,source.ilike.CEIPAL")
        : request.is("ceipal_id", null).or("source.is.null,source.not.ilike.CEIPAL");

    const { data, error } = await request
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + LEADS_PAGE_SIZE - 1);

    if (error) throw new Error(error.message);
    const page = (data ?? []) as Lead[];
    records.push(...page);
    if (page.length < LEADS_PAGE_SIZE) break;
  }

  return records;
}

function LeadsPage() {
  const { isAdmin } = useCrmIdentity();
  const queryClient = useQueryClient();
  const { owner } = useOwnerScope();
  const [market, setMarket] = useState<LeadMarket>("all");
  const [country, setCountry] = useState("all");
  const [priority, setPriority] = useState("all");
  useEffect(() => {
    setMarket("all");
    setCountry("all");
    setPriority("all");
  }, [owner]);
  const runCeipalSync = useServerFn(syncCeipalLeads);
  const runCeipalContactSync = useServerFn(syncCeipalLeadContacts);
  const [tab, setTab] = useState<ModuleTab>("records");
  const uploadedLeads = useQuery({
    queryKey: ["leads", "uploaded"],
    queryFn: () => fetchLeadsByOrigin("uploaded"),
    retry: 2,
  });
  const ceipalLeads = useQuery({
    queryKey: ["leads", "ceipal"],
    queryFn: () => fetchLeadsByOrigin("ceipal"),
    enabled: tab === "ceipal",
    retry: 2,
  });
  const [importOpen, setImportOpen] = useState(false);
  const [activityDialogOpen, setActivityDialogOpen] = useState(false);
  const [activityEditing, setActivityEditing] = useState<Activity | null>(null);
  const [activityType, setActivityType] = useState<ActivityType>("Task");
  const [activityTitle, setActivityTitle] = useState("Follow up");
  const [activityLead, setActivityLead] = useState<Lead | null>(null);
  const [hideActivityType, setHideActivityType] = useState(false);
  const activityFormFields = useMemo(
    () => (hideActivityType ? LEAD_FOLLOW_UP_FIELDS : activityFields(activityType)),
    [hideActivityType, activityType],
  );
  const activityDraft = useMemo(
    () =>
      activityEditing ?? {
        title: activityTitle,
        activity_type: activityType,
        status: "Pending",
        owner_name: activityLead?.owner_name ?? null,
        related_to_type: "Corporate Lead",
      },
    [activityEditing, activityTitle, activityType, activityLead],
  );

  const activeLeadsQuery = tab === "ceipal" ? ceipalLeads : uploadedLeads;
  const activeRows = activeLeadsQuery.data ?? [];
  const visibleRows = activeRows.filter(
    (row) =>
      matchesLeadGeography(row.country, market, country) &&
      (priority === "all" || (row.priority ?? UNASSIGNED_PRIORITY) === priority),
  );
  const priorityUpdate = useMutation({
    mutationFn: async ({ id, priority }: { id: string; priority: LeadPriority | null }) => {
      const { error } = await supabase
        .from("leads")
        .update({ priority })
        .eq("id", id)
        .select("id, priority")
        .single();
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (error: Error) => toast.error(`Priority could not be updated: ${error.message}`),
  });
  const countryOptions = [
    ...new Map(
      activeRows
        .filter((row) => ownerMatches(owner, row.owner_name))
        .filter((row) => market === "all" || leadMarket(row.country) === market)
        .filter((row) => leadCountryKey(row.country))
        .map((row) => [leadCountryKey(row.country), leadCountryName(row.country)]),
    ).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1]));
  const callStatusUpdate = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: CallStatus | null }) => {
      const { error } = await supabase
        .from("leads")
        .update({ call_status: status })
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
    },
    onMutate: ({ id, status }) => {
      const previous = queryClient.getQueriesData<Lead[]>({ queryKey: ["leads"] });
      queryClient.setQueriesData<Lead[]>({ queryKey: ["leads"] }, (rows) =>
        rows?.map((lead) => (lead.id === id ? { ...lead, call_status: status } : lead)),
      );
      void queryClient.cancelQueries({ queryKey: ["leads"] });
      return { previous };
    },
    onError: (_error: Error, _variables, context) => {
      for (const [queryKey, data] of context?.previous ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
    },
  });
  const updateCallStatus = async (row: Lead, status: CallStatus | null) => {
    const statusUpdate = callStatusUpdate.mutateAsync({ id: row.id, status });

    try {
      if (status !== "Follow-up Required" && status !== "Call Back") {
        await statusUpdate;
        return;
      }

      const [, existingTask] = await Promise.all([statusUpdate, findPendingLeadFollowUp(row.id)]);
      setActivityEditing(existingTask);
      setActivityLead({ ...row, call_status: status });
      setActivityType("Task");
      setActivityTitle(
        existingTask
          ? "Edit follow-up task"
          : status === "Call Back"
            ? `Call back: ${row.contact_name ?? row.company_name}`
            : `Follow up: ${row.company_name}`,
      );
      setHideActivityType(true);
      setActivityDialogOpen(true);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Call status could not be updated: ${error.message}`
          : "The follow-up task form could not be opened.",
      );
    }
  };

  const inlineLeadUpdate = useMutation({
    mutationFn: async ({
      id,
      field,
      value,
    }: {
      id: string;
      field: InlineLeadField;
      value: string | null;
    }) =>
      updateRecord("leads", id, {
        [field]: field === "linkedin_url" ? validateLinkedInUrl(value) : value,
      }),
    onSuccess: async (_, { field }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["leads"] }),
        ...(field === "notes" ? [queryClient.invalidateQueries({ queryKey: ["activities"] })] : []),
      ]);
    },
    onError: (error: Error) => toast.error(`Lead could not be updated: ${error.message}`),
  });
  const inlineCell = (
    row: Lead,
    field: InlineLeadField,
    displayValue?: string,
    required = false,
    actionHref?: string,
    actionLabel?: string,
  ) => (
    <InlineLeadCell
      value={row[field] as string | null}
      displayValue={displayValue}
      required={required}
      recordId={row.id}
      recordCountry={row.country}
      actionHref={actionHref}
      actionLabel={actionLabel}
      onSave={(value) => inlineLeadUpdate.mutateAsync({ id: row.id, field, value })}
    />
  );
  const ceipalLeadSync = useMutation({
    mutationFn: () => runCeipalSync(),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success(
        result.complete
          ? `Lead sync completed. ${result.totalSynced ?? result.synced} CEIPAL leads processed.`
          : `${result.synced} leads synced. Progress saved at CEIPAL page ${result.nextPage}; click again to continue.`,
      );
    },
    onError: (error: Error) =>
      toast.error(`${error.message} Progress was saved; try again to resume.`),
  });
  const ceipalContactSync = useMutation({
    mutationFn: () => runCeipalContactSync(),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
      toast.success(
        result.checked === 0
          ? "All CEIPAL lead contacts have already been checked."
          : `${result.checked} contacts checked: ${result.withPhone} with phone, ${result.withoutPhone} without phone. ${result.remaining} remaining.`,
      );
    },
    onError: (error: Error) => toast.error(`${error.message} Completed batches remain saved.`),
  });

  const columns: Column<Lead>[] = [
    {
      header: "Name",
      width: 160,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) => inlineCell(row, "contact_name"),
    },
    {
      header: "Designation",
      width: 160,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) => inlineCell(row, "designation"),
    },
    {
      header: "Priority",
      width: 128,
      inlineEditable: true,
      render: (row) => (
        <PrioritySelect
          value={row.priority}
          disabled={priorityUpdate.isPending}
          onChange={(priority) => priorityUpdate.mutate({ id: row.id, priority })}
        />
      ),
    },
    {
      header: "Call status",
      width: 200,
      className: "px-3 py-2.5",
      render: (row) => (
        <CallStatusSelect
          value={row.call_status}
          disabled={callStatusUpdate.isPending}
          onChange={(status) => void updateCallStatus(row, status)}
        />
      ),
    },
    {
      header: "Notes",
      width: 240,
      className: "whitespace-normal break-words px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) => inlineCell(row, "notes"),
    },
    {
      header: "LinkedIn URL",
      width: 220,
      className: "truncate px-3 py-2.5",
      inlineEditable: true,
      render: (row) =>
        inlineCell(
          row,
          "linkedin_url",
          undefined,
          false,
          linkedinUrl(row.linkedin_url) ?? undefined,
          "Open LinkedIn profile",
        ),
    },
    {
      header: "Current company",
      moreDetails: true,
      width: 200,
      groupedHidden: true,
      className: "truncate px-3 py-2.5 font-medium text-foreground",
      inlineEditable: true,
      render: (row) => inlineCell(row, "company_name", undefined, true),
    },
    {
      header: "Industry",
      moreDetails: true,
      width: 120,
      groupedHidden: true,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) => inlineCell(row, "industry"),
    },
    {
      header: "Current location",
      moreDetails: true,
      width: 140,
      groupedHidden: true,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) => inlineCell(row, "city"),
    },
    {
      header: "Country",
      moreDetails: true,
      width: 120,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) => inlineCell(row, "country", leadCountryName(row.country) || "Not set"),
    },
    {
      header: "Phone 1",
      width: 140,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) =>
        inlineCell(row, "phone", undefined, false, telephoneUrl(row.phone), "Call number"),
    },
    {
      header: "Phone 2",
      width: 140,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) =>
        inlineCell(row, "phone_2", undefined, false, telephoneUrl(row.phone_2), "Call number"),
    },
    {
      header: "Landline",
      width: 140,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) =>
        inlineCell(row, "landline", undefined, false, telephoneUrl(row.landline), "Call number"),
    },
    {
      header: "Email ID",
      width: 200,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) =>
        inlineCell(
          row,
          "email",
          undefined,
          false,
          row.email ? gmailComposeUrl(row.email) : undefined,
          "Compose email",
        ),
    },
    {
      header: "Email 2",
      width: 200,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) =>
        inlineCell(
          row,
          "email_2",
          undefined,
          false,
          row.email_2 ? gmailComposeUrl(row.email_2) : undefined,
          "Compose email",
        ),
    },
    {
      header: "Date of birth",
      moreDetails: true,
      width: 120,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      inlineEditable: true,
      render: (row) => inlineCell(row, "age_or_dob", formatDateOnly(row.age_or_dob)),
    },
    {
      header: "Lead source",
      moreDetails: true,
      width: 140,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      render: (row) => row.source ?? "—",
    },
    {
      header: "Estimated value",
      moreDetails: true,
      width: 120,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      render: (row) => currency(row.estimated_value),
    },
    {
      header: "Owner",
      moreDetails: true,
      width: 140,
      className: "truncate px-3 py-2.5 text-muted-foreground",
      render: (row) => row.owner_name ?? "—",
    },
  ];

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col">
      <ModuleTabs
        value={tab}
        onChange={setTab}
        recordsLabel="Uploaded Leads"
        tabs={[
          { id: "records", label: `Uploaded Leads (${uploadedLeads.data?.length ?? 0})` },
          {
            id: "ceipal",
            label: ceipalLeads.data ? `CEIPAL Sync (${ceipalLeads.data.length})` : "CEIPAL Sync",
          },
          { id: "apollo", label: "Find Contacts via Apollo" },
        ]}
      />
      {tab === "apollo" ? (
        <ApolloProspector target="leads" />
      ) : (
        <>
          {activeLeadsQuery.isError ? (
            <div className="mx-4 mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              Leads could not be loaded. Please try again.
              <Button
                className="ml-3"
                size="sm"
                variant="outline"
                onClick={() => activeLeadsQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : null}
          <ListModule<Lead>
            title={tab === "ceipal" ? "CEIPAL Leads" : "Uploaded Leads"}
            createLabel="Add Lead"
            recordLabel="Lead"
            table="leads"
            fields={leadFields}
            rows={visibleRows}
            isLoading={activeLeadsQuery.isLoading}
            columns={columns}
            mobileColumns={[
              { header: "HR / Contact", render: (row) => row.contact_name ?? "—" },
              {
                header: "Current company",
                groupedHidden: true,
                className: "font-medium text-foreground",
                render: (row) => row.company_name,
              },
              { header: "Designation", render: (row) => row.designation ?? "—" },
              {
                header: "LinkedIn URL",
                render: (row) => <LinkedInLink value={row.linkedin_url} />,
              },
              {
                header: "Location",
                groupedHidden: true,
                render: (row) =>
                  [row.city, leadCountryName(row.country)].filter(Boolean).join(", ") || "—",
              },
            ]}
            fixedColumnWidths
            leadingColumn={{
              header: "Date",
              width: 112,
              render: (row) =>
                new Date(row.created_at).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" }),
            }}
            freezeTable
            groupBy={leadCompanyKey}
            renderGroupHeader={(row, contactCount) => (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground sm:text-base">
                    {row.company_name || "Company not specified"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ConvertLeadButton lead={row} />
                  <span className="w-fit shrink-0 rounded-full border border-primary/20 bg-surface px-2.5 py-1 text-xs font-medium text-primary">
                    {contactCount} HR {contactCount === 1 ? "contact" : "contacts"}
                  </span>
                </div>
              </div>
            )}
            allowCreate={tab !== "ceipal"}
            filterPlacement="toolbar"
            paginationResetKey={`${market}:${country}:${priority}:${tab}`}
            toolbarFilters={
              <>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <span className="text-xs font-semibold text-muted-foreground">Priority</span>
                  <Select value={priority} onValueChange={setPriority}>
                    <SelectTrigger
                      className={`w-full sm:w-48 ${leadPriorityStyle(priority)?.pill ?? "bg-surface"}`}
                      aria-label="Filter by priority"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All priorities</SelectItem>
                      {LEAD_PRIORITIES.map((value) => (
                        <SelectItem key={value} value={value}>
                          <span className="flex items-center gap-2">
                            <span
                              className={`size-2.5 rounded-full ${LEAD_PRIORITY_STYLES[value].dot}`}
                              aria-hidden="true"
                            />
                            {value}
                          </span>
                        </SelectItem>
                      ))}
                      <SelectItem value={UNASSIGNED_PRIORITY}>Not set</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <span className="text-xs font-semibold text-muted-foreground">Market</span>
                  <Select
                    value={market}
                    onValueChange={(value) => {
                      setMarket(value as LeadMarket);
                      setCountry("all");
                    }}
                  >
                    <SelectTrigger className="w-full bg-surface sm:w-48" aria-label="Lead market">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All markets</SelectItem>
                      <SelectItem value="domestic">Domestic (India)</SelectItem>
                      <SelectItem value="international">International</SelectItem>
                      <SelectItem value="unknown">Country not set</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                  <span className="text-xs font-semibold text-muted-foreground">Country</span>
                  <Select value={country} onValueChange={setCountry}>
                    <SelectTrigger className="w-full bg-surface sm:w-56" aria-label="Lead country">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All countries</SelectItem>
                      <SelectItem value={UNKNOWN_COUNTRY}>Country not set</SelectItem>
                      {countryOptions.map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            }
            ownerOf={(row) => row.owner_name}
            headerAction={
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {tab === "records" ? (
                  <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                    <FileSpreadsheet className="size-4" /> Import Excel
                  </Button>
                ) : null}
                {tab === "ceipal" && isAdmin ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={ceipalLeadSync.isPending || ceipalContactSync.isPending}
                      onClick={() => ceipalLeadSync.mutate()}
                    >
                      <RefreshCw
                        className={ceipalLeadSync.isPending ? "size-4 animate-spin" : "size-4"}
                      />
                      {ceipalLeadSync.isPending ? "Syncing 500 leads…" : "Sync CEIPAL leads"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={ceipalLeadSync.isPending || ceipalContactSync.isPending}
                      onClick={() => ceipalContactSync.mutate()}
                    >
                      <RefreshCw
                        className={ceipalContactSync.isPending ? "size-4 animate-spin" : "size-4"}
                      />
                      {ceipalContactSync.isPending
                        ? "Checking 25 contacts…"
                        : "Resume contact details"}
                    </Button>
                  </>
                ) : null}
              </div>
            }
            searchValues={(row) => [
              row.company_name,
              row.contact_name,
              row.email,
              row.email_2,
              row.linkedin_url,
              row.phone,
              row.phone_2,
              row.landline,
              row.designation,
              row.age_or_dob,
              row.industry,
              row.city,
              row.country,
              row.source,
              row.notes,
            ]}
            tile={(row) => (
              <>
                <p className="text-sm font-semibold text-foreground">{row.company_name}</p>
                <p className="text-xs text-muted-foreground">
                  {row.contact_name ?? "—"} · {row.phone ?? row.phone_2 ?? row.landline ?? "—"} ·{" "}
                  {row.city ?? "—"}
                  {row.country ? ` · ${leadCountryName(row.country)}` : ""}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <StatusPill
                    className={`border border-border ring-0 ${leadPriorityStyle(row.priority)?.pill ?? ""}`}
                  >
                    {leadPriorityStyle(row.priority) ? (
                      <span
                        className={`size-2 rounded-full ${leadPriorityStyle(row.priority)?.dot}`}
                        aria-hidden="true"
                      />
                    ) : null}
                    {row.priority ?? "Priority not set"}
                  </StatusPill>
                  {row.industry ? <StatusPill tone="info">{row.industry}</StatusPill> : null}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {currency(row.estimated_value)} · {row.source ?? "—"}
                </p>
              </>
            )}
            mobileActions={(row) => {
              const numbers = [
                { label: "Phone 1", value: row.phone },
                { label: "Phone 2", value: row.phone_2 },
                { label: "Landline", value: row.landline },
              ].flatMap((item) =>
                dialNumbers(item.value).map((value) => ({ label: item.label, value })),
              );
              const whatsappNumber = row.phone ?? row.phone_2;
              const openActivity = (type: ActivityType, title: string) => {
                setActivityEditing(null);
                setActivityLead(row);
                setActivityType(type);
                setActivityTitle(title);
                setHideActivityType(type === "Task");
                setActivityDialogOpen(true);
              };

              return (
                <div
                  className="space-y-2"
                  data-call-record-id={row.id}
                  data-call-record-type="Lead"
                  data-call-country={row.country ?? undefined}
                >
                  <PrioritySelect
                    value={row.priority}
                    disabled={priorityUpdate.isPending}
                    onChange={(priority) => priorityUpdate.mutate({ id: row.id, priority })}
                  />
                  <CallStatusSelect
                    value={row.call_status}
                    disabled={callStatusUpdate.isPending}
                    onChange={(status) => void updateCallStatus(row, status)}
                  />
                  <div className="whitespace-pre-wrap break-words px-1 text-sm">
                    <p className="mb-1 text-xs font-semibold text-muted-foreground">Notes</p>
                    {inlineCell(row, "notes")}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {numbers.map(({ label, value }) => (
                      <a
                        key={`${label}-${value}`}
                        href={telephoneUrl(value)}
                        className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-primary hover:bg-primary/10"
                        aria-label={`Call ${label}: ${value}`}
                      >
                        <Phone className="size-3.5 shrink-0" />{" "}
                        <span className="break-all">
                          {label}: {value}
                        </span>
                      </a>
                    ))}

                    {whatsappNumber ? (
                      <a
                        href={whatsappUrl(whatsappNumber)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-primary hover:bg-primary/10"
                      >
                        <MessageCircle className="size-3.5" /> WhatsApp
                      </a>
                    ) : null}
                    {row.email ? (
                      <a
                        href={gmailComposeUrl(row.email)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-primary hover:bg-primary/10"
                      >
                        <Mail className="size-3.5 shrink-0" />{" "}
                        <span className="break-all">Email: {row.email}</span>
                      </a>
                    ) : null}
                    <button
                      type="button"
                      className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-primary hover:bg-primary/10"
                      onClick={() =>
                        openActivity("Call", `Call with ${row.contact_name ?? row.company_name}`)
                      }
                    >
                      <NotebookPen className="size-3.5" /> Log call
                    </button>
                    <button
                      type="button"
                      className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-primary hover:bg-primary/10"
                      onClick={() => openActivity("Task", `Follow up: ${row.company_name}`)}
                    >
                      <Clock3 className="size-3.5" /> Follow-up
                    </button>
                  </div>
                </div>
              );
            }}
          />
          <LeadImportDialog
            open={importOpen}
            onOpenChange={setImportOpen}
            leads={uploadedLeads.data ?? []}
          />
          <RecordDialog
            open={activityDialogOpen}
            onOpenChange={setActivityDialogOpen}
            table="activities"
            title={activityTitle}
            description={
              hideActivityType
                ? "Choose the date and time, then save. This task is linked to the lead and will appear under Tasks. You will receive a CRM pop-up when it is due, or at the reminder time if set."
                : undefined
            }
            fields={activityFormFields}
            record={activityDraft}
            fixedValues={
              activityLead && !activityEditing
                ? {
                    related_to_type: "Corporate Lead",
                    related_to_id: activityLead.id,
                    ...(hideActivityType && !activityEditing
                      ? leadFollowUpValues(activityLead)
                      : {}),
                  }
                : undefined
            }
            invalidateKeys={["activities"]}
          />
        </>
      )}
    </div>
  );
}
