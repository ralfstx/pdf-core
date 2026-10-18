import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { Color } from './colors.ts';
import { colorSpaceKey, verifyColor } from './colors.ts';

/**
 * A color stop in a gradient.
 */
export type ColorStop = {
  /** The position of the stop within the gradient, in the range [0, 1]. */
  readonly offset: number;
  /** The color at this stop. */
  readonly color: Color;
  /**
   * The opacity at this stop, in the range [0, 1]. Defaults to `1`.
   * PDF shadings are always opaque, an opacity is applied with the
   * soft mask from `PDFShading.opacityMask`.
   */
  readonly opacity?: number;
};

/**
 * Builds a PDF function that maps the domain [0, 1] to color component
 * values by interpolating linearly between the given color stops.
 *
 * For two effective stops, this creates a single exponential
 * interpolation function (type 2). For more stops, the segments between
 * adjacent stops are combined in a stitching function (type 3). Both
 * function types are plain dictionaries that can be embedded directly,
 * e.g. in a shading dictionary.
 *
 * Stops follow SVG gradient semantics: offsets must be non-decreasing,
 * a missing first stop at 0 or last stop at 1 is filled in with the
 * nearest stop's color, and two stops with equal offsets create a hard
 * color transition. A single stop results in a constant function.
 *
 * See PDF 1.7, Sections 3.9.2 and 3.9.3
 *
 * @param stops The color stops. At least one stop is required, and all
 * stops must use the same color space.
 */
export function buildStopsFunction(stops: readonly ColorStop[]): PDFDict {
  verifyStops(stops);

  if (stops.length === 1) {
    return exponentialFunction(stops[0].color, stops[0].color);
  }

  // Build one interpolation segment per pair of adjacent stops,
  // skipping zero-width segments (hard color transitions)
  const padded = padStops(stops);
  const segments: { from: ColorStop; to: ColorStop }[] = [];
  for (let i = 0; i < padded.length - 1; i++) {
    if (padded[i].offset !== padded[i + 1].offset) {
      segments.push({ from: padded[i], to: padded[i + 1] });
    }
  }

  if (segments.length === 1) {
    return exponentialFunction(segments[0].from.color, segments[0].to.color);
  }

  return PDFDict.of({
    FunctionType: 3,
    Domain: PDFArray.of([0, 1]),
    Functions: PDFArray.of(segments.map((segment) => exponentialFunction(segment.from.color, segment.to.color))),
    Bounds: PDFArray.of(segments.slice(1).map((segment) => segment.from.offset)),
    Encode: PDFArray.of(segments.flatMap(() => [0, 1])),
  });
}

/**
 * Verifies gradient color stops. Throws a `TypeError` if no stops are
 * given, an offset or opacity is not in the range [0, 1], offsets are
 * decreasing, a color is invalid, or the stops use different color
 * spaces.
 *
 * @param stops The color stops to verify.
 */
export function verifyStops(stops: readonly ColorStop[]): void {
  if (stops.length === 0) {
    throw new TypeError('At least one color stop is required');
  }
  const csKey = colorSpaceKey(stops[0].color.colorSpace);
  let prevOffset = 0;
  for (const stop of stops) {
    if (!Number.isFinite(stop.offset) || stop.offset < 0 || stop.offset > 1) {
      throw new TypeError(`Stop offset must be in the range [0, 1], got ${stop.offset}`);
    }
    if (stop.offset < prevOffset) {
      throw new TypeError('Stop offsets must be non-decreasing');
    }
    prevOffset = stop.offset;
    if (stop.opacity !== undefined && !(stop.opacity >= 0 && stop.opacity <= 1)) {
      throw new TypeError(`Stop opacity must be in the range [0, 1], got ${stop.opacity}`);
    }
    verifyColor(stop.color);
    if (colorSpaceKey(stop.color.colorSpace) !== csKey) {
      throw new TypeError('All color stops must use the same color space');
    }
  }
}

function padStops(stops: readonly ColorStop[]): ColorStop[] {
  const padded = [...stops];
  if (padded[0].offset > 0) {
    padded.unshift({ offset: 0, color: padded[0].color });
  }
  if (padded[padded.length - 1].offset < 1) {
    padded.push({ offset: 1, color: padded[padded.length - 1].color });
  }
  return padded;
}

function exponentialFunction(c0: Color, c1: Color): PDFDict {
  return PDFDict.of({
    FunctionType: 2,
    Domain: PDFArray.of([0, 1]),
    C0: PDFArray.of(c0.components),
    C1: PDFArray.of(c1.components),
    N: 1,
  });
}
