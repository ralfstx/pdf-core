import { readFileSync } from 'node:fs';

import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { PDFName } from '../core/PDFName.ts';
import { PDFRef } from '../core/PDFRef.ts';
import { PDFString } from '../core/PDFString.ts';
import { PDFContentStream } from './PDFContentStream.ts';
import { PDFDocument } from './PDFDocument.ts';
import { PDFEmbeddedFont } from './PDFEmbeddedFont.ts';
import { PDFOperation } from './PDFOperation.ts';
import { PDFStandardFont } from './PDFStandardFont.ts';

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

  createContents() {
    const contentStream = this.getContentStream();

    const font1Ref = this.document.addFont(new PDFStandardFont('Helvetica-Oblique'));
    const font1Name = this.addFont(font1Ref);

    contentStream.append(new PDFOperation('BT'));
    contentStream.append(new PDFOperation('Tf', font1Name, 18));
    contentStream.append(new PDFOperation('Td', 100, 700));
    contentStream.append(new PDFOperation('Tj', PDFString.of('Hello, World!')));
    contentStream.append(new PDFOperation('ET'));

    const font2Data = readFileSync('./fonts.local/dejavu/DejaVuSansCondensed-Oblique.ttf');
    const font2Ref = this.document.addFont(new PDFEmbeddedFont(font2Data));
    const font2Name = this.addFont(font2Ref);

    contentStream.append(new PDFOperation('BT'));
    contentStream.append(new PDFOperation('Tf', font2Name, 18));
    contentStream.append(new PDFOperation('Td', 100, 600));
    contentStream.append(
      new PDFOperation('Tj', PDFString.of('The quick brown fox jumps over the lazy dog.'))
    );
    contentStream.append(new PDFOperation('ET'));
  }
}
