import { PDFArray } from 'src/core/PDFArray.ts';
import { PDFDict } from 'src/core/PDFDict.ts';
import { PDFNumber } from 'src/core/PDFNumber.ts';
import { PDFRef } from 'src/core/PDFRef.ts';
import { PDFWriter } from 'src/core/PDFWriter.ts';
import { PDFFont } from 'src/font/PDFFont.ts';

import { PDFContext } from './PDFContext.ts';
import { PDFPage } from './PDFPage.ts';
import { PDFXRefSection } from './PDFXRefSection.ts';

export class PDFDocument {
  readonly context: PDFContext;
  readonly pagesDict: PDFDict;
  readonly pagesRef: PDFRef;
  readonly catalog: PDFDict;
  readonly catalogRef: PDFRef;
  readonly #fonts: PDFFont[] = [];

  constructor() {
    this.context = new PDFContext();
    this.catalog = new PDFDict();
    this.catalog.set('Type', 'Catalog');
    this.catalogRef = this.context.addObject(this.catalog);
    this.pagesDict = new PDFDict();
    this.pagesDict.set('Type', 'Pages');
    this.pagesDict.set('Kids', new PDFArray());
    this.pagesRef = this.context.addObject(this.pagesDict);
    this.catalog.set('Pages', this.pagesRef);
  }

  addPage(page: PDFPage) {
    const pageRef = this.context.addObject(page.pageDict);
    const kids = this.pagesDict.get('Kids') as PDFArray;
    kids.push(pageRef);
    this.pagesDict.set('Count', kids.size());
    page._addToDocument(this);
  }

  addFont(font: PDFFont) {
    this.#fonts.push(font);
    return font.embed(this);
  }

  write() {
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
      Root: this.catalogRef,
    }).write(writer);
    writer.appendString('startxref\n');
    writer.appendString(`${xrefOffset}\n`);
    writer.appendString('%%EOF\n');
  }
}
