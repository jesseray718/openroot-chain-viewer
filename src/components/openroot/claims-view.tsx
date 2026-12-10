import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search, SlidersHorizontal } from "lucide-react";

import { CopyButton } from "@/components/openroot/copy-button";
import { FileButton, FileDropzone } from "@/components/openroot/file-inputs";
import { CLAIM_LABELS, matchesSearch, type ClaimRow } from "@/lib/tabular";
import { cn } from "@/lib/utils";

interface ClaimsViewProps {
  claims: ClaimRow[];
  fileName: string;
  onFile: (file: File) => void;
}

type SortKey = keyof ClaimRow;
type SortDirection = "asc" | "desc";

function LabelBadge({ label }: { label: string }) {
  const styles: Record<string, string> = {
    SEEN: "border-success/30 bg-success/10 text-success",
    INFERRED: "border-warning/30 bg-warning/10 text-warning",
    "NOT SHOWN": "border-border bg-muted text-muted-foreground",
    "OPERATOR-REPORTED": "border-primary/30 bg-primary/10 text-primary",
    CLAIMED: "border-info/30 bg-info/10 text-info",
  };
  const style = styles[label] ?? "border-border bg-muted text-muted-foreground";
  return <span className={cn("inline-flex whitespace-nowrap rounded-full border px-2 py-1 text-[9px] font-semibold", style)}>{label || "UNLABELED"}</span>;
}

export function ClaimsView({ claims, fileName, onFile }: ClaimsViewProps) {
  const [filter, setFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("claim");
  const [direction, setDirection] = useState<SortDirection>("asc");

  const visible = useMemo(() => {
    return claims
      .filter((claim) => filter === "ALL" || claim.label === filter)
      .filter((claim) => matchesSearch(Object.values(claim), query))
      .sort((left, right) => {
        const compared = left[sortKey].localeCompare(right[sortKey], undefined, { numeric: true, sensitivity: "base" });
        return direction === "asc" ? compared : -compared;
      });
  }, [claims, direction, filter, query, sortKey]);

  function sortBy(key: SortKey) {
    if (sortKey === key) setDirection((current) => (current === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setDirection("asc");
    }
  }

  function SortIcon({ column }: { column: SortKey }) {
    if (sortKey !== column) return <ArrowUpDown className="h-3 w-3" />;
    return direction === "asc" ? <ArrowDown className="h-3 w-3 text-primary" /> : <ArrowUp className="h-3 w-3 text-primary" />;
  }

  if (claims.length === 0) {
    return (
      <FileDropzone
        title="Add claims.tsv"
        description="Optional evidence register. Required columns: claim, label, identifier, component, prior_grade. The first line must be the header."
        accept=".tsv,text/tab-separated-values,text/plain"
        onFile={onFile}
      />
    );
  }

  const columns: { key: SortKey; label: string }[] = [
    { key: "claim", label: "Claim" },
    { key: "label", label: "Label" },
    { key: "identifier", label: "Identifier" },
    { key: "component", label: "Component" },
    { key: "prior_grade", label: "Prior grade" },
  ];

  return (
    <section aria-labelledby="claims-heading">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{fileName}</p>
          <h2 id="claims-heading" className="mt-1 text-lg font-semibold">Claims register <span className="text-muted-foreground">/ {claims.length}</span></h2>
        </div>
        <FileButton label="Replace claims" accept=".tsv,text/tab-separated-values,text/plain" onFile={onFile} />
      </div>

      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search all claim text…"
          className="h-11 w-full rounded-md border border-input bg-card pl-10 pr-4 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:ring-1 focus:ring-ring"
        />
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-2" aria-label="Filter claims by label">
        <div className="flex h-8 shrink-0 items-center pr-1 text-muted-foreground"><SlidersHorizontal className="h-3.5 w-3.5" /></div>
        {["ALL", ...CLAIM_LABELS].map((label) => {
          const count = label === "ALL" ? claims.length : claims.filter((claim) => claim.label === label).length;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setFilter(label)}
              aria-pressed={filter === label}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-[9px] font-semibold transition-colors",
                filter === label ? "border-primary/50 bg-primary/15 text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {label} <span className="ml-1 opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[850px] border-collapse text-left">
          <thead className="bg-background/50">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className="border-b px-4 py-3 text-[9px] font-medium uppercase tracking-widest text-muted-foreground">
                  <button type="button" className="flex items-center gap-1.5 hover:text-foreground" onClick={() => sortBy(column.key)}>
                    {column.label} <SortIcon column={column.key} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((claim, index) => (
              <tr key={`${claim.identifier}-${index}`} className="border-b last:border-0 hover:bg-accent/30">
                <td className="max-w-md px-4 py-4 text-xs leading-5 text-foreground">{claim.claim}</td>
                <td className="px-4 py-4"><LabelBadge label={claim.label} /></td>
                <td className="px-4 py-4">
                  <div className="flex items-center gap-1">
                    <code className="max-w-48 truncate text-[11px] text-secondary-foreground" title={claim.identifier}>{claim.identifier || "—"}</code>
                    {claim.identifier ? <CopyButton value={claim.identifier} label="Identifier" /> : null}
                  </div>
                </td>
                <td className="px-4 py-4 text-[11px] text-muted-foreground">{claim.component || "—"}</td>
                <td className="px-4 py-4 text-[11px] text-muted-foreground">{claim.prior_grade || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 ? <p className="p-10 text-center text-xs text-muted-foreground">No claims match this filter.</p> : null}
      </div>
      <p className="mt-2 text-right text-[9px] uppercase tracking-wider text-muted-foreground sm:hidden">Swipe table to see all columns →</p>
    </section>
  );
}
