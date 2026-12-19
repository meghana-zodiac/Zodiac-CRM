import { useCrmDisplayName } from "@/components/crm/crm-display-name";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  globalSearchQuery,
  searchRoutes,
  searchTerm,
  type SearchRecord,
} from "@/lib/global-search";
import { useCrmIdentity } from "./use-crm-identity";
import { useOwnerScope } from "./owner-filter";
export function SearchResults({
  rows,
  close,
  requestId,
}: {
  rows: SearchRecord[];
  close: () => void;
  requestId: string;
}) {
  const displayName = useCrmDisplayName();
  return (
    <div className="space-y-4">
      {(["Lead", "Client", "Contact"] as const).map((kind) => {
        const items = rows.filter((r) => r.kind === kind);
        if (!items.length) return null;
        return (
          <section key={kind} aria-label={`${kind} results`}>
            <h3 className="mb-2 text-xs font-semibold text-muted-foreground">
              {kind === "Lead" ? "Leads" : kind === "Client" ? "Clients" : "Contacts"} ·{" "}
              {items[0]!.total_count} {items[0]!.total_count === 1 ? "match" : "matches"}
            </h3>
            <ul className="space-y-1">
              {items.map((r) => (
                <li key={r.id}>
                  <Link
                    data-crm-search-result=""
                    to={searchRoutes[kind]}
                    search={{ record: r.id, lookup: requestId }}
                    onClick={close}
                    className="block rounded-lg border border-border p-3 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <p className="break-words text-sm font-medium">{r.title}</p>
                    <p className="mt-1 break-words text-xs text-muted-foreground">
                      {[r.subtitle, displayName(r.owner_name ?? "")].filter(Boolean).join(" · ")}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
export function GlobalSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
}) {
  const identity = useCrmIdentity(),
    { owner } = useOwnerScope();
  const scope = identity.isAdmin ? owner : (identity.member?.display_name ?? "");
  const [input, setInput] = useState(""),
    [debounced, setDebounced] = useState(""),
    [limit, setLimit] = useState(10);
  const [requestId, setRequestId] = useState("");
  const term = searchTerm(input);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  useEffect(() => {
    if (open) setRequestId(crypto.randomUUID());
    if (!open) {
      setInput("");
      setDebounced("");
      setLimit(10);
    }
  }, [open]);
  const results = useQuery({
    ...globalSearchQuery(debounced, scope, identity.member?.id ?? "", limit),
    enabled:
      open &&
      Boolean(identity.member) &&
      Boolean(scope) &&
      debounced.length >= 2 &&
      term === debounced,
  });
  const searching = term.length >= 2 && (term !== debounced || results.isFetching);
  const rows = results.data ?? [];
  const more = rows.some((r) => r.total_count > rows.filter((x) => x.kind === r.kind).length);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onKeyDown={(e) => {
          const links = Array.from(
            e.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-crm-search-result]"),
          );
          if (!links.length) return;
          const at = links.indexOf(document.activeElement as HTMLAnchorElement);
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            links[
              at < 0
                ? e.key === "ArrowDown"
                  ? 0
                  : links.length - 1
                : (at + (e.key === "ArrowDown" ? 1 : links.length - 1)) % links.length
            ]?.focus();
          } else if (e.key === "Enter" && document.activeElement?.tagName === "INPUT") {
            e.preventDefault();
            links[0]?.click();
          }
        }}
        className="flex max-h-[85dvh] w-[calc(100%_-_1rem)] max-w-xl flex-col gap-3 overflow-hidden p-4 sm:p-6"
      >
        <DialogHeader className="pr-6 text-left">
          <DialogTitle>Search records</DialogTitle>
          <DialogDescription>
            Find a company or contact by name, phone or email.
            {identity.isAdmin
              ? ` Searching ${scope === "all" ? "all members" : scope}.`
              : " Searching your records."}
          </DialogDescription>
        </DialogHeader>
        <Input
          aria-label="Search records"
          placeholder="Company, contact, phone or email"
          value={input}
          autoFocus
          onChange={(e) => {
            setInput(e.target.value);
            setLimit(10);
          }}
        />
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1"
          aria-live="polite"
          aria-busy={searching}
        >
          {identity.isLoading ? (
            <p role="status" className="py-5 text-sm">
              Checking your workspace…
            </p>
          ) : !identity.member ? (
            <p role="alert" className="py-5 text-sm text-destructive">
              Your workspace could not be verified. Refresh and try again.
            </p>
          ) : term.length < 2 ? (
            <p className="py-5 text-sm text-muted-foreground">
              Type at least 2 characters to search.
            </p>
          ) : term !== debounced || results.isPending ? (
            <p role="status" className="py-5 text-sm">
              Searching…
            </p>
          ) : results.error ? (
            <div role="alert" className="py-5 text-sm text-destructive">
              Search could not load.{" "}
              <Button variant="outline" size="sm" onClick={() => void results.refetch()}>
                Retry
              </Button>
            </div>
          ) : !rows.length ? (
            <p className="py-5 text-sm text-muted-foreground">
              No matching records in this member view.
            </p>
          ) : (
            <>
              <SearchResults rows={rows} close={() => onOpenChange(false)} requestId={requestId} />
              {more && (
                <div className="py-3">
                  {limit < 50 ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={searching}
                      onClick={() => setLimit((n) => n + 10)}
                    >
                      Show more results
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      More matches are available. Add more of the name, phone or email to narrow the
                      search.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
