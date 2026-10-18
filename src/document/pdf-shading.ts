import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import type { ColorSpace } from './colors.ts';
import { colorSpaceKey } from './colors.ts';
import { ContentStream } from './content-stream.ts';
import { ExtGState } from './ext-gstate.ts';
import type { PDFContext } from './pdf-context.ts';
import { PDFFormXObject } from './pdf-form-xobject.ts';
import type { ColorStop } from './pdf-function.ts';
import { buildStopsFunction, verifyStops } from './pdf-function.ts';
import { PDFResource } from './pdf-resource.ts';

/**
 * How a gradient continues beyond its start and end: `'pad'` extends
 * the colors of the first and last stop (as configured by `extend`),
 * `'repeat'` repeats the gradient, and `'reflect'` repeats it in
 * alternating directions.
 */
export type SpreadMethod = 'pad' | 'repeat' | 'reflect';

// Limits the size of the function that implements a repeating gradient
const MAX_REPETITIONS = 1000;

/**
 * Options for creating an axial (linear gradient) shading.
 */
export type AxialShadingOptions = {
  /**
   * The coordinates `[x0, y0, x1, y1]` of the gradient axis, extending
   * from the starting point x0,y0 to the ending point x1,y1, in user
   * space units.
   */
  coords: readonly [x0: number, y0: number, x1: number, y1: number];

  /**
   * The color stops of the gradient. At least one stop is required, and
   * all stops must use the same color space. Offsets must be
   * non-decreasing and in the range [0, 1].
   */
  stops: readonly ColorStop[];

  /**
   * Whether to extend the gradient beyond its starting and ending
   * points. Defaults to `[true, true]`. Only supported with the spread
   * method `'pad'`.
   */
  extend?: readonly [start: boolean, end: boolean];

  /**
   * How the gradient continues beyond its starting and ending
   * points. Defaults to `'pad'`. The spread methods `'repeat'` and
   * `'reflect'` require a `bbox`, and the gradient is repeated until it
   * covers that area.
   */
  spread?: SpreadMethod;

  /**
   * The bounding box `[xMin, yMin, xMax, yMax]` of the shading in
   * shading space, i.e. in user space when painted with
   * `paintShading()`, or in pattern space when used in a shading
   * pattern. Painting is clipped to this area. Required for the spread
   * methods `'repeat'` and `'reflect'` and for stops with an opacity.
   * Since not all viewers honor the bbox, clip to it explicitly when
   * painting the shading with `paintShading()`.
   *
   * PDF key: `BBox`
   */
  bbox?: readonly [xMin: number, yMin: number, xMax: number, yMax: number];
};

/**
 * Options for creating a radial (radial gradient) shading.
 */
export type RadialShadingOptions = {
  /**
   * The coordinates `[x0, y0, r0, x1, y1, r1]` of the starting circle
   * with center x0,y0 and radius r0, and the ending circle with center
   * x1,y1 and radius r1, in user space units.
   */
  coords: readonly [x0: number, y0: number, r0: number, x1: number, y1: number, r1: number];

  /**
   * The color stops of the gradient. At least one stop is required, and
   * all stops must use the same color space. Offsets must be
   * non-decreasing and in the range [0, 1].
   */
  stops: readonly ColorStop[];

  /**
   * Whether to extend the gradient beyond its starting and ending
   * circles. Defaults to `[true, true]`. Only supported with the spread
   * method `'pad'`.
   */
  extend?: readonly [start: boolean, end: boolean];

  /**
   * How the gradient continues beyond its starting and ending
   * circles. Defaults to `'pad'`. The spread methods `'repeat'` and
   * `'reflect'` require a `bbox`, and the gradient is repeated until it
   * covers that area. For radial gradients, one circle must lie inside the other.
   */
  spread?: SpreadMethod;

  /**
   * The bounding box `[xMin, yMin, xMax, yMax]` of the shading in
   * shading space, i.e. in user space when painted with
   * `paintShading()`, or in pattern space when used in a shading
   * pattern. Painting is clipped to this area. Required for the spread
   * methods `'repeat'` and `'reflect'` and for stops with an opacity.
   * Since not all viewers honor the bbox, clip to it explicitly when
   * painting the shading with `paintShading()`.
   *
   * PDF key: `BBox`
   */
  bbox?: readonly [xMin: number, yMin: number, xMax: number, yMax: number];
};

/**
 * Represents a smooth gradient shading in a PDF document. A shading can
 * be painted directly with `paintShading()`, filling the current
 * clipping region, or used as a fill or stroke color via a shading
 * pattern.
 *
 * See PDF 1.7, Section 4.6.3
 */
export class PDFShading extends PDFResource {
  override readonly key: string;
  private readonly _shadingType: 2 | 3;
  private readonly _coords: readonly number[];
  private readonly _stops: readonly ColorStop[];
  private readonly _extend: readonly [boolean, boolean];
  private readonly _spread: SpreadMethod;
  private readonly _bbox?: readonly [number, number, number, number];
  private readonly _domain: readonly [number, number];
  private readonly _colorSpace: ColorSpace;
  private _opacityMask?: ExtGState;

  /**
   * Creates an axial shading, a gradient that varies along a line
   * between two points (a linear gradient).
   *
   * @param options The options for the axial shading.
   * @returns A new PDFShading instance.
   */
  static axial(options: AxialShadingOptions): PDFShading {
    return new PDFShading(2, options);
  }

  /**
   * Creates a radial shading, a gradient that varies between two
   * circles (a radial gradient).
   *
   * @param options The options for the radial shading.
   * @returns A new PDFShading instance.
   */
  static radial(options: RadialShadingOptions): PDFShading {
    return new PDFShading(3, options);
  }

  private constructor(shadingType: 2 | 3, options: AxialShadingOptions | RadialShadingOptions) {
    super();
    // Validate eagerly so that errors surface at creation time
    verifyStops(options.stops);
    verifyCoords(options.coords);
    if (shadingType === 3) {
      const [, , r0, , , r1] = (options as RadialShadingOptions).coords;
      if (r0 < 0 || r1 < 0) {
        throw new TypeError('Shading radii must be non-negative');
      }
    }
    const spread = options.spread ?? 'pad';
    if (options.bbox) {
      verifyBBox(options.bbox);
    }
    if (spread !== 'pad') {
      if (!options.bbox) {
        throw new TypeError(`The spread method '${spread}' requires a bbox`);
      }
      if (options.extend) {
        throw new TypeError(`The extend option is not supported with the spread method '${spread}'`);
      }
    }
    if (!options.bbox && options.stops.some((stop) => (stop.opacity ?? 1) < 1)) {
      throw new TypeError('Stops with an opacity require a bbox');
    }
    this._shadingType = shadingType;
    // Deep copy coords and stops to prevent external mutation from
    // invalidating the key
    this._coords = [...options.coords];
    this._stops = options.stops.map((stop) => ({
      offset: stop.offset,
      color: { colorSpace: stop.color.colorSpace, components: [...stop.color.components] },
      ...(stop.opacity !== undefined ? { opacity: stop.opacity } : {}),
    }));
    this._extend = options.extend ? [...options.extend] : [true, true];
    this._spread = spread;
    this._bbox = options.bbox ? [...options.bbox] : undefined;
    this._domain = this._bbox && spread !== 'pad' ? computeDomain(shadingType, this._coords, this._bbox) : [0, 1];
    this._colorSpace = this._stops[0].color.colorSpace;
    this.key = `shading:${this.computeKey()}`;
  }

  /**
   * A graphics state with a soft mask that applies the opacities of the
   * stops, or `undefined` if all stops are opaque. Set it before
   * painting the shading or a shape filled with a pattern of this
   * shading. The mask is placed in the coordinate system that is in
   * effect when the graphics state is set, which must match the
   * shading space. For `paintShading()`, this is the current user
   * space. For a pattern, it is the pattern space, which the pattern
   * matrix maps to the default coordinate system of the page (or of
   * the form XObject that uses it), regardless of the current
   * transformation. In that case, set the mask while no other
   * transformation is in effect, after applying the pattern matrix.
   */
  get opacityMask(): ExtGState | undefined {
    if (!this._opacityMask && this._bbox && this._stops.some((stop) => (stop.opacity ?? 1) < 1)) {
      // A luminosity mask turns the gray levels of this shading into alpha values
      const maskShading = new PDFShading(this._shadingType, {
        coords: this._coords as RadialShadingOptions['coords'],
        stops: this._stops.map((stop) => ({
          offset: stop.offset,
          color: { colorSpace: 'DeviceGray', components: [stop.opacity ?? 1] },
        })),
        ...(this._spread === 'pad' ? { extend: this._extend } : {}),
        spread: this._spread,
        bbox: this._bbox,
      });
      const group = new PDFFormXObject({
        bbox: [...this._bbox],
        group: { colorSpace: 'DeviceGray' },
        contentStream: new ContentStream().paintShading(maskShading),
      });
      this._opacityMask = new ExtGState({ softMask: { type: 'Luminosity', group } });
    }
    return this._opacityMask;
  }

  override register(context: PDFContext): PDFRef {
    const [t0, t1] = this._domain;
    const repeated = t0 !== 0 || t1 !== 1;
    // Shift the domain by an even integer to keep the numbers in the PDF
    // small, this preserves the phase of repeated and reflected gradients
    const shift = 2 * Math.floor(t0 / 2);
    const domain = [t0 - shift, t1 - shift] as const;
    const stopsFunction = buildStopsFunction(this._stops);
    const dict = PDFDict.of({
      ShadingType: this._shadingType,
      Coords: PDFArray.of(repeated ? coordsAt(this._coords, t0, t1) : this._coords),
      Function: repeated
        ? buildSpreadFunction(context.addObject(stopsFunction), domain, this._spread === 'reflect')
        : stopsFunction,
      Extend: PDFArray.of(this._extend),
    });
    if (repeated) {
      dict.set('Domain', PDFArray.of(domain));
    }
    if (this._bbox) {
      dict.set('BBox', PDFArray.of(this._bbox));
    }

    if (typeof this._colorSpace === 'string') {
      dict.set('ColorSpace', this._colorSpace);
    } else {
      // register() returns a ref to the [/ICCBased <stream-ref>] array
      const arrayRef = context.registerResource(this._colorSpace);
      dict.set('ColorSpace', arrayRef);
    }

    return context.addObject(dict);
  }

  /**
   * Computes a unique key based on the options for deduplication.
   */
  private computeKey(): string {
    const stops = this._stops.map((stop) => [stop.offset, ...stop.color.components]);
    return [
      this._shadingType,
      colorSpaceKey(this._colorSpace),
      JSON.stringify(this._coords),
      JSON.stringify(stops),
      JSON.stringify(this._extend),
      this._spread,
      this._bbox ? JSON.stringify(this._bbox) : '',
    ].join(':');
  }
}

function verifyCoords(coords: readonly number[]): void {
  for (const value of coords) {
    if (!Number.isFinite(value)) {
      throw new TypeError(`Shading coords must be finite numbers, got ${value}`);
    }
  }
}

function verifyBBox(bbox: readonly number[]): void {
  verifyCoords(bbox);
  const [xMin, yMin, xMax, yMax] = bbox;
  if (xMin > xMax || yMin > yMax) {
    throw new TypeError('Shading bbox must be given as [xMin, yMin, xMax, yMax]');
  }
}

/**
 * Computes the range of the parametric variable `t` that is needed for
 * a repeated gradient to cover the bounding box. The gradient's axis
 * spans the range [0, 1].
 */
function computeDomain(
  shadingType: 2 | 3,
  coords: readonly number[],
  bbox: readonly [number, number, number, number],
): [number, number] {
  const [xMin, yMin, xMax, yMax] = bbox;
  const corners = [
    [xMin, yMin],
    [xMax, yMin],
    [xMin, yMax],
    [xMax, yMax],
  ];
  let t0: number;
  let t1: number;
  if (shadingType === 2) {
    // Project the corners onto the axis, parts of the axis outside the
    // bbox are not painted and need no repetitions
    const [x0, y0, x1, y1] = coords;
    const [dx, dy] = [x1 - x0, y1 - y0];
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) {
      throw new TypeError('A repeated axial gradient requires distinct start and end points');
    }
    const ts = corners.map(([x, y]) => ((x - x0) * dx + (y - y0) * dy) / len2);
    t0 = Math.min(...ts);
    t1 = Math.max(...ts);
  } else {
    // With one circle inside the other, the circles are nested. On the
    // growing side, find the circle that contains all corners, on the
    // shrinking side, continue down to radius zero.
    const [x0, y0, r0, x1, y1, r1] = coords;
    const [dx, dy, dr] = [x1 - x0, y1 - y0, r1 - r0];
    const a = dr * dr - dx * dx - dy * dy;
    if (a <= 0) {
      throw new TypeError('A repeated radial gradient requires one circle to lie inside the other');
    }
    // A corner q (relative to the start center) lies inside the circle
    // at t if a*t^2 + 2*b*t + c >= 0
    const roots = corners.flatMap(([x, y]) => {
      const [qx, qy] = [x - x0, y - y0];
      const b = r0 * dr + qx * dx + qy * dy;
      const c = r0 * r0 - qx * qx - qy * qy;
      const disc = b * b - a * c;
      return disc < 0 ? [] : [(-b - Math.sqrt(disc)) / a, (-b + Math.sqrt(disc)) / a];
    });
    if (dr > 0) {
      t0 = -r0 / dr;
      t1 = Math.max(1, ...roots);
    } else {
      t0 = Math.min(0, ...roots);
      t1 = -r0 / dr;
    }
  }
  const repetitions = Math.ceil(t1) - Math.floor(t0);
  if (repetitions > MAX_REPETITIONS) {
    throw new TypeError(
      `The gradient would have to be repeated ${repetitions} times to cover the bbox, the maximum is ${MAX_REPETITIONS}`,
    );
  }
  return [t0, t1];
}

/**
 * Returns the coords of the gradient at the parameters `t0` and `t1`,
 * where the original coords correspond to the parameters 0 and 1.
 */
function coordsAt(coords: readonly number[], t0: number, t1: number): number[] {
  const at = (t: number) =>
    coords.slice(0, coords.length / 2).map((v, i) => v + t * (coords[i + coords.length / 2] - v));
  const result = [...at(t0), ...at(t1)];
  if (coords.length === 6) {
    // Avoid negative radii from rounding errors
    result[2] = Math.max(0, result[2]);
    result[5] = Math.max(0, result[5]);
  }
  return result;
}

/**
 * Builds a stitching function over the given domain that repeats the
 * stops function for every unit interval, mirroring every other
 * repetition when `reflect` is set.
 */
function buildSpreadFunction(stopsFunction: PDFRef, domain: readonly [number, number], reflect: boolean): PDFDict {
  const [t0, t1] = domain;
  const functions: PDFRef[] = [];
  const bounds: number[] = [];
  const encode: number[] = [];
  for (let k = Math.floor(t0); k < t1; k++) {
    const lo = Math.max(k, t0);
    const hi = Math.min(k + 1, t1);
    if (hi <= lo) continue;
    const mirrored = reflect && Math.abs(k % 2) === 1;
    if (functions.length > 0) bounds.push(lo);
    functions.push(stopsFunction);
    encode.push(...(mirrored ? [1 - (lo - k), 1 - (hi - k)] : [lo - k, hi - k]));
  }
  return PDFDict.of({
    FunctionType: 3,
    Domain: PDFArray.of(domain),
    Functions: PDFArray.of(functions),
    Bounds: PDFArray.of(bounds),
    Encode: PDFArray.of(encode),
  });
}
