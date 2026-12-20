import type { CustomFileRecord } from "./types";

export const ALLOWED_CUSTOM_EXTENSIONS = [
  ".stl",
  ".3mf",
  ".step",
  ".stp",
  ".obj",
  ".dxf",
  ".svg",
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".zip",
] as const;

export function getCustomUploadLimits() {
  const maxFileMb = Number.parseInt(process.env.CUSTOM_MAX_FILE_MB ?? "20", 10);
  const maxFiles = Number.parseInt(process.env.CUSTOM_MAX_FILES ?? "5", 10);
  return {
    maxFileMb: Number.isFinite(maxFileMb) && maxFileMb > 0 ? maxFileMb : 20,
    maxFileBytes: (Number.isFinite(maxFileMb) && maxFileMb > 0 ? maxFileMb : 20) * 1024 * 1024,
    maxFiles: Number.isFinite(maxFiles) && maxFiles > 0 ? maxFiles : 5,
  };
}

export function getExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  if (idx < 0) return "";
  return filename.slice(idx).toLowerCase();
}

export function isAllowedExtension(filename: string): boolean {
  const ext = getExtension(filename);
  return (ALLOWED_CUSTOM_EXTENSIONS as readonly string[]).includes(ext);
}

/**
 * Validates file content using magic bytes / structural headers on the server.
 */
export function sniffCustomFileContent(
  filename: string,
  bytes: Uint8Array
): { valid: boolean; reason?: string } {
  const ext = getExtension(filename);
  if (!isAllowedExtension(filename)) {
    return { valid: false, reason: `File extension "${ext || "none"}" is not allowed.` };
  }
  if (bytes.byteLength < 12) {
    return { valid: false, reason: "File is empty or too small to be valid." };
  }

  const headAscii = Buffer.from(bytes.subarray(0, Math.min(512, bytes.byteLength))).toString("utf8");

  switch (ext) {
    case ".png":
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
        return { valid: true };
      }
      return { valid: false, reason: "Invalid PNG signature." };

    case ".jpg":
    case ".jpeg":
      if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return { valid: true };
      }
      return { valid: false, reason: "Invalid JPEG signature." };

    case ".pdf":
      if (headAscii.startsWith("%PDF-")) return { valid: true };
      return { valid: false, reason: "Invalid PDF header." };

    case ".zip":
    case ".3mf":
      if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
        return { valid: true };
      }
      return { valid: false, reason: `Invalid ${ext} archive signature.` };

    case ".svg": {
      const lower = headAscii.toLowerCase();
      if (!lower.includes("<svg") && !lower.includes("<?xml")) {
        return { valid: false, reason: "Invalid SVG header." };
      }
      const fullText = Buffer.from(bytes).toString("utf8").toLowerCase();
      if (fullText.includes("<script")) {
        return { valid: false, reason: "SVG files containing scripts are not allowed." };
      }
      return { valid: true };
    }

    case ".step":
    case ".stp":
      if (headAscii.includes("ISO-10303-21")) return { valid: true };
      return { valid: false, reason: "Invalid STEP (ISO-10303-21) header." };

    case ".dxf":
      if (/\bSECTION\b|\bENTITIES\b|\bHEADER\b/.test(headAscii)) return { valid: true };
      return { valid: false, reason: "Invalid DXF header." };

    case ".obj":
      if (/^(#|\s*v\s|\s*vn\s|\s*vt\s|\s*o\s|\s*g\s|\s*mtllib\s)/m.test(headAscii)) {
        return { valid: true };
      }
      return { valid: false, reason: "Invalid OBJ geometry header." };

    case ".stl": {
      // Binary STL: 80-byte header + uint32 triangleCount + 50 bytes per triangle
      if (bytes.byteLength >= 84) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const triCount = view.getUint32(80, true);
        if (bytes.byteLength === 84 + triCount * 50 && triCount > 0) {
          return { valid: true };
        }
      }
      // ASCII STL
      if (headAscii.trimStart().toLowerCase().startsWith("solid")) {
        const full = Buffer.from(bytes.subarray(0, Math.min(4096, bytes.byteLength))).toString("utf8");
        if (/facet\s+normal/i.test(full) || /vertex\s+/i.test(full)) {
          return { valid: true };
        }
      }
      return { valid: false, reason: "Invalid binary or ASCII STL file." };
    }

    default:
      return { valid: false, reason: "Unsupported file type." };
  }
}

/**
 * Computes real bounding box (mm) and signed volume (cm^3) from a binary or ASCII STL.
 */
export function parseStlGeometry(bytes: Uint8Array): CustomFileRecord["stlMetrics"] {
  if (bytes.byteLength < 84) return null;

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let signedVolumeMm3 = 0;
  let triangleCount = 0;

  const addTriangle = (
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number
  ) => {
    minX = Math.min(minX, x1, x2, x3);
    minY = Math.min(minY, y1, y2, y3);
    minZ = Math.min(minZ, z1, z2, z3);
    maxX = Math.max(maxX, x1, x2, x3);
    maxY = Math.max(maxY, y1, y2, y3);
    maxZ = Math.max(maxZ, z1, z2, z3);
    // Signed volume of tetrahedron with origin
    signedVolumeMm3 +=
      (x1 * (y2 * z3 - y3 * z2) -
        y1 * (x2 * z3 - x3 * z2) +
        z1 * (x2 * y3 - x3 * y2)) /
      6;
    triangleCount++;
  };

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const binTriCount = view.getUint32(80, true);
  if (bytes.byteLength === 84 + binTriCount * 50 && binTriCount > 0) {
    let offset = 84;
    for (let i = 0; i < binTriCount; i++) {
      // skip 12-byte normal
      const x1 = view.getFloat32(offset + 12, true);
      const y1 = view.getFloat32(offset + 16, true);
      const z1 = view.getFloat32(offset + 20, true);
      const x2 = view.getFloat32(offset + 24, true);
      const y2 = view.getFloat32(offset + 28, true);
      const z2 = view.getFloat32(offset + 32, true);
      const x3 = view.getFloat32(offset + 36, true);
      const y3 = view.getFloat32(offset + 40, true);
      const z3 = view.getFloat32(offset + 44, true);
      addTriangle(x1, y1, z1, x2, y2, z2, x3, y3, z3);
      offset += 50;
    }
  } else {
    const text = Buffer.from(bytes).toString("utf8");
    const vertexRegex = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
    const coords: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = vertexRegex.exec(text)) !== null) {
      coords.push(Number(m[1]), Number(m[2]), Number(m[3]));
      if (coords.length === 9) {
        addTriangle(
          coords[0]!, coords[1]!, coords[2]!,
          coords[3]!, coords[4]!, coords[5]!,
          coords[6]!, coords[7]!, coords[8]!
        );
        coords.length = 0;
      }
    }
  }

  if (triangleCount === 0 || !Number.isFinite(minX)) return null;

  return {
    volumeCm3: Math.round((Math.abs(signedVolumeMm3) / 1000) * 100) / 100,
    dimensionsMm: {
      x: Math.round((maxX - minX) * 100) / 100,
      y: Math.round((maxY - minY) * 100) / 100,
      z: Math.round((maxZ - minZ) * 100) / 100,
    },
    triangleCount,
  };
}
