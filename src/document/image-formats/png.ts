import { deflate, inflate } from 'pako';

import type { ImageResolution } from './resolution.ts';
import { resolutionFromMetric } from './resolution.ts';

/**
 * Information extracted from a PNG file.
 */
export type PngInfo = {
  width: number;
  height: number;
  /** Number of color components: 1 (grayscale) or 3 (RGB). */
  numComponents: 1 | 3;
  bitsPerComponent: number;
  imageData: Uint8Array;
  alphaData?: Uint8Array;
  /** Raw ICC profile data extracted from the iCCP chunk, if present. */
  iccProfile?: Uint8Array;
  /** Resolution in dpi from the pHYs chunk, if present and plausible. */
  resolution?: ImageResolution;
};

const CM_PER_METER = 100;

/** PNG color types */
const PNG_COLOR_TYPE_GRAYSCALE = 0;
const PNG_COLOR_TYPE_RGB = 2;
const PNG_COLOR_TYPE_PALETTE = 3;
const PNG_COLOR_TYPE_GRAYSCALE_ALPHA = 4;
const PNG_COLOR_TYPE_RGBA = 6;

/** PNG signature bytes */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Parses PNG file to extract image data suitable for PDF embedding.
 *
 * PNG files consist of chunks, each with a 4-byte length, 4-byte type,
 * data, and 4-byte CRC. The IHDR chunk contains image metadata,
 * IDAT chunks contain the compressed image data, and PLTE contains
 * the palette for indexed color images.
 */
export function parsePng(data: Uint8Array): PngInfo {
  // Verify PNG signature
  if (data.byteLength < 8) {
    throw new Error('Invalid PNG: file too short');
  }
  for (let i = 0; i < 8; i++) {
    if (data[i] !== PNG_SIGNATURE[i]) {
      throw new Error('Invalid PNG: missing signature');
    }
  }

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let hasIHDR = false;
  const idatChunks: Uint8Array[] = [];
  let palette: Uint8Array | undefined;
  let iccProfile: Uint8Array | undefined;
  let resolution: ImageResolution | undefined;

  // Parse chunks
  while (offset < view.byteLength) {
    if (offset + 8 > view.byteLength) {
      throw new Error('Invalid PNG: unexpected end of data');
    }

    const length = view.getUint32(offset);
    const type = String.fromCharCode(data[offset + 4], data[offset + 5], data[offset + 6], data[offset + 7]);
    offset += 8;

    if (offset + length + 4 > view.byteLength) {
      throw new Error('Invalid PNG: chunk extends beyond file');
    }

    const chunkData = data.subarray(offset, offset + length);
    offset += length + 4; // Skip data and CRC

    if (type === 'IHDR') {
      if (length < 13) {
        throw new Error('Invalid PNG: IHDR chunk too short');
      }
      const ihdrView = new DataView(chunkData.buffer, chunkData.byteOffset, chunkData.byteLength);
      width = ihdrView.getUint32(0);
      height = ihdrView.getUint32(4);
      bitDepth = ihdrView.getUint8(8);
      colorType = ihdrView.getUint8(9);
      const compressionMethod = ihdrView.getUint8(10);
      const filterMethod = ihdrView.getUint8(11);
      const interlaceMethod = ihdrView.getUint8(12);

      if (compressionMethod !== 0) {
        throw new Error('Invalid PNG: unsupported compression method');
      }
      if (filterMethod !== 0) {
        throw new Error('Invalid PNG: unsupported filter method');
      }
      if (interlaceMethod !== 0) {
        throw new Error('Unsupported PNG: interlaced images are not supported');
      }

      hasIHDR = true;
    } else if (type === 'PLTE') {
      palette = new Uint8Array(chunkData);
    } else if (type === 'iCCP') {
      // iCCP chunk: profile name (null-terminated), compression method (1 byte),
      // followed by zlib-compressed ICC profile data
      let nameEnd = 0;
      while (nameEnd < chunkData.length && chunkData[nameEnd] !== 0) nameEnd++;
      // Skip profile name + null terminator + compression method byte
      const compressedProfile = chunkData.subarray(nameEnd + 2);
      iccProfile = inflate(compressedProfile);
    } else if (type === 'pHYs' && length === 9) {
      // pHYs chunk: pixels per unit X (4 bytes), Y (4 bytes), unit (1 byte).
      // Unit 1 = meter, unit 0 = aspect ratio only.
      const physView = new DataView(chunkData.buffer, chunkData.byteOffset, chunkData.byteLength);
      if (physView.getUint8(8) === 1) {
        resolution = resolutionFromMetric(physView.getUint32(0) / CM_PER_METER, physView.getUint32(4) / CM_PER_METER);
      }
    } else if (type === 'IDAT') {
      idatChunks.push(new Uint8Array(chunkData));
    } else if (type === 'IEND') {
      break;
    }
  }

  if (!hasIHDR) {
    throw new Error('Invalid PNG: IHDR chunk not found');
  }

  if (idatChunks.length === 0) {
    throw new Error('Invalid PNG: no IDAT chunks found');
  }

  // Concatenate IDAT chunks and decompress
  const compressedData = concatenateArrays(idatChunks);
  const decompressedData = inflate(compressedData);

  // Process based on color type
  const info = processPixelData(width, height, bitDepth, colorType, decompressedData, palette);
  if (iccProfile) {
    info.iccProfile = iccProfile;
  }
  if (resolution) {
    info.resolution = resolution;
  }
  return info;
}

/**
 * Concatenates multiple Uint8Arrays into one.
 */
function concatenateArrays(arrays: Uint8Array[]): Uint8Array {
  const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }
  return result;
}

/**
 * Processes decompressed PNG pixel data and separates color and alpha channels.
 * Applies PNG filter reversal and prepares data for PDF embedding.
 */
function processPixelData(
  width: number,
  height: number,
  bitDepth: number,
  colorType: number,
  decompressedData: Uint8Array,
  palette?: Uint8Array,
): PngInfo {
  // Determine bytes per pixel and number of color components
  let bytesPerPixel: number;
  let numComponents: 1 | 3;
  let hasAlpha = false;

  switch (colorType) {
    case PNG_COLOR_TYPE_GRAYSCALE:
      bytesPerPixel = Math.ceil(bitDepth / 8);
      numComponents = 1;
      break;
    case PNG_COLOR_TYPE_RGB:
      bytesPerPixel = 3 * Math.ceil(bitDepth / 8);
      numComponents = 3;
      break;
    case PNG_COLOR_TYPE_PALETTE:
      if (!palette) {
        throw new Error('Invalid PNG: palette required for indexed color');
      }
      bytesPerPixel = 1; // Index into palette
      numComponents = 3; // Will expand palette to RGB
      break;
    case PNG_COLOR_TYPE_GRAYSCALE_ALPHA:
      bytesPerPixel = 2 * Math.ceil(bitDepth / 8);
      numComponents = 1;
      hasAlpha = true;
      break;
    case PNG_COLOR_TYPE_RGBA:
      bytesPerPixel = 4 * Math.ceil(bitDepth / 8);
      numComponents = 3;
      hasAlpha = true;
      break;
    default:
      throw new Error(`Unsupported PNG color type: ${colorType}`);
  }

  // Calculate scanline size (includes filter byte)
  const bitsPerPixel = getBitsPerPixel(colorType, bitDepth);
  const scanlineBytes = Math.ceil((width * bitsPerPixel) / 8);
  const scanlineWithFilter = scanlineBytes + 1;

  if (decompressedData.length < height * scanlineWithFilter) {
    throw new Error('Invalid PNG: decompressed data too short');
  }

  // Reverse PNG filters and extract pixel data
  const unfilteredData = reverseFilters(decompressedData, height, bytesPerPixel, scanlineBytes);

  // Handle palette expansion
  if (colorType === PNG_COLOR_TYPE_PALETTE) {
    return processPaletteImage(width, height, bitDepth, unfilteredData, palette!);
  }

  // Separate alpha channel if present
  if (hasAlpha) {
    return separateAlphaChannel(width, height, bitDepth, colorType, numComponents, unfilteredData);
  }

  // Add filter bytes and compress for PDF
  const dataWithFilters = addFilterBytes(unfilteredData, height, scanlineBytes);
  const imageData = deflate(dataWithFilters);

  return {
    width,
    height,
    numComponents,
    bitsPerComponent: bitDepth,
    imageData,
  };
}

/**
 * Gets the bits per pixel for a given color type and bit depth.
 */
function getBitsPerPixel(colorType: number, bitDepth: number): number {
  switch (colorType) {
    case PNG_COLOR_TYPE_GRAYSCALE:
      return bitDepth;
    case PNG_COLOR_TYPE_RGB:
      return bitDepth * 3;
    case PNG_COLOR_TYPE_PALETTE:
      return bitDepth;
    case PNG_COLOR_TYPE_GRAYSCALE_ALPHA:
      return bitDepth * 2;
    case PNG_COLOR_TYPE_RGBA:
      return bitDepth * 4;
    default:
      throw new Error(`Unknown color type: ${colorType}`);
  }
}

/**
 * Reverses PNG filters to recover original pixel data.
 */
function reverseFilters(data: Uint8Array, height: number, bytesPerPixel: number, scanlineBytes: number): Uint8Array {
  const result = new Uint8Array(height * scanlineBytes);
  const scanlineWithFilter = scanlineBytes + 1;

  for (let y = 0; y < height; y++) {
    const filterType = data[y * scanlineWithFilter];
    const srcOffset = y * scanlineWithFilter + 1;
    const dstOffset = y * scanlineBytes;

    for (let x = 0; x < scanlineBytes; x++) {
      const raw = data[srcOffset + x];
      const a = x >= bytesPerPixel ? result[dstOffset + x - bytesPerPixel] : 0;
      const b = y > 0 ? result[dstOffset - scanlineBytes + x] : 0;
      const c = x >= bytesPerPixel && y > 0 ? result[dstOffset - scanlineBytes + x - bytesPerPixel] : 0;

      let value: number;
      switch (filterType) {
        case 0: // None
          value = raw;
          break;
        case 1: // Sub
          value = (raw + a) & 0xff;
          break;
        case 2: // Up
          value = (raw + b) & 0xff;
          break;
        case 3: // Average
          value = (raw + Math.floor((a + b) / 2)) & 0xff;
          break;
        case 4: // Paeth
          value = (raw + paethPredictor(a, b, c)) & 0xff;
          break;
        default:
          throw new Error(`Unknown PNG filter type: ${filterType}`);
      }
      result[dstOffset + x] = value;
    }
  }

  return result;
}

/**
 * Paeth predictor function for PNG filter type 4.
 */
function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Adds filter bytes (type 0 = None) back to pixel data for PDF predictor.
 */
function addFilterBytes(data: Uint8Array, height: number, scanlineBytes: number): Uint8Array {
  const result = new Uint8Array(height * (scanlineBytes + 1));
  for (let y = 0; y < height; y++) {
    result[y * (scanlineBytes + 1)] = 0; // Filter type None
    result.set(data.subarray(y * scanlineBytes, (y + 1) * scanlineBytes), y * (scanlineBytes + 1) + 1);
  }
  return result;
}

/**
 * Processes a palette-based PNG image, expanding it to RGB.
 */
function processPaletteImage(
  width: number,
  height: number,
  bitDepth: number,
  pixelData: Uint8Array,
  palette: Uint8Array,
): PngInfo {
  const rgbScanlineBytes = width * 3;
  const imageData = new Uint8Array(height * (rgbScanlineBytes + 1));

  const srcScanlineBytes = Math.ceil((width * bitDepth) / 8);

  for (let y = 0; y < height; y++) {
    imageData[y * (rgbScanlineBytes + 1)] = 0; // Filter type None
    const dstOffset = y * (rgbScanlineBytes + 1) + 1;
    const srcOffset = y * srcScanlineBytes;

    for (let x = 0; x < width; x++) {
      const index = getPixelIndex(pixelData, srcOffset, x, bitDepth);
      const paletteOffset = index * 3;
      if (paletteOffset + 2 >= palette.length) {
        throw new Error('Invalid PNG: palette index out of bounds');
      }
      imageData[dstOffset + x * 3] = palette[paletteOffset];
      imageData[dstOffset + x * 3 + 1] = palette[paletteOffset + 1];
      imageData[dstOffset + x * 3 + 2] = palette[paletteOffset + 2];
    }
  }

  return {
    width,
    height,
    numComponents: 3,
    bitsPerComponent: 8,
    imageData: deflate(imageData),
  };
}

/**
 * Gets the palette index for a pixel in indexed color mode.
 */
function getPixelIndex(data: Uint8Array, scanlineOffset: number, x: number, bitDepth: number): number {
  if (bitDepth === 8) {
    return data[scanlineOffset + x];
  }
  const pixelsPerByte = 8 / bitDepth;
  const byteIndex = Math.floor(x / pixelsPerByte);
  const bitOffset = (pixelsPerByte - 1 - (x % pixelsPerByte)) * bitDepth;
  const mask = (1 << bitDepth) - 1;
  return (data[scanlineOffset + byteIndex] >> bitOffset) & mask;
}

/**
 * Separates the alpha channel from pixel data for images with transparency.
 */
function separateAlphaChannel(
  width: number,
  height: number,
  bitDepth: number,
  colorType: number,
  numComponents: 1 | 3,
  pixelData: Uint8Array,
): PngInfo {
  const bytesPerComponent = Math.ceil(bitDepth / 8);
  const isGrayscale = colorType === PNG_COLOR_TYPE_GRAYSCALE_ALPHA;
  const srcBytesPerPixel = isGrayscale ? 2 * bytesPerComponent : 4 * bytesPerComponent;
  const colorBytesPerPixel = isGrayscale ? bytesPerComponent : 3 * bytesPerComponent;

  const colorScanlineBytes = width * colorBytesPerPixel;
  const alphaScanlineBytes = width * bytesPerComponent;

  const imageData = new Uint8Array(height * (colorScanlineBytes + 1));
  const alphaData = new Uint8Array(height * (alphaScanlineBytes + 1));

  const srcScanlineBytes = width * srcBytesPerPixel;

  for (let y = 0; y < height; y++) {
    // Filter type None for both
    imageData[y * (colorScanlineBytes + 1)] = 0;
    alphaData[y * (alphaScanlineBytes + 1)] = 0;

    const srcOffset = y * srcScanlineBytes;
    const colorDstOffset = y * (colorScanlineBytes + 1) + 1;
    const alphaDstOffset = y * (alphaScanlineBytes + 1) + 1;

    for (let x = 0; x < width; x++) {
      const srcPixelOffset = srcOffset + x * srcBytesPerPixel;

      if (isGrayscale) {
        // Copy gray value
        for (let b = 0; b < bytesPerComponent; b++) {
          imageData[colorDstOffset + x * bytesPerComponent + b] = pixelData[srcPixelOffset + b];
        }
        // Copy alpha value
        for (let b = 0; b < bytesPerComponent; b++) {
          alphaData[alphaDstOffset + x * bytesPerComponent + b] = pixelData[srcPixelOffset + bytesPerComponent + b];
        }
      } else {
        // Copy RGB values
        for (let b = 0; b < 3 * bytesPerComponent; b++) {
          imageData[colorDstOffset + x * 3 * bytesPerComponent + b] = pixelData[srcPixelOffset + b];
        }
        // Copy alpha value
        for (let b = 0; b < bytesPerComponent; b++) {
          alphaData[alphaDstOffset + x * bytesPerComponent + b] = pixelData[srcPixelOffset + 3 * bytesPerComponent + b];
        }
      }
    }
  }

  return {
    width,
    height,
    numComponents,
    bitsPerComponent: bitDepth,
    imageData: deflate(imageData),
    alphaData: deflate(alphaData),
  };
}
