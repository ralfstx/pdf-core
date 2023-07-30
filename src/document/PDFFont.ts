import { PDFRef } from 'src/core/PDFRef.js';

import { PDFDocument } from './PDFDocument.js';

export type PDFFont = {
  embed: (doc: PDFDocument) => PDFRef;
};
