import { CrmName } from "@/components/crm/crm-display-name";
import { recordDay, recordDayLabel } from "@/lib/crm-record-dates";
import { AgreementEditor } from "./agreement-editor";
import { AGREEMENT_FIELDS, agreementDraft } from "@/lib/agreement-details";
import { matchesCrmOwner } from "@/lib/crm-owner";
import { ClientNotes } from "./client-notes";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClientContacts } from "./client-contacts";
import { ClientUpdateDialog } from "./client-update-dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { bdTeamMembersQuery, currentUserEmailQuery } from "@/lib/poa";
import { type Account, type Contact, formatDateOnly } from "@/lib/crm";
import { contractHistoryQuery, type ClientContract } from "@/lib/client-contracts";
import { CONTRACT_FIELD_LABELS } from "@/lib/contract-smart-paste";

export { ClientActivityStatus } from "./client-activity-status";
import { ClientActivityStatus } from "./client-activity-status";

function Detail({
  label,
  children,
  full = false,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <div className={full ? "sm:col-span-2" : ""}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap break-words text-sm">{children || "—"}</dd>
    </div>
  );
}

const editLabels = CONTRACT_FIELD_LABELS;

export function ClientDetails({
  account,
  contract,
  contacts,
  onEditAccount,
  initialSection = "contacts",
}: {
  account: Account;
  contract?: ClientContract | undefined;
  contacts: Contact[];
  onEditAccount: () => void;
  initialSection?: "overview" | "contract" | "contacts";
}) {
  const [editing, setEditing] = useState(false);
  const [addingUpdate, setAddingUpdate] = useState(false);
  const history = useQuery(contractHistoryQuery(contract?.id));
  const members = useQuery(bdTeamMembersQuery());
  const email = useQuery(currentUserEmailQuery());
  const member = members.data?.find(
    (m) => m.email.toLowerCase() === email.data && m.active && m.access_status === "approved",
  );
  const owner = contract?.owner_name ?? account.owner_name ?? "";
  const canEdit =
    member &&
    (member.access_role === "primary_admin" || matchesCrmOwner(member.display_name, owner));
  const agreement = agreementDraft(contract?.agreement_details, contract?.terms);
  return (
    <section
      className="min-w-0 rounded-xl border border-border bg-surface p-4 shadow-panel sm:p-5"
      aria-label="Client details"
    >
      <h2 className="pr-6 text-lg font-semibold">{account.name}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Converted on: {recordDayLabel(recordDay(account.onboarded_on))}
      </p>
      <div className="mt-2">
        <ClientActivityStatus
          status={contract?.activity_status}
          account={account}
          contract={contract}
          canEdit={Boolean(canEdit)}
        />
      </div>
      {canEdit && (
        <Button className="mt-4" onClick={() => setAddingUpdate(true)}>
          Add update
        </Button>
      )}
      <Tabs defaultValue={initialSection} className="mt-4">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="contacts">Contacts</TabsTrigger>
          <TabsTrigger value="contract">Contract details</TabsTrigger>
          <TabsTrigger value="overview">More details</TabsTrigger>
        </TabsList>
        <TabsContent value="contacts">
          {" "}
          <div className="mt-4">
            <ClientContacts
              account={account}
              contacts={contacts}
              contract={contract}
              canEdit={Boolean(canEdit)}
            />
          </div>
        </TabsContent>
        <TabsContent value="overview">
          <dl className="mt-5 grid gap-5 sm:grid-cols-2">
            <Detail label="BD owner">
              <CrmName name={owner} />
            </Detail>
            <Detail label="Priority">{account.priority}</Detail>
            <Detail label="Company / shared emails" full>
              {account.email_addresses?.join("\n")}
            </Detail>
            <Detail label="Industry">{contract?.source_sector ?? account.industry}</Detail>
            <Detail label="Location" full>
              {contract?.source_place ?? account.city}
            </Detail>
            <Detail label="Website" full>
              {account.website}
            </Detail>
            {contract?.source_organisation && (
              <Detail label="Organisation / group in tracker" full>
                {contract.source_organisation}
              </Detail>
            )}
          </dl>
          <Button className="mt-5" variant="outline" onClick={onEditAccount}>
            Edit client
          </Button>
          <ClientNotes key={account.id} account={account} canEdit={Boolean(canEdit)} />
        </TabsContent>
        <TabsContent value="contract">
          <dl className="mt-5 grid gap-5 sm:grid-cols-2">
            <Detail label="Assigned recruiter">{contract?.recruiter}</Detail>
            {AGREEMENT_FIELDS.map((field) => (
              <Detail key={field.name} label={field.label}>
                {field.type === "date"
                  ? formatDateOnly(agreement[field.name])
                  : agreement[field.name]}
              </Detail>
            ))}
          </dl>
          {canEdit ? (
            <Button className="mt-5" onClick={() => setEditing(true)}>
              {contract ? "Edit Contract Details" : "Add Contract Details"}
            </Button>
          ) : (
            <p className="mt-5 text-xs text-muted-foreground">
              Contract details can be edited by the BD owner or an administrator.
            </p>
          )}
          {contract ? (
            <details className="mt-6 border-t border-border pt-4">
              <summary className="cursor-pointer text-sm font-semibold">Change history</summary>
              {history.isLoading ? (
                <p className="mt-2 text-sm">Loading history…</p>
              ) : history.isError ? (
                <Button className="mt-2" variant="outline" onClick={() => void history.refetch()}>
                  Retry history
                </Button>
              ) : (
                <ol className="mt-3 space-y-4">
                  {(history.data ?? []).map((entry) => {
                    const before = entry.previous_values as Record<string, unknown> | null;
                    const after = entry.new_values as Record<string, unknown>;
                    const changes = (
                      Object.keys(editLabels) as Array<keyof typeof editLabels>
                    ).filter((key) => before && before[key] !== after[key]);
                    return (
                      <li key={entry.id} className="text-xs">
                        <p className="font-medium">
                          {entry.actor_name} · Revision {entry.revision}
                        </p>
                        <p className="text-muted-foreground">
                          {new Date(entry.changed_at).toLocaleString("en-IN")}
                        </p>
                        {before &&
                          JSON.stringify(before["agreement_details"]) !==
                            JSON.stringify(after["agreement_details"]) && (
                            <p className="mt-1">Agreement details updated</p>
                          )}
                        {before ? (
                          <ul className="mt-1 space-y-1">
                            {changes.map((key) => (
                              <li key={key} className="whitespace-pre-wrap break-words">
                                {editLabels[key]}: {String(before[key] || "Not set")} →{" "}
                                {String(after[key] || "Not set")}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1 text-muted-foreground">Initial contract record</p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </details>
          ) : null}
        </TabsContent>
      </Tabs>
      {addingUpdate && (
        <ClientUpdateDialog
          accountId={account.id}
          name={account.name}
          owner={owner}
          onClose={() => setAddingUpdate(false)}
        />
      )}
      {editing ? (
        <AgreementEditor
          accountId={account.id}
          name={account.name}
          contract={contract}
          owner={owner}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </section>
  );
}
