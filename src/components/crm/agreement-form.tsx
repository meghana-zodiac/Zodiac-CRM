import { Fragment } from "react";
import { AGREEMENT_FIELDS, type AgreementDraft } from "@/lib/agreement-details";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
export function AgreementForm({
  value,
  onChange,
}: {
  value: AgreementDraft;
  onChange: (draft: AgreementDraft) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {AGREEMENT_FIELDS.map((f, i) => (
        <Fragment key={f.name}>
          {(i === 0 || f.group !== AGREEMENT_FIELDS[i - 1]?.group) && (
            <h3 className="mt-2 border-b border-border pb-2 text-sm font-semibold sm:col-span-2">
              {f.group}
            </h3>
          )}
          <label
            className={`block space-y-1 text-sm ${f.type === "textarea" ? "sm:col-span-2" : ""}`}
          >
            {f.label}
            {"options" in f ? (
              <select
                className="min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={value[f.name]}
                onChange={(e) => onChange({ ...value, [f.name]: e.target.value })}
              >
                <option value="">Not recorded</option>
                {f.options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <Textarea
                value={value[f.name]}
                onChange={(e) => onChange({ ...value, [f.name]: e.target.value })}
              />
            ) : (
              <Input
                type={f.type}
                min={f.type === "number" ? 0 : undefined}
                step={f.type === "number" ? 1 : undefined}
                value={value[f.name]}
                onChange={(e) => onChange({ ...value, [f.name]: e.target.value })}
              />
            )}
          </label>
        </Fragment>
      ))}
    </div>
  );
}
