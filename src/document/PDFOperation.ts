import { toPDFObject } from 'src/core/utils.ts';

import { PDFObject } from '../core/PDFObject.ts';

export class PDFOperation {
  readonly #operator: string;
  readonly #operands: (string | number | PDFObject)[];

  constructor(operator: string, ...operands: (string | number | boolean | PDFObject)[]) {
    this.#operator = operator;
    this.#operands = operands.map((operand) => toPDFObject(operand));
  }

  get operator() {
    return this.#operator;
  }

  get operands() {
    return this.#operands.slice();
  }

  toString() {
    if (!this.#operands.length) return this.#operator;
    return this.#operands.map((operand) => operand.toString()).join(' ') + ' ' + this.#operator;
  }
}
