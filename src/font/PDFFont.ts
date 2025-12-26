import type { PDFRef } from '../core/PDFRef.ts';
import type { PDFDocument } from '../document/PDFDocument.ts';

export type PDFFont = {
  /** The name of the font. */
  name: string;

  _addToDocument(doc: PDFDocument): PDFRef;
};
