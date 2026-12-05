/**
 * The EXIF orientation of an image. The value tells how to transform
 * the stored image to show it upright:
 *
 * - 1: no change
 * - 2: mirror horizontally
 * - 3: rotate by 180°
 * - 4: mirror vertically
 * - 5: mirror horizontally, then rotate by 90° counterclockwise
 * - 6: rotate by 90° clockwise
 * - 7: mirror horizontally, then rotate by 90° clockwise
 * - 8: rotate by 90° counterclockwise
 */
export type ImageOrientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/**
 * Metadata extracted from the first IFD of an EXIF block. Tags that
 * are missing or have an unexpected type are left out.
 */
export type ExifInfo = {
  /** Pixels per `resolutionUnit` along the stored image width. */
  xResolution?: number;
  /** Pixels per `resolutionUnit` along the stored image height. */
  yResolution?: number;
  /**
   * Unit of `xResolution` and `yResolution`: 1 = no unit (aspect ratio
   * only), 2 = inches, 3 = centimeters. Inches if missing.
   */
  resolutionUnit?: number;
  orientation?: ImageOrientation;
};

const TAG_ORIENTATION = 0x0112;
const TAG_X_RESOLUTION = 0x011a;
const TAG_Y_RESOLUTION = 0x011b;
const TAG_RESOLUTION_UNIT = 0x0128;

const TYPE_SHORT = 3;
const TYPE_LONG = 4;
const TYPE_RATIONAL = 5;

/**
 * Reads resolution and orientation from EXIF data, i.e. the TIFF
 * structure that follows the `Exif\0\0` signature in a JPEG APP1
 * segment.
 *
 * Never throws. Returns `undefined` if the data cannot be read, and an
 * empty object if it is valid but contains none of the tags.
 */
export function parseExif(data: Uint8Array): ExifInfo | undefined {
  try {
    return readIfd0(new DataView(data.buffer, data.byteOffset, data.byteLength));
  } catch {
    // Out-of-bounds reads on broken data end up here
    return undefined;
  }
}

function readIfd0(view: DataView): ExifInfo | undefined {
  const byteOrder = view.getUint16(0);
  if (byteOrder !== 0x4949 && byteOrder !== 0x4d4d) return undefined;
  const littleEndian = byteOrder === 0x4949;
  if (view.getUint16(2, littleEndian) !== 42) return undefined;

  const ifdOffset = view.getUint32(4, littleEndian);
  const entryCount = view.getUint16(ifdOffset, littleEndian);
  const info: ExifInfo = {};

  for (let i = 0; i < entryCount; i++) {
    const entry = ifdOffset + 2 + i * 12;
    const tag = view.getUint16(entry, littleEndian);
    const type = view.getUint16(entry + 2, littleEndian);
    const count = view.getUint32(entry + 4, littleEndian);
    if (count !== 1) continue;

    if (tag === TAG_ORIENTATION) {
      const value = readInteger(view, entry + 8, type, littleEndian);
      if (isOrientation(value)) info.orientation = value;
    } else if (tag === TAG_RESOLUTION_UNIT) {
      info.resolutionUnit = readInteger(view, entry + 8, type, littleEndian);
    } else if (tag === TAG_X_RESOLUTION) {
      info.xResolution = readRational(view, entry + 8, type, littleEndian);
    } else if (tag === TAG_Y_RESOLUTION) {
      info.yResolution = readRational(view, entry + 8, type, littleEndian);
    }
  }
  return info;
}

function isOrientation(value: number | undefined): value is ImageOrientation {
  return value !== undefined && value >= 1 && value <= 8;
}

function readInteger(view: DataView, offset: number, type: number, littleEndian: boolean): number | undefined {
  if (type === TYPE_SHORT) return view.getUint16(offset, littleEndian);
  if (type === TYPE_LONG) return view.getUint32(offset, littleEndian);
  return undefined;
}

function readRational(view: DataView, offset: number, type: number, littleEndian: boolean): number | undefined {
  if (type !== TYPE_RATIONAL) return undefined;
  // Rationals do not fit into the entry, which holds an offset instead
  const valueOffset = view.getUint32(offset, littleEndian);
  // Skip only this tag, so that a valid orientation is not lost
  if (valueOffset + 8 > view.byteLength) return undefined;
  const numerator = view.getUint32(valueOffset, littleEndian);
  const denominator = view.getUint32(valueOffset + 4, littleEndian);
  if (denominator === 0) return undefined;
  return numerator / denominator;
}
