import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileJson,
  Fingerprint,
  Link2,
  QrCode,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";

import { CopyButton } from "@/components/openroot/copy-button";
import { FileDropzone } from "@/components/openroot/file-inputs";
import { Button } from "@/components/ui/button";
import { chainMatchesReference, shortHash, type ChainReference, type ChainVerification, type VerifiedRow } from "@/lib/chain";
import { cn } from "@/lib/utils";

interface ChainViewProps {
  verification: ChainVerification | null;
  fileName: string;
  reference: ChainReference | null;
  onFile: (file: File) => void;
  onDemo: () => void;
  onShare: () => void;
  onPaste: (text: string) => void;
  onClearReference: () => void;
}

function ReferencePanel({
  reference,
  verification,
  onPaste,
  onClear,
}: {
  reference: ChainReference;
  verification: ChainVerification | null;
  onPaste: (text: string) => void;
  onClear: () => void;
}) {
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const hasChain = Boolean(verification && verification.rows.length > 0);
  const matches = verification ? chainMatchesReference(verification, reference) : false;
  const sameHeadAndLength = Boolean(
    verification &&
      verification.rows.length === reference.rows &&
      verification.finalHead.toLowerCase() === reference.head,
  );

  return (
    <section className="mb-4 rounded-xl border border-primary/35 bg-primary/5 p-4 sm:p-5" aria-labelledby="reference-heading">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">Scanned reference</p>
          <h2 id="reference-heading" className="mt-2 text-sm font-semibold">
            {reference.rows} {reference.rows === 1 ? "row" : "rows"} expected
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <span
            className={cn(
              "rounded-full border px-2.5 py-1 text-[10px] font-semibold",
              !hasChain
                ? "border-warning/30 bg-warning/10 text-warning"
                : matches
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-destructive/30 bg-destructive/10 text-destructive",
            )}
          >
            {!hasChain ? "AWAITING CHAIN" : matches ? "REFERENCE MATCH" : "MISMATCH"}
          </span>
          <Button variant="ghost" size="icon" onClick={onClear} aria-label="Clear scanned reference">
            <X />
          </Button>
        </div>
      </div>
      <div className="mt-3 flex items-start gap-1 rounded-md border bg-background/70 p-2 pl-3">
        <code className="min-w-0 flex-1 break-all text-[11px] leading-5 text-foreground">{reference.head}</code>
        <CopyButton value={reference.head} label="Expected head" />
      </div>
      {hasChain && !matches ? (
        <p className="mt-3 text-xs leading-5 text-destructive">
          {sameHeadAndLength
            ? "The loaded chain reaches the expected head, but its internal integrity is broken."
            : `The loaded chain has ${verification?.rows.length ?? 0} rows and a different final head.`}{" "}
          Do not treat it as the scanned state.
        </p>
      ) : null}
      <div className="mt-3">
        <Button variant="ghost" size="sm" className="px-0 text-primary" onClick={() => setPasteOpen((value) => !value)}>
          {pasteOpen ? <ChevronUp /> : <ChevronDown />} Paste matching JSONL
        </Button>
        {pasteOpen ? (
          <form
            className="mt-2 space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!pasteText.trim()) return;
              onPaste(pasteText);
              setPasteText("");
              setPasteOpen(false);
            }}
          >
            <textarea
              value={pasteText}
              onChange={(event) => setPasteText(event.target.value)}
              placeholder="Paste one JSON record per line…"
              spellCheck={false}
              rows={6}
              className="w-full resize-y rounded-md border border-input bg-background p-3 text-xs leading-5 text-foreground outline-none placeholder:text-muted-foreground focus:ring-1 focus:ring-ring"
              aria-label="Paste sessions JSONL"
            />
            <Button type="submit" size="sm" disabled={!pasteText.trim()}>
              <ShieldCheck /> Verify pasted chain
            </Button>
          </form>
        ) : null}
      </div>
    </section>
  );
}

function RowCard({ row, index, firstBreak }: { row: VerifiedRow; index: number; firstBreak: boolean }) {
  const record = row.record;
  return (
    <article
      id={firstBreak ? "first-break" : undefined}
      className={cn(
        "relative rounded-xl border bg-card p-4 sm:p-5",
        row.valid ? "border-border" : "border-destructive/50 bg-destructive/[0.035]",
        firstBreak && "ring-1 ring-destructive/30",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-muted-foreground">#{String(index + 1).padStart(4, "0")}</span>
          <span className="text-xs text-muted-foreground">{record?.ts || `JSONL line ${row.sourceLine}`}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {firstBreak ? (
            <span className="rounded-full border border-destructive/40 px-2 py-1 text-[9px] font-bold tracking-wider text-destructive">
              FIRST BREAK
            </span>
          ) : null}
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wider",
              row.valid
                ? "border-success/30 bg-success/10 text-success"
                : "border-destructive/30 bg-destructive/10 text-destructive",
            )}
          >
            {row.valid ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
            {row.valid ? "VERIFIED" : "BROKEN"}
          </span>
        </div>
      </div>

      {record ? (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <div>
              <p className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground">Window</p>
              <p className="mt-1.5 break-words text-xs font-medium text-foreground">{record.window}</p>
            </div>
            <div>
              <p className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground">Note</p>
              <p className="mt-1.5 break-words text-xs leading-5 text-foreground">{record.note || "—"}</p>
            </div>
          </div>

          <div className="mt-4 rounded-md border bg-background/60 px-3 py-1.5">
            <p className="text-[9px] uppercase tracking-[0.16em] text-muted-foreground">Payload SHA</p>
            <CopyButton
              value={record.payload_sha}
              label="Payload SHA"
              className="h-auto w-full justify-between px-0 py-0.5 text-secondary-foreground hover:bg-transparent"
            >
              <code className="min-w-0 truncate text-left text-[11px]" title={record.payload_sha}>
                {shortHash(record.payload_sha, 16, 12)}
              </code>
            </CopyButton>
          </div>

          <div className="mt-4 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="mb-1.5 text-[9px] uppercase tracking-[0.16em] text-muted-foreground">Previous head</p>
              <code className="block truncate text-[11px] text-muted-foreground" title={record.prev_head}>
                {shortHash(record.prev_head)}
              </code>
            </div>
            <ArrowRight className="hidden h-4 w-4 text-primary sm:block" />
            <div className="min-w-0 sm:text-right">
              <p className="mb-1.5 text-[9px] uppercase tracking-[0.16em] text-muted-foreground">Head</p>
              <code className="block truncate text-[11px] text-primary" title={record.head}>
                {shortHash(record.head)}
              </code>
            </div>
          </div>
          <p className="mt-3 truncate text-[10px] text-muted-foreground" title={record.payload_ref}>
            {record.payload_ref}
          </p>
        </>
      ) : null}

      {!row.valid ? (
        <div className="mt-4 rounded-md border border-destructive/25 bg-background/60 p-3">
          {row.errors.map((error) => (
            <p key={error} className="flex items-start gap-2 text-[11px] leading-5 text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
            </p>
          ))}
          {row.computedDigest ? (
            <div className="mt-3 space-y-1 break-all text-[10px] leading-5 text-muted-foreground">
              <p>Recomputed digest: <span className="text-foreground">{row.computedDigest}</span></p>
              <p>Recomputed head: <span className="text-foreground">{row.computedHead}</span></p>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function ChainView({
  verification,
  fileName,
  reference,
  onFile,
  onDemo,
  onShare,
  onPaste,
  onClearReference,
}: ChainViewProps) {
  if (!verification) {
    return (
      <div>
        {reference ? (
          <ReferencePanel reference={reference} verification={null} onPaste={onPaste} onClear={onClearReference} />
        ) : null}
        <FileDropzone
          title="Drop sessions.jsonl to begin"
          description="Each line is checked in your browser: canonical JSON → BLAKE2b-256 record digest → chained head. No upload, no trust assumption."
          accept=".jsonl,.json,application/x-ndjson,application/json"
          onFile={onFile}
        />
        <div className="mt-4 flex flex-col items-center justify-between gap-3 rounded-lg border bg-card/40 p-4 sm:flex-row">
          <div>
            <p className="text-xs font-medium">No file handy?</p>
            <p className="mt-1 text-[11px] text-muted-foreground">Generate and verify a deterministic three-row chain.</p>
          </div>
          <Button variant="outline" size="sm" onClick={onDemo}>
            <FileJson /> Load demo chain
          </Button>
        </div>
        <div className="mt-6 flex items-start gap-3 text-[11px] leading-5 text-muted-foreground">
          <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p>First row: <code className="text-foreground">prev_head = GENESIS</code>. Every later row must point to the preceding head.</p>
        </div>
      </div>
    );
  }

  const brokenCount = verification.rows.filter((row) => !row.valid).length;
  const verifiedCount = verification.rows.length - brokenCount;

  return (
    <div>
      {reference ? (
        <ReferencePanel reference={reference} verification={verification} onPaste={onPaste} onClear={onClearReference} />
      ) : null}

      <section className="mb-5 overflow-hidden rounded-xl border bg-card" aria-labelledby="chain-status-heading">
        <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{fileName || "Pasted chain"}</p>
            <div className="mt-2 flex items-center gap-2">
              {verification.intact ? (
                <CheckCircle2 className="h-5 w-5 text-success" />
              ) : (
                <XCircle className="h-5 w-5 text-destructive" />
              )}
              <h2 id="chain-status-heading" className={cn("text-lg font-bold tracking-tight", verification.intact ? "text-success" : "text-destructive")}>
                CHAIN {verification.intact ? "INTACT" : "BROKEN"}
              </h2>
            </div>
          </div>
          <Button onClick={onShare} disabled={!verification.finalHead} variant="outline">
            <QrCode /> Generate QR
          </Button>
        </div>
        <div className="grid grid-cols-3 border-y bg-background/35">
          <div className="border-r p-3 sm:p-4">
            <p className="text-[9px] uppercase tracking-widest text-muted-foreground">Total rows</p>
            <p className="mt-1 text-lg font-semibold sm:text-xl">{verification.rows.length}</p>
          </div>
          <div className="border-r p-3 sm:p-4">
            <p className="text-[9px] uppercase tracking-widest text-muted-foreground">Verified</p>
            <p className="mt-1 text-lg font-semibold text-success sm:text-xl">{verifiedCount}</p>
          </div>
          <div className="p-3 sm:p-4">
            <p className="text-[9px] uppercase tracking-widest text-muted-foreground">Broken</p>
            <p className={cn("mt-1 text-lg font-semibold sm:text-xl", brokenCount ? "text-destructive" : "text-foreground")}>{brokenCount}</p>
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="mb-2 flex items-center gap-2 text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            <Fingerprint className="h-3.5 w-3.5" /> Final head
          </div>
          <div className="flex items-start gap-1 rounded-md border border-primary/25 bg-primary/5 p-2 pl-3">
            <code className="min-w-0 flex-1 break-all text-[11px] leading-5 text-primary sm:text-xs">{verification.finalHead || "Unavailable"}</code>
            {verification.finalHead ? <CopyButton value={verification.finalHead} label="Final head" /> : null}
          </div>
        </div>
      </section>

      {verification.firstBrokenIndex >= 0 ? (
        <a href="#first-break" className="mb-4 flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertTriangle className="h-4 w-4" /> First integrity break at row {verification.firstBrokenIndex + 1}
        </a>
      ) : (
        <div className="mb-4 flex items-center gap-2 text-[11px] text-success">
          <Check className="h-4 w-4" /> Every digest, head, and link recomputed successfully.
        </div>
      )}

      <div className="space-y-3">
        {verification.rows.map((row, index) => (
          <RowCard key={`${row.sourceLine}-${index}`} row={row} index={index} firstBreak={index === verification.firstBrokenIndex} />
        ))}
      </div>
    </div>
  );
}
