/**
 * Local workspace context for reviewer attribution in the audit trail.
 * Clearly labeled as local-only profile (NOT server-side authentication / RBAC).
 */

export type LocalReviewerRole =
  | "Compliance Manager"
  | "Technical Reviewer"
  | "Auditor"
  | "Read-Only Viewer";

export interface LocalWorkspaceProfile {
  organization: string;
  reviewerName: string;
  role: LocalReviewerRole;
}

const STORAGE_KEY = "vendorproof_ai_workspace_profile_v1";

const DEFAULT_PROFILE: LocalWorkspaceProfile = {
  organization: "Cloud Dynasty Workspace",
  reviewerName: "Local Reviewer",
  role: "Compliance Manager",
};

export function loadWorkspaceProfile(): LocalWorkspaceProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceProfile>;
    return {
      organization:
        typeof parsed.organization === "string" && parsed.organization.trim()
          ? parsed.organization
          : DEFAULT_PROFILE.organization,
      reviewerName:
        typeof parsed.reviewerName === "string" && parsed.reviewerName.trim()
          ? parsed.reviewerName
          : DEFAULT_PROFILE.reviewerName,
      role:
        parsed.role === "Compliance Manager" ||
        parsed.role === "Technical Reviewer" ||
        parsed.role === "Auditor" ||
        parsed.role === "Read-Only Viewer"
          ? parsed.role
          : DEFAULT_PROFILE.role,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveWorkspaceProfile(profile: LocalWorkspaceProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}
