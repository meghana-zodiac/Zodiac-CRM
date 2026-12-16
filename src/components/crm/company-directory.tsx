import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ViewMode } from "./module-chrome";

export const COMPANIES_PER_PAGE = 25;

export function CompanyCard({
  name,
  selected,
  onSelect,
  onEdit,
  badge,
  industry,
  metadata,
  actions,
}: {
  name: string;
  selected: boolean;
  onSelect: () => void;
  onEdit?: () => void;
  badge?: ReactNode;
  industry: ReactNode;
  metadata: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <article
      className={`rounded-xl border bg-surface shadow-panel ${selected ? "border-primary ring-1 ring-primary" : "border-border"}`}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 p-4 text-left" onClick={onSelect} onDoubleClick={onEdit}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <button
              type="button"
              aria-pressed={selected}
              className="min-w-0 flex-1 break-words text-left text-sm font-semibold"
            >
              {name}
            </button>
            {badge}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{industry}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {metadata}
          </div>
        </div>
        {actions ? <div className="pr-2 pt-3">{actions}</div> : null}
      </div>
    </article>
  );
}

export function CompanyDirectory({
  view,
  cards,
  details,
  detailTitle,
  detailDescription,
  onClose,
}: {
  view: ViewMode;
  cards: ReactNode;
  details: ReactNode;
  detailTitle: string;
  detailDescription: string;
  onClose: () => void;
}) {
  const isMobile = useIsMobile();
  const showSplitView = Boolean(details) && !isMobile;
  return (
    <div className={showSplitView ? "grid min-w-0 gap-4 md:grid-cols-2" : "min-w-0"}>
      <div
        className={
          view === "tile" && !details ? "grid gap-3 md:grid-cols-2 xl:grid-cols-3" : "space-y-2"
        }
      >
        {cards}
      </div>
      {showSplitView ? (
        <div className="sticky top-4 max-h-[80vh] min-w-0 self-start overflow-y-auto">
          <Button className="mb-2" variant="ghost" size="sm" onClick={onClose}>
            Close details
          </Button>
          {details}
        </div>
      ) : null}
      {isMobile ? (
        <Sheet open={Boolean(details)} onOpenChange={(open) => !open && onClose()}>
          <SheetContent className="w-full overflow-y-auto">
            <SheetHeader className="mb-3 pr-7">
              <SheetTitle>{detailTitle}</SheetTitle>
              <SheetDescription>{detailDescription}</SheetDescription>
            </SheetHeader>
            {details}
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}

export function CompanyFilters<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; count?: number }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`min-h-10 rounded-full border px-4 py-2 text-sm ${value === option.value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-surface text-muted-foreground"}`}
        >
          {option.label}
          {option.count === undefined ? null : (
            <span className="ml-2 opacity-75">{option.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function CompanyPagination({
  page,
  total,
  label,
  onPageChange,
}: {
  page: number;
  total: number;
  label: string;
  onPageChange: (page: number) => void;
}) {
  const pageCount = Math.ceil(total / COMPANIES_PER_PAGE);
  if (pageCount <= 1) return null;

  return (
    <nav
      aria-label={`${label} pages`}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3"
    >
      <p className="text-sm text-muted-foreground">
        Showing {(page - 1) * COMPANIES_PER_PAGE + 1}–{Math.min(page * COMPANIES_PER_PAGE, total)}{" "}
        of {total} {label.toLowerCase()}
      </p>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={page === 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={page === pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
