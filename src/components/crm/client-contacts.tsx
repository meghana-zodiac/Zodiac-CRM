import { LinkedInLink } from "./linkedin-link";
import { useMemo, useState } from "react";
import type { Account, Contact } from "@/lib/crm";
import type { ClientContract } from "@/lib/client-contracts";
import { extractEmails } from "@/lib/client-group-paste";
import { gmailComposeUrl } from "@/lib/contact-links";
import { Button } from "@/components/ui/button";
import { RecordDialog } from "./record-dialog";
import { contactFields } from "./field-defs";

function Phone({ value, board = false }: { value: string; board?: boolean }) {
  const numbers = [...new Set(value.match(/\+?\d[\d ().-]*\d/g) ?? [])].filter((number) => {
    const count = number.replace(/\D/g, "").length;
    return count >= 7 && count <= 15;
  });
  if (!numbers.length) return <span>{value}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {numbers.length > 1 && <span className="w-full text-xs text-muted-foreground">{value}</span>}
      {numbers.map((number) => {
        const digits = number.replace(/\D/g, "");
        const wa = digits.length === 10 ? `91${digits}` : digits;
        return (
          <span key={number} className="inline-flex flex-wrap items-center gap-2">
            <a
              className="break-all text-primary underline underline-offset-2"
              href={`tel:${number.trim()}`}
            >
              {numbers.length === 1 ? value : number.trim()}
            </a>

            {!board && (
              <a
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-border hover:bg-emerald-50"
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noreferrer"
                aria-label={`WhatsApp ${number.trim()}`}
                title="Open WhatsApp"
              >
                <img src="/whatsapp.svg" alt="" aria-hidden="true" className="size-5" />
              </a>
            )}
          </span>
        );
      })}
    </span>
  );
}

export function ClientContacts({
  account,
  contacts,
  contract,
  canEdit,
}: {
  account: Account;
  contacts: Contact[];
  contract?: ClientContract | undefined;
  canEdit: boolean;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const fields = useMemo(
    () =>
      contactFields([account])
        .filter((f) => !["owner_name", "account_id"].includes(f.name))
        .map((f) => ({ ...f, moreDetails: ["department", "last_activity_date"].includes(f.name) }))
        .concat([
          {
            name: "email_addresses",
            label: "Additional email addresses",
            type: "textarea",
            span: 2,
            moreDetails: false,
          },
        ]),
    [account],
  );
  const legacy = Boolean(
    contract &&
    [
      contract.contact_names,
      contract.contact_designations,
      contract.mobile_numbers,
      contract.landline_numbers,
      contract.email_addresses,
    ].some(Boolean),
  );
  const linked = contacts.filter((c) => c.account_id === account.id);
  const edit = (contact: Contact) => {
    if (canEdit) {
      setEditing(contact);
      setDialogOpen(true);
    }
  };
  const owner = contract?.owner_name ?? account.owner_name ?? "";
  return (
    <section
      className="space-y-3"
      aria-label={`Contacts for ${account.name}`}
      data-call-record-id={account.id}
      data-call-record-type="Client"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">HR contacts</h3>
        {canEdit && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            Add contact
          </Button>
        )}
      </div>
      {linked.map((c) => (
        <article key={c.id} className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium" onDoubleClick={() => edit(c)}>
                {[c.first_name, c.last_name].filter(Boolean).join(" ")}
              </p>
              <p className="text-xs text-muted-foreground" onDoubleClick={() => edit(c)}>
                {[c.title, c.department].filter(Boolean).join(" · ")}
              </p>
            </div>
            {canEdit && (
              <Button size="sm" variant="ghost" onClick={() => edit(c)}>
                Edit
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            {[c.phone, c.phone_2]
              .filter((v, i, a): v is string => Boolean(v) && a.indexOf(v) === i)
              .map((v) => (
                <Phone key={v} value={v} />
              ))}
            {c.landline && <Phone value={c.landline} board />}
          </div>
          {c.linkedin_url && (
            <div>
              <LinkedInLink value={c.linkedin_url} />
            </div>
          )}
          {[
            ...new Set(
              [c.email, ...(c.email_addresses ?? [])].filter((v): v is string => Boolean(v)),
            ),
          ].map((email) => (
            <a
              key={email}
              href={gmailComposeUrl(email)}
              target="_blank"
              rel="noreferrer"
              className="block break-all text-sm text-primary underline underline-offset-2"
            >
              {email}
            </a>
          ))}
        </article>
      ))}
      {!linked.length && !legacy && (
        <p className="text-sm text-muted-foreground">No HR contacts yet.</p>
      )}
      {legacy && contract && (
        <details className="rounded-lg border border-border p-3" open={!linked.length}>
          <summary className="cursor-pointer text-sm font-medium">Contacts from tracker</summary>
          <dl className="mt-2 space-y-2 text-sm">
            {[
              ["Names", contract.contact_names],
              ["Designation", contract.contact_designations],
              ["Mobile", contract.mobile_numbers],
              ["Telephone", contract.landline_numbers],
              ["Emails", contract.email_addresses],
            ].map(
              ([label, value]) =>
                value && (
                  <div key={label}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="space-y-2 whitespace-pre-wrap break-words">
                      <p>{value}</p>
                      {(label === "Mobile" || label === "Telephone") &&
                        [...new Set(value.match(/\+?\d[\d ().-]{7,}\d/g) ?? [])].map((number) => (
                          <Phone key={number} value={number.trim()} board={label === "Telephone"} />
                        ))}
                      {label === "Emails" &&
                        extractEmails(value).map((email) => (
                          <a
                            key={email}
                            className="block break-all text-primary underline"
                            href={gmailComposeUrl(email)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {email}
                          </a>
                        ))}
                    </dd>
                  </div>
                ),
            )}
          </dl>
        </details>
      )}
      {account.phone || account.phone_2 || account.landline || account.email_addresses?.length ? (
        <div className="space-y-2 text-sm">
          <p className="text-xs text-muted-foreground">Company contact details</p>
          <div className="flex flex-wrap gap-3">
            {[account.phone, account.phone_2]
              .filter((v, i, a): v is string => Boolean(v) && a.indexOf(v) === i)
              .map((v) => (
                <Phone key={v} value={v} />
              ))}
            {account.landline && <Phone value={account.landline} board />}
          </div>
          {account.email_addresses?.map((email) => (
            <a
              key={email}
              className="block break-all text-primary underline underline-offset-2"
              href={gmailComposeUrl(email)}
              target="_blank"
              rel="noreferrer"
            >
              {email}
            </a>
          ))}
        </div>
      ) : null}
      <RecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        table="contacts"
        title={editing ? "Edit contact" : "Add contact"}
        fields={fields}
        record={editing}
        fixedValues={{ account_id: account.id, ...(!editing ? { owner_name: owner } : {}) }}
        invalidateKeys={["contacts"]}
      />
    </section>
  );
}
