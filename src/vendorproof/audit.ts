/**
 * Append-only SHA-256 hash-chained Audit Trail persisted in localStorage.
 * Uses Web Crypto API to chain each event to the previous event hash for tamper detection.
 */

import { createId } from "./models";

export type AuditEventType =
  | "review_saved"
  | "review_deleted"
  | "evidence_uploaded"
  | "evidence_validated"
  | "report_exported"
  | "remediation_updated"
  | "remediation_synced"
  | "registry_reset"
  | "claim_analyzed";

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  event_type: AuditEventType;
  target_id: string;
  target_label: string;
  summary: string;
  prev_hash: string;
  hash: string;
}

const STORAGE_KEY = "vendorproof_ai_audit_v1";
const GENESIS_HASH = "0".repeat(64);

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback non-cryptographic checksum clearly distinguished by prefix
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0;
  }
  return `fallback-${h.toString(16).padStart(8, "0")}`;
}

function canonicalPayload(
  ev: Omit<AuditEvent, "hash">
): string {
  return JSON.stringify({
    id: ev.id,
    timestamp: ev.timestamp,
    actor: ev.actor,
    event_type: ev.event_type,
    target_id: ev.target_id,
    target_label: ev.target_label,
    summary: ev.summary,
    prev_hash: ev.prev_hash,
  });
}

export function loadAuditEvents(): AuditEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuditEvent[]) : [];
  } catch {
    return [];
  }
}

export function saveAuditEvents(events: AuditEvent[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch {
    // Ignore storage quota errors
  }
}

export async function appendAuditEvent(
  existing: AuditEvent[],
  params: {
    actor?: string;
    event_type: AuditEventType;
    target_id: string;
    target_label: string;
    summary: string;
  }
): Promise<AuditEvent[]> {
  const prevHash =
    existing.length > 0 ? existing[existing.length - 1].hash : GENESIS_HASH;
  const draft: Omit<AuditEvent, "hash"> = {
    id: createId(),
    timestamp: new Date().toISOString(),
    actor: params.actor ?? "Local Reviewer",
    event_type: params.event_type,
    target_id: params.target_id,
    target_label: params.target_label,
    summary: params.summary,
    prev_hash: prevHash,
  };
  const hash = await sha256Hex(canonicalPayload(draft));
  const next = [...existing, { ...draft, hash }];
  saveAuditEvents(next);
  return next;
}

export async function verifyAuditChain(events: AuditEvent[]): Promise<{
  valid: boolean;
  checked_count: number;
  broken_at_index: number | null;
}> {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.prev_hash !== expectedPrev) {
      return { valid: false, checked_count: i + 1, broken_at_index: i };
    }
    const { hash, ...rest } = ev;
    const recomputed = await sha256Hex(canonicalPayload(rest));
    if (recomputed !== hash) {
      return { valid: false, checked_count: i + 1, broken_at_index: i };
    }
    expectedPrev = hash;
  }
  return { valid: true, checked_count: events.length, broken_at_index: null };
}
