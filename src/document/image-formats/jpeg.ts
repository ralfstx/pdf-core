import type { DeviceColorSpace } from '../color-space.ts';

/**
 * Information extracted from a JPEG header.
 */
export type JpegInfo = {
  width: number;
  height: number;
  colorSpace: DeviceColorSpace;
  bitsPerComponent: number;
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

      let colorSpace: DeviceColorSpace;
      if (numComponents === 1) {
        colorSpace = 'DeviceGray';
      } else if (numComponents === 3) {
        colorSpace = 'DeviceRGB';
      } else if (numComponents === 4) {
        colorSpace = 'DeviceCMYK';
      } else {
        throw new Error(`Unsupported JPEG color components: ${numComponents}`);
      }

      return { width, height, colorSpace, bitsPerComponent };
    }

    // Skip to next segment
    offset += segmentLength;
  }

  throw new Error('Invalid JPEG: SOF marker not found');
}
