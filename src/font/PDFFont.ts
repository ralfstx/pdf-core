import { PDFRef } from 'src/core/PDFRef.ts';
import { PDFDocument } from 'src/document/PDFDocument.ts';

export type PDFFont = {
  embed: (doc: PDFDocument) => PDFRef;
};
