import { PDFDict } from '../core/pdf-dict.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import type { PDFDocument } from '../document/pdf-document.ts';
import { PDFString } from '../index.ts';
import type { PDFFont } from './pdf-font.ts';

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
export class PDFStandardFont implements PDFFont {
  /** The name of the standard font. */
  readonly name: StandardFontName;

  private fontObjectRef: PDFRef | undefined;

  constructor(name: StandardFontName) {
    this.name = name;
  }

  encodeText(text: string) {
    return PDFString.of(text);
  }

  _addToDocument(document: PDFDocument): PDFRef {
    return (this.fontObjectRef ??= this.registerFont(document));
  }

  private registerFont(document: PDFDocument): PDFRef {
    const fontObject = PDFDict.of({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: this.name,
    });
    return document.context.addObject(fontObject);
  }
}
