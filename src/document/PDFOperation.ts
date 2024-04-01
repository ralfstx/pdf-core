import { PDFBool } from 'src/core/PDFBool.ts';

import { PDFName } from '../core/PDFName.ts';
import { PDFNumber } from '../core/PDFNumber.ts';
import { PDFObject } from '../core/PDFObject.ts';

export class PDFOperation {
  readonly #operator: string;
  readonly #operands: (string | number | PDFObject)[];

  constructor(operator: string, ...operands: (string | number | boolean | PDFObject)[]) {
    this.#operator = operator;
    this.#operands = operands.map((operand) => {
      if (typeof operand === 'string') return PDFName.of(operand);
      if (typeof operand === 'number') return PDFNumber.of(operand);
      if (typeof operand === 'boolean') return PDFBool.of(operand);
      return operand;
    });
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
