import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import type { PDFContext } from '../document/pdf-context.ts';
import type { FontStyle, ShapedGlyph, ShapeOptions } from './pdf-font.ts';
import { PDFFont } from './pdf-font.ts';
import type { StandardFontMetrics } from './standard-font-metrics.ts';
import { STANDARD_FONT_METRICS } from './standard-font-metrics.ts';

export type StandardFontName =
  | 'Courier'
  | 'Courier-Oblique'
  | 'Courier-Bold'
  | 'Courier-BoldOblique'
  | 'Helvetica'
  | 'Helvetica-Oblique'
  | 'Helvetica-Bold'
  | 'Helvetica-BoldOblique'
  | 'Times-Roman'
  | 'Times-Italic'
  | 'Times-Bold'
  | 'Times-BoldItalic'
  | 'Symbol'
  | 'ZapfDingbats';

/**
 * Represents one of the "standard 14 fonts" that are predefined in PDF.
 * See PDF 1.7, section 5.5.1
 */
export class PDFStandardFont extends PDFFont {
  private readonly name: StandardFontName;
  private readonly metrics: StandardFontMetrics;

  override readonly key: string;
  override readonly fontName: string;
  override readonly familyName: string;
  override readonly style: FontStyle;
  override readonly weight: number;
  override readonly ascent: number;
  override readonly descent: number;
  override readonly capHeight: number;
  override readonly lineGap: number;

  constructor(name: StandardFontName) {
    super();
    this.name = name;
    this.metrics = STANDARD_FONT_METRICS[name];
    this.key = `std:${name}`;
    this.ascent = this.metrics.ascender;
    this.descent = this.metrics.descender;
    this.capHeight = this.metrics.capHeight;
    this.lineGap = 0;
    this.fontName = name;
    // All standard font names either use '-' or have no suffix
    this.familyName = name.split('-')[0];
    this.style = name.includes('Italic') ? 'italic' : name.includes('Oblique') ? 'oblique' : 'normal';
    this.weight = name.includes('Bold') ? 700 : 400;
  }

  override shapeText(text: string, _opts?: ShapeOptions): ShapedGlyph[] {
    const { widths, defaultWidth } = this.metrics;
    // Standard fonts use WinAnsi encoding (single-byte), so charCodeAt is appropriate here
    return [...text].map((char) => {
      const charCode = char.charCodeAt(0);
      return {
        glyphId: charCode,
        // codePointAt(0) is safe here since char is a non-empty string from the spread
        codePoints: [char.codePointAt(0)!],
        advance: widths[charCode] ?? defaultWidth,
      };
    });
  }

  override register(context: PDFContext): PDFRef {
    const fontObject = PDFDict.of({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: this.name,
    });
    return context.addObject(fontObject);
  }
}
