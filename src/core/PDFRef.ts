import { PDFObject } from './PDFObject.ts';
import { PDFWriter } from './PDFWriter.ts';

export class PDFRef extends PDFObject {
  readonly #obj: number;
  readonly #gen: number;

  constructor(objNumber: number, genNumber?: number) {
    super();
    if (!Number.isInteger(objNumber) || !(objNumber >= 0)) {
      throw new Error(`Invalid object number: ${objNumber}`);
    }
    if (genNumber !== undefined && (!Number.isInteger(genNumber) || !(genNumber >= 0))) {
      throw new Error(`Invalid generation number: ${genNumber}`);
    }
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
    writer.appendString(`${this.#obj} ${this.#gen} R`);
  }
}
