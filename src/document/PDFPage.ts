import { PDFArray } from 'src/core/PDFArray.ts';
import { PDFDict } from 'src/core/PDFDict.ts';
import { PDFName } from 'src/core/PDFName.ts';
import { PDFRef } from 'src/core/PDFRef.ts';

import { PDFContentStream } from './PDFContentStream.ts';
import { PDFDocument } from './PDFDocument.ts';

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
      const contentRef = this.document.context.addObject(this.#contentStream);
      this.pageDict.set('Contents', contentRef);
    }
    return this.#contentStream;
  }
}
