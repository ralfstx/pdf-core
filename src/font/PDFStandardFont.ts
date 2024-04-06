import { PDFDict } from 'src/core/PDFDict.ts';
import { PDFName } from 'src/core/PDFName.ts';
import { PDFRef } from 'src/core/PDFRef.ts';
import { PDFDocument } from 'src/document/PDFDocument.ts';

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
export class PDFStandardFont {
  readonly name: StandardFontName;

  constructor(name: StandardFontName) {
    this.name = name;
  }

  embed(doc: PDFDocument): PDFRef {
    const fontObject = PDFDict.of({
      Type: PDFName.of('Font'),
      Subtype: PDFName.of('Type1'),
      BaseFont: PDFName.of(this.name),
    });
    const fontObjectRef = doc.context.addObject(fontObject);
    return fontObjectRef;
  }
}
