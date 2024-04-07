import { PDFRef } from 'src/core/PDFRef.ts';
import { PDFDocument } from 'src/document/PDFDocument.ts';

export interface PDFFont {
  _addToDocument(doc: PDFDocument): PDFRef;
}
