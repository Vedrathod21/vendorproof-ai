import { useEffect, useRef, useState } from "react";
import {
  ClaimStatus,
  SAMPLE_DOSSIERS,
  appendAuditEvent,
  buildClaimFromSample,
  createId,
  createWorkspaceBackup,
  deriveGapsForReview,
  exportMasterPortfolioDocx,
  exportMasterPortfolioPdf,
  loadAuditEvents,
  loadQuestionnaireResponses,
  loadRegistry,
  loadRemediationTasks,
  loadWorkspaceProfile,
  parseAndVerifyWorkspaceBackup,
  resetRegistryToSamples,
  saveAuditEvents,
  saveQuestionnaireResponses,
  saveRegistry,
  saveRemediationTasks,
  saveWorkspaceProfile,
  scoreClaim,
  verifyAuditChain,
  type AuditEvent,
  type AuditEventType,
  type LocalWorkspaceProfile,
  type RemediationTask,
  type SampleDossier,
  type SavedReview,
  type VendorClaim,
} from "./vendorproof";
import { Sidebar, type WorkspaceView } from "./components/Sidebar";
import { DashboardView } from "./components/DashboardView";
import { ClaimReviewView } from "./components/ClaimReviewView";
import { CopilotView } from "./components/CopilotView";
import { RegistryView } from "./components/RegistryView";
import { RemediationView } from "./components/RemediationView";
import { EvidenceRequestsView } from "./components/EvidenceRequestsView";
import { ArtifactValidatorView } from "./components/ArtifactValidatorView";
import { FrameworksView } from "./components/FrameworksView";
import { AuditTrailView } from "./components/AuditTrailView";
import { GlobalSearchModal } from "./components/GlobalSearchModal";
import { GraphSimView } from "./components/GraphSimView";
import { CloudDynastyEmblem } from "./components/CloudDynastyEmblem";

const VIEW_TITLES: Record<WorkspaceView, string> = {
  dashboard: "Enterprise Dashboard",
  review: "Claim Review",
  copilot: "AI Compliance Copilot",
  registry: "Vendor Registry",
  remediation: "Remediation Tracker",
  requests: "Evidence Requests",
  validator: "Artifact Validator",
  frameworks: "Framework Crosswalk",
  graphsim: "Knowledge Graph & Simulation",
  audit: "Audit Trail",
};

function createBlankClaim(): VendorClaim {
  return {
    id: createId(),
    vendor_name: "",
    product_or_service: "",
    claim_category: "genai_marking",
    claim_statement: "",
    claimed_mechanisms: [],
    frameworks_targeted: ["EU AI Act Art. 50"],
    submitted_at: new Date().toISOString(),
    status: ClaimStatus.DRAFT,
    evidence: [],
  };
}

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>("dashboard");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [registry, setRegistry] = useState<SavedReview[]>(() => loadRegistry());
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    const onScroll = () => {
      const max =
        document.documentElement.scrollHeight - window.innerHeight;
      if (max <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / max) * 100)));
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  const [remediationTasks, setRemediationTasks] = useState<RemediationTask[]>(
    () => loadRemediationTasks(registry)
  );
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(() =>
    loadAuditEvents()
  );
  const [workspaceProfile, setWorkspaceProfile] =
    useState<LocalWorkspaceProfile>(() => loadWorkspaceProfile());
  const [activeClaim, setActiveClaim] = useState<VendorClaim>(() =>
    buildClaimFromSample(SAMPLE_DOSSIERS[0])
  );

  const auditRef = useRef<AuditEvent[]>(auditEvents);
  const auditQueueRef = useRef<Promise<void>>(Promise.resolve());
  const profileRef = useRef<LocalWorkspaceProfile>(workspaceProfile);

  const handleUpdateWorkspaceProfile = (next: LocalWorkspaceProfile) => {
    profileRef.current = next;
    setWorkspaceProfile(next);
    saveWorkspaceProfile(next);
  };

  const logAudit = (
    event_type: AuditEventType,
    target_id: string,
    target_label: string,
    summary: string
  ) => {
    const p = profileRef.current;
    const actorName = p.reviewerName.trim() || "Local Reviewer";
    const actorOrg = p.organization.trim();
    const actor = actorOrg
      ? `${actorName} (${p.role} · ${actorOrg})`
      : `${actorName} (${p.role})`;

    auditQueueRef.current = auditQueueRef.current.then(async () => {
      const next = await appendAuditEvent(auditRef.current, {
        actor,
        event_type,
        target_id,
        target_label,
        summary,
      });
      auditRef.current = next;
      setAuditEvents(next);
    });
  };

  const handleSaveReview = (claim: VendorClaim) => {
    const score = scoreClaim(claim);
    const entry: SavedReview = {
      id: claim.id,
      claim,
      score,
      updated_at: score.scored_at,
    };

    const nextRegistry = (() => {
      const idx = registry.findIndex((item) => item.id === claim.id);
      return idx >= 0
        ? registry.map((item, i) => (i === idx ? entry : item))
        : [entry, ...registry];
    })();

    setRegistry(nextRegistry);
    saveRegistry(nextRegistry);
    setActiveClaim(claim);

    // Sync any newly introduced gaps without overwriting existing edits
    const newGaps = deriveGapsForReview(entry);
    setRemediationTasks((prev) => {
      const existingKeys = new Set(prev.map((t) => t.gap_key));
      const toAdd = newGaps.filter((g) => !existingKeys.has(g.gap_key));
      if (toAdd.length === 0) return prev;
      const merged = [...toAdd, ...prev];
      saveRemediationTasks(merged);
      return merged;
    });

    logAudit(
      "review_saved",
      claim.id,
      claim.vendor_name,
      `Saved review (${score.overall_score.toFixed(1)} / ${score.decision_band}, ${Math.round(score.evidence_coverage * 100)}% coverage)`
    );
  };

  const handleDeleteReview = (id: string) => {
    const target = registry.find((r) => r.id === id);
    const next = registry.filter((item) => item.id !== id);
    setRegistry(next);
    saveRegistry(next);
    if (target) {
      logAudit(
        "review_deleted",
        id,
        target.claim.vendor_name,
        `Deleted vendor review for ${target.claim.product_or_service}`
      );
    }
  };

  const handleResetSamples = () => {
    const seeded = resetRegistryToSamples();
    setRegistry(seeded);
    logAudit(
      "registry_reset",
      "registry",
      "Vendor Registry",
      "Restored default sample vendor dossiers."
    );
  };

  const handleUpdateTask = (id: string, patch: Partial<RemediationTask>) => {
    const target = remediationTasks.find((t) => t.id === id);
    const next = remediationTasks.map((t) =>
      t.id === id
        ? { ...t, ...patch, updated_at: new Date().toISOString() }
        : t
    );
    setRemediationTasks(next);
    saveRemediationTasks(next);
    if (target && patch.status && patch.status !== target.status) {
      logAudit(
        "remediation_updated",
        id,
        target.vendor_name,
        `Changed "${target.title}" status to ${patch.status}`
      );
    }
  };

  const handleDeleteTask = (id: string) => {
    const next = remediationTasks.filter((t) => t.id !== id);
    setRemediationTasks(next);
    saveRemediationTasks(next);
  };

  const handleSyncGaps = () => {
    const existingKeys = new Set(remediationTasks.map((t) => t.gap_key));
    const additions = registry
      .flatMap((r) => deriveGapsForReview(r))
      .filter((g) => !existingKeys.has(g.gap_key));
    if (additions.length > 0) {
      const next = [...additions, ...remediationTasks];
      setRemediationTasks(next);
      saveRemediationTasks(next);
    }
    logAudit(
      "remediation_synced",
      "remediation",
      "Remediation Tracker",
      `Synced gaps from registry (${additions.length} new tasks created).`
    );
  };

  const handleOpenClaim = (claim: VendorClaim) => {
    setActiveClaim(claim);
    setActiveView("review");
  };

  const handleLoadSample = (sample: SampleDossier) => {
    setActiveClaim(buildClaimFromSample(sample));
  };

  const handleNewBlankClaim = () => {
    setActiveClaim(createBlankClaim());
    setActiveView("review");
  };

  const handleOpenRequestView = (claim: VendorClaim) => {
    setActiveClaim(claim);
    setActiveView("requests");
  };

  const handleExportMasterPdf = async () => {
    const verification = await verifyAuditChain(auditRef.current);
    const filename = exportMasterPortfolioPdf({
      profile: profileRef.current,
      reviews: registry,
      remediationTasks,
      auditEvents: auditRef.current,
      auditValid: verification.valid,
    });
    logAudit(
      "report_exported",
      "master_portfolio",
      "Master Portfolio Report",
      `Exported consolidated PDF report (${filename})`
    );
  };

  const handleExportMasterDocx = async () => {
    const verification = await verifyAuditChain(auditRef.current);
    const filename = await exportMasterPortfolioDocx({
      profile: profileRef.current,
      reviews: registry,
      remediationTasks,
      auditEvents: auditRef.current,
      auditValid: verification.valid,
    });
    logAudit(
      "report_exported",
      "master_portfolio",
      "Master Portfolio Report",
      `Exported consolidated DOCX report (${filename})`
    );
  };

  const handleExportBackup = async () => {
    try {
      const backup = await createWorkspaceBackup({
        profile: profileRef.current,
        reviews: registry,
        remediation_tasks: remediationTasks,
        audit_events: auditRef.current,
        questionnaire_responses: loadQuestionnaireResponses(),
      });
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vendorproof_workspace_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupMessage({
        kind: "ok",
        text: `Exported backup (${backup.sha256.slice(0, 10)}…).`,
      });
    } catch {
      setBackupMessage({
        kind: "error",
        text: "Failed to generate workspace backup.",
      });
    }
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const result = await parseAndVerifyWorkspaceBackup(text);
      if (!result.ok || !result.payload) {
        setBackupMessage({
          kind: "error",
          text: result.error || "Invalid backup file.",
        });
        return;
      }
      const p = result.payload;
      setRegistry(p.reviews);
      saveRegistry(p.reviews);
      setRemediationTasks(p.remediation_tasks);
      saveRemediationTasks(p.remediation_tasks);
      auditRef.current = p.audit_events;
      setAuditEvents(p.audit_events);
      saveAuditEvents(p.audit_events);
      saveQuestionnaireResponses(p.questionnaire_responses);
      handleUpdateWorkspaceProfile(p.profile);
      setBackupMessage({
        kind: "ok",
        text: `Restored ${p.reviews.length} review(s) with verified SHA-256 checksum.`,
      });
    } catch {
      setBackupMessage({
        kind: "error",
        text: "Unable to read backup file.",
      });
    }
  };

  const openGapCount = remediationTasks.filter(
    (t) => t.status !== "resolved"
  ).length;

  return (
    <div className="flex min-h-screen bg-[#030509] text-[#F4F3EF]">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        reviewCount={registry.length}
        openGapCount={openGapCount}
        workspaceProfile={workspaceProfile}
        onUpdateWorkspaceProfile={handleUpdateWorkspaceProfile}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        backupMessage={backupMessage}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean single-line midnight glass header with subtle scroll indicator */}
        <header className="cd-glass sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#252F3D] px-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-transparent"
          >
            <div
              className="h-full bg-gradient-to-r from-[#315D91] via-[#AAB7C8] to-[#C8A96B]"
              style={{ width: `${scrollProgress}%` }}
            />
          </div>

          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="cursor-pointer rounded border border-[#252F3D] px-2 py-1 text-xs text-[#D9E0E8] md:hidden"
            >
              Menu
            </button>
            <div className="flex min-w-0 items-center gap-2.5 text-sm">
              <span className="hidden whitespace-nowrap font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.22em] text-[#929CAB] lg:inline">
                Beyond Boundaries · Beyond Time
              </span>
              <span
                aria-hidden="true"
                className="hidden text-[#252F3D] lg:inline"
              >
                /
              </span>
              <h1 className="truncate whitespace-nowrap font-[family-name:var(--font-display)] text-2xl font-medium tracking-[0.01em] text-[#F4F3EF]">
                {VIEW_TITLES[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search workspace"
              className="hidden cursor-pointer items-center gap-2 whitespace-nowrap rounded-md border border-[#252F3D] bg-[#080F1D]/80 px-3 py-2 text-xs text-[#AAB7C8] transition-colors hover:border-[#C8A96B]/70 hover:text-[#F4F3EF] sm:flex"
            >
              <span>Search</span>
              <span className="rounded border border-[#252F3D] px-1 font-[family-name:var(--font-mono)] text-[10px] text-[#929CAB]">
                ⌘K
              </span>
            </button>
            <button
              type="button"
              onClick={handleNewBlankClaim}
              className="cd-btn-metallic shrink-0 cursor-pointer whitespace-nowrap rounded-md px-4 py-2 font-[family-name:var(--font-nav)] text-xs font-medium tracking-[0.04em]"
            >
              New Claim Review
            </button>
          </div>
        </header>

        <main className="flex-1 px-6 py-8">
          <div key={activeView} className="cd-enter">
          {activeView === "dashboard" && (
            <DashboardView
              reviews={registry}
              remediationTasks={remediationTasks}
              auditEvents={auditEvents}
              onOpenClaim={handleOpenClaim}
              onNavigate={setActiveView}
              onExportMasterPdf={handleExportMasterPdf}
              onExportMasterDocx={handleExportMasterDocx}
            />
          )}

          {activeView === "review" && (
            <ClaimReviewView
              activeClaim={activeClaim}
              registry={registry}
              onSaveReview={handleSaveReview}
              onOpenRequestView={handleOpenRequestView}
              onLoadSample={handleLoadSample}
              onResetBlank={handleNewBlankClaim}
              onLogAudit={logAudit}
            />
          )}

          {activeView === "copilot" && (
            <CopilotView
              activeClaim={activeClaim}
              registry={registry}
              onLogAudit={logAudit}
            />
          )}

          {activeView === "registry" && (
            <RegistryView
              reviews={registry}
              onOpenReview={handleOpenClaim}
              onDeleteReview={handleDeleteReview}
              onResetSamples={handleResetSamples}
              onNewReview={handleNewBlankClaim}
            />
          )}

          {activeView === "remediation" && (
            <RemediationView
              tasks={remediationTasks}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onSyncFromRegistry={handleSyncGaps}
            />
          )}

          {activeView === "requests" && (
            <EvidenceRequestsView
              activeClaim={activeClaim}
              registry={registry}
            />
          )}

          {activeView === "validator" && <ArtifactValidatorView />}

          {activeView === "frameworks" && <FrameworksView />}

          {activeView === "graphsim" && (
            <GraphSimView reviews={registry} activeClaim={activeClaim} />
          )}

          {activeView === "audit" && <AuditTrailView events={auditEvents} />}

          {activeView === "dashboard" && (
            <section
              aria-label="Cloud Dynasty Light Realm"
              className="mt-10 overflow-hidden rounded-[14px] border border-[#D9E0E8]/60 bg-[#F4F3EF] px-7 py-10 text-[#030509] shadow-[0_20px_60px_rgba(0,0,0,0.28)] sm:px-10 sm:py-12"
            >
              <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
                <div className="max-w-2xl">
                  <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.26em] text-[#315D91]">
                    A Different Dimension · 05
                  </p>
                  <h2 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-medium leading-[1.12] tracking-[-0.01em] text-[#030509] sm:text-4xl">
                    Not everything extraordinary lives in darkness.
                  </h2>
                  <p className="mt-2 font-[family-name:var(--font-editorial)] text-2xl italic leading-snug text-[#1E293B] sm:text-3xl">
                    Some things are born in light.
                  </p>
                  <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#334155]">
                    Inspect the relationships between vendor claims, evidence artifacts,
                    and regulatory mandates—or stress-test remediation scenarios before
                    committing to production.
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveView("graphsim")}
                    className="cursor-pointer rounded-md border border-[#030509] bg-[#030509] px-5 py-2.5 font-[family-name:var(--font-nav)] text-xs font-medium uppercase tracking-[0.14em] text-[#F4F3EF] transition-colors hover:border-[#C8A96B] hover:bg-[#C8A96B] hover:text-[#030509]"
                  >
                    Discover the Vision ↗
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView("frameworks")}
                    className="cursor-pointer rounded-md border border-[#030509]/25 bg-transparent px-4 py-2.5 font-[family-name:var(--font-nav)] text-xs font-medium uppercase tracking-[0.12em] text-[#030509] transition-colors hover:border-[#030509]"
                  >
                    Framework Crosswalk
                  </button>
                </div>
              </div>
            </section>
          )}
          </div>
        </main>

        {/* Monumental Cloud Dynasty Footer */}
        <footer className="border-t border-[#252F3D] bg-[#030509]/90 px-6 pb-10 pt-12">
          <div className="mx-auto max-w-[1440px]">
            <div className="flex flex-col justify-between gap-6 border-b border-[#252F3D]/80 pb-8 md:flex-row md:items-end">
              <div className="flex items-start gap-4">
                <CloudDynastyEmblem className="mt-1 h-9 w-9 shrink-0" />
                <div>
                  <p className="font-[family-name:var(--font-mono)] text-[10px] uppercase tracking-[0.24em] text-[#C8A96B]">
                    Infinite Possibilities, One Eternal Dynasty.
                  </p>
                  <p className="mt-2 font-[family-name:var(--font-display)] text-4xl font-light uppercase tracking-[0.14em] text-[#D9E0E8] sm:text-5xl lg:text-6xl">
                    Cloud Dynasty
                  </p>
                </div>
              </div>

              <div className="text-left md:text-right">
                <p className="font-[family-name:var(--font-editorial)] text-xl italic text-[#F4F3EF]">
                  Beyond Boundaries, Beyond Time.
                </p>
                <p className="mt-1 text-xs tracking-[0.06em] text-[#AAB7C8]">
                  Built on Vision, United by Purpose, Defined by Infinity.
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col justify-between gap-2 text-[11px] text-[#929CAB] sm:flex-row sm:items-center">
              <p>
                VendorProof AI — Evidence-backed AI governance &amp; compliance intelligence.
              </p>
              <p>
                Decision-support outputs only. Local workspace storage; not legal advice or notified-body certification.
              </p>
            </div>
          </div>
        </footer>
      </div>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        reviews={registry}
        remediationTasks={remediationTasks}
        onOpenClaim={handleOpenClaim}
        onNavigate={setActiveView}
      />
    </div>
  );
}
