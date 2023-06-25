import { PDFObject } from './PDFObject.js';
import { PDFWriter } from './PDFWriter.js';

export class PDFRef extends PDFObject {
  readonly #obj: number;
  readonly #gen: number;

  constructor(objNumber: number, genNumber?: number) {
    super();
    if (!(objNumber >= 0)) throw new Error(`Invalid object number: ${objNumber}`);
    if (genNumber && !(genNumber >= 0)) throw new Error(`invalid generation number: ${genNumber}`);
    this.#obj = objNumber;
    this.#gen = genNumber ?? 0;
  }

  get obj() {
    return this.#obj;
  }

  get gen() {
    return this.#gen;
  }

  write(writer: PDFWriter) {
    writer.write(`${this.#obj} ${this.#gen} R`);
  }

  toString() {
    return `${this.#obj} ${this.#gen} R`;
  }
}
