import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { PDFNumber } from '../core/PDFNumber.ts';
import { PDFRef } from '../core/PDFRef.ts';
import { PDFString } from '../core/PDFString.ts';
import { PDFWriter } from '../core/PDFWriter.ts';
import { PDFContext } from './PDFContext.ts';
import { type PDFPage } from './PDFPage.ts';
import { PDFXRefSection } from './PDFXRefSection.ts';

/**
 * Supported PDF versions.
 */
export type PDFVersion = '1.0' | '1.1' | '1.2' | '1.3' | '1.4' | '1.5' | '1.6' | '1.7' | '2.0';

export type PDFDocumentOptions = {
  /**
   * The PDF version to use. Defaults to '1.7'.
   */
  version?: PDFVersion;
};

/**
 * Represents a PDF document, allowing for the creation and manipulation
 * of PDF pages and the writing of the final PDF file.
 */
export class PDFDocument {
  readonly context: PDFContext;
  readonly pagesDict: PDFDict;
  readonly pagesRef: PDFRef;
  readonly catalog: PDFDict;
  readonly catalogRef: PDFRef;

  /**
   * The PDF version of this document.
   */
  readonly version: PDFVersion;

  /**
   * Creates a new PDFDocument.
   */
  constructor(options?: PDFDocumentOptions) {
    this.version = options?.version ?? '1.7';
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

  /**
   * Adds a page to the PDF document.
   */
  addPage(page: PDFPage) {
    const pageRef = this.context.addObject(page.pageDict);
    const kids = this.pagesDict.get('Kids') as PDFArray;
    kids.push(pageRef);
    this.pagesDict.set('Count', kids.size());
    page._addToDocument(this);
  }

  /**
   * Writes the PDF document and returns the bytes as a Uint8Array.
   */
  write(): Uint8Array {
    const writer = new PDFWriter();
    this.#writeHeader(writer);
    const xref = this.#writeObjects(writer);
    const xrefOffset = this.#writeXRef(writer, xref);
    this.#writeTrailer(writer, xrefOffset);
    return writer.getBytes();
  }

  #writeHeader(writer: PDFWriter) {
    writer.appendString(`%PDF-${this.version}\n`);
    // Binary marker: 4 bytes with high bit set to indicate binary content.
    // This helps tools identify the file as binary rather than text.
    writer.appendBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // %âãÏÓ\n
  }

  #writeObjects(writer: PDFWriter) {
    const xref = new PDFXRefSection();
    xref.addEntry(PDFRef.of(0, 65535), 0, true);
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
    const fileId = this.#generateFileId();
    writer.appendString('trailer\n');
    PDFDict.of({
      Size: PDFNumber.of(this.context.size + 1),
      Root: this.catalogRef,
      ID: PDFArray.of([fileId, fileId]),
    }).write(writer);
    writer.appendString('startxref\n');
    writer.appendString(`${xrefOffset}\n`);
    writer.appendString('%%EOF\n');
  }

  /**
   * Generates a unique file identifier for this document.
   * The ID is a 16-byte random string, used for encryption and file identification.
   */
  #generateFileId(): PDFString {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return PDFString.ofBytes(bytes);
  }
}
