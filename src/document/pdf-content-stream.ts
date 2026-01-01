import { PDFStream } from '../core/pdf-stream.ts';
import type { PDFInstruction } from './pdf-instruction.ts';

/**
 * Represents a content stream in a PDF document, which contains a sequence of
 * PDF instructions that define the visual content of a page or other graphical
 * elements.
 */
export class PDFContentStream {
  private buffer: Uint8Array;
  private pos: number = 0;

  constructor() {
    this.buffer = new Uint8Array();
  }

  /**
   * Appends a PDF instruction to the content stream.
   */
  appendInstructions(...instructions: readonly PDFInstruction[]): void {
    const content = instructions.length ? instructions.map(String).join('\n') + '\n' : '';
    const bytes = new TextEncoder().encode(content);
    this.appendBytes(bytes);
  }

  private appendBytes(bytes: readonly number[] | Uint8Array): void {
    const newSize = this.pos + bytes.length;
    if (newSize > this.buffer.byteLength) {
      const newBuffer = new Uint8Array(newSize * 1.5);
      newBuffer.set(this.buffer);
      this.buffer = newBuffer;
    }
    this.buffer.set(bytes, this.pos);
    this.pos += bytes.length;
  }

  /**
   * Returns the content of the stream as a read-only Uint8Array.
   */
  get content(): Readonly<Uint8Array> {
    return this.buffer.slice(0, this.pos);
  }

  /**
   * Creates a PDFStream representing this content stream.
   */
  build(opts?: { compress?: boolean }): PDFStream {
    const content = this.buffer.slice(0, this.pos);
    return opts?.compress ? PDFStream.compressed(content) : PDFStream.of(content);
  }
}
