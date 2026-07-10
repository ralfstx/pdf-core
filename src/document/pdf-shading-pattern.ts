import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import type { PDFContext } from './pdf-context.ts';
import { PDFResource } from './pdf-resource.ts';
import type { PDFShading } from './pdf-shading.ts';

/**
 * Options for creating a shading pattern.
 */
export type ShadingPatternOptions = {
  /**
   * The shading to paint with this pattern.
   */
  shading: PDFShading;

  /**
   * The pattern matrix, specified as six numbers that map pattern space
   * to the default coordinate system of the page. This matrix can be
   * used to translate, scale, rotate, or skew the gradient
   * independently of the shapes that are painted with it.
   */
  matrix?: readonly [a: number, b: number, c: number, d: number, e: number, f: number];
};

/**
 * Represents a shading pattern resource within a PDF document. A
 * shading pattern makes a shading usable as a fill or stroke color via
 * `setFillPattern()` and `setStrokePattern()` on a content stream.
 *
 * See PDF 1.7, Section 4.6.3
 */
export class PDFShadingPattern extends PDFResource {
  override readonly key: string;
  private readonly _shading: PDFShading;
  private readonly _matrix?: readonly [number, number, number, number, number, number];

  constructor(options: ShadingPatternOptions) {
    super();
    if (options.matrix) {
      for (const value of options.matrix) {
        if (!Number.isFinite(value)) {
          throw new TypeError(`Pattern matrix entries must be finite numbers, got ${value}`);
        }
      }
    }
    this._shading = options.shading;
    // Copy the matrix to prevent external mutation from invalidating
    // the key
    this._matrix = options.matrix ? [...options.matrix] : undefined;
    this.key = `pattern:${this._shading.key}:${this._matrix ? JSON.stringify(this._matrix) : ''}`;
  }

  override register(context: PDFContext): PDFRef {
    const dict = PDFDict.of({
      Type: 'Pattern',
      PatternType: 2,
      Shading: context.registerResource(this._shading),
    });
    if (this._matrix) {
      dict.set('Matrix', PDFArray.of(this._matrix));
    }
    return context.addObject(dict);
  }
}
