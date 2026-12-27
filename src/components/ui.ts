export function bandTextColor(band: string): string {
  switch (band) {
    case "APPROVE":
      return "text-emerald-400";
    case "CONDITIONAL":
      return "text-amber-300";
    case "REMEDIATE":
      return "text-orange-400";
    case "REJECT":
    default:
      return "text-red-400";
  }
}

export function bandSubtleBorder(band: string): string {
  switch (band) {
    case "APPROVE":
      return "border-emerald-500/35 bg-emerald-950/25 text-emerald-300";
    case "CONDITIONAL":
      return "border-amber-500/35 bg-amber-950/25 text-amber-200";
    case "REMEDIATE":
      return "border-orange-500/35 bg-orange-950/25 text-orange-200";
    case "REJECT":
    default:
      return "border-red-500/35 bg-red-950/25 text-red-200";
  }
}

export function formatFrameworkLabel(framework?: string | null): string {
  switch (framework) {
    case "EU_AI_ACT":
      return "EU AI Act Art. 50";
    case "NIST_AI_RMF":
      return "NIST AI RMF 1.0";
    case "ISO_42001":
      return "ISO/IEC 42001:2023";
    default:
      return framework || "General";
  }
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 10);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
