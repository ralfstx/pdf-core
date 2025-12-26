import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { PDFName } from '../core/PDFName.ts';
import { type PDFFont } from '../font/PDFFont.ts';
import { PDFContentStream } from './PDFContentStream.ts';
import { type PDFDocument } from './PDFDocument.ts';
import { type PDFInstruction } from './PDFInstruction.ts';

export class PDFPage {
  readonly width: number;
  readonly height: number;
  readonly pageDict: PDFDict;
  readonly resourcesDict: PDFDict;
  readonly contentStream: PDFContentStream;
  readonly fonts: PDFFont[];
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
    this.fonts = [];
  }

  addFont(font: PDFFont): PDFName {
    this.fonts.push(font);
    const name = PDFName.of('F' + this.fonts.length);
    this.#registerFont(font, name);
    return name;
  }

  append(instruction: PDFInstruction) {
    this.contentStream.append(instruction);
  }

  /**
   * This method is called internally.
   * To add a page to a PDFDocument, call `addPage()` on the PDFDocument.
   */
  _addToDocument(document: PDFDocument) {
    if (this.#document) throw new Error('PDFPage already added to a PDFDocument');
    this.#document = document;
    // register fonts
    if (this.fonts.length > 0) {
      for (let idx = 0, len = this.fonts.length; idx < len; idx++) {
        this.#registerFont(this.fonts[idx], PDFName.of('F' + (idx + 1)));
      }
    }
    // register parent
    this.pageDict.set('Parent', document.pagesRef);
    // register content stream
    const contentRef = document.context.addObject(this.contentStream);
    this.pageDict.set('Contents', contentRef);
  }

  #registerFont(font: PDFFont, name: PDFName) {
    if (!this.#document) return;
    const fontRef = font._addToDocument(this.#document);
    const fontsDict = this.resourcesDict.update('Font', (prev) => prev ?? new PDFDict()) as PDFDict;
    fontsDict.set(name, fontRef);
  }
}
