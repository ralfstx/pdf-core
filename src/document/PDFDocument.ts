import { PDFArray } from '../core/PDFArray.js';
import { PDFDict } from '../core/PDFDict.js';
import { PDFName } from '../core/PDFName.js';
import { PDFNumber } from '../core/PDFNumber.js';
import { PDFRef } from '../core/PDFRef.js';
import { PDFWriter } from '../core/PDFWriter.js';
import { PDFContext } from './PDFContext.js';
import { PDFPage } from './PDFPage.js';
import { PDFXRef } from './PDFXRef.js';
import { StandardFontName } from './StandardFonts.js';

export class PDFDocument {
  readonly context: PDFContext;
  readonly #catalog: PDFDict;
  readonly #catalogRef: PDFRef;
  readonly #pages: PDFDict;
  readonly #pagesRef: PDFRef;

  constructor() {
    this.context = new PDFContext();
    this.#catalog = PDFDict.of({
      Type: PDFName.of('Catalog'),
    });
    this.#catalogRef = this.context.createObject(this.#catalog);
    this.#pages = PDFDict.of({
      Type: PDFName.of('Pages'),
      Kids: new PDFArray(),
    });
    this.#pagesRef = this.context.createObject(this.#pages);
    this.#catalog.set(PDFName.of('Pages'), this.#pagesRef);
  }

  addPage(width: number, height: number): PDFPage {
    const pageDict = PDFDict.of({
      Type: PDFName.of('Page'),
      Parent: this.#pagesRef,
    });
    const pageRef = this.context.createObject(pageDict);
    const kids = this.#pages.get('Kids') as PDFArray;
    kids.push(pageRef);
    this.#pages.set('Count', PDFNumber.of(kids.size()));
    return new PDFPage(this, pageDict, width, height);
  }

  addStandardFont(name: StandardFontName) {
    return this.context.createObject(
      PDFDict.of({
        Type: PDFName.of('Font'),
        Subtype: PDFName.of('Type1'),
        BaseFont: PDFName.of(name),
      })
    );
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
    writer.write('%PDF-1.7\n');
  }

  #writeObjects(writer: PDFWriter) {
    const xref = new PDFXRef();
    xref.addEntry(new PDFRef(0, 65535), 0, true);
    for (const [ref, obj] of this.context.objects()) {
      const offset = writer.position;
      xref.addEntry(ref, offset);
      writer.write(`${ref.obj} ${ref.gen} obj\n`);
      obj.write(writer);
      writer.ensureNewLine();
      writer.write('endobj\n');
    }
    return xref;
  }

  #writeXRef(writer: PDFWriter, xref: PDFXRef) {
    const offset = writer.position;
    xref.write(writer);
    return offset;
  }

  #writeTrailer(writer: PDFWriter, xrefOffset: number) {
    writer.write('trailer\n');
    PDFDict.of({
      Size: PDFNumber.of(this.context.size + 1),
      Root: this.#catalogRef,
    }).write(writer);
    writer.write('startxref\n');
    writer.write(`${xrefOffset}\n`);
    writer.write('%%EOF\n');
  }
}
