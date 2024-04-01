import { PDFBool } from './PDFBool.ts';
import { PDFName } from './PDFName.ts';
import { PDFNumber } from './PDFNumber.ts';
import { PDFObject } from './PDFObject.ts';

export function toPDFObject(value: PDFObject | string | number | boolean) {
  if (typeof value === 'string') return PDFName.of(value);
  if (typeof value === 'number') return PDFNumber.of(value);
  if (typeof value === 'boolean') return PDFBool.of(value);
  if (value instanceof PDFObject) return value;
  throw new TypeError(`Cannot convert value of type ${typeof value} to PDFObject`);
}
