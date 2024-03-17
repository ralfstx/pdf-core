import { LF, SPACE } from './Chars.ts';

export class PDFWriter {
  #bytes: Uint8Array;
  #offset: number;
  #column = 0;
  #indentLevel = 0;

  constructor() {
    this.#bytes = new Uint8Array(1024);
    this.#offset = 0;
  }

  get position(): number {
    return this.#offset;
  }

  get column(): number {
    return this.#column;
  }

  indent() {
    this.#indentLevel++;
  }

  unindent() {
    if (this.#indentLevel) this.#indentLevel--;
  }

  appendIndent() {
    for (let i = 0; i < this.#indentLevel; i++) {
      this.appendByte(SPACE);
      this.appendByte(SPACE);
    }
  }

  appendString(str: string) {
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
    if (byte === LF) {
      this.#column = 0;
    } else {
      this.#column++;
    }
  }

  appendBytes(data: ArrayLike<number>) {
    this.#grow(data.length);
    this.#bytes.set(data, this.#offset);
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

  getBytes() {
    return this.#bytes.slice(0, this.#offset);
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
