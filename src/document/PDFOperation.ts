import { type PDFObject } from 'src/core/PDFObject.ts';
import { toPDFObject } from 'src/core/utils.ts';

export class PDFOperation {
  readonly operator: string;
  readonly operands: PDFObject[];

  constructor(operator: string, ...operands: (string | number | boolean | PDFObject)[]) {
    this.operator = operator;
    this.operands = operands.map((operand) => toPDFObject(operand));
  }

  toString() {
    if (!this.operands.length) return this.operator;
    return this.operands.map((operand) => operand.toString()).join(' ') + ' ' + this.operator;
  }
}
