import { PDFName } from 'src/core/PDFName.js';
import { PDFRef } from 'src/core/PDFRef.js';

import { PDFArray } from '../core/PDFArray.js';
import { PDFDict } from '../core/PDFDict.js';
import { PDFString } from '../core/PDFString.js';
import { PDFContentStream } from './PDFContentStream.js';
import { PDFDocument } from './PDFDocument.js';
import { PDFOperation } from './PDFOperation.js';

export class PDFPage {
  readonly document: PDFDocument;
  readonly pageDict: PDFDict;
  readonly resourcesDict: PDFDict;
  readonly width: number;
  readonly height: number;
  #contentStream: PDFContentStream | undefined;

  constructor(document: PDFDocument, dict: PDFDict, width: number, height: number) {
    this.document = document;
    this.pageDict = dict;
    this.width = width;
    this.height = height;
    this.resourcesDict = new PDFDict();
    this.pageDict.set('Resources', this.resourcesDict);
    this.pageDict.set('MediaBox', PDFArray.of([0, 0, width, height]));
  }

  addFont(fontRef: PDFRef) {
    const fontsDict = this.resourcesDict.update('Font', (prev) => prev ?? new PDFDict()) as PDFDict;
    const name = PDFName.of('F' + (fontsDict.size() + 1));
    fontsDict.set(name, fontRef);
    return name;
  }

  getContentStream() {
    if (!this.#contentStream) {
      this.#contentStream = new PDFContentStream();
      const contentRef = this.document.context.createObject(this.#contentStream);
      this.pageDict.set('Contents', contentRef);
    }
    return this.#contentStream;
  }

  createContents() {
    const fontRef = this.document.addStandardFont('Helvetica-Oblique');
    const fontName = this.addFont(fontRef);
    const contentStream = this.getContentStream();

    contentStream.append(new PDFOperation('BT'));
    contentStream.append(new PDFOperation('Tf', fontName, 12));
    contentStream.append(new PDFOperation('Td', 100, 700));
    contentStream.append(new PDFOperation('Tj', PDFString.of('Hello, World!')));
    contentStream.append(new PDFOperation('ET'));
  }
}
