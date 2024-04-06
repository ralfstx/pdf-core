import { PDFArray } from 'src/core/PDFArray.ts';
import { PDFDict } from 'src/core/PDFDict.ts';
import { PDFName } from 'src/core/PDFName.ts';
import { PDFRef } from 'src/core/PDFRef.ts';

import { PDFContentStream } from './PDFContentStream.ts';
import { PDFDocument } from './PDFDocument.ts';
import { PDFOperation } from './PDFOperation.ts';

export class PDFPage {
  readonly width: number;
  readonly height: number;
  readonly pageDict: PDFDict;
  readonly resourcesDict: PDFDict;
  readonly contentStream: PDFContentStream;
  #document: PDFDocument | undefined;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pageDict = new PDFDict();
    this.resourcesDict = new PDFDict();
    this.pageDict.set('Type', 'Page');
    this.pageDict.set('Resources', this.resourcesDict);
    this.pageDict.set('MediaBox', PDFArray.of([0, 0, width, height]));
    this.contentStream = new PDFContentStream();
  }

  get document() {
    return this.#document;
  }

  addFont(fontRef: PDFRef) {
    const fontsDict = this.resourcesDict.update('Font', (prev) => prev ?? new PDFDict()) as PDFDict;
    const name = PDFName.of('F' + (fontsDict.size() + 1));
    fontsDict.set(name, fontRef);
    return name;
  }

  append(operation: PDFOperation) {
    this.contentStream.append(operation);
  }

  /**
   * This method is called internally.
   * To add a page to a PDFDocument, call `addPage()` on the PDFDocument.
   */
  _addToDocument(document: PDFDocument) {
    if (this.#document) throw new Error('PDFPage already added to a PDFDocument');
    this.#document = document;
    // register parent
    this.pageDict.set('Parent', document.pagesRef);
    // register content stream
    const contentRef = document.context.addObject(this.contentStream);
    this.pageDict.set('Contents', contentRef);
  }
}
