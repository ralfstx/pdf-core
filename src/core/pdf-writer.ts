import { LF, SPACE } from './chars.ts';

/**
 * A class for writing PDF content to a byte array.
 */
export class PDFWriter {
  #offset: number;
  #column = 0;
  #indentLevel = 0;
  private bytes: Uint8Array;

  /**
   * Creates a new PDFWriter.
   */
  constructor() {
    this.bytes = new Uint8Array(1024);
    this.#offset = 0;
  }

  /** Returns the current position in the byte array. */
  get position(): number {
    return this.#offset;
  }

  /** Returns the current column position in the byte array. */
  get column(): number {
    return this.#column;
  }

  /** Increases the indentation level for pretty-printing. */
  indent(): void {
    this.#indentLevel++;
  }

  /** Decreases the indentation level for pretty-printing. */
  unindent(): void {
    if (this.#indentLevel) this.#indentLevel--;
  }

  /** Appends indentation spaces based on the current indentation level. */
  appendIndent(): void {
    for (let i = 0; i < this.#indentLevel; i++) {
      this.appendByte(SPACE);
      this.appendByte(SPACE);
    }
  }

  /** Appends a string to the byte array. */
  appendString(str: string): void {
    for (let idx = 0, len = str.length; idx < len; idx++) {
      this.appendByte(str[idx].charCodeAt(0));
    }
  }

  /** Ensures the current position is at the start of a new line. */
  ensureNewLine(): void {
    if (this.bytes.at(this.#offset - 1) !== LF) {
      this.appendByte(LF);
    }
  }

  /** Appends a single byte to the byte array. */
  appendByte(byte: number): void {
    this.grow(1);
    this.bytes[this.#offset++] = byte;
    if (byte === LF) {
      this.#column = 0;
    } else {
      this.#column++;
    }
  }

  /** Appends multiple bytes to the byte array. */
  appendBytes(data: ArrayLike<number>): void {
    this.grow(data.length);
    this.bytes.set(data, this.#offset);
    this.#offset += data.length;
    for (let idx = 0, len = data.length; idx < len; idx++) {
      const byte = data[idx];
      if (byte === LF) {
        this.#column = 0;
      } else {
        this.#column++;
      }
    }
  }

  /**
   * Returns the bytes that have been written as a Uint8Array.
   */
  getBytes(): Uint8Array {
    return this.bytes.slice(0, this.#offset);
  }

  private grow(size: number) {
    const requiredLength = this.#offset + size;
    if (requiredLength > this.bytes.length) {
      const newBuffer = new Uint8Array(requiredLength * 1.5);
      newBuffer.set(this.bytes);
      this.bytes = newBuffer;
    }
  }
}
