import { linkedinUrl } from "@/lib/linkedin-url";
import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import type { Account } from "@/lib/crm";

type ImportRow = {
  rowNumber: number;
  name: string;
  client_type: string | null;
  industry: string | null;
  website: string | null;
  phone: string | null;
  phone_2: string | null;
  landline: string | null;
  city: string | null;
  owner_name: string | null;
  contact_first_name: string | null;
  contact_last_name: string | null;
  contact_email: string | null;
  contact_linkedin_url: string | null;
  contact_phone: string | null;
  contact_phone_2: string | null;
  contact_landline: string | null;
  contact_title: string | null;
  contact_department: string | null;
  error?: string;
};

type RawRow = Record<string, unknown>;
type ImportField = Exclude<keyof ImportRow, "rowNumber" | "error">;

const headerAliases: Record<ImportField, string[]> = {
  contact_linkedin_url: [
    "contact linkedin url",
    "linkedin url",
    "linkedin",
    "linkedin profile",
    "linkedin profile url",
  ],
  name: ["company name", "company", "account name", "client name", "name"],
  client_type: ["client type", "type", "category"],
  industry: ["industry", "sector"],
  website: ["website", "website url", "url"],
  phone: [
    "phone",
    "phone 1",
    "phone number",
    "company phone",
    "company phone 1",
    "company phone number",
    "mobile",
    "mobile 1",
  ],
  phone_2: ["phone 2", "company phone 2", "secondary phone", "alternate phone", "mobile 2"],
  landline: ["landline", "company landline", "office landline", "telephone"],
  city: ["city", "location"],
  owner_name: ["owner", "owner name", "account owner"],
  contact_first_name: ["contact first name", "client contact first name", "first name"],
  contact_last_name: ["contact last name", "client contact last name", "last name"],
  contact_email: ["contact email", "client contact email", "email", "email address"],
  contact_phone: [
    "contact phone",
    "contact phone 1",
    "client contact phone",
    "contact mobile",
    "mobile number",
  ],
  contact_phone_2: ["contact phone 2", "client contact phone 2", "alternate contact phone"],
  contact_landline: ["contact landline", "client contact landline"],
  contact_title: ["contact designation", "contact title", "designation", "job title"],
  contact_department: ["contact department", "department", "function"],
};

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

function cleanHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function valueFor(row: RawRow, field: ImportField): string {
  const match = Object.entries(row).find(([header]) =>
    headerAliases[field].includes(cleanHeader(header)),
  );
  return clean(match?.[1]);
}

function nullable(value: string): string | null {
  return value || null;
}

function parseWorkbook(buffer: ArrayBuffer): ImportRow[] {
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) throw new Error("The workbook does not contain a worksheet.");
  const source = XLSX.utils.sheet_to_json<RawRow>(workbook.Sheets[firstSheet], {
    defval: "",
    raw: false,
  });

  return source.map((row, index) => {
    const name = valueFor(row, "name");
    return {
      rowNumber: index + 2,
      name,
      client_type: nullable(valueFor(row, "client_type")),
      industry: nullable(valueFor(row, "industry")),
      website: nullable(valueFor(row, "website")),
      phone: nullable(valueFor(row, "phone")),
      phone_2: nullable(valueFor(row, "phone_2")),
      landline: nullable(valueFor(row, "landline")),
      city: nullable(valueFor(row, "city")),
      owner_name: nullable(valueFor(row, "owner_name")),
      contact_first_name: nullable(valueFor(row, "contact_first_name")),
      contact_last_name: nullable(valueFor(row, "contact_last_name")),
      contact_email: nullable(valueFor(row, "contact_email")),
      contact_linkedin_url: linkedinUrl(valueFor(row, "contact_linkedin_url")),
      contact_phone: nullable(valueFor(row, "contact_phone")),
      contact_phone_2: nullable(valueFor(row, "contact_phone_2")),
      contact_landline: nullable(valueFor(row, "contact_landline")),
      contact_title: nullable(valueFor(row, "contact_title")),
      contact_department: nullable(valueFor(row, "contact_department")),
      error: !name
        ? "Company Name is required"
        : valueFor(row, "contact_linkedin_url") &&
            !linkedinUrl(valueFor(row, "contact_linkedin_url"))
          ? "Invalid LinkedIn URL"
          : undefined,
    };
  });
}

function matchKey(value: string | null | undefined): string {
  return clean(value)
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
}

export function AccountImportDialog({
  open,
  onOpenChange,
  accounts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const validCount = rows.filter((row) => !row.error).length;
  const errorCount = rows.length - validCount;
  const preview = useMemo(() => rows.slice(0, 12), [rows]);

  const reset = () => {
    setFileName("");
    setRows([]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const readFile = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = parseWorkbook(await file.arrayBuffer());
      if (!parsed.length) throw new Error("The first worksheet has no data rows.");
      setRows(parsed);
      setFileName(file.name);
    } catch (error) {
      reset();
      toast.error((error as Error).message);
    }
  };

  const downloadTemplate = () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      [
        "Company Name",
        "Client Type",
        "Industry",
        "Website",
        "Company Phone 1",
        "Company Phone 2",
        "Company Landline",
        "City",
        "Owner Name",
        "Contact First Name",
        "Contact Last Name",
        "Contact Email",
        "Contact Phone 1",
        "Contact Phone 2",
        "Contact Landline",
        "Contact Designation",
        "Contact Department",
        "Contact LinkedIn URL",
      ],
      [
        "Example Company",
        "Corporate",
        "Technology",
        "https://example.com",
        "+91 22 4000 0000",
        "+91 98765 40000",
        "022 4000 1000",
        "Mumbai",
        "",
        "Ananya",
        "Sharma",
        "ananya@example.com",
        "+91 98765 43210",
        "+91 98765 43211",
        "022 4000 1001",
        "Head of L&D",
        "Human Resources",
        "https://www.linkedin.com/in/example-contact",
      ],
    ]);
    sheet["!cols"] = Array.from({ length: 18 }, (_, index) => ({
      wch: index === 0 || index === 3 || index === 11 ? 28 : 20,
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Clients");
    XLSX.writeFile(workbook, "zodiac-crm-client-import-template.xlsx");
  };

  const importRows = async () => {
    setImporting(true);
    try {
      const byName = new Map(accounts.map((account) => [matchKey(account.name), account]));
      const byWebsite = new Map(
        accounts
          .filter((account) => account.website)
          .map((account) => [matchKey(account.website), account]),
      );
      const seen = new Set<string>();
      let skipped = errorCount;
      let inserted = 0;
      let updated = 0;
      let contactsAdded = 0;
      let contactsUpdated = 0;
      const payload: Array<Record<string, string | null>> = [];

      for (const row of rows) {
        if (row.error) continue;
        const key = matchKey(row.name);
        if (seen.has(key)) {
          skipped += 1;
          continue;
        }
        seen.add(key);
        const existing =
          byName.get(key) ?? (row.website ? byWebsite.get(matchKey(row.website)) : undefined);
        payload.push({
          ...(existing ? { id: existing.id } : {}),
          name: row.name,
          client_type: row.client_type,
          industry: row.industry,
          website: row.website,
          phone: row.phone,
          phone_2: row.phone_2,
          landline: row.landline,
          city: row.city,
          owner_name: row.owner_name,
        });
        if (existing) updated += 1;
        else inserted += 1;
      }

      if (!payload.length) throw new Error("There are no valid rows to import.");
      for (let index = 0; index < payload.length; index += 200) {
        const { error } = await supabase.from("accounts").upsert(payload.slice(index, index + 200));
        if (error) throw error;
      }
      const accountNames = [...new Set(rows.filter((row) => !row.error).map((row) => row.name))];
      const { data: savedAccounts, error: savedAccountError } = await supabase
        .from("accounts")
        .select("id,name")
        .in("name", accountNames);
      if (savedAccountError) throw savedAccountError;
      const savedAccountByName = new Map(
        (savedAccounts ?? []).map((account) => [matchKey(account.name), account.id]),
      );
      const contactEmails = rows
        .map((row) => row.contact_email)
        .filter((email): email is string => Boolean(email));
      const { data: existingContacts, error: contactLookupError } = contactEmails.length
        ? await supabase.from("contacts").select("id,email").in("email", contactEmails)
        : { data: [], error: null };
      if (contactLookupError) throw contactLookupError;
      const contactsByEmail = new Map(
        (existingContacts ?? [])
          .filter((contact) => contact.email)
          .map((contact) => [matchKey(contact.email), contact]),
      );
      const contactPayload: Array<Record<string, unknown>> = [];
      const seenContacts = new Set<string>();
      for (const row of rows) {
        if (row.error) continue;
        const hasContact = Boolean(
          row.contact_first_name ||
          row.contact_last_name ||
          row.contact_email ||
          row.contact_phone ||
          row.contact_phone_2 ||
          row.contact_landline,
        );
        if (!hasContact) continue;
        const accountId = savedAccountByName.get(matchKey(row.name));
        if (!accountId) continue;
        const contactKey = row.contact_email
          ? `email:${matchKey(row.contact_email)}`
          : `name:${matchKey(`${row.contact_first_name ?? ""} ${row.contact_last_name ?? ""}`)}:${accountId}`;
        if (seenContacts.has(contactKey)) continue;
        seenContacts.add(contactKey);
        const existingContact = row.contact_email
          ? contactsByEmail.get(matchKey(row.contact_email))
          : undefined;
        contactPayload.push({
          ...(existingContact ? { id: existingContact.id } : {}),
          account_id: accountId,
          first_name: row.contact_first_name,
          last_name: row.contact_last_name || row.contact_first_name || "Contact",
          email: row.contact_email,
          phone: row.contact_phone,
          phone_2: row.contact_phone_2,
          landline: row.contact_landline,
          title: row.contact_title,
          department: row.contact_department,
          owner_name: row.owner_name,
          ...(row.contact_linkedin_url ? { linkedin_url: row.contact_linkedin_url } : {}),
        });
        if (existingContact) contactsUpdated += 1;
        else contactsAdded += 1;
      }
      for (let index = 0; index < contactPayload.length; index += 200) {
        const { error } = await supabase
          .from("contacts")
          .upsert(contactPayload.slice(index, index + 200));
        if (error) throw error;
      }
      await queryClient.invalidateQueries({ queryKey: ["accounts"] });
      await queryClient.invalidateQueries({ queryKey: ["contacts"] });
      toast.success(
        `Import complete: ${inserted} clients added, ${updated} updated; ${contactsAdded} contacts added, ${contactsUpdated} updated; ${skipped} rows skipped.`,
      );
      reset();
      onOpenChange(false);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !importing) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[88vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Clients</DialogTitle>
          <DialogDescription>
            Upload an Excel or CSV file. Client details are imported here; any contact columns
            automatically create linked Client Contacts.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              className="hidden"
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(event) => void readFile(event.target.files?.[0])}
            />
            <Button type="button" onClick={() => inputRef.current?.click()}>
              <Upload className="size-4" /> Choose Excel file
            </Button>
            <Button type="button" variant="outline" onClick={downloadTemplate}>
              <Download className="size-4" /> Download template
            </Button>
            {fileName && <span className="text-sm text-muted-foreground">{fileName}</span>}
          </div>
          {!rows.length ? (
            <div className="rounded-lg border border-dashed border-border p-10 text-center">
              <FileSpreadsheet className="mx-auto size-9 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium">Upload .xlsx, .xls, or .csv</p>
              <p className="text-xs text-muted-foreground">
                Company Name is the only required column.
              </p>
            </div>
          ) : (
            <>
              <div className="flex gap-3 text-sm">
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">
                  {validCount} valid
                </span>
                {!!errorCount && (
                  <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">
                    {errorCount} invalid
                  </span>
                )}
              </div>
              <div className="crm-table-scroll overflow-x-auto overscroll-x-contain rounded-lg border border-border">
                <table className="w-full min-w-[900px] text-sm">
                  <thead className="bg-muted/60 text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      {[
                        "Row",
                        "Company Name",
                        "Type",
                        "Industry",
                        "Website",
                        "Phone 1",
                        "Phone 2",
                        "Landline",
                        "City",
                        "LinkedIn URL",
                        "Status",
                      ].map((header) => (
                        <th key={header} className="px-3 py-2">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {preview.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="px-3 py-2 text-muted-foreground">{row.rowNumber}</td>
                        <td className="px-3 py-2 font-medium">{row.name || "—"}</td>
                        <td className="px-3 py-2">{row.client_type ?? "—"}</td>
                        <td className="px-3 py-2">{row.industry ?? "—"}</td>
                        <td className="px-3 py-2">{row.website ?? "—"}</td>
                        <td className="px-3 py-2">{row.phone ?? "—"}</td>
                        <td className="px-3 py-2">{row.phone_2 ?? "—"}</td>
                        <td className="px-3 py-2">{row.landline ?? "—"}</td>
                        <td className="px-3 py-2">{row.city ?? "—"}</td>
                        <td className="px-3 py-2 break-all">{row.contact_linkedin_url ?? "—"}</td>
                        <td
                          className={
                            row.error ? "px-3 py-2 text-red-600" : "px-3 py-2 text-emerald-700"
                          }
                        >
                          {row.error ?? "Ready"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > preview.length && (
                <p className="text-xs text-muted-foreground">
                  Previewing 12 of {rows.length} rows.
                </p>
              )}
            </>
          )}
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={importing}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!validCount || importing}
            onClick={() => void importRows()}
          >
            {importing ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Upload className="size-4" />
            )}
            {importing ? "Importing…" : `Import ${validCount} clients`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
