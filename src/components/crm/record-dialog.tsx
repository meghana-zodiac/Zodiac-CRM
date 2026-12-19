import { useCrmDisplayName } from "@/components/crm/crm-display-name";
import { validateLinkedInUrl } from "@/lib/linkedin-url";
import { useServerFn } from "@tanstack/react-start";
import { parseLeadLocally } from "@/lib/lead-local-parser";
import { extractLeadDetails } from "@/lib/lead-ai-parser.functions";
import { type ExtractedLead, type LeadExtraction } from "@/lib/lead-ai-parser";
import { localDateTimeInput } from "@/lib/date-time-input";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ContactRound } from "lucide-react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createRecord, toDateInputValue, updateRecord, type CrmTable } from "@/lib/crm";
import {
  matchSmartPasteOption,
  parseSmartPasteForFields,
  SMART_PASTE_TABLES,
} from "@/lib/lead-smart-paste";
import { bdTeamMembersQuery } from "@/lib/poa";
import { createClientGroup } from "@/lib/create-client";
import {
  extractEmails,
  parseClientGroups,
  mergeGroupedContract,
  type ClientContactDraft,
  type ClientGroupDraft,
} from "@/lib/client-group-paste";
import { ClientContactRows } from "./client-contact-rows";
import { commercialTerms } from "@/lib/contract-terms";

export type FieldType =
  "text" | "email" | "tel" | "number" | "date" | "datetime" | "select" | "textarea";

export type FieldDef = {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  defaultValue?: string;
  options?: { value: string; label: string }[];
  span?: 1 | 2;
  /** Collapsed visually; still initialized, validated and saved with all other fields. */
  moreDetails?: boolean;
  /** Only show this field when the field named here has one of `showWhen` values. */
  dependsOn?: string;
  showWhen?: readonly string[];
};

/** Reads a possibly dotted path (e.g. "service_details.tat_days") off a record. */
function readPath(record: Record<string, unknown> | null | undefined, path: string): unknown {
  if (!record) return undefined;
  return path
    .split(".")
    .reduce<unknown>(
      (acc, key) =>
        acc && typeof acc === "object" ? (acc as Record<string, unknown>)[key] : undefined,
      record,
    );
}

function writePath(target: Record<string, unknown>, path: string, value: unknown) {
  const keys = path.split(".");
  let node = target;
  for (const key of keys.slice(0, -1)) {
    if (typeof node[key] !== "object" || node[key] === null) node[key] = {};
    node = node[key] as Record<string, unknown>;
  }
  node[keys[keys.length - 1]!] = value;
}

type Values = Record<string, string>;
type PasteConflict = {
  field: string;
  label: string;
  current: string;
  incoming: string;
};
type PasteReport = {
  filled: string[];
  review: Array<{ label: string; value: string; reason: string }>;
  unclassified: string[];
};

type AddressBookContact = {
  name?: string[];
  email?: string[];
  tel?: string[];
  organization?: string[];
};

type ContactPickerNavigator = Navigator & {
  contacts?: {
    getProperties?: () => Promise<Array<"name" | "email" | "tel">>;
    select: (
      properties: Array<"name" | "email" | "tel">,
      options?: { multiple?: boolean },
    ) => Promise<AddressBookContact[]>;
  };
};

function decodeVCardValue(value: string) {
  return value
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseVCard(text: string): AddressBookContact | null {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  let name = "";
  let structuredName = "";
  let email = "";
  let tel = "";
  let organization = "";

  for (const line of lines) {
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const key = line.slice(0, separator).split(";")[0]?.toUpperCase();
    const value = decodeVCardValue(line.slice(separator + 1));
    if (key === "FN" && !name) name = value;
    if (key === "N" && !structuredName) {
      const [last = "", first = "", middle = ""] = value.split(";");
      structuredName = [first, middle, last].filter(Boolean).join(" ").trim();
    }
    if (key === "EMAIL" && !email) email = value;
    if (key === "TEL" && !tel) tel = value;
    if (key === "ORG" && !organization) organization = value.split(";")[0]?.trim() ?? "";
  }

  const resolvedName = name || structuredName;
  if (!resolvedName && !email && !tel && !organization) return null;
  return {
    name: resolvedName ? [resolvedName] : [],
    email: email ? [email] : [],
    tel: tel ? [tel] : [],
    organization: organization ? [organization] : [],
  };
}

function toInputValue(type: FieldType, raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  if (type === "datetime") return localDateTimeInput(raw);
  if (type === "date") return toDateInputValue(String(raw));
  return String(raw);
}

export function RecordDialog({
  open,
  onOpenChange,
  table,
  title,
  description,
  fields,
  record,
  invalidateKeys,
  fixedValues,
  preparePayload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  table: CrmTable;
  title: string;
  description?: string;
  fields: FieldDef[];
  record?: Record<string, unknown> | null;
  invalidateKeys?: string[];
  /** Values saved with the record but intentionally not shown as editable fields. */
  fixedValues?: Record<string, unknown>;
  preparePayload?: (payload: Record<string, unknown>) => Record<string, unknown>;
}) {
  const queryClient = useQueryClient();
  const displayName = useCrmDisplayName();
  const teamMembers = useQuery({ ...bdTeamMembersQuery(), enabled: open });
  const effectiveFields = useMemo(() => {
    const ownerOptions = (teamMembers.data ?? [])
      .filter((member) => member.active && member.access_status === "approved")
      .map((member) => ({ value: member.display_name, label: displayName(member.display_name) }));
    return fields.map((field) =>
      field.name === "owner_name"
        ? {
            ...field,
            options: ownerOptions,
            ...(ownerOptions.length === 1 ? { defaultValue: ownerOptions[0]!.value } : {}),
          }
        : field,
    );
  }, [displayName, fields, teamMembers.data]);
  const [values, setValues] = useState<Values>({});
  const [clientCreationId, setClientCreationId] = useState(() => crypto.randomUUID());
  const [clientContacts, setClientContacts] = useState<ClientContactDraft[]>([]);
  const [companyChoices, setCompanyChoices] = useState<ClientGroupDraft[]>([]);
  const [companyChosen, setCompanyChosen] = useState(false);
  const includesContract =
    table === "accounts" &&
    !record?.["id"] &&
    effectiveFields.some((field) => field.name === "contract.activity_status");
  const hasContractDetails =
    includesContract &&
    Object.entries(values).some(([key, value]) => key.startsWith("contract.") && value.trim());
  const structuredContract = effectiveFields.some((field) =>
    field.name.startsWith("contract.agreement_details."),
  );
  const missingContractSelection =
    hasContractDetails &&
    ((!structuredContract && !values["contract.activity_status"]?.trim()) ||
      !(values["owner_name"] || fixedValues?.["owner_name"]));
  const contractPreview = commercialTerms(values["contract.terms"] ?? null);
  const runLeadAI = useServerFn(extractLeadDetails);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiWaiting, setAiWaiting] = useState(false);
  useEffect(() => {
    setAiWaiting(false);
    if (!aiBusy) return;
    const timer = setTimeout(() => setAiWaiting(true), 15000);
    return () => clearTimeout(timer);
  }, [aiBusy]);
  const [aiError, setAiError] = useState("");
  const [aiResult, setAiResult] = useState<LeadExtraction | null>(null);
  const [aiChosen, setAiChosen] = useState(false);
  const [extractionMethod, setExtractionMethod] = useState<"local" | "ai">("local");
  const aiGeneration = useRef(0);
  useEffect(() => {
    aiGeneration.current += 1;
    setAiBusy(false);
    setAiError("");
    setAiResult(null);
    setAiChosen(false);
  }, [open, record, effectiveFields]);
  useEffect(
    () => () => {
      aiGeneration.current += 1;
    },
    [],
  );
  const [pasteText, setPasteText] = useState("");
  const [pasteConflicts, setPasteConflicts] = useState<PasteConflict[]>([]);
  const [pasteReport, setPasteReport] = useState<PasteReport | null>(null);
  const [supportsContactPicker, setSupportsContactPicker] = useState(false);
  const addressBookFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setClientCreationId(crypto.randomUUID());
    if (open) {
      setClientContacts([]);
      setCompanyChoices([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const next: Values = {};
    for (const field of effectiveFields) {
      const storedValue = readPath(record, field.name);
      const value = toInputValue(
        field.type ?? "text",
        storedValue ?? (record?.["id"] ? undefined : field.defaultValue),
      );
      next[field.name] = value;
    }
    setValues(next);
    setPasteText("");
    setPasteConflicts([]);
    setPasteReport(null);
    setSupportsContactPicker(Boolean((navigator as ContactPickerNavigator).contacts?.select));
  }, [open, record, effectiveFields]);

  const applyCompanyGroup = (group: ClientGroupDraft) => {
    setCompanyChosen(true);
    const switching = Boolean(
      values["name"] && values["name"].toLowerCase() !== group.name.toLowerCase(),
    );
    const draft = switching
      ? Object.fromEntries(Object.entries(values).filter(([key]) => !key.startsWith("contract.")))
      : values;
    const contract = mergeGroupedContract(draft, group.contract);
    setValues((current) => ({
      ...current,
      ...(current["name"] && current["name"].toLowerCase() !== group.name.toLowerCase()
        ? {
            industry: "",
            client_type: "",
            website: "",
            phone: "",
            phone_2: "",
            ...Object.fromEntries(
              Object.keys(current)
                .filter((key) => key.startsWith("contract."))
                .map((key) => [key, ""]),
            ),
          }
        : {}),
      name: group.name,
      city: group.city,
      priority: group.priority,
      landline: group.landline,
      email_addresses: group.emails,
      notes: group.notes,
      ...contract.values,
    }));
    setClientContacts(group.contacts);
    setPasteConflicts(contract.conflicts);
    setPasteReport({
      filled: [
        "Client name",
        "Company details",
        `${group.contacts.length} contact row(s)`,
        ...contract.filled,
      ],
      review: group.warnings.map((value) => ({
        label: "Review",
        value,
        reason: "Check before creating the client.",
      })),
      unclassified: [],
    });
  };
  const sortPastedDetails = () => {
    if (includesContract) {
      const groups = parseClientGroups(pasteText, values["name"]);
      setCompanyChoices(groups);
      setCompanyChosen(false);
      if (groups.length) {
        if (groups.length === 1) applyCompanyGroup(groups[0]!);
        else
          setPasteReport({
            filled: [],
            review: [],
            unclassified: [
              "Several companies were found. Choose one company below to review and create; no company has been selected automatically.",
            ],
          });
        return;
      }
    }
    const parsedResult = parseSmartPasteForFields(table, pasteText, effectiveFields);
    applyParsedDetails(parsedResult);
  };
  const applyParsedDetails = (parsedResult: ReturnType<typeof parseSmartPasteForFields>) => {
    const parsed = { ...parsedResult.values };
    const needsReview: PasteReport["review"] = [];
    for (const field of effectiveFields) {
      const parsedValue = parsed[field.name];
      if (!parsedValue || !field.options?.length) continue;
      const match = matchSmartPasteOption(parsedValue, field.options);
      if (match) parsed[field.name] = match.value;
      else {
        needsReview.push({
          label: field.label,
          value: parsedValue,
          reason: "No exact option was found. Please select this field manually.",
        });
        delete parsed[field.name];
      }
    }
    setValues((current) => {
      const next = { ...current };
      const conflicts: PasteConflict[] = [];
      const filled: string[] = [];
      for (const [fieldName, incoming] of Object.entries(parsed)) {
        if (!incoming) continue;
        const field = effectiveFields.find((candidate) => candidate.name === fieldName);
        const label = field?.label ?? fieldName;
        const existing = current[fieldName]?.trim() ?? "";
        if (!existing) {
          next[fieldName] = incoming;
          filled.push(label);
          if (parsedResult.confidence[fieldName] === "review") {
            needsReview.push({
              label,
              value: incoming,
              reason: "Detected from an unstructured sentence. Please verify it.",
            });
          }
          continue;
        }
        if (existing.toLowerCase() === incoming.trim().toLowerCase()) continue;
        conflicts.push({
          field: fieldName,
          label,
          current: existing,
          incoming,
        });
      }
      setPasteConflicts(conflicts);
      setPasteReport({
        filled,
        review: needsReview,
        unclassified: [...new Set(parsedResult.unclassified)],
      });
      return next;
    });
    toast.success(
      record?.["id"]
        ? "Empty fields were filled. Review any differences before saving."
        : "Details sorted into the form. Please review before saving.",
    );
  };

  const applyAILead = (lead: ExtractedLead, warnings: string[], method = extractionMethod) => {
    setAiChosen(true);
    applyParsedDetails({
      values: lead,
      confidence: {},
      unclassified: [
        method === "local"
          ? "Check the suggested fields before saving. The original text is still in Paste details."
          : "AI suggestions: check each field before saving.",
        ...warnings,
      ],
    });
  };
  const sortLocally = () => {
    aiGeneration.current += 1;
    setAiBusy(false);
    setAiError("");
    setAiChosen(false);
    setExtractionMethod("local");
    const result = parseLeadLocally(pasteText);
    setAiResult(result);
    if (result.leads.length === 1) applyAILead(result.leads[0]!, result.warnings, "local");
    else if (!result.leads.length) setAiError(result.warnings.join(" "));
  };
  const sortWithAI = async () => {
    if (aiBusy) return;
    if (pasteText.length > 12000) {
      setAiError("Please split the text into selections of up to 12,000 characters.");
      return;
    }
    setExtractionMethod("ai");
    const generation = ++aiGeneration.current;
    setAiBusy(true);
    setAiError("");
    setAiResult(null);
    setAiChosen(false);
    try {
      const reply = await runLeadAI({ data: { text: pasteText } });
      if (generation !== aiGeneration.current) return;
      if (!reply.ok) {
        setAiError(reply.error);
        return;
      }
      setAiResult(reply.result);
      if (reply.result.leads.length === 1)
        applyAILead(reply.result.leads[0]!, reply.result.warnings, "ai");
      else if (!reply.result.leads.length)
        setAiError("No lead details were identified. Check the text or enter the fields manually.");
    } catch {
      if (generation === aiGeneration.current)
        setAiError(
          "AI parsing could not complete. Check your connection and CRM access, then try again. Your text is kept.",
        );
    } finally {
      if (generation === aiGeneration.current) setAiBusy(false);
    }
  };

  const applyPastedValue = (conflict: PasteConflict) => {
    setValues((current) => ({ ...current, [conflict.field]: conflict.incoming }));
    setPasteConflicts((current) => current.filter((item) => item.field !== conflict.field));
  };

  const applyAddressBookContact = (contact: AddressBookContact) => {
    const fullName = contact.name?.[0]?.trim() ?? "";
    const email = contact.email?.[0]?.trim() ?? "";
    const phone = contact.tel?.[0]?.trim() ?? "";
    const organization = contact.organization?.[0]?.trim() ?? "";

    setValues((current) => {
      const next = { ...current };
      if (table === "leads") {
        if (organization) next["company_name"] = organization;
        if (fullName) next["contact_name"] = fullName;
      }
      if (table === "contacts" && fullName) {
        const nameParts = fullName.split(/\s+/).filter(Boolean);
        next["last_name"] = nameParts.pop() ?? "";
        next["first_name"] = nameParts.join(" ");
      }
      if (table === "accounts" && (organization || fullName)) {
        next["name"] = organization || fullName;
      }
      if (email && effectiveFields.some((field) => field.name === "email"))
        next["email"] = email.toLowerCase();
      if (phone) next["phone"] = phone;
      return next;
    });

    const importedFields =
      table === "accounts"
        ? [organization || fullName, phone].filter(Boolean).length
        : table === "leads"
          ? [organization, fullName, phone, email].filter(Boolean).length
          : [fullName, phone, email].filter(Boolean).length;
    toast.success(
      importedFields
        ? `${importedFields} contact details imported. Please review before saving.`
        : "The selected contact did not contain a name, company, phone number, or email.",
    );
  };

  const importFromAddressBook = async () => {
    const contactPicker = (navigator as ContactPickerNavigator).contacts;
    if (!contactPicker?.select) {
      addressBookFileRef.current?.click();
      return;
    }

    try {
      const requestedProperties: Array<"name" | "email" | "tel"> = ["name", "tel", "email"];
      const availableProperties = contactPicker.getProperties
        ? await contactPicker.getProperties()
        : requestedProperties;
      const supportedProperties = requestedProperties.filter((property) =>
        availableProperties.includes(property),
      );
      const contacts = await contactPicker.select(
        supportedProperties.length ? supportedProperties : ["name", "tel"],
        {
          multiple: false,
        },
      );
      if (contacts[0]) {
        applyAddressBookContact(contacts[0]);
      } else {
        toast.info(
          "No contact was selected. You can use Smart Paste or upload a .vcf contact card.",
        );
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      toast.error("The address book could not be opened. You can select a contact file instead.");
      addressBookFileRef.current?.click();
    }
  };

  const importVCardFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const contact = parseVCard(await file.text());
      if (!contact) throw new Error("No contact details found");
      applyAddressBookContact(contact);
    } catch {
      toast.error("That contact file could not be read. Please choose a .vcf file.");
    } finally {
      if (addressBookFileRef.current) addressBookFileRef.current.value = "";
    }
  };

  const visibleFields = effectiveFields.filter(
    (field) =>
      !field.dependsOn ||
      (field.showWhen ?? []).some(
        (allowed) =>
          (values[field.dependsOn!] ?? "").trim().toLowerCase() === allowed.toLowerCase(),
      ),
  );

  const mutation = useMutation({
    mutationFn: async () => {
      let payload: Record<string, unknown> = {};
      for (const field of visibleFields) {
        const raw = values[field.name]?.trim() ?? "";
        // Preserve unedited record values, including exact timestamp seconds and DST offsets.
        if (
          (["leads", "accounts", "contacts"].includes(table) || field.type === "datetime") &&
          record?.["id"] &&
          raw === toInputValue(field.type ?? "text", readPath(record, field.name)).trim()
        )
          continue;
        if (raw === "") {
          if (field.name === "email_addresses" && (table === "accounts" || table === "contacts")) {
            writePath(payload, field.name, []);
            continue;
          }
          // Omit blank values on create so database defaults can be applied.
          // Existing records still receive null so optional fields can be cleared.
          if (record?.["id"]) writePath(payload, field.name, null);
          continue;
        }
        if ((table === "accounts" || table === "contacts") && field.name === "email_addresses")
          writePath(payload, field.name, extractEmails(raw));
        else if (field.name === "linkedin_url")
          writePath(payload, field.name, validateLinkedInUrl(raw));
        else if (field.type === "number") writePath(payload, field.name, Number(raw));
        else if (field.type === "datetime")
          writePath(payload, field.name, new Date(raw).toISOString());
        else if (field.type === "select" && field.options?.length) {
          const match = field.options.find(
            (option) =>
              option.label.toLowerCase() === raw.toLowerCase() ||
              option.value.toLowerCase() === raw.toLowerCase(),
          );
          const isIdField = field.options.some((option) => option.value !== option.label);
          writePath(payload, field.name, match ? match.value : isIdField ? null : raw);
        } else writePath(payload, field.name, raw);
      }
      for (const [path, value] of Object.entries(fixedValues ?? {})) {
        writePath(payload, path, value);
      }
      if (preparePayload) payload = preparePayload(payload);
      if (record?.["id"]) {
        if (Object.keys(payload).length) await updateRecord(table, String(record["id"]), payload);
      } else if (includesContract) {
        if (structuredContract && payload["contract"] && typeof payload["contract"] === "object") {
          const contract = payload["contract"] as Record<string, unknown>;
          contract["agreement_details"] ??= {};
        }
        await createClientGroup(clientCreationId, payload, clientContacts);
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await createRecord(table as any, payload as any);
      }
    },
    onSuccess: () => {
      for (const key of invalidateKeys ?? [table]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      toast.success(record?.["id"] ? "Record updated" : "Record created");
      onOpenChange(false);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const missingRequired = visibleFields.some(
    (field) => field.required && !(values[field.name] ?? "").trim(),
  );

  const renderField = (field: FieldDef) => {
    const type = field.type ?? "text";
    return (
      <Fragment key={field.name}>
        {field.name === "contract.activity_status" ? (
          <div className="border-t border-border pt-4 sm:col-span-2">
            <h3 className="text-sm font-semibold">Client tracking (optional)</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Add these details now to save the client and contract together. Leave this section
              empty to add them later.
            </p>
            {missingContractSelection ? (
              <p className="mt-2 text-xs text-destructive">
                Choose a BD owner to save the contract details.
              </p>
            ) : null}
          </div>
        ) : null}
        <div className={field.span === 2 || type === "textarea" ? "sm:col-span-2" : undefined}>
          <Label
            htmlFor={field.name}
            className="mb-1.5 block text-xs font-medium text-muted-foreground"
          >
            {field.label}
            {field.required ? <span className="text-destructive"> *</span> : null}
          </Label>
          {type === "select" ? (
            <Select
              value={values[field.name] || undefined}
              onValueChange={(value) => setValues((prev) => ({ ...prev, [field.name]: value }))}
            >
              <SelectTrigger id={field.name}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {values[field.name] &&
                !(field.options ?? []).some((option) => option.value === values[field.name]) ? (
                  <SelectItem value={values[field.name]!} disabled>
                    {field.name === "owner_name"
                      ? displayName(values[field.name]!)
                      : values[field.name]}{" "}
                    (saved previously)
                  </SelectItem>
                ) : null}
                {(field.options ?? []).map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : type === "textarea" ? (
            <Textarea
              id={field.name}
              rows={3}
              value={values[field.name] ?? ""}
              onChange={(event) =>
                setValues((prev) => ({ ...prev, [field.name]: event.target.value }))
              }
            />
          ) : (
            <Input
              id={field.name}
              type={
                type === "datetime"
                  ? "datetime-local"
                  : type === "number"
                    ? "number"
                    : type === "date"
                      ? "date"
                      : type
              }
              value={values[field.name] ?? ""}
              onChange={(event) =>
                setValues((prev) => ({ ...prev, [field.name]: event.target.value }))
              }
            />
          )}
          {field.name === "contract.terms" ? (
            <div className="mt-2 rounded-md bg-muted/50 p-3 text-xs">
              <p className="font-medium">Fee / pricing: {contractPreview.fee}</p>
              <p className="mt-1">
                Payment period:{" "}
                {contractPreview.payment ? `${contractPreview.payment} days` : "Not recorded"}
              </p>
              <p className="mt-1">
                Replacement period:{" "}
                {contractPreview.replacement
                  ? `${contractPreview.replacement} days`
                  : "Not recorded"}
              </p>
              <p className="mt-2 text-muted-foreground">
                Edit Commercial terms to change these values.
              </p>
            </div>
          ) : null}
        </div>
      </Fragment>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {!record?.["id"] && (table === "contacts" || table === "leads" || table === "accounts") ? (
          <section className="rounded-lg border border-violet-200 bg-gradient-to-br from-violet-50 to-fuchsia-50 p-3 sm:hidden">
            <div className="mb-2 flex items-start gap-2.5">
              <span className="rounded-lg bg-white p-2 text-violet-700 shadow-sm">
                <ContactRound className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {supportsContactPicker
                    ? "Select from phone contacts"
                    : "Upload contact card (.vcf)"}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {!supportsContactPicker
                    ? "Direct contact selection is unavailable in this browser. Upload a contact card, use Smart Paste, or enter the details manually."
                    : table === "accounts"
                      ? "Choose one contact to fill the client name and phone number. Company details from a contact file are used when available."
                      : table === "leads"
                        ? "Choose one contact to fill the contact person, phone and email. Company details from a contact file are used when available."
                        : "Choose one contact to fill their name, phone number and email."}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full border-violet-200 bg-white text-violet-800 hover:bg-violet-50"
              onClick={importFromAddressBook}
            >
              <ContactRound className="mr-2 h-4 w-4" />
              {supportsContactPicker ? "Choose phone contact" : "Choose .vcf file"}
            </Button>
            <input
              ref={addressBookFileRef}
              type="file"
              accept=".vcf,text/vcard,text/x-vcard"
              className="hidden"
              aria-label="Choose a contact file"
              onChange={(event) => void importVCardFile(event.target.files?.[0])}
            />
          </section>
        ) : null}
        {SMART_PASTE_TABLES.includes(table) ? (
          <details
            open={table !== "leads"}
            className="rounded-lg border border-primary/20 bg-primary/5 p-3"
          >
            <summary className="cursor-pointer text-sm font-semibold">
              Paste details (optional)
            </summary>
            <section className="mt-3">
              <div className="mb-2">
                <Label
                  htmlFor={`${table}-smart-paste`}
                  className="text-sm font-semibold text-foreground"
                >
                  Paste details
                </Label>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {record?.["id"]
                    ? "Empty fields will be filled. Existing information will not be replaced without your approval."
                    : "Paste the information, then review the fields before creating the record."}
                </p>
              </div>
              <Textarea
                id={`${table}-smart-paste`}
                rows={5}
                value={pasteText}
                disabled={aiBusy}
                onChange={(event) => {
                  setPasteText(event.target.value);
                  setAiError("");
                  setAiResult(null);
                  setAiChosen(false);
                  setPasteReport(null);
                  setPasteConflicts([]);
                }}
              />
              {table === "accounts" ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {includesContract
                    ? "Paste copied Excel rows or a table, including organisation, place, priority, contact people, designation, mobile, telephone, emails and remarks. Each HR contact appears in a separate row below. Contract details can also be entered."
                    : "Paste the client name, industry, engagement type, city, website, Phone 1, Phone 2, landline and owner."}{" "}
                  {includesContract
                    ? "Review company and contact details below before creating."
                    : "Add people under the client’s Contacts tab."}
                </p>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="mt-2"
                disabled={
                  !pasteText.trim() || mutation.isPending || (table !== "leads" && aiChosen)
                }
                onClick={table === "leads" ? sortLocally : sortPastedDetails}
              >
                Sort into fields
              </Button>
              {table === "leads" ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 ml-2"
                    disabled={!pasteText.trim() || aiBusy || mutation.isPending}
                    onClick={sortWithAI}
                  >
                    {aiBusy ? "AI is working…" : "Improve with AI (optional)"}
                  </Button>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Sort into fields works immediately on this device. Optional AI sends the pasted
                    text to OpenRouter / Recursive Flint (free) and may be slow. Review before
                    saving.
                  </p>
                </>
              ) : null}
              {aiBusy && aiWaiting ? (
                <p role="status" className="mt-2 text-xs text-muted-foreground">
                  The free AI model is still working. This can take up to two minutes. Your text is
                  kept.
                </p>
              ) : null}
              {aiError ? (
                <div role="alert" className="mt-2 space-y-2 text-sm">
                  <p>{aiError}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={table === "leads" ? sortLocally : sortPastedDetails}
                  >
                    Use local sorting
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Your text and existing fields are kept. Local sorting does not need the AI
                    connection.
                  </p>
                </div>
              ) : null}
              {aiResult && aiResult.leads.length > 1 ? (
                <div className="mt-3 space-y-2">
                  <p className="text-sm">
                    {aiResult.leads.length} contacts found. Choose one to fill this form. Only that
                    contact will be saved; paste again to add the others.
                  </p>
                  {aiResult.warnings.map((warning, i) => (
                    <p key={i} className="text-xs text-amber-800">
                      {warning}
                    </p>
                  ))}
                  {aiResult.leads.map((lead, i) => (
                    <Button
                      key={i}
                      type="button"
                      variant="outline"
                      className="h-auto w-full justify-start whitespace-normal text-left"
                      disabled={aiChosen}
                      onClick={() => applyAILead(lead, aiResult.warnings)}
                    >
                      {[
                        lead.company_name,
                        lead.contact_name,
                        lead.designation,
                        lead.phone,
                        lead.email,
                      ]
                        .filter(Boolean)
                        .join(" · ") || `Contact ${i + 1}`}
                    </Button>
                  ))}
                </div>
              ) : null}
              {pasteReport ? (
                <div className="mt-3 space-y-2 border-t border-primary/15 pt-3 text-xs">
                  <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-900">
                    <span className="font-semibold">
                      {pasteReport.filled.length}{" "}
                      {pasteReport.filled.length === 1 ? "field" : "fields"} filled
                    </span>
                    {pasteReport.filled.length ? (
                      <span>: {pasteReport.filled.join(", ")}</span>
                    ) : (
                      <span>
                        . Add more detail or use labels such as Name:, Company:, or Email:.
                      </span>
                    )}
                  </div>
                  {pasteReport.review.length ? (
                    <div className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-amber-950">
                      <p className="font-semibold">Please review</p>
                      <ul className="mt-1.5 space-y-1">
                        {pasteReport.review.map((item, index) => (
                          <li key={`${item.label}-${index}`}>
                            <span className="font-medium">{item.label}:</span> {item.value} —{" "}
                            {item.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {pasteReport.unclassified.length ? (
                    <div className="rounded-md border border-border bg-background p-2.5 text-muted-foreground">
                      <p className="font-semibold text-foreground">
                        {table === "leads" ? "Details to review" : "Details needing manual entry"}
                      </p>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4">
                        {pasteReport.unclassified.map((item, index) => (
                          <li key={`${item}-${index}`}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {companyChoices.length > 1 ? (
                <label className="mt-3 block text-xs">
                  Choose company to review
                  <select
                    className="mt-1 h-10 w-full rounded-md border bg-background px-2"
                    defaultValue=""
                    onChange={(e) => {
                      const group = companyChoices[Number(e.target.value)];
                      if (group) applyCompanyGroup(group);
                    }}
                  >
                    <option value="" disabled>
                      Select company
                    </option>
                    {companyChoices.map((g, i) => (
                      <option key={i} value={i}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {pasteConflicts.length ? (
                <div className="mt-3 space-y-2 border-t border-primary/15 pt-3">
                  <p className="text-xs font-semibold text-foreground">
                    Review differences ({pasteConflicts.length})
                  </p>
                  {pasteConflicts.map((conflict) => (
                    <div
                      key={conflict.field}
                      className="rounded-md border border-border bg-background p-2.5"
                    >
                      <p className="text-xs font-semibold text-foreground">{conflict.label}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Current: {conflict.current}
                      </p>
                      <p className="text-xs text-muted-foreground">Pasted: {conflict.incoming}</p>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-2 h-7 text-xs"
                        onClick={() => applyPastedValue(conflict)}
                      >
                        Use pasted value
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          </details>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          {visibleFields
            .filter((field) => !field.moreDetails && !field.name.startsWith("contract."))
            .map(renderField)}
        </div>
        {visibleFields.some(
          (field) => field.moreDetails && !field.name.startsWith("contract.agreement_details."),
        ) ? (
          <details className="rounded-lg border border-border bg-muted/20 p-3">
            <summary className="cursor-pointer text-sm font-semibold">More details</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {visibleFields
                .filter(
                  (field) =>
                    field.moreDetails && !field.name.startsWith("contract.agreement_details."),
                )
                .map(renderField)}
            </div>
          </details>
        ) : null}
        {includesContract && (
          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">
              Contract details (optional)
            </summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {visibleFields
                .filter(
                  (field) =>
                    field.name === "contract.recruiter" ||
                    field.name.startsWith("contract.agreement_details."),
                )
                .map(renderField)}
            </div>
          </details>
        )}
        {includesContract ? (
          <ClientContactRows
            rows={clientContacts}
            onChange={setClientContacts}
            disabled={mutation.isPending}
          />
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={
              aiBusy ||
              (Boolean(aiResult && aiResult.leads.length > 1) && !aiChosen) ||
              missingRequired ||
              missingContractSelection ||
              (companyChoices.length > 1 && !companyChosen) ||
              mutation.isPending
            }
          >
            {mutation.isPending ? "Saving…" : record?.["id"] ? "Save changes" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
