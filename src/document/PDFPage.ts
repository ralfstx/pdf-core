import { PDFArray } from '../core/PDFArray.js';
import { PDFDict } from '../core/PDFDict.js';
import { PDFName } from '../core/PDFName.js';
import { PDFStream } from '../core/PDFStream.js';
import { PDFDocument } from './PDFDocument.js';

export class PDFPage {
  readonly document: PDFDocument;
  readonly pageDict: PDFDict;
  readonly resourcesDict: PDFDict;
  width: number;
  height: number;

  constructor(document: PDFDocument, dict: PDFDict, width: number, height: number) {
    this.document = document;
    this.pageDict = dict;
    this.width = width;
    this.height = height;
    this.resourcesDict = new PDFDict();
    this.pageDict.set('Resources', this.resourcesDict);
    this.pageDict.set('MediaBox', PDFArray.of([0, 0, width, height]));
  }

  createContents() {
    this.resourcesDict.set(
      'Font',
      PDFDict.of({
        F1: this.createFont(),
      })
    );
    const contentRef = this.document.context.createObject(
      createContentStream(`BT
/F1 12 Tf
100 700 Td
(Hello, World!) Tj
ET`)
    );
    this.pageDict.set('Contents', contentRef);
  }

  createFont() {
    return this.document.context.createObject(
      PDFDict.of({
        Type: PDFName.of('Font'),
        Subtype: PDFName.of('Type1'),
        BaseFont: PDFName.of('Helvetica'),
      })
    );
  }
}

function createContentStream(str: string) {
  const b = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    b[i] = str.charCodeAt(i);
  }
  return new PDFStream(b);
}
