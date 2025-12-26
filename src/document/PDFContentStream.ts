import { FlateDecodeFilter, PDFStream } from '../core/PDFStream.ts';
import { type PDFOperation } from './PDFOperation.ts';

/**
 * Represents a content stream in a PDF document, which contains a sequence of
 * PDF operations that define the visual content of a page or other graphical
 * elements.
 */
export class PDFContentStream extends PDFStream {
  constructor(opts?: { compress?: boolean }) {
    super(undefined, { filter: opts?.compress ? new FlateDecodeFilter() : undefined });
  }

  /**
   * Appends a PDF operation to the content stream.
   */
  append(operation: PDFOperation) {
    const content = String(operation) + '\n';
    const bytes = new TextEncoder().encode(content);
    this.appendBytes(bytes);
  }
}
