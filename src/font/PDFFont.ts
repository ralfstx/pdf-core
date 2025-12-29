import type { PDFRef } from '../core/PDFRef.ts';
import type { PDFString } from '../core/PDFString.ts';
import type { PDFDocument } from '../document/PDFDocument.ts';

export type PDFFont = {
  /** The name of the font. */
  name: string;

  /** Encodes a Unicode text string for use in a PDF content stream with this font. */
  encodeText(text: string): PDFString;

  _addToDocument(doc: PDFDocument): PDFRef;
};
