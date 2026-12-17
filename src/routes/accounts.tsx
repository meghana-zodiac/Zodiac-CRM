import { getReviewedClientOnboardingMonths } from "@/lib/client-onboarding-months.functions";
import { RecordDateFilters } from "@/components/crm/record-date-filters";
import {
  ALL_RECORD_DATES,
  matchesRecordDay,
  recordDay,
  clientOnboardingLabel,
  type RecordDateFilter,
} from "@/lib/crm-record-dates";
import { useLinkedCrmRecord } from "@/components/crm/use-linked-crm-record";
import { useCrmIdentity } from "@/components/crm/use-crm-identity";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, RefreshCw, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  COMPANIES_PER_PAGE,
  CompanyCard,
  CompanyDirectory,
  CompanyFilters,
  CompanyPagination,
} from "@/components/crm/company-directory";
import { EmptyState, ModuleHeader, type ViewMode } from "@/components/crm/module-chrome";
import { RecordDialog } from "@/components/crm/record-dialog";
import { RowActions } from "@/components/crm/row-actions";
import { ClientDetails, ClientActivityStatus } from "@/components/crm/client-details";
import { accountFields, clientCreationFields } from "@/components/crm/field-defs";
import { ownerMatches, useOwnerScope } from "@/components/crm/owner-filter";
import { accountsQuery, contactsQuery, type Account } from "@/lib/crm";
import {
  clientContractsQuery,
  contractMatchesStatus,
  type ClientStatusFilter,
} from "@/lib/client-contracts";
import { syncCeipalClients } from "@/lib/ceipal.functions";
import { AccountImportDialog } from "@/components/crm/account-import-dialog";

export const Route = createFileRoute("/accounts")({
  head: () => ({
    meta: [
      { title: "Clients — Zodiac HR Consultants" },
      {
        name: "description",
        content: "Clients, contract status, terms, contacts and assigned recruiters.",
      },
      { property: "og:title", content: "Clients — Zodiac HR Consultants" },
    ],
  }),
  component: AccountsPage,
});

function AccountsPage() {
  const queryClient = useQueryClient();
  const { isAdmin, member } = useCrmIdentity();
  const creationFields = useMemo(
    () =>
      clientCreationFields.map((field) =>
        field.name === "owner_name" && member
          ? { ...field, defaultValue: member.display_name }
          : field,
      ),
    [member],
  );
  const [section, setSection] = useState<"overview" | "contract" | "contacts">("contacts");
  const runCeipalSync = useServerFn(syncCeipalClients);
  const accounts = useQuery(accountsQuery());
  const loadReviewedMonths = useServerFn(getReviewedClientOnboardingMonths);
  const reviewedMonths = useQuery({
    queryKey: ["accounts", "reviewed-onboarding-months", member?.id],
    queryFn: () => loadReviewedMonths(),
    enabled: Boolean(member),
  });
  const contacts = useQuery(contactsQuery());
  const contracts = useQuery(clientContractsQuery());
  const [systemFilter, setSystemFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<ViewMode>("list");
  const { owner } = useOwnerScope();
  const [status, setStatus] = useState<ClientStatusFilter>("all");
  const [dateFilter, setDateFilter] = useState<RecordDateFilter>(ALL_RECORD_DATES);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [linkedAccount, setLinkedAccount] = useState<Account | null>(null);
  useLinkedCrmRecord("accounts", (account) => {
    setLinkedAccount(account);
    setSearch("");
    setSystemFilter("all");
    setStatus("all");
    setDateFilter(ALL_RECORD_DATES);
    setSection("contacts");
    setViewingId(account.id);
  });
  const [editing, setEditing] = useState<Account | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const ceipalSync = useMutation({
    mutationFn: () => runCeipalSync(),
    onSuccess: async ({ synced, source }) => {
      await queryClient.invalidateQueries({ queryKey: ["accounts"] });
      toast.success(`${synced} clients synced from CEIPAL ${source}.`);
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const contractMap = useMemo(
    () => new Map((contracts.data ?? []).map((c) => [c.account_id, c])),
    [contracts.data],
  );
  const scoped = useMemo(
    () =>
      [
        ...(accounts.data ?? []),
        ...(linkedAccount && !(accounts.data ?? []).some((a) => a.id === linkedAccount.id)
          ? [linkedAccount]
          : []),
      ].filter((a) => ownerMatches(owner, contractMap.get(a.id)?.owner_name ?? a.owner_name)),
    [accounts.data, owner, contractMap, linkedAccount],
  );
  const clientDates = useMemo(
    () =>
      scoped.map(
        (account) => recordDay(account.onboarded_on) ?? reviewedMonths.data?.[account.id] ?? null,
      ),
    [scoped, reviewedMonths.data],
  );
  const datedScope = useMemo(
    () => scoped.filter((_, index) => matchesRecordDay(clientDates[index] ?? null, dateFilter)),
    [scoped, clientDates, dateFilter],
  );
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return datedScope
      .filter((a) => {
        const c = contractMap.get(a.id);
        return (
          contractMatchesStatus(c, status) &&
          (systemFilter !== "no-contacts" ||
            !(contacts.data ?? []).some((contact) => contact.account_id === a.id)) &&
          (!term ||
            [
              a.name,
              a.industry,
              a.phone,
              a.website,
              c?.recruiter,
              c?.source_organisation,
              c?.source_sector,
              c?.contact_names,
              ...(contacts.data ?? [])
                .filter((contact) => contact.account_id === a.id)
                .flatMap((contact) => [
                  contact.first_name,
                  contact.last_name,
                  contact.title,
                  contact.phone,
                  contact.phone_2,
                  contact.landline,
                  contact.email,
                  ...(contact.email_addresses ?? []),
                ]),
            ].some((value) => value?.toLowerCase().includes(term)))
        );
      })
      .sort(
        (a, b) =>
          Number(Boolean(contractMap.get(b.id))) - Number(Boolean(contractMap.get(a.id))) ||
          a.name.localeCompare(b.name),
      );
  }, [datedScope, search, status, contractMap, systemFilter, contacts.data]);
  useEffect(() => {
    setPage(1);
    setDateFilter(ALL_RECORD_DATES);
  }, [owner]);
  const pageCount = Math.max(1, Math.ceil(rows.length / COMPANIES_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const visibleRows = rows.slice(
    (currentPage - 1) * COMPANIES_PER_PAGE,
    currentPage * COMPANIES_PER_PAGE,
  );
  // A selected client disappears immediately when the owner, status or search changes.
  const viewing = rows.find((a) => a.id === viewingId) ?? null;
  const editAccount = (a: Account) => {
    setEditing(a);
    setDialogOpen(true);
  };
  const failed = accounts.isError || contracts.isError;
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col">
      <ModuleHeader
        title="Clients"
        count={rows.length}
        search={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        view={view}
        onViewChange={setView}
        availableViews={["list", "tile"]}
        action={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <FileSpreadsheet className="size-4" />
              Import Excel
            </Button>
            {isAdmin ? (
              <Button
                size="sm"
                variant="outline"
                disabled={ceipalSync.isPending}
                onClick={() => ceipalSync.mutate()}
              >
                <RefreshCw className={`size-4 ${ceipalSync.isPending ? "animate-spin" : ""}`} />
                {ceipalSync.isPending ? "Syncing…" : "Sync from CEIPAL"}
              </Button>
            ) : null}
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="size-4" />
              Create Client
            </Button>
          </div>
        }
      />
      <div className="min-w-0 flex-1 p-4 sm:p-5">
        <details className="mb-4 rounded-lg border border-border p-3">
          <summary className="cursor-pointer text-sm text-muted-foreground">More filters</summary>
          <div className="mt-3">
            {" "}
            <label className="mb-4 flex flex-wrap items-center gap-2 text-sm">
              Additional filter
              <select
                aria-label="Additional client filter"
                className="h-10 rounded-md border border-input bg-surface px-3"
                value={systemFilter}
                onChange={(e) => {
                  setSystemFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All clients</option>
                <option value="no-contacts">Missing linked contacts</option>
              </select>
            </label>
          </div>
        </details>
        <RecordDateFilters
          label="Client conversion"
          dates={clientDates}
          value={dateFilter}
          onChange={(value) => {
            setDateFilter(value);
            setPage(1);
            setViewingId(null);
          }}
        />
        <CompanyFilters
          label="Client activity status"
          value={status}
          options={(
            [
              ["all", "All clients"],
              ["Active", "Active"],
              ["Non-active", "Non-active"],
              ["On hold", "On hold"],
            ] as const
          ).map(([value, label]) => ({
            value,
            label,
            count: datedScope.filter((a) => contractMatchesStatus(contractMap.get(a.id), value))
              .length,
          }))}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
        {contacts.isError && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            Contacts could not load.{" "}
            <button className="underline" onClick={() => void contacts.refetch()}>
              Retry contacts
            </button>
          </p>
        )}
        {failed ? (
          <div role="alert" className="rounded-lg border border-border bg-surface p-5">
            <p>Client details could not load. Please retry.</p>
            <Button
              variant="outline"
              className="mt-3"
              onClick={() => void Promise.all([accounts.refetch(), contracts.refetch()])}
            >
              Retry
            </Button>
          </div>
        ) : accounts.isLoading || contracts.isLoading ? (
          <EmptyState message="Loading clients…" />
        ) : !rows.length ? (
          <EmptyState message="No clients match this view." />
        ) : (
          <CompanyDirectory
            view={view}
            detailTitle="Client details"
            detailDescription="Contacts, contract details and updates."
            onClose={() => setViewingId(null)}
            cards={visibleRows.map((account) => {
              const contract = contractMap.get(account.id);
              return (
                <CompanyCard
                  key={account.id}
                  name={account.name}
                  selected={viewing?.id === account.id}
                  onSelect={() => {
                    setSection("contacts");
                    setViewingId(account.id);
                  }}
                  onEdit={() => editAccount(account)}
                  badge={
                    <ClientActivityStatus
                      status={contract?.activity_status}
                      account={account}
                      contract={contract}
                      canEdit={Boolean(
                        member &&
                        (isAdmin ||
                          ownerMatches(
                            member.display_name,
                            contract?.owner_name ?? account.owner_name,
                          )),
                      )}
                    />
                  }
                  industry={contract?.source_sector ?? account.industry ?? "Industry not set"}
                  metadata={
                    <>
                      <span>
                        BD owner: {contract?.owner_name ?? account.owner_name ?? "Not assigned"}
                      </span>
                      {contract?.recruiter && <span>Recruiter: {contract.recruiter}</span>}
                      <span>
                        {clientOnboardingLabel(
                          account.onboarded_on,
                          reviewedMonths.data?.[account.id],
                        )}
                      </span>
                    </>
                  }
                  actions={
                    <RowActions
                      table="accounts"
                      id={account.id}
                      label="Client"
                      onEdit={() => editAccount(account)}
                    />
                  }
                />
              );
            })}
            details={
              viewing ? (
                <ClientDetails
                  key={`${viewing.id}:${section}`}
                  initialSection={section}
                  account={viewing}
                  reviewedOnboardingMonth={reviewedMonths.data?.[viewing.id]}
                  contract={contractMap.get(viewing.id)}
                  contacts={contacts.data ?? []}
                  onEditAccount={() => editAccount(viewing)}
                />
              ) : null
            }
          />
        )}
      </div>
      <CompanyPagination
        page={currentPage}
        total={rows.length}
        label="Clients"
        onPageChange={(nextPage) => {
          setPage(nextPage);
          setViewingId(null);
        }}
      />
      <RecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        table="accounts"
        title={editing ? "Edit Client" : "Create Client"}
        fields={editing ? accountFields : creationFields}
        record={editing}
        invalidateKeys={[
          "accounts",
          "contacts",
          "deals",
          "client-contracts",
          "client-contract-history",
        ]}
      />
      <AccountImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        accounts={accounts.data ?? []}
      />
    </div>
  );
}
