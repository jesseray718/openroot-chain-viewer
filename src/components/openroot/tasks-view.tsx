import { ArrowUpRight, GitPullRequest, ListChecks } from "lucide-react";

import { CopyButton } from "@/components/openroot/copy-button";
import { FileButton, FileDropzone } from "@/components/openroot/file-inputs";
import type { TaskRow } from "@/lib/tabular";
import { cn } from "@/lib/utils";

interface TasksViewProps {
  tasks: TaskRow[];
  fileName: string;
  onFile: (file: File) => void;
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    READY: "border-success/30 bg-success/10 text-success",
    DONE: "border-info/30 bg-info/10 text-info",
    "READY-RETRY": "border-warning/30 bg-warning/10 text-warning",
  };
  const style = styles[status] ?? "border-border bg-muted text-muted-foreground";
  return <span className={cn("inline-flex whitespace-nowrap rounded-full border px-2 py-1 text-[9px] font-semibold", style)}>{status || "UNKNOWN"}</span>;
}

export function TasksView({ tasks, fileName, onFile }: TasksViewProps) {
  return (
    <section aria-labelledby="tasks-heading">
      <a
        href="https://github.com/jesseray718/openroot/pulls"
        target="_blank"
        rel="noreferrer"
        className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4 text-xs leading-5 text-primary transition-colors hover:bg-primary/10"
      >
        <span className="flex items-center gap-3"><GitPullRequest className="h-4 w-4 shrink-0" /> Submit tasks via PR to jesseray718/openroot</span>
        <ArrowUpRight className="h-4 w-4 shrink-0" />
      </a>

      {tasks.length === 0 ? (
        <FileDropzone
          title="Add task_queue.tsv"
          description="Optional local task queue. Required columns: id, command, threshold, status. The first line must be the header."
          accept=".tsv,text/tab-separated-values,text/plain"
          onFile={onFile}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{fileName}</p>
              <h2 id="tasks-heading" className="mt-1 flex items-center gap-2 text-lg font-semibold"><ListChecks className="h-5 w-5 text-primary" /> Task queue <span className="text-muted-foreground">/ {tasks.length}</span></h2>
            </div>
            <FileButton label="Replace tasks" accept=".tsv,text/tab-separated-values,text/plain" onFile={onFile} />
          </div>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead className="bg-background/50">
                <tr>
                  {["ID", "Command", "Threshold", "Status"].map((heading) => (
                    <th key={heading} className="border-b px-4 py-3 text-[9px] font-medium uppercase tracking-widest text-muted-foreground">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tasks.map((task, index) => (
                  <tr key={`${task.id}-${index}`} className="border-b last:border-0 hover:bg-accent/30">
                    <td className="whitespace-nowrap px-4 py-4 text-xs font-semibold text-foreground">{task.id || "—"}</td>
                    <td className="px-4 py-4">
                      <div className="flex max-w-xl items-center gap-1">
                        <code className="min-w-0 flex-1 whitespace-pre-wrap break-words rounded bg-background/70 px-2 py-1.5 text-[11px] leading-5 text-secondary-foreground">{task.command}</code>
                        {task.command ? <CopyButton value={task.command} label="Task command" /> : null}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-[11px] leading-5 text-muted-foreground">{task.threshold || "—"}</td>
                    <td className="px-4 py-4"><StatusBadge status={task.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-right text-[9px] uppercase tracking-wider text-muted-foreground sm:hidden">Swipe table to see all columns →</p>
        </>
      )}
    </section>
  );
}
