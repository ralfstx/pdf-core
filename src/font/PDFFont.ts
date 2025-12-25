import { type PDFRef } from '../core/PDFRef.ts';
import { type PDFDocument } from '../document/PDFDocument.ts';

export interface PDFFont {
  _addToDocument(doc: PDFDocument): PDFRef;
}
