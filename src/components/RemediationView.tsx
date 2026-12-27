import { useMemo, useState } from "react";
import type {
  RemediationSeverity,
  RemediationStatus,
  RemediationTask,
} from "../vendorproof";

interface RemediationViewProps {
  tasks: RemediationTask[];
  onUpdateTask: (id: string, patch: Partial<RemediationTask>) => void;
  onDeleteTask: (id: string) => void;
  onSyncFromRegistry: () => void;
}

const SEVERITY_COLORS: Record<RemediationSeverity, string> = {
  critical: "text-red-400",
  high: "text-orange-300",
  medium: "text-amber-300",
  low: "text-[#AAB7C8]",
};

export function RemediationView({
  tasks,
  onUpdateTask,
  onDeleteTask,
  onSyncFromRegistry,
}: RemediationViewProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | RemediationStatus>("all");
  const [severityFilter, setSeverityFilter] = useState<"all" | RemediationSeverity>("all");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (severityFilter !== "all" && t.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.vendor_name.toLowerCase().includes(q) ||
        t.related_requirement.toLowerCase().includes(q)
      );
    });
  }, [tasks, statusFilter, severityFilter, search]);

  const counts = useMemo(
    () => ({
      open: tasks.filter((t) => t.status === "open").length,
      inProgress: tasks.filter((t) => t.status === "in_progress").length,
      blocked: tasks.filter((t) => t.status === "blocked").length,
      resolved: tasks.filter((t) => t.status === "resolved").length,
    }),
    [tasks]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 border border-[#1E293B] bg-[#080F1D] md:grid-cols-4">
        <div className="border-b border-r border-[#1E293B] p-4 md:border-b-0">
          <p className="text-xs text-[#929CAB]">Open</p>
          <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-amber-300">
            {counts.open}
          </p>
        </div>
        <div className="border-b border-[#1E293B] p-4 md:border-b-0 md:border-r">
          <p className="text-xs text-[#929CAB]">In Progress</p>
          <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-[#F4F3EF]">
            {counts.inProgress}
          </p>
        </div>
        <div className="border-r border-[#1E293B] p-4">
          <p className="text-xs text-[#929CAB]">Blocked</p>
          <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-red-400">
            {counts.blocked}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#929CAB]">Resolved</p>
          <p className="mt-1 font-[family-name:var(--font-mono)] text-2xl tabular-nums text-emerald-300">
            {counts.resolved}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search gaps, vendor, requirement..."
            aria-label="Search remediation tasks"
            className="w-full rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-sm text-[#F4F3EF] placeholder:text-[#929CAB]/70 sm:w-64 focus:border-[#C8A96B] focus:outline-none"
          />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | RemediationStatus)}
            aria-label="Filter by status"
            className="rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
          >
            <option value="all">All statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="blocked">Blocked</option>
            <option value="resolved">Resolved</option>
          </select>

          <select
            value={severityFilter}
            onChange={(e) =>
              setSeverityFilter(e.target.value as "all" | RemediationSeverity)
            }
            aria-label="Filter by severity"
            className="rounded-md border border-[#1E293B] bg-[#080F1D] px-3 py-2 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
          >
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onSyncFromRegistry}
          className="cursor-pointer whitespace-nowrap rounded-md border border-[#C8A96B]/70 bg-[#080F1D] px-4 py-2 text-xs font-medium text-[#C8A96B] transition-colors hover:bg-[#C8A96B] hover:text-[#030509]"
        >
          Sync Gaps from Registry
        </button>
      </div>

      {/* Tasks */}
      <section className="overflow-hidden rounded-md border border-[#1E293B] bg-[#080F1D]">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-[#D9E0E8]">
              No remediation tasks match the current filters.
            </p>
            <p className="mt-1 text-xs text-[#929CAB]">
              Click “Sync Gaps from Registry” to detect missing, rejected, or
              expired artifacts and flagged absolute claims.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#1E293B]">
            {filtered.map((task) => {
              const isEditing = editingId === task.id;
              return (
                <div key={task.id} className="p-5">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <span className="text-sm font-medium text-[#F4F3EF]">
                          {task.title}
                        </span>
                        <span
                          className={`text-xs font-semibold uppercase ${SEVERITY_COLORS[task.severity]}`}
                        >
                          {task.severity}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#929CAB]">
                        {task.vendor_name} · {task.product_or_service} ·{" "}
                        <span className="text-[#AAB7C8]">
                          {task.related_requirement}
                        </span>
                      </p>
                      <p className="mt-2 max-w-3xl text-xs leading-relaxed text-[#D9E0E8]">
                        {task.description}
                      </p>
                      <p className="mt-2 text-xs text-[#929CAB]">
                        Recommended evidence:{" "}
                        <span className="font-[family-name:var(--font-mono)] text-[#AAB7C8]">
                          {task.recommended_evidence}
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-3 text-xs">
                      <select
                        value={task.status}
                        aria-label={`Status for ${task.title}`}
                        onChange={(e) =>
                          onUpdateTask(task.id, {
                            status: e.target.value as RemediationStatus,
                          })
                        }
                        className="rounded border border-[#1E293B] bg-[#0D1526] px-2.5 py-1.5 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In Progress</option>
                        <option value="blocked">Blocked</option>
                        <option value="resolved">Resolved</option>
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingId(isEditing ? null : task.id)
                        }
                        className="cursor-pointer whitespace-nowrap text-[#C8A96B] underline-offset-4 hover:underline"
                      >
                        {isEditing ? "Done" : "Edit"}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        className="cursor-pointer whitespace-nowrap text-[#929CAB] underline-offset-4 hover:text-red-400 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#1E293B] pt-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs text-[#929CAB]">
                          Owner
                        </label>
                        <input
                          type="text"
                          value={task.owner}
                          onChange={(e) =>
                            onUpdateTask(task.id, { owner: e.target.value })
                          }
                          className="w-full rounded border border-[#1E293B] bg-[#0D1526] px-2.5 py-1.5 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#929CAB]">
                          Target deadline
                        </label>
                        <input
                          type="date"
                          value={task.due_date}
                          onChange={(e) =>
                            onUpdateTask(task.id, { due_date: e.target.value })
                          }
                          className="w-full rounded border border-[#1E293B] bg-[#0D1526] px-2.5 py-1.5 font-[family-name:var(--font-mono)] text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-[#929CAB]">
                          Reviewer comment
                        </label>
                        <input
                          type="text"
                          value={task.comments}
                          onChange={(e) =>
                            onUpdateTask(task.id, { comments: e.target.value })
                          }
                          placeholder="Add remediation update..."
                          className="w-full rounded border border-[#1E293B] bg-[#0D1526] px-2.5 py-1.5 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#929CAB]">
                      <span>Owner: {task.owner}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-[family-name:var(--font-mono)] tabular-nums">
                        Due: {task.due_date}
                      </span>
                      {task.comments && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#D9E0E8]">
                            Note: {task.comments}
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
