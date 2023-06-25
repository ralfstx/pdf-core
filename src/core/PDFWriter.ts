import { LF, SPACE } from './Chars.js';

export class PDFWriter {
  #bytes: Uint8Array;
  #offset: number;
  #indentLevel = 0;

  constructor() {
    this.#bytes = new Uint8Array(1024);
    this.#offset = 0;
  }

  getPosition(): number {
    return this.#offset;
  }

  indent() {
    this.#indentLevel++;
  }

  unindent() {
    this.#indentLevel--;
  }

  write(str: string) {
    for (let idx = 0, len = str.length; idx < len; idx++) {
      this.appendByte(str[idx].charCodeAt(0));
    }
  }

  ensureNewLine() {
    if (this.#bytes.at(this.#offset - 1) !== LF) {
      this.appendByte(LF);
    }
  }

  appendByte(byte: number) {
    this.#grow(1);
    this.#bytes[this.#offset++] = byte;
  }

  appendBytes(data: ArrayLike<number>) {
    this.#grow(data.length);
    this.#bytes.set(data, this.#offset);
    this.#offset += data.length;
  }

  getBytes() {
    return this.#bytes.slice(0, this.#offset);
  }

  writeIndent() {
    for (let i = 0; i < this.#indentLevel; i++) {
      this.appendByte(SPACE);
      this.appendByte(SPACE);
    }
  }

  #grow(size: number) {
    const requiredLength = this.#offset + size;
    if (requiredLength > this.#bytes.length) {
      const newBuffer = new Uint8Array(requiredLength * 1.5);
      newBuffer.set(this.#bytes);
      this.#bytes = newBuffer;
    }
  }
}
