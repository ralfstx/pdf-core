import { PDFRef } from 'src/core/PDFRef.ts';

import { PDFDocument } from './PDFDocument.ts';

export type PDFFont = {
  embed: (doc: PDFDocument) => PDFRef;
};
