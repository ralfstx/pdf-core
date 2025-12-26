import { FlateDecodeFilter, PDFStream } from '../core/PDFStream.ts';
import type { PDFInstruction } from './PDFInstruction.ts';

/**
 * Represents a content stream in a PDF document, which contains a sequence of
 * PDF instructions that define the visual content of a page or other graphical
 * elements.
 */
export class PDFContentStream extends PDFStream {
  constructor(opts?: { compress?: boolean }) {
    super(undefined, { filter: opts?.compress ? new FlateDecodeFilter() : undefined });
  }

  /**
   * Appends a PDF instruction to the content stream.
   */
  append(instruction: PDFInstruction): void {
    const content = String(instruction) + '\n';
    const bytes = new TextEncoder().encode(content);
    this.appendBytes(bytes);
  }
}
