import type { PDFRef } from '../core/pdf-ref.ts';
import type { PDFString } from '../core/pdf-string.ts';
import type { PDFDocument } from '../document/pdf-document.ts';

export type PDFFont = {
  /** The name of the font. */
  name: string;

  /** Encodes a Unicode text string for use in a PDF content stream with this font. */
  encodeText(text: string): PDFString;

  _addToDocument(doc: PDFDocument): PDFRef;
};
