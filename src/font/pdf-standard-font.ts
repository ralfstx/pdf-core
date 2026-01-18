import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import type { PDFContext } from '../document/pdf-context.ts';
import type { ShapedGlyph, ShapeOptions } from './pdf-font.ts';
import { PDFFont } from './pdf-font.ts';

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
  override readonly key: string;
  override readonly ascent: number;
  override readonly descent: number;
  override readonly lineGap: number;

  constructor(name: StandardFontName) {
    super();
    this.name = name;
    this.key = `std:${name}`;
    this.ascent = 800; // TODO
    this.descent = -200; // TODO
    this.lineGap = 0; // TODO
  }

  override shapeText(text: string, _opts?: ShapeOptions): ShapedGlyph[] {
    // Standard fonts use WinAnsi encoding (single-byte), so charCodeAt is appropriate here
    return [...text].map((char) => ({
      glyphId: char.charCodeAt(0),
      codePoints: [char.codePointAt(0)!],
      advance: 0, // TODO
    }));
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
