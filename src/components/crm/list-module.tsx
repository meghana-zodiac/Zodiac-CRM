import { useLinkedCrmRecord } from "./use-linked-crm-record";
import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState, FilterPanel, ModuleHeader, type ViewMode } from "./module-chrome";
import { RecordDialog, type FieldDef } from "./record-dialog";
import { RowActions } from "./row-actions";
import {
  COMPANIES_PER_PAGE,
  CompanyCard,
  CompanyDirectory,
  CompanyPagination,
} from "./company-directory";
import { ownerMatches, useOwnerScope } from "./owner-filter";
import { RecordDetailsSheet } from "./record-details-sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CrmTable } from "@/lib/crm";

export type Column<T> = {
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
  inlineEditable?: boolean;
  groupedHidden?: boolean;
  moreDetails?: boolean;
  width?: number;
};

const ROWS_PER_PAGE = 100;
type CompanyContacts<T> = [T, ...T[]];

export function ListModule<T extends { id: string }>({
  title,
  createLabel,
  recordLabel,
  table,
  fields,
  rows,
  isLoading,
  columns,
  mobileColumns,
  minWidth = 900,
  searchValues,
  filterAllLabel,
  filterOptions,
  filterValue,
  tile,
  mobileActions,
  desktopActions,
  onRowClick,
  ownerOf,
  headerAction,
  allowCreate = true,
  filterPlacement = "sidebar",
  rowClassName,
  showSerialNumbers = false,
  leadingColumn,
  freezeTable = false,
  fixedColumnWidths = false,
  groupBy,
  renderGroupHeader,
  toolbarFilters,
  paginationResetKey,
  companyDirectory,
}: {
  title: string;
  createLabel: string;
  recordLabel: string;
  table: CrmTable;
  fields: FieldDef[];
  rows: T[];
  isLoading: boolean;
  columns: Column<T>[];
  mobileColumns?: Column<T>[];
  minWidth?: number;
  searchValues: (row: T) => (string | number | null | undefined)[];
  filterAllLabel?: string;
  filterOptions?: readonly string[];
  filterValue?: (row: T) => string;
  tile?: (row: T) => React.ReactNode;
  mobileActions?: (row: T) => React.ReactNode;
  desktopActions?: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  ownerOf?: (row: T) => string | null | undefined;
  headerAction?: React.ReactNode;
  allowCreate?: boolean;
  filterPlacement?: "sidebar" | "toolbar";
  rowClassName?: (row: T) => string;
  showSerialNumbers?: boolean;
  leadingColumn?: Column<T>;
  freezeTable?: boolean;
  fixedColumnWidths?: boolean;
  groupBy?: (row: T) => string;
  renderGroupHeader?: (row: T, contactCount: number) => React.ReactNode;
  toolbarFilters?: React.ReactNode;
  paginationResetKey?: string;
  companyDirectory?: {
    quickFilters?: React.ReactNode;
    card: (contacts: CompanyContacts<T>) => {
      name: string;
      industry: React.ReactNode;
      badge?: React.ReactNode;
      metadata: React.ReactNode;
    };
    details: (contacts: CompanyContacts<T>, edit: (row: T) => void) => React.ReactNode;
  };
}) {
  const [search, setSearch] = useState("");
  const [view, setView] = useState<ViewMode>("list");
  const [filter, setFilter] = useState("all");
  const { owner } = useOwnerScope();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<T | null>(null);
  const [viewing, setViewing] = useState<T | null>(null);
  useLinkedCrmRecord(
    "leads",
    (record) => {
      setViewing(record as unknown as T);
    },
    table === "leads",
  );
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search);
  const detailColumns = columns.filter((column) => column.moreDetails);
  const groupedColumns = columns.filter(
    (column) => !column.moreDetails && (!groupBy || !column.groupedHidden),
  );
  const actionWidth = detailColumns.length ? 152 : 48;
  const toggleDetails = (id: string) => setExpandedRow((current) => (current === id ? null : id));
  const detailContent = (row: T) => (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {detailColumns.map((column) => (
        <div key={column.header} className="min-w-0">
          <dt className="mb-1 text-xs font-semibold text-muted-foreground">{column.header}</dt>
          <dd className="break-words text-sm">{column.render(row)}</dd>
        </div>
      ))}
    </dl>
  );
  const showLeadingColumn = showSerialNumbers || Boolean(leadingColumn);
  const leadingWidth = leadingColumn?.width ?? 64;
  const fixedTableWidth = fixedColumnWidths
    ? groupedColumns.reduce(
        (sum, column) => sum + (column.width ?? 160),
        (showLeadingColumn ? leadingWidth : 0) + (desktopActions ? 200 : 0) + actionWidth,
      )
    : undefined;
  const compactColumns = (mobileColumns ?? columns).filter(
    (column) => !column.moreDetails && (!groupBy || !column.groupedHidden),
  );
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const topScrollRef = useRef<HTMLDivElement>(null);
  const syncingScrollRef = useRef(false);

  const syncHorizontalScroll = (
    source: React.UIEvent<HTMLDivElement>,
    target: React.RefObject<HTMLDivElement | null>,
  ) => {
    if (syncingScrollRef.current || !target.current) return;
    syncingScrollRef.current = true;
    target.current.scrollLeft = source.currentTarget.scrollLeft;
    requestAnimationFrame(() => {
      syncingScrollRef.current = false;
    });
  };

  const filtered = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== "all" && filterValue && filterValue(row) !== filter) return false;
      if (ownerOf && !ownerMatches(owner, ownerOf(row))) return false;
      if (!term) return true;
      return searchValues(row)
        .filter((value) => value !== null && value !== undefined && value !== "")
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [rows, deferredSearch, filter, filterValue, searchValues, owner, ownerOf]);
  const availableFilterOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...(filterOptions ?? []),
          ...(filterValue ? rows.map((row) => filterValue(row)).filter(Boolean) : []),
        ]),
      ),
    [filterOptions, filterValue, rows],
  );
  const groups = useMemo(() => {
    const grouped = new Map<string, CompanyContacts<T>>();
    if (groupBy) {
      for (const row of filtered) {
        const key = groupBy(row);
        const group = grouped.get(key);
        if (group) group.push(row);
        else grouped.set(key, [row]);
      }
    }
    return grouped;
  }, [filtered, groupBy]);
  const orderedFiltered = useMemo(
    () => (groupBy && !companyDirectory ? Array.from(groups.values()).flat() : filtered),
    [companyDirectory, filtered, groupBy, groups],
  );
  const groupContactCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (!groupBy || companyDirectory) return counts;
    orderedFiltered.forEach((row) => {
      const key = groupBy(row);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return counts;
  }, [orderedFiltered, groupBy, companyDirectory]);
  const count = companyDirectory ? groups.size : filtered.length;
  const pageSize = companyDirectory ? COMPANIES_PER_PAGE : ROWS_PER_PAGE;
  const pageCount = Math.max(1, Math.ceil(count / pageSize));
  const currentPage = Math.min(page, pageCount);
  const companyContacts = selectedCompany == null ? undefined : groups.get(selectedCompany);
  const visibleRows = useMemo(
    () => orderedFiltered.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE),
    [orderedFiltered, page],
  );
  const isGroupStart = (row: T, index: number) => {
    const previous = visibleRows[index - 1];
    return Boolean(
      groupBy && renderGroupHeader && (!previous || groupBy(previous) !== groupBy(row)),
    );
  };

  useEffect(() => {
    setPage(1);
    setSelectedCompany(null);
  }, [search, filter, owner, view, paginationResetKey]);

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount));
  }, [pageCount]);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (row: T) => {
    setViewing(null);
    setEditing(row);
    setDialogOpen(true);
  };
  const openDetails = (row: T) => {
    if (onRowClick) onRowClick(row);
    else setViewing(row);
  };

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col">
      <ModuleHeader
        title={title}
        count={count}
        search={search}
        onSearchChange={setSearch}
        {...(tile || companyDirectory
          ? {
              view,
              onViewChange: setView,
              availableViews: ["list", "tile"] as ViewMode[],
            }
          : {})}

        {...(filterPlacement === "sidebar"
          ? { onToggleFilters: () => setShowFilters((prev) => !prev) }
          : {})}
        action={
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
            {headerAction}
            {allowCreate ? (
              <Button size="sm" className="ml-auto sm:ml-0" onClick={openCreate}>
                <Plus className="size-4" /> {createLabel}
              </Button>
            ) : null}
          </div>
        }
      />

      {filterPlacement === "toolbar" && filterOptions && filterValue ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 sm:px-5">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Status
          </span>
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="w-full bg-surface sm:w-[210px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                {filterAllLabel ?? `All ${title.toLowerCase()}`} ({rows.length})
              </SelectItem>
              {availableFilterOptions.map((option) => (
                <SelectItem key={option} value={option}>
                  {option} ({rows.filter((row) => filterValue(row) === option).length})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {toolbarFilters && !companyDirectory ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
          {toolbarFilters}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {filterPlacement === "sidebar" && filterOptions && filterValue ? (
          <FilterPanel
            className={showFilters ? "block w-full lg:w-56" : "hidden lg:block"}
            activeFilter={filter}
            onFilterChange={setFilter}
            systemFilters={[
              {
                id: "all",
                label: filterAllLabel ?? `All ${title.toLowerCase()}`,
                count: rows.length,
              },
              ...availableFilterOptions.map((option) => ({
                id: option,
                label: option,
                count: rows.filter((row) => filterValue(row) === option).length,
              })),
            ]}
          />
        ) : null}

        <div
          className={
            filterPlacement === "sidebar" && filterOptions && showFilters
              ? "hidden flex-1 p-4 sm:p-5 lg:block"
              : "min-w-0 flex-1 p-4 sm:p-5"
          }
        >
          {toolbarFilters && companyDirectory ? (
            <details className="mb-4 rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-sm text-muted-foreground">
                More filters
              </summary>
              <div className="mt-3 flex flex-wrap items-center gap-3">{toolbarFilters}</div>
            </details>
          ) : null}
          {companyDirectory?.quickFilters}
          {isLoading ? (
            <EmptyState message={`Loading ${title.toLowerCase()}…`} />
          ) : filtered.length === 0 ? (
            <EmptyState message={`No ${title.toLowerCase()} match this view.`} />
          ) : companyDirectory ? (
            <CompanyDirectory
              view={view}
              detailTitle="Lead company details"
              detailDescription="Contacts and lead details."
              onClose={() => setSelectedCompany(null)}
              cards={Array.from(groups.entries())
                .slice((currentPage - 1) * COMPANIES_PER_PAGE, currentPage * COMPANIES_PER_PAGE)
                .map(([key, contacts]) => (
                  <CompanyCard
                    key={key}
                    {...companyDirectory.card(contacts)}
                    selected={selectedCompany === key}
                    onSelect={() => setSelectedCompany(key)}
                  />
                ))}
              details={
                companyContacts ? (
                  <div key={selectedCompany}>
                    {companyDirectory.details(companyContacts, openEdit)}
                  </div>
                ) : null
              }
            />
          ) : tile && view === "tile" ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleRows.map((row) => (
                <div
                  key={row.id}
                  className={`cursor-pointer rounded-lg border border-border bg-surface p-4 shadow-panel transition-all hover:border-brand-accent/50 hover:shadow-card-hover ${rowClassName?.(row) ?? ""}`}
                  onClick={() => openDetails(row)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">{tile(row)}</div>
                    <div onClick={(event) => event.stopPropagation()}>
                      <RowActions
                        table={table}
                        id={row.id}
                        label={recordLabel}
                        onEdit={() => openEdit(row)}
                      />
                    </div>
                  </div>
                  {mobileActions ? (
                    <div
                      className="mt-3 border-t border-border pt-2 md:hidden"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {mobileActions(row)}
                    </div>
                  ) : null}
                  {desktopActions ? (
                    <div
                      className="mt-3 hidden border-t border-border pt-3 md:block"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {desktopActions(row)}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="space-y-2.5 md:hidden">
                {visibleRows.map((row, rowIndex) => (
                  <Fragment key={row.id}>
                    {isGroupStart(row, rowIndex) ? (
                      <div className="rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-3 shadow-sm">
                        {renderGroupHeader?.(
                          row,
                          groupContactCounts.get(groupBy?.(row) ?? "") ?? 1,
                        )}
                      </div>
                    ) : null}
                    <article
                      className={`cursor-pointer overflow-hidden rounded-xl border border-border bg-surface shadow-panel transition-shadow active:shadow-none ${rowClassName?.(row) ?? ""}`}
                      onClick={() => openDetails(row)}
                    >
                      <div className="flex items-start gap-3 p-3.5">
                        <button
                          type="button"
                          onClick={() => openDetails(row)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="mb-2.5 flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-2">
                              {showLeadingColumn ? (
                                <span className="mt-0.5 shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
                                  {leadingColumn ? (
                                    <>
                                      {leadingColumn.header}: {leadingColumn.render(row)}
                                    </>
                                  ) : (
                                    <>#{(page - 1) * ROWS_PER_PAGE + rowIndex + 1}</>
                                  )}
                                </span>
                              ) : null}
                              <div className="min-w-0 text-[15px] font-semibold leading-5 text-foreground">
                                {compactColumns[0]?.render(row)}
                              </div>
                            </div>
                          </div>
                          <dl className="grid gap-2">
                            {compactColumns.slice(1, 4).map((column) => (
                              <div
                                key={column.header}
                                className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2"
                              >
                                <dt className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                  {column.header}
                                </dt>
                                <dd className="min-w-0 truncate text-sm text-foreground/80">
                                  {column.render(row)}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </button>
                        <div
                          className="flex flex-col items-end gap-1"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {detailColumns.length ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="px-1 text-xs"
                              aria-expanded={expandedRow === row.id}
                              aria-controls={`${table}-${row.id}-mobile-details`}
                              onClick={() => toggleDetails(row.id)}
                            >
                              {expandedRow === row.id ? "Less details" : "More details"}
                            </Button>
                          ) : null}
                          <RowActions
                            table={table}
                            id={row.id}
                            label={recordLabel}
                            onEdit={() => openEdit(row)}
                          />
                        </div>
                      </div>
                      {mobileActions ? (
                        <div
                          className="border-t border-border bg-muted/20 px-2 py-2"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {mobileActions(row)}
                        </div>
                      ) : null}
                      {expandedRow === row.id && detailColumns.length ? (
                        <div
                          id={`${table}-${row.id}-mobile-details`}
                          className="border-t border-border bg-muted/20 p-3.5"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {detailContent(row)}
                        </div>
                      ) : null}
                    </article>
                  </Fragment>
                ))}
              </div>
              <div className="relative hidden md:block">
                <div
                  ref={topScrollRef}
                  className={`${freezeTable ? "" : "sticky top-[3.5rem]"} z-20 mb-1 h-4 overflow-x-auto overscroll-x-contain rounded border border-border bg-surface/95 shadow-sm backdrop-blur`}
                  onScroll={(event) => syncHorizontalScroll(event, tableScrollRef)}
                  aria-label="Horizontal table scroll"
                >
                  <div style={{ width: fixedTableWidth ?? minWidth, height: 1 }} />
                </div>
                <div
                  ref={tableScrollRef}
                  className={`crm-table-scroll ${freezeTable ? "max-h-[65vh] overflow-auto" : "overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"} overscroll-x-contain rounded-lg border border-border bg-surface shadow-panel`}
                  onScroll={(event) => syncHorizontalScroll(event, topScrollRef)}
                >
                  <table
                    className={fixedColumnWidths ? "table-fixed text-sm" : "w-full text-sm"}
                    style={{ minWidth: fixedTableWidth ?? minWidth, width: fixedTableWidth }}
                  >
                    {fixedColumnWidths ? (
                      <colgroup>
                        {showLeadingColumn ? <col style={{ width: leadingWidth }} /> : null}
                        {groupedColumns.map((column) => (
                          <col key={column.header} style={{ width: column.width ?? 160 }} />
                        ))}
                        {desktopActions ? <col style={{ width: 200 }} /> : null}
                        <col style={{ width: actionWidth }} />
                      </colgroup>
                    ) : null}
                    <thead className={freezeTable ? "sticky top-0 z-20 bg-surface" : undefined}>
                      <tr className="border-b border-border bg-muted/50 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {showLeadingColumn ? (
                          <th
                            scope="col"
                            className={`w-20 px-3 py-2.5 ${freezeTable ? "sticky left-0 z-30 bg-surface shadow-[1px_0_0_var(--border)]" : ""}`}
                          >
                            {leadingColumn?.header ?? "Sr. No."}
                          </th>
                        ) : null}
                        {groupedColumns.map((column) => (
                          <th key={column.header} className="px-3 py-2.5">
                            {column.header}
                          </th>
                        ))}
                        {desktopActions ? <th className="px-3 py-2.5">Contact</th> : null}
                        <th className="w-12 px-3 py-2.5" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {visibleRows.map((row, rowIndex) => (
                        <Fragment key={row.id}>
                          {isGroupStart(row, rowIndex) ? (
                            <tr className="border-y border-primary/20 bg-primary/5">
                              <td
                                colSpan={
                                  groupedColumns.length +
                                  (showLeadingColumn ? 1 : 0) +
                                  (desktopActions ? 1 : 0) +
                                  1
                                }
                                className="px-4 py-3"
                              >
                                {renderGroupHeader?.(
                                  row,
                                  groupContactCounts.get(groupBy?.(row) ?? "") ?? 1,
                                )}
                              </td>
                            </tr>
                          ) : null}
                          <tr
                            className={`cursor-pointer transition-colors hover:bg-muted/40 ${rowClassName?.(row) ?? ""}`}
                            onClick={() => openDetails(row)}
                          >
                            {showLeadingColumn ? (
                              <td
                                className={`px-3 py-2.5 font-medium tabular-nums text-muted-foreground ${freezeTable ? "sticky left-0 z-10 bg-surface shadow-[1px_0_0_var(--border)]" : ""}`}
                              >
                                {leadingColumn
                                  ? leadingColumn.render(row)
                                  : (page - 1) * ROWS_PER_PAGE + rowIndex + 1}
                              </td>
                            ) : null}
                            {groupedColumns.map((column) => (
                              <td
                                key={column.header}
                                className={column.className ?? "px-3 py-2.5 text-muted-foreground"}
                                onClick={(event) => {
                                  if (column.inlineEditable) event.stopPropagation();
                                  else openDetails(row);
                                }}
                              >
                                {column.render(row)}
                              </td>
                            ))}
                            {desktopActions ? (
                              <td
                                className="whitespace-nowrap px-3 py-2.5"
                                onClick={(event) => event.stopPropagation()}
                              >
                                {desktopActions(row)}
                              </td>
                            ) : null}
                            <td
                              className="px-3 py-2.5"
                              onClick={(event) => event.stopPropagation()}
                            >
                              <div className="flex items-center gap-1">
                                {detailColumns.length ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="px-1 text-xs"
                                    aria-expanded={expandedRow === row.id}
                                    aria-controls={`${table}-${row.id}-desktop-details`}
                                    onClick={() => toggleDetails(row.id)}
                                  >
                                    {expandedRow === row.id ? "Less details" : "More details"}
                                  </Button>
                                ) : null}
                                <RowActions
                                  table={table}
                                  id={row.id}
                                  label={recordLabel}
                                  onEdit={() => openEdit(row)}
                                />
                              </div>
                            </td>
                          </tr>
                          {expandedRow === row.id && detailColumns.length ? (
                            <tr id={`${table}-${row.id}-desktop-details`}>
                              <td
                                colSpan={
                                  groupedColumns.length +
                                  (showLeadingColumn ? 1 : 0) +
                                  (desktopActions ? 1 : 0) +
                                  1
                                }
                                className="bg-muted/20 px-4 py-4"
                                onClick={(event) => event.stopPropagation()}
                              >
                                {detailContent(row)}
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {!companyDirectory && !isLoading && filtered.length > ROWS_PER_PAGE ? (
            <div className="mt-3 flex flex-col items-stretch gap-3 rounded-lg border border-border bg-surface px-3 py-2 shadow-panel sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                Showing {(page - 1) * ROWS_PER_PAGE + 1}–
                {Math.min(page * ROWS_PER_PAGE, filtered.length)} of {filtered.length}
              </p>
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  <ChevronLeft className="size-4" /> Previous
                </Button>
                <span className="min-w-20 text-center text-xs font-medium tabular-nums">
                  {page} / {pageCount}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === pageCount}
                  onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                >
                  Next <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {companyDirectory && !isLoading ? (
        <CompanyPagination
          page={currentPage}
          total={count}
          label="Lead companies"
          onPageChange={(nextPage) => {
            setPage(nextPage);
            setSelectedCompany(null);
          }}
        />
      ) : null}

      <RecordDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        table={table}
        title={editing ? `Edit ${recordLabel}` : createLabel}
        fields={fields}
        record={editing as Record<string, unknown> | null}
      />
      <RecordDetailsSheet
        record={viewing}
        fields={fields}
        label={recordLabel}
        title={(row) => String(searchValues(row).find(Boolean) ?? recordLabel)}
        onClose={() => setViewing(null)}
        onEdit={openEdit}
      />
    </div>
  );
}
