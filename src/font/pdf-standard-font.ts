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

// Characters at the WinAnsi codes 0x80 to 0x9f, the only range that differs
// from Unicode. Unused codes are filled with spaces.
const WIN_ANSI_80_9F = '€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ';

/**
 * Represents one of the "standard 14 fonts" that are predefined in PDF.
 * See PDF 1.7, section 5.5.1
 *
 * Except for Symbol and ZapfDingbats, these fonts support only the characters
 * in the WinAnsi encoding (Windows code page 1252). Other printable characters
 * are replaced with a question mark.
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
    // Compose combining marks, since WinAnsi has only precomposed characters
    const chars = this.isSymbolic ? text : text.normalize('NFC');
    return [...chars].map((char) => {
      const charCode = this.isSymbolic ? char.charCodeAt(0) : toWinAnsi(char);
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
    if (!this.isSymbolic) {
      fontObject.set('Encoding', 'WinAnsiEncoding');
    }
    return context.addObject(fontObject);
  }

  // Symbolic fonts have their own built-in encoding
  private get isSymbolic(): boolean {
    return this.name === 'Symbol' || this.name === 'ZapfDingbats';
  }
}

function toWinAnsi(char: string): number {
  const code = char.codePointAt(0)!;
  if (code < 0x80 || (code >= 0xa0 && code <= 0xff)) return code;
  const index = WIN_ANSI_80_9F.indexOf(char);
  return index >= 0 ? 0x80 + index : 0x3f; // question mark
}
