import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import type { ColorSpace } from './colors.ts';
import { colorSpaceKey } from './colors.ts';
import type { PDFContext } from './pdf-context.ts';
import type { ColorStop } from './pdf-function.ts';
import { buildStopsFunction, verifyStops } from './pdf-function.ts';
import { PDFResource } from './pdf-resource.ts';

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
   * points. Defaults to `[true, true]`.
   */
  extend?: readonly [start: boolean, end: boolean];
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
   * circles. Defaults to `[true, true]`.
   */
  extend?: readonly [start: boolean, end: boolean];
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
  private readonly _colorSpace: ColorSpace;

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
    this._shadingType = shadingType;
    // Deep copy coords and stops to prevent external mutation from
    // invalidating the key
    this._coords = [...options.coords];
    this._stops = options.stops.map((stop) => ({
      offset: stop.offset,
      color: { colorSpace: stop.color.colorSpace, components: [...stop.color.components] },
    }));
    this._extend = options.extend ? [...options.extend] : [true, true];
    this._colorSpace = this._stops[0].color.colorSpace;
    this.key = `shading:${this.computeKey()}`;
  }

  override register(context: PDFContext): PDFRef {
    const dict = PDFDict.of({
      ShadingType: this._shadingType,
      Coords: PDFArray.of(this._coords),
      Function: buildStopsFunction(this._stops),
      Extend: PDFArray.of(this._extend),
    });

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
