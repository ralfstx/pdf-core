/**
 * The resolution of an image in dots per inch, along the stored pixel
 * axes.
 */
export type ImageResolution = {
  /** Dots per inch along the image width. */
  readonly x: number;
  /** Dots per inch along the image height. */
  readonly y: number;
};

const CM_PER_INCH = 2.54;

const MIN_DPI = 10;
const MAX_DPI = 10000;

/**
 * Returns the given dpi values as a resolution, or `undefined` if any
 * of them is implausible.
 */
export function resolutionFrom(x: number, y: number): ImageResolution | undefined {
  if (!isPlausible(x) || !isPlausible(y)) return undefined;
  return { x, y };
}

/**
 * Converts the given values in dots per cm to a resolution in dpi.
 *
 * The result is rounded to whole dpi, since metric values cannot hold
 * common dpi values exactly. For example, 72 dpi is stored as 2835
 * pixels per meter, which converts to 72.009 dpi.
 */
export function resolutionFromMetric(xPerCm: number, yPerCm: number): ImageResolution | undefined {
  return resolutionFrom(Math.round(xPerCm * CM_PER_INCH), Math.round(yPerCm * CM_PER_INCH));
}

function isPlausible(dpi: number): boolean {
  return dpi >= MIN_DPI && dpi <= MAX_DPI;
}
