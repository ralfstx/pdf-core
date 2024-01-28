import { PDFRef } from '../core/PDFRef.ts';
import { PDFDocument } from './PDFDocument.ts';

export type PDFFont = {
  embed: (doc: PDFDocument) => PDFRef;
};
