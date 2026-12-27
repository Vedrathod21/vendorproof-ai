/**
 * Structural Binary & C2PA / JUMBF Content Credentials Inspector.
 *
 * Performs REAL client-side binary checks:
 * - Magic-byte file signature validation vs declared file extension
 * - PNG `caBX`, JPEG `APP11` (0xFFEB), ISO BMFF / JUMBF `jumb` / `c2pa` box scanning
 * - Real JSON manifest schema structure parsing
 *
 * Honesty guarantee: Does NOT verify X.509 cryptographic signatures or C2PA trust lists.
 * Always reports cryptographic trust verification as NOT AVAILABLE.
 */

export interface BoxFinding {
  label: string;
  offset: number;
  detail: string;
}

export interface BinaryInspectionResult {
  detected_format: string;
  expected_format: string | null;
  signature_match: "match" | "mismatch" | "text" | "unknown";
  is_json_valid: boolean;
  json_manifest_fields: string[];
  c2pa_boxes: BoxFinding[];
  extracted_metadata: Record<string, string>;
  has_xmp_metadata: boolean;
  has_jumbf_structure: boolean;
  has_c2pa_keywords: boolean;
  cryptographic_signature_status: "NOT_AVAILABLE";
  summary_notes: string[];
}

function bytesEqualAt(bytes: Uint8Array, offset: number, sig: number[]): boolean {
  if (offset + sig.length > bytes.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function readAscii(bytes: Uint8Array, offset: number, len: number): string {
  const end = Math.min(bytes.length, offset + len);
  let out = "";
  for (let i = offset; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function findAsciiOffsets(
  bytes: Uint8Array,
  marker: string,
  maxHits = 8
): number[] {
  const target = Array.from(marker).map((c) => c.charCodeAt(0));
  const hits: number[] = [];
  const limit = Math.min(bytes.length, 4 * 1024 * 1024); // scan up to 4 MB
  for (let i = 0; i <= limit - target.length; i++) {
    let ok = true;
    for (let j = 0; j < target.length; j++) {
      if (bytes[i + j] !== target[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      hits.push(i);
      if (hits.length >= maxHits) break;
    }
  }
  return hits;
}

function detectMagicFormat(bytes: Uint8Array): string {
  if (bytes.length === 0) return "EMPTY";
  if (bytesEqualAt(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "PNG";
  }
  if (bytesEqualAt(bytes, 0, [0xff, 0xd8, 0xff])) return "JPEG";
  if (bytesEqualAt(bytes, 0, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "PDF";
  if (bytesEqualAt(bytes, 0, [0x50, 0x4b, 0x03, 0x04])) return "ZIP/OOXML";
  if (
    bytesEqualAt(bytes, 0, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
    bytesEqualAt(bytes, 0, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
  ) {
    return "GIF";
  }
  if (
    bytesEqualAt(bytes, 0, [0x52, 0x49, 0x46, 0x46]) &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return "WEBP";
  }
  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === "ftyp") {
    return "ISO_BMFF/MP4";
  }

  // Check if content is printable UTF-8 text / JSON
  const sampleLen = Math.min(bytes.length, 512);
  let nonText = 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i];
    if (b === 0 || (b < 0x09 && b !== 0) || (b > 0x0d && b < 0x20)) {
      nonText += 1;
    }
  }
  if (nonText / sampleLen < 0.05) {
    const trimmed = readAscii(bytes, 0, sampleLen).trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) return "JSON";
    return "TEXT";
  }
  return "UNKNOWN";
}

function expectedFormatFromExt(filename?: string | null): string | null {
  if (!filename) return null;
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png")) return "PNG";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "JPEG";
  if (lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".webp")) return "WEBP";
  if (lower.endsWith(".gif")) return "GIF";
  if (
    lower.endsWith(".zip") ||
    lower.endsWith(".docx") ||
    lower.endsWith(".xlsx")
  ) {
    return "ZIP/OOXML";
  }
  if (lower.endsWith(".mp4") || lower.endsWith(".mov")) return "ISO_BMFF/MP4";
  if (lower.endsWith(".json")) return "JSON";
  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
    return "TEXT";
  }
  return null;
}

export function inspectBinaryArtifact(
  filename: string | null | undefined,
  bytes: Uint8Array
): BinaryInspectionResult {
  const detected = detectMagicFormat(bytes);
  const expected = expectedFormatFromExt(filename);
  const notes: string[] = [];

  let signatureMatch: BinaryInspectionResult["signature_match"] = "unknown";
  if (expected) {
    if (detected === expected) {
      signatureMatch = "match";
      notes.push(`REAL check: File magic bytes match declared .${expected.toLowerCase()} format.`);
    } else if (expected === "TEXT" && (detected === "TEXT" || detected === "JSON")) {
      signatureMatch = "match";
      notes.push("REAL check: Content is valid printable text.");
    } else {
      signatureMatch = "mismatch";
      notes.push(
        `Warning: Declared filename expects ${expected}, but magic bytes indicate ${detected}.`
      );
    }
  } else if (detected === "TEXT" || detected === "JSON") {
    signatureMatch = "text";
  }

  // Real binary C2PA / JUMBF chunk scanning
  const c2paBoxes: BoxFinding[] = [];
  if (detected === "PNG") {
    const cabxOffsets = findAsciiOffsets(bytes, "caBX", 4);
    for (const off of cabxOffsets) {
      c2paBoxes.push({
        label: "PNG caBX chunk",
        offset: off,
        detail: "C2PA Content Credentials container chunk inside PNG stream.",
      });
    }
  }

  if (detected === "JPEG") {
    const limit = Math.min(bytes.length - 4, 2 * 1024 * 1024);
    let pos = 2;
    while (pos < limit) {
      if (bytes[pos] !== 0xff) {
        pos += 1;
        continue;
      }
      const marker = bytes[pos + 1];
      if (marker === 0xda) break; // start of scan
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
        pos += 2;
        continue;
      }
      const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
      if (marker === 0xeb) {
        const header = readAscii(bytes, pos + 4, 16);
        c2paBoxes.push({
          label: "JPEG APP11 (0xFFEB)",
          offset: pos,
          detail: header.includes("JP") || header.toLowerCase().includes("jumb")
            ? `JUMBF segment (${segLen} bytes) — potential C2PA manifest.`
            : `APP11 extension segment (${segLen} bytes).`,
        });
        if (c2paBoxes.length >= 6) break;
      }
      if (segLen < 2) break;
      pos += 2 + segLen;
    }
  }

  const boxMarkers: Array<[string, string]> = [
    ["jumb", "JUMBF superbox (ISO/IEC 19566-5)"],
    ["c2pa", "C2PA manifest store marker"],
    ["c2ma", "C2PA active manifest box"],
    ["c2as", "C2PA assertions box"],
    ["c2cl", "C2PA claim box"],
    ["c2cs", "C2PA COSE signature box"],
  ];

  for (const [marker, desc] of boxMarkers) {
    const hits = findAsciiOffsets(bytes, marker, 3);
    for (const off of hits) {
      c2paBoxes.push({ label: marker, offset: off, detail: desc });
    }
  }

  const hasJumbfStructure = c2paBoxes.some(
    (b) =>
      b.label === "jumb" ||
      b.label === "PNG caBX chunk" ||
      b.label === "JPEG APP11 (0xFFEB)" ||
      b.label === "c2cs"
  );

  // Real JSON manifest structure inspection
  let isJsonValid = false;
  const jsonFields: string[] = [];
  let lowerText = "";
  try {
    lowerText = new TextDecoder("utf-8", { fatal: false })
      .decode(bytes.slice(0, 64 * 1024))
      .toLowerCase();
  } catch {
    lowerText = "";
  }

  const hasC2paKeywords =
    lowerText.includes("c2pa") ||
    lowerText.includes("contentcredentials") ||
    lowerText.includes("claim_generator");

  if (detected === "JSON" || (expected === "JSON" && bytes.length > 0)) {
    try {
      const parsed = JSON.parse(new TextDecoder("utf-8").decode(bytes));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        isJsonValid = true;
        const candidateKeys = [
          "claim_generator",
          "c2pa_version",
          "assertions",
          "signature",
          "ingredients",
          "manifests",
          "active_manifest",
        ];
        for (const k of candidateKeys) {
          if (k in parsed) jsonFields.push(k);
        }
        notes.push(
          jsonFields.length > 0
            ? `REAL check: Valid JSON object containing manifest fields: ${jsonFields.join(", ")}.`
            : "REAL check: Valid JSON object parsed (no standard C2PA top-level keys found)."
        );
      }
    } catch {
      notes.push("Warning: File claims JSON format but failed strict JSON parsing.");
    }
  }

  // Real PDF Info-dictionary metadata & XMP packet scan
  const extractedMetadata: Record<string, string> = {};
  let hasXmpMetadata = false;
  let scanText = "";
  try {
    scanText = new TextDecoder("latin1").decode(bytes.slice(0, 512 * 1024));
  } catch {
    scanText = "";
  }
  if (
    scanText.includes("<x:xmpmeta") ||
    scanText.includes("http://ns.adobe.com/xap/")
  ) {
    hasXmpMetadata = true;
    notes.push("REAL metadata check: Embedded XMP metadata packet detected.");
  }
  if (detected === "PDF" && scanText) {
    const pdfKeys = [
      "Title",
      "Author",
      "Subject",
      "Creator",
      "Producer",
      "CreationDate",
      "ModDate",
    ];
    for (const key of pdfKeys) {
      const re = new RegExp(`/${key}\\s*\\(([^()]{1,160})\\)`);
      const match = re.exec(scanText);
      if (match && match[1]) {
        const cleaned = match[1].replace(/[^\x20-\x7E]/g, "").trim();
        if (cleaned) extractedMetadata[key] = cleaned;
      }
    }
    const foundKeys = Object.keys(extractedMetadata);
    if (foundKeys.length > 0) {
      notes.push(
        `REAL PDF metadata check: Extracted Info fields (${foundKeys.join(", ")}).`
      );
    }
  }

  if (hasJumbfStructure) {
    notes.push(
      `REAL structural check: Found ${c2paBoxes.length} JUMBF / C2PA box marker(s) in binary stream.`
    );
  } else if (hasC2paKeywords) {
    notes.push(
      "HEURISTIC check: C2PA-related keywords found in text, without binary JUMBF/caBX container boxes."
    );
  }

  notes.push(
    "NOT AVAILABLE: Cryptographic COSE/X.509 certificate-chain verification requires a trusted PKI C2PA SDK backend."
  );

  return {
    detected_format: detected,
    expected_format: expected,
    signature_match: signatureMatch,
    is_json_valid: isJsonValid,
    json_manifest_fields: jsonFields,
    c2pa_boxes: c2paBoxes.slice(0, 12),
    extracted_metadata: extractedMetadata,
    has_xmp_metadata: hasXmpMetadata,
    has_jumbf_structure: hasJumbfStructure,
    has_c2pa_keywords: hasC2paKeywords,
    cryptographic_signature_status: "NOT_AVAILABLE",
    summary_notes: notes,
  };
}
