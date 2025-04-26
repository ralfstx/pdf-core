import { type PDFRef } from 'src/core/PDFRef.ts';
import { type PDFDocument } from 'src/document/PDFDocument.ts';

export interface PDFFont {
  _addToDocument(doc: PDFDocument): PDFRef;
}
