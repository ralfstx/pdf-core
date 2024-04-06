import { PDFArray } from 'src/core/PDFArray.ts';
import { PDFDict } from 'src/core/PDFDict.ts';
import { PDFName } from 'src/core/PDFName.ts';
import { PDFNumber } from 'src/core/PDFNumber.ts';
import { PDFRef } from 'src/core/PDFRef.ts';
import { PDFWriter } from 'src/core/PDFWriter.ts';
import { PDFFont } from 'src/font/PDFFont.ts';

import { PDFContext } from './PDFContext.ts';
import { PDFPage } from './PDFPage.ts';
import { PDFXRefSection } from './PDFXRefSection.ts';

export class PDFDocument {
  readonly context: PDFContext;
  readonly #catalog: PDFDict;
  readonly #catalogRef: PDFRef;
  readonly #pages: PDFDict;
  readonly #pagesRef: PDFRef;
  readonly #fonts: PDFFont[];

  constructor() {
    this.context = new PDFContext();
    this.#catalog = PDFDict.of({
      Type: PDFName.of('Catalog'),
    });
    this.#catalogRef = this.context.addObject(this.#catalog);
    this.#pages = PDFDict.of({
      Type: PDFName.of('Pages'),
      Kids: new PDFArray(),
    });
    this.#pagesRef = this.context.addObject(this.#pages);
    this.#catalog.set(PDFName.of('Pages'), this.#pagesRef);
    this.#fonts = [];
  }

  addPage(width: number, height: number): PDFPage {
    const pageDict = PDFDict.of({
      Type: PDFName.of('Page'),
      Parent: this.#pagesRef,
    });
    const pageRef = this.context.addObject(pageDict);
    const kids = this.#pages.get('Kids') as PDFArray;
    kids.push(pageRef);
    this.#pages.set('Count', PDFNumber.of(kids.size()));
    return new PDFPage(this, pageDict, width, height);
  }

  addFont(pdfFont: PDFFont) {
    this.#fonts.push(pdfFont);
    return pdfFont.embed(this);
  }

  save() {
    const writer = new PDFWriter();
    this.#writeHeader(writer);
    const xref = this.#writeObjects(writer);
    const xrefOffset = this.#writeXRef(writer, xref);
    this.#writeTrailer(writer, xrefOffset);
    return writer.getBytes();
  }

  #writeHeader(writer: PDFWriter) {
    writer.appendString('%PDF-1.7\n');
  }

  #writeObjects(writer: PDFWriter) {
    const xref = new PDFXRefSection();
    xref.addEntry(new PDFRef(0, 65535), 0, true);
    for (const [ref, obj] of this.context.objects()) {
      const offset = writer.position;
      xref.addEntry(ref, offset);
      writer.appendString(`${ref.obj} ${ref.gen} obj\n`);
      obj.write(writer);
      writer.ensureNewLine();
      writer.appendString('endobj\n');
    }
    return xref;
  }

  #writeXRef(writer: PDFWriter, xref: PDFXRefSection) {
    const offset = writer.position;
    xref.write(writer);
    return offset;
  }

  #writeTrailer(writer: PDFWriter, xrefOffset: number) {
    writer.appendString('trailer\n');
    PDFDict.of({
      Size: PDFNumber.of(this.context.size + 1),
      Root: this.#catalogRef,
    }).write(writer);
    writer.appendString('startxref\n');
    writer.appendString(`${xrefOffset}\n`);
    writer.appendString('%%EOF\n');
  }
}
