import type { PDFString } from '../core/pdf-string.ts';
import { PDFResource } from '../document/pdf-resource.ts';

export abstract class PDFFont extends PDFResource {
  /** Encodes a Unicode text string for use in a PDF content stream with this font. */
  abstract encodeText(text: string): PDFString;
}
