import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
import type { PDFContext } from '../document/pdf-context.ts';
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
  readonly key: string;

  /** The name of the standard font. */
  readonly name: StandardFontName;

  private fontObjectRef: PDFRef | undefined;

  constructor(name: StandardFontName) {
    super();
    this.name = name;
    this.key = `std:${name}`;
  }

  encodeText(text: string) {
    return PDFString.of(text);
  }

  register(context: PDFContext): PDFRef {
    return (this.fontObjectRef ??= this.registerFont(context));
  }

  private registerFont(context: PDFContext): PDFRef {
    const fontObject = PDFDict.of({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: this.name,
    });
    return context.addObject(fontObject);
  }
}
