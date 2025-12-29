import type { PDFObject } from '../core/PDFObject.ts';
import { toPDFObject } from '../core/utils.ts';

/**
 * Represents a PDF content stream instruction, consisting of an
 * operator and optional operands.
 */
export class PDFInstruction {
  /** The operator of the PDF instruction. */
  readonly operator: string;
  /** The operands of the PDF instruction. */
  readonly operands: readonly PDFObject[];

  /**
   * Creates a new PDFInstruction instance with the given operator and
   * operands. Operands can be given as primitive values or as
   * `PDFObject`. Note that strings are converted to `PDFName` objects.
   */
  constructor(
    operator: string,
    ...operands: readonly (PDFObject | string | number | boolean | null)[]
  ) {
    this.operator = operator;
    this.operands = operands.map((operand) => toPDFObject(operand));
  }

  toString() {
    if (!this.operands.length) return this.operator;
    return this.operands.map((operand) => operand.toString()).join(' ') + ' ' + this.operator;
  }
}
