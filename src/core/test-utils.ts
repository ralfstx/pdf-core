import type { PDFObject } from './PDFObject.ts';
import { PDFWriter } from './PDFWriter.ts';

export function write(obj: PDFObject): string {
  const writer = new PDFWriter();
  obj.write(writer);
  return new TextDecoder().decode(writer.getBytes());
}
