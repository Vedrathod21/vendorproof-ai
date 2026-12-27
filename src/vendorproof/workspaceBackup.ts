/**
 * Full Local Workspace Backup & Restore with SHA-256 integrity checksum.
 * Allows portable cross-browser backup of the Vendor Registry, Remediation Tasks,
 * Audit Trail, Questionnaire Responses, and Local Workspace Profile.
 */

import type { AuditEvent } from "./audit";
import type { QuestionnaireResponse } from "./questionnaire";
import type { RemediationTask } from "./remediation";
import type { SavedReview } from "./samples";
import type { LocalWorkspaceProfile } from "./workspace";

export interface WorkspaceSnapshotPayload {
  schema_version: 1;
  exported_at: string;
  profile: LocalWorkspaceProfile;
  reviews: SavedReview[];
  remediation_tasks: RemediationTask[];
  audit_events: AuditEvent[];
  questionnaire_responses: Record<string, Record<string, QuestionnaireResponse>>;
}

export interface SignedWorkspaceBackup {
  format: "vendorproof_workspace_backup_v1";
  sha256: string;
  payload: WorkspaceSnapshotPayload;
}

async function computeSha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function createWorkspaceBackup(
  input: Omit<WorkspaceSnapshotPayload, "schema_version" | "exported_at">
): Promise<SignedWorkspaceBackup> {
  const payload: WorkspaceSnapshotPayload = {
    schema_version: 1,
    exported_at: new Date().toISOString(),
    ...input,
  };
  const sha256 = await computeSha256(JSON.stringify(payload));
  return {
    format: "vendorproof_workspace_backup_v1",
    sha256,
    payload,
  };
}

export async function parseAndVerifyWorkspaceBackup(rawJson: string): Promise<{
  ok: boolean;
  error?: string;
  payload?: WorkspaceSnapshotPayload;
}> {
  if (!rawJson || rawJson.length > 10 * 1024 * 1024) {
    return {
      ok: false,
      error: "Backup file is empty or exceeds the 10 MB safety limit.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "Invalid JSON syntax." };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "Backup root must be a JSON object." };
  }

  const candidate = parsed as Partial<SignedWorkspaceBackup>;
  if (candidate.format !== "vendorproof_workspace_backup_v1") {
    return {
      ok: false,
      error: "Unsupported backup format. Expected vendorproof_workspace_backup_v1.",
    };
  }
  if (
    typeof candidate.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(candidate.sha256)
  ) {
    return { ok: false, error: "Missing or malformed SHA-256 checksum." };
  }
  if (!candidate.payload || typeof candidate.payload !== "object") {
    return { ok: false, error: "Backup payload is missing." };
  }

  const recomputed = await computeSha256(JSON.stringify(candidate.payload));
  if (recomputed !== candidate.sha256) {
    return {
      ok: false,
      error: "SHA-256 integrity mismatch — backup file may have been modified or corrupted.",
    };
  }

  const p = candidate.payload as Partial<WorkspaceSnapshotPayload>;
  if (
    p.schema_version !== 1 ||
    !Array.isArray(p.reviews) ||
    !Array.isArray(p.remediation_tasks) ||
    !Array.isArray(p.audit_events) ||
    !p.profile ||
    typeof p.profile !== "object"
  ) {
    return {
      ok: false,
      error: "Backup payload failed required schema structure checks.",
    };
  }

  return {
    ok: true,
    payload: {
      schema_version: 1,
      exported_at:
        typeof p.exported_at === "string"
          ? p.exported_at
          : new Date().toISOString(),
      profile: p.profile,
      reviews: p.reviews,
      remediation_tasks: p.remediation_tasks,
      audit_events: p.audit_events,
      questionnaire_responses:
        p.questionnaire_responses &&
        typeof p.questionnaire_responses === "object"
          ? p.questionnaire_responses
          : {},
    },
  };
}
