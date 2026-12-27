import { scoreClaim } from "./scoring";
import { buildInitialRegistry, type SavedReview } from "./samples";

const STORAGE_KEY = "vendorproof_ai_registry_v1";

function normalizeReview(entry: SavedReview): SavedReview {
  const claim = {
    ...entry.claim,
    claimed_mechanisms: Array.isArray(entry.claim?.claimed_mechanisms)
      ? entry.claim.claimed_mechanisms
      : [],
    frameworks_targeted: Array.isArray(entry.claim?.frameworks_targeted)
      ? entry.claim.frameworks_targeted
      : [],
    evidence: Array.isArray(entry.claim?.evidence) ? entry.claim.evidence : [],
  };
  const needsRescore =
    !entry.score ||
    !Array.isArray(entry.score.gate_flags) ||
    typeof entry.score.uncapped_band !== "string";
  return {
    ...entry,
    claim,
    score: needsRescore ? scoreClaim(claim) : entry.score,
  };
}

export function loadRegistry(): SavedReview[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = buildInitialRegistry();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const validEntries = parsed.filter(
        (item): item is SavedReview =>
          Boolean(item && typeof item === "object" && item.claim && typeof item.claim === "object")
      );
      if (validEntries.length === 0 && parsed.length > 0) {
        return buildInitialRegistry();
      }
      const normalized = validEntries.map(normalizeReview);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return normalized;
    }
    return buildInitialRegistry();
  } catch {
    return buildInitialRegistry();
  }
}

export function saveRegistry(reviews: SavedReview[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resetRegistryToSamples(): SavedReview[] {
  const seeded = buildInitialRegistry();
  saveRegistry(seeded);
  return seeded;
}
