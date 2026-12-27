import { useState } from "react";
import type { LocalReviewerRole, LocalWorkspaceProfile } from "../vendorproof";
import { CloudDynastyEmblem } from "./CloudDynastyEmblem";

export type WorkspaceView =
  | "dashboard"
  | "review"
  | "copilot"
  | "registry"
  | "requests"
  | "validator"
  | "remediation"
  | "frameworks"
  | "graphsim"
  | "audit";

interface SidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  reviewCount: number;
  openGapCount: number;
  workspaceProfile: LocalWorkspaceProfile;
  onUpdateWorkspaceProfile: (profile: LocalWorkspaceProfile) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  backupMessage: { kind: "ok" | "error"; text: string } | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const REVIEWER_ROLES: LocalReviewerRole[] = [
  "Compliance Manager",
  "Technical Reviewer",
  "Auditor",
  "Read-Only Viewer",
];

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  description: string;
}> = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Live readiness & risk overview",
  },
  {
    id: "review",
    label: "Claim Review",
    description: "Score & validate vendor claims",
  },
  {
    id: "copilot",
    label: "AI Copilot",
    description: "Server-side compliance analysis",
  },
  {
    id: "registry",
    label: "Vendor Registry",
    description: "Saved compliance reviews",
  },
  {
    id: "remediation",
    label: "Remediation",
    description: "Gaps, owners & deadlines",
  },
  {
    id: "requests",
    label: "Evidence Requests",
    description: "Vendor follow-up packages",
  },
  {
    id: "validator",
    label: "Artifact Validator",
    description: "Inspect manifests & reports",
  },
  {
    id: "frameworks",
    label: "Framework Crosswalk",
    description: "EU AI Act, NIST & ISO 42001",
  },
  {
    id: "graphsim",
    label: "Graph & Simulation",
    description: "Knowledge graph & what-if lab",
  },
  {
    id: "audit",
    label: "Audit Trail",
    description: "Hash-chained activity log",
  },
];

export function Sidebar({
  activeView,
  onSelectView,
  reviewCount,
  openGapCount,
  workspaceProfile,
  onUpdateWorkspaceProfile,
  onExportBackup,
  onImportBackup,
  backupMessage,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [editingProfile, setEditingProfile] = useState(false);

  const handleSelect = (view: WorkspaceView) => {
    onSelectView(view);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col justify-between overflow-y-auto border-r border-[#252F3D] bg-[#080F1D]/95 backdrop-blur-md transition-transform duration-200 md:static md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          {/* Brand block */}
          <div className="flex h-16 items-center justify-between border-b border-[#252F3D] px-5">
            <button
              type="button"
              onClick={() => handleSelect("dashboard")}
              className="flex cursor-pointer items-center gap-2.5 text-left transition-opacity hover:opacity-90"
            >
              <CloudDynastyEmblem className="h-7 w-7 shrink-0" />
              <span className="min-w-0">
                <span className="block whitespace-nowrap font-[family-name:var(--font-display)] text-sm font-semibold uppercase tracking-[0.18em] text-[#F4F3EF]">
                  Cloud Dynasty
                </span>
                <span className="block whitespace-nowrap font-[family-name:var(--font-mono)] text-[9px] uppercase tracking-[0.22em] text-[#C8A96B]">
                  VendorProof AI
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="cursor-pointer rounded p-1 text-[#929CAB] hover:text-[#F4F3EF] md:hidden"
            >
              ✕
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Workspace navigation" className="px-3 py-5">
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activeView === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      className={`cd-nav-link flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-2.5 text-left transition-colors ${
                        isActive
                          ? "cd-nav-active bg-[#101827]/90 text-[#F4F3EF]"
                          : "text-[#929CAB] hover:bg-[#101827]/45 hover:text-[#D9E0E8]"
                      }`}
                    >
                      <span className="min-w-0">
                        <span
                          className={`block truncate whitespace-nowrap text-sm font-medium tracking-[0.01em] ${
                            isActive ? "text-[#C8A96B]" : ""
                          }`}
                        >
                          {item.label}
                        </span>
                        <span className="mt-0.5 block truncate font-[family-name:var(--font-sans)] text-xs text-[#929CAB]">
                          {item.description}
                        </span>
                      </span>
                      {item.id === "registry" && (
                        <span className="ml-2 shrink-0 font-[family-name:var(--font-mono)] text-xs tabular-nums text-[#AAB7C8]">
                          {reviewCount}
                        </span>
                      )}
                      {item.id === "remediation" && openGapCount > 0 && (
                        <span className="ml-2 shrink-0 font-[family-name:var(--font-mono)] text-xs tabular-nums text-amber-300">
                          {openGapCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        {/* Local Workspace Profile & Standards Footer */}
        <div className="border-t border-[#252F3D] px-5 py-4 text-xs leading-relaxed text-[#929CAB]">
          <div className="mb-4 rounded-md border border-[#252F3D] bg-[#101827]/60 p-3">
            <button
              type="button"
              onClick={() => setEditingProfile((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between text-left"
              aria-expanded={editingProfile}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-[#F4F3EF]">
                  {workspaceProfile.reviewerName}
                </span>
                <span className="block truncate text-[11px] text-[#C8A96B]">
                  {workspaceProfile.role}
                </span>
              </span>
              <span className="ml-2 shrink-0 text-[11px] text-[#AAB7C8]">
                {editingProfile ? "Done" : "Edit"}
              </span>
            </button>

            {editingProfile && (
              <div className="mt-3 space-y-2.5 border-t border-[#252F3D] pt-3">
                <div>
                  <label
                    htmlFor="ws-org"
                    className="mb-1 block text-[11px] text-[#AAB7C8]"
                  >
                    Organization
                  </label>
                  <input
                    id="ws-org"
                    type="text"
                    value={workspaceProfile.organization}
                    onChange={(e) =>
                      onUpdateWorkspaceProfile({
                        ...workspaceProfile,
                        organization: e.target.value,
                      })
                    }
                    className="w-full rounded border border-[#252F3D] bg-[#030509] px-2 py-1 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ws-reviewer"
                    className="mb-1 block text-[11px] text-[#AAB7C8]"
                  >
                    Reviewer name
                  </label>
                  <input
                    id="ws-reviewer"
                    type="text"
                    value={workspaceProfile.reviewerName}
                    onChange={(e) =>
                      onUpdateWorkspaceProfile({
                        ...workspaceProfile,
                        reviewerName: e.target.value,
                      })
                    }
                    className="w-full rounded border border-[#252F3D] bg-[#030509] px-2 py-1 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ws-role"
                    className="mb-1 block text-[11px] text-[#AAB7C8]"
                  >
                    Perspective
                  </label>
                  <select
                    id="ws-role"
                    value={workspaceProfile.role}
                    onChange={(e) =>
                      onUpdateWorkspaceProfile({
                        ...workspaceProfile,
                        role: e.target.value as LocalReviewerRole,
                      })
                    }
                    className="w-full rounded border border-[#252F3D] bg-[#030509] px-2 py-1 text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
                  >
                    {REVIEWER_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <p className="mt-2 text-[10px] leading-snug text-[#929CAB]">
              Local workspace profile — cloud sign-in not enabled.
            </p>

            <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#252F3D] pt-2.5">
              <button
                type="button"
                onClick={onExportBackup}
                className="flex-1 cursor-pointer rounded border border-[#252F3D] bg-[#030509] px-2 py-1 text-[11px] font-medium text-[#D9E0E8] transition-colors hover:border-[#C8A96B] hover:text-[#F4F3EF]"
              >
                Backup
              </button>
              <label className="flex-1 cursor-pointer rounded border border-[#252F3D] bg-[#030509] px-2 py-1 text-center text-[11px] font-medium text-[#D9E0E8] transition-colors hover:border-[#C8A96B] hover:text-[#F4F3EF]">
                Restore
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onImportBackup(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            {backupMessage && (
              <p
                className={`mt-1.5 text-[10px] leading-snug ${
                  backupMessage.kind === "ok"
                    ? "text-emerald-300"
                    : "text-red-400"
                }`}
              >
                {backupMessage.text}
              </p>
            )}
          </div>

          <p className="font-medium text-[#D9E0E8]">Standards covered</p>
          <p className="mt-1">
            EU AI Act Art. 50 · NIST AI RMF 1.0 · ISO/IEC 42001:2023
          </p>
          <p className="mt-3 text-[11px] text-[#929CAB]">
            Decision-support outputs only. Not legal advice, certification, or a
            notified-body conformity assessment.
          </p>
        </div>
      </aside>
    </>
  );
}
