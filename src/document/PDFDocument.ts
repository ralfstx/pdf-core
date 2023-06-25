import { PDFArray } from '../core/PDFArray.js';
import { PDFDict } from '../core/PDFDict.js';
import { PDFName } from '../core/PDFName.js';
import { PDFNumber } from '../core/PDFNumber.js';
import { PDFRef } from '../core/PDFRef.js';
import { PDFStream } from '../core/PDFStream.js';
import { PDFWriter } from '../core/PDFWriter.js';
import { PDFContext } from './PDFContext.js';
import { PDFXRef } from './PDFXRef.js';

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
    });
    this.#pagesRef = this.context.createObject(this.#pages);
    this.#catalog.set(PDFName.of('Pages'), this.#pagesRef);
  }

  createPage() {
    const page = PDFDict.of({
      Type: PDFName.of('Page'),
      Parent: this.#pagesRef,
      Resources: PDFDict.of({
        Font: PDFDict.of({
          F1: this.createFont(),
        }),
      }),
    });
    const pageRef = this.context.createObject(page);
    const kids = (this.#pages.get('Kids') as PDFArray) ?? new PDFArray();
    kids.push(pageRef);
    this.#pages.set('Kids', kids);
    this.#pages.set('Count', PDFNumber.of(kids.size()));

    const contentRef = this.context.createObject(
      createContentStream(`BT
/F1 12 Tf
100 700 Td
(Hello, World!) Tj
ET`)
    );
    page.set('Contents', contentRef);
  }

  createFont() {
    return this.context.createObject(
      PDFDict.of({
        Type: PDFName.of('Font'),
        Subtype: PDFName.of('Type1'),
        BaseFont: PDFName.of('Helvetica'),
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
      const offset = writer.getPosition();
      xref.addEntry(ref, offset);
      writer.write(`${ref.obj} ${ref.gen} obj\n`);
      obj.write(writer);
      writer.write('endobj\n');
    }
    return xref;
  }

  #writeXRef(writer: PDFWriter, xref: PDFXRef) {
    const offset = writer.getPosition();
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

function createContentStream(str: string) {
  const b = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    b[i] = str.charCodeAt(i);
  }
  return new PDFStream(b);
}
