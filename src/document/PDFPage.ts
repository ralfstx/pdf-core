import { PDFArray } from '../core/PDFArray.js';
import { PDFDict } from '../core/PDFDict.js';
import { PDFName } from '../core/PDFName.js';
import { PDFString } from '../core/PDFString.js';
import { PDFContentStream } from './PDFContentStream.js';
import { PDFDocument } from './PDFDocument.js';
import { PDFOperation } from './PDFOperation.js';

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
    const contentStream = new PDFContentStream();
    const contentRef = this.document.context.createObject(contentStream);
    this.pageDict.set('Contents', contentRef);

    contentStream.append(new PDFOperation('BT'));
    contentStream.append(new PDFOperation('Tf', 'F1', 12));
    contentStream.append(new PDFOperation('Td', 100, 700));
    contentStream.append(new PDFOperation('Tj', PDFString.of('Hello, World!')));
    contentStream.append(new PDFOperation('ET'));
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
