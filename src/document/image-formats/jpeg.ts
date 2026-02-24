/**
 * Information extracted from a JPEG header.
 */
export type JpegInfo = {
  width: number;
  height: number;
  /** Number of color components: 1 (grayscale), 3 (RGB), or 4 (CMYK). */
  numComponents: 1 | 3 | 4;
  bitsPerComponent: number;
  /** Raw ICC profile data extracted from APP2 markers, if present. */
  iccProfile?: Uint8Array;
};

/**
 * Parses JPEG header to extract image dimensions and color space.
 *
 * JPEG files consist of segments, each starting with 0xFF followed by a marker byte.
 * The SOF (Start of Frame) markers (0xC0-0xCF, excluding 0xC4, 0xC8, 0xCC) contain
 * the image dimensions and component information.
 */
export function parseJpeg(data: Uint8Array): JpegInfo {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  if (view.byteLength < 2 || view.getUint8(0) !== 0xff || view.getUint8(1) !== 0xd8) {
    throw new Error('Invalid JPEG: missing SOI marker');
  }

  let offset = 2;
  let sofInfo: { width: number; height: number; numComponents: 1 | 3 | 4; bitsPerComponent: number } | undefined;
  const iccSegments: Map<number, Uint8Array> = new Map();
  let iccSegmentCount = 0;

  while (offset < view.byteLength - 1) {
    // Find marker (0xFF followed by non-zero byte)
    if (view.getUint8(offset) !== 0xff) {
      throw new Error(`Invalid JPEG: expected marker at offset ${offset}`);
    }

    // Skip any padding 0xFF bytes
    while (offset < view.byteLength && view.getUint8(offset) === 0xff) {
      offset++;
    }

    if (offset >= view.byteLength) {
      throw new Error('Invalid JPEG: unexpected end of data');
    }

    const marker = view.getUint8(offset);
    offset++;

    // SOI (0xD8) and EOI (0xD9) have no length
    if (marker === 0xd8 || marker === 0xd9) {
      continue;
    }

    // RST markers (0xD0-0xD7) have no length
    if (marker >= 0xd0 && marker <= 0xd7) {
      continue;
    }

    // Read segment length (big-endian, includes the 2 length bytes)
    if (offset + 2 > view.byteLength) {
      throw new Error('Invalid JPEG: unexpected end of data while reading segment length');
    }

    const segmentLength = view.getUint16(offset);

    // Check for SOF markers (Start of Frame)
    // SOF0 (0xC0) - Baseline DCT
    // SOF1 (0xC1) - Extended sequential DCT
    // SOF2 (0xC2) - Progressive DCT
    // SOF3 (0xC3) - Lossless (sequential)
    // SOF5-SOF7, SOF9-SOF11, SOF13-SOF15 are other frame types
    // Skip 0xC4 (DHT), 0xC8 (reserved), 0xCC (DAC)
    const isSOF =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSOF) {
      if (offset + 8 > view.byteLength) {
        throw new Error('Invalid JPEG: SOF segment too short');
      }

      const bitsPerComponent = view.getUint8(offset + 2);
      const height = view.getUint16(offset + 3);
      const width = view.getUint16(offset + 5);
      const numComponents = view.getUint8(offset + 7);

      if (numComponents !== 1 && numComponents !== 3 && numComponents !== 4) {
        throw new Error(`Unsupported JPEG color components: ${numComponents}`);
      }

      sofInfo = { width, height, numComponents, bitsPerComponent };
    }

    // Check for APP2 marker (0xE2) containing ICC profile data.
    // ICC profiles in JPEG use the signature "ICC_PROFILE\0" followed by
    // a sequence number and total count, allowing profiles larger than
    // 64KB to be split across multiple APP2 segments.
    if (marker === 0xe2 && segmentLength >= 16) {
      const ICC_SIGNATURE = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00];
      let isICC = true;
      for (let i = 0; i < ICC_SIGNATURE.length; i++) {
        if (view.getUint8(offset + 2 + i) !== ICC_SIGNATURE[i]) {
          isICC = false;
          break;
        }
      }
      if (isICC) {
        const seqNumber = view.getUint8(offset + 14);
        const totalSegments = view.getUint8(offset + 15);
        iccSegmentCount = totalSegments;
        // Profile data starts after length (2) + signature (12) + seqNumber (1) + count (1)
        const profileData = new Uint8Array(data.buffer, data.byteOffset + offset + 16, segmentLength - 16);
        iccSegments.set(seqNumber, profileData);
      }
    }

    // SOS (Start of Scan) marks the beginning of compressed image data.
    // No more metadata segments will follow, so stop scanning.
    if (marker === 0xda) {
      break;
    }

    // Skip to next segment
    offset += segmentLength;
  }

  if (!sofInfo) {
    throw new Error('Invalid JPEG: SOF marker not found');
  }

  const iccProfile = assembleICCProfile(iccSegments, iccSegmentCount);
  return { ...sofInfo, iccProfile };
}

/**
 * Assembles ICC profile data from potentially multiple APP2 segments.
 * Returns undefined if no ICC segments were found.
 */
function assembleICCProfile(
  segments: Map<number, Uint8Array>,
  totalSegments: number,
): Uint8Array | undefined {
  if (segments.size === 0) return undefined;

  // Single segment (common case)
  if (totalSegments === 1) {
    return new Uint8Array(segments.get(1)!);
  }

  // Multiple segments — concatenate in order
  const parts: Uint8Array[] = [];
  for (let i = 1; i <= totalSegments; i++) {
    const part = segments.get(i);
    if (!part) return undefined; // incomplete profile, skip
    parts.push(part);
  }
  const totalLength = parts.reduce((sum, p) => sum + p.length, 0);
  const result = new Uint8Array(totalLength);
  let writeOffset = 0;
  for (const part of parts) {
    result.set(part, writeOffset);
    writeOffset += part.length;
  }
  return result;
}
