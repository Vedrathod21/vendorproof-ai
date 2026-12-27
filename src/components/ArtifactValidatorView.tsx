import { useMemo, useState, type ChangeEvent } from "react";
import {
  ATTACK_TERM_CATEGORIES,
  SAMPLE_ARTIFACTS,
  computeContentHash,
  getEvidenceCatalog,
  inspectBinaryArtifact,
  simulateC2paCheck,
  validateArtifact,
} from "../vendorproof";

export function ArtifactValidatorView() {
  const catalog = useMemo(() => getEvidenceCatalog(), []);
  const catalogKeys = useMemo(() => Object.keys(catalog), [catalog]);

  const [evidenceType, setEvidenceType] = useState("metadata_provenance_spec");
  const [filename, setFilename] = useState(SAMPLE_ARTIFACTS[0].filename);
  const [rawText, setRawText] = useState(SAMPLE_ARTIFACTS[0].content);
  const [binaryBytes, setBinaryBytes] = useState<Uint8Array | null>(null);
  const [claimedC2pa, setClaimedC2pa] = useState(true);
  const [sha256, setSha256] = useState<string>("");

  const effectiveBytes = useMemo(() => {
    if (binaryBytes) return binaryBytes;
    if (!rawText.trim()) return new Uint8Array();
    return new TextEncoder().encode(rawText);
  }, [binaryBytes, rawText]);

  const result = useMemo(() => {
    const claimed = claimedC2pa ? ["C2PA metadata"] : [];
    return validateArtifact(
      evidenceType,
      filename.trim() || null,
      effectiveBytes.length > 0 ? effectiveBytes : null,
      claimed
    );
  }, [evidenceType, filename, effectiveBytes, claimedC2pa]);

  const binaryInspection = useMemo(
    () => inspectBinaryArtifact(filename.trim() || null, effectiveBytes),
    [filename, effectiveBytes]
  );

  const c2paCheck = useMemo(
    () => simulateC2paCheck(effectiveBytes),
    [effectiveBytes]
  );

  const handleComputeHash = async () => {
    if (effectiveBytes.length === 0) {
      setSha256("");
      return;
    }
    const hash = await computeContentHash(effectiveBytes);
    setSha256(hash);
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    setFilename(file.name);
    setBinaryBytes(bytes);
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(
      bytes.slice(0, 8192)
    );
    setRawText(decoded);
    const hash = await computeContentHash(bytes);
    setSha256(hash);
  };

  const loadSample = async (sample: (typeof SAMPLE_ARTIFACTS)[number]) => {
    setBinaryBytes(null);
    setEvidenceType(sample.evidenceType);
    setFilename(sample.filename);
    setRawText(sample.content);
    const bytes = new TextEncoder().encode(sample.content);
    const hash = await computeContentHash(bytes);
    setSha256(hash);
  };

  const scorePct = Math.round(result.technical_score * 100);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E293B] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs text-[#929CAB]">Inspect sample:</span>
          {SAMPLE_ARTIFACTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => loadSample(s)}
              className={`cursor-pointer whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                filename === s.filename
                  ? "border-[#C8A96B]/70 bg-[#101827] text-[#C8A96B]"
                  : "border-[#1E293B] bg-[#080F1D] text-[#D9E0E8] hover:border-[#AAB7C8]/50"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleComputeHash}
          className="cursor-pointer whitespace-nowrap text-xs text-[#AAB7C8] underline-offset-4 hover:text-[#C8A96B] hover:underline"
        >
          Compute SHA-256 digest
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        {/* Left: Input */}
        <section className="space-y-5 rounded-md border border-[#1E293B] bg-[#080F1D] p-5 xl:col-span-7">
          <div>
            <h2 className="text-2xl font-medium text-[#C8A96B]">
              Artifact Input
            </h2>
            <p className="mt-0.5 text-xs text-[#929CAB]">
              Runs REAL magic-byte signature validation, PNG caBX / JPEG APP11 /
              JUMBF box scanning, JSON structure parsing, and SHA-256 hashing
              locally in your browser.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="val-type"
                className="mb-1.5 block text-xs text-[#D9E0E8]"
              >
                Artifact type
              </label>
              <select
                id="val-type"
                value={evidenceType}
                onChange={(e) => setEvidenceType(e.target.value)}
                className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 text-sm text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
              >
                {catalogKeys.map((key) => (
                  <option key={key} value={key}>
                    {catalog[key].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="val-filename"
                className="mb-1.5 block text-xs text-[#D9E0E8]"
              >
                Filename
              </label>
              <input
                id="val-filename"
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="w-full rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-2 font-[family-name:var(--font-mono)] text-xs text-[#F4F3EF] focus:border-[#C8A96B] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="cursor-pointer text-xs text-[#D9E0E8]">
              <span className="mb-1 block text-[#929CAB]">
                Upload image, PDF, DOCX, ZIP, JSON, or TXT
              </span>
              <input
                type="file"
                onChange={handleFileUpload}
                className="block cursor-pointer rounded-md border border-[#1E293B] bg-[#0D1526] px-3 py-1.5 text-xs text-[#D9E0E8] file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-[#1E293B] file:px-3 file:py-1 file:text-xs file:text-[#F4F3EF]"
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2 pt-4 text-xs text-[#D9E0E8]">
              <input
                type="checkbox"
                checked={claimedC2pa}
                onChange={(e) => setClaimedC2pa(e.target.checked)}
                className="h-4 w-4 accent-[#C8A96B]"
              />
              Vendor claims C2PA provenance
            </label>
          </div>

          <div>
            <label
              htmlFor="val-content"
              className="mb-1.5 block text-xs text-[#D9E0E8]"
            >
              Artifact content excerpt ({effectiveBytes.length} bytes)
            </label>
            <textarea
              id="val-content"
              rows={10}
              value={rawText}
              onChange={(e) => {
                setBinaryBytes(null);
                setRawText(e.target.value);
              }}
              className="w-full rounded-md border border-[#1E293B] bg-[#030509] p-3 font-[family-name:var(--font-mono)] text-xs leading-relaxed text-[#D9E0E8] focus:border-[#C8A96B] focus:outline-none"
            />
          </div>
        </section>

        {/* Right: Inspection Diagnostics */}
        <section className="rounded-md border border-[#1E293B] bg-[#080F1D] xl:col-span-5">
          <div className="border-b border-[#1E293B] px-5 py-4">
            <h2 className="text-2xl font-medium text-[#C8A96B]">
              Structural & Signal Inspection
            </h2>
            <p className="mt-0.5 text-xs text-[#929CAB]">
              Clearly separates REAL structural checks, HEURISTIC signals, and
              NOT AVAILABLE PKI cryptography.
            </p>
          </div>

          <div className="space-y-5 p-5">
            <div className="flex items-baseline justify-between border-b border-[#1E293B] pb-4">
              <div>
                <p className="text-xs text-[#929CAB]">Heuristic Signal Score</p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-4xl tabular-nums text-[#C8A96B]">
                  {result.technical_score.toFixed(2)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#929CAB]">Detected Format</p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-sm font-medium text-[#F4F3EF]">
                  {binaryInspection.detected_format}
                </p>
              </div>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#101827]">
              <div
                className="h-full bg-[#C8A96B] transition-all duration-200"
                style={{ width: `${scorePct}%` }}
              />
            </div>

            {/* Honest Tiered Matrix */}
            <dl className="divide-y divide-[#1E293B] text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#929CAB]">REAL · Magic-byte signature</dt>
                <dd
                  className={
                    binaryInspection.signature_match === "match"
                      ? "font-medium text-emerald-300"
                      : binaryInspection.signature_match === "mismatch"
                        ? "font-medium text-red-400"
                        : "text-[#D9E0E8]"
                  }
                >
                  {binaryInspection.signature_match === "match"
                    ? "Matches extension"
                    : binaryInspection.signature_match === "mismatch"
                      ? "Mismatch detected"
                      : binaryInspection.detected_format}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#929CAB]">REAL · JUMBF / C2PA boxes</dt>
                <dd
                  className={
                    binaryInspection.has_jumbf_structure
                      ? "font-medium text-emerald-300"
                      : "text-[#929CAB]"
                  }
                >
                  {binaryInspection.c2pa_boxes.length > 0
                    ? `${binaryInspection.c2pa_boxes.length} found`
                    : "None found"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#929CAB]">REAL · XMP metadata packet</dt>
                <dd
                  className={
                    binaryInspection.has_xmp_metadata
                      ? "font-medium text-emerald-300"
                      : "text-[#929CAB]"
                  }
                >
                  {binaryInspection.has_xmp_metadata ? "Detected" : "Not found"}
                </dd>
              </div>
              {Object.keys(binaryInspection.extracted_metadata).length > 0 && (
                <div className="py-2.5">
                  <dt className="mb-1.5 text-[#929CAB]">
                    REAL · Extracted PDF metadata
                  </dt>
                  <dd className="space-y-1 rounded border border-[#1E293B] bg-[#030509] p-2.5 font-[family-name:var(--font-mono)] text-[11px] text-[#D9E0E8]">
                    {Object.entries(binaryInspection.extracted_metadata).map(
                      ([k, v]) => (
                        <div key={k} className="flex justify-between gap-3">
                          <span className="shrink-0 text-[#929CAB]">{k}</span>
                          <span className="truncate text-right">{v}</span>
                        </div>
                      )
                    )}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#929CAB]">REAL · JSON manifest parse</dt>
                <dd
                  className={
                    binaryInspection.is_json_valid
                      ? "font-medium text-emerald-300"
                      : "text-[#929CAB]"
                  }
                >
                  {binaryInspection.is_json_valid
                    ? `${binaryInspection.json_manifest_fields.length} C2PA keys`
                    : "N/A"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#929CAB]">SIMULATED · C2PA keywords</dt>
                <dd
                  className={
                    c2paCheck.c2pa_signal_detected
                      ? "text-amber-200"
                      : "text-[#929CAB]"
                  }
                >
                  {c2paCheck.c2pa_signal_detected ? "Detected" : "Not found"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#929CAB]">
                  X.509 / COSE signature verify
                </dt>
                <dd className="text-red-300">NOT AVAILABLE</dd>
              </div>
            </dl>

            {/* Found binary boxes */}
            {binaryInspection.c2pa_boxes.length > 0 && (
              <div className="border-t border-[#1E293B] pt-3">
                <p className="mb-2 text-xs font-medium text-[#D9E0E8]">
                  Binary container markers
                </p>
                <ul className="space-y-1 font-[family-name:var(--font-mono)] text-[11px] text-[#AAB7C8]">
                  {binaryInspection.c2pa_boxes.map((box, idx) => (
                    <li key={idx}>
                      {box.label} @ byte {box.offset} — {box.detail}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Attack category coverage */}
            <div className="border-t border-[#1E293B] pt-3">
              <p className="mb-2 text-xs text-[#D9E0E8]">
                Attack-resistance terms ({result.matched_attack_terms.length}/
                {ATTACK_TERM_CATEGORIES.length})
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
                {ATTACK_TERM_CATEGORIES.map((term) => {
                  const hit = result.matched_attack_terms.includes(term);
                  return (
                    <span
                      key={term}
                      className={
                        hit ? "font-medium text-emerald-300" : "text-[#929CAB]/70"
                      }
                    >
                      {hit ? "✓" : "○"} {term}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#1E293B] pt-3">
              <p className="text-xs font-medium text-[#D9E0E8]">
                Inspection summary
              </p>
              <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-[#929CAB]">
                {binaryInspection.summary_notes.map((n, i) => (
                  <li key={`bin-${i}`}>— {n}</li>
                ))}
                {result.notes.map((n, i) => (
                  <li key={`heur-${i}`}>— {n}</li>
                ))}
              </ul>
            </div>

            {sha256 && (
              <div className="border-t border-[#1E293B] pt-3">
                <p className="text-xs text-[#929CAB]">SHA-256 Integrity Digest</p>
                <p className="mt-1 break-all font-[family-name:var(--font-mono)] text-[11px] text-[#AAB7C8]">
                  {sha256}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
