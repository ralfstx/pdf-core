import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { PDFNumber } from '../core/PDFNumber.ts';
import { PDFRef } from '../core/PDFRef.ts';
import { PDFString } from '../core/PDFString.ts';
import { PDFWriter } from '../core/PDFWriter.ts';
import type { PDFFont } from '../font/PDFFont.ts';
import { PDFContext } from './PDFContext.ts';
import type { PDFPage } from './PDFPage.ts';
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

  private readonly pages: PDFPage[] = [];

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
    this.pages.push(page);
  }

  /**
   * Writes the PDF document and returns the bytes as a Uint8Array.
   */
  write(): Uint8Array {
    this.finalizePages();
    const writer = new PDFWriter();
    this.writeHeader(writer);
    const xref = this.writeObjects(writer);
    const xrefOffset = this.writeXRef(writer, xref);
    this.writeTrailer(writer, xrefOffset);
    return writer.getBytes();
  }

  private finalizePages() {
    const kids = this.pagesDict.get('Kids') as PDFArray;
    for (const page of this.pages) {
      const pageRef = this.context.addObject(page.pageDict);
      kids.push(pageRef);
      page.pageDict.set('Parent', this.pagesRef);
      const contentRef = this.context.addObject(page.contentStream);
      page.pageDict.set('Contents', contentRef);
      this.registerFonts(page);
      this.registerAnnotations(page);
      this.registerDestinations(page, pageRef);
    }
    this.pagesDict.set('Count', kids.size());
  }

  private registerFonts(page: PDFPage) {
    const fonts = [...page.fonts()];
    if (fonts.length === 0) return;
    const fontsDict = page.resourcesDict.update('Font', (prev) => prev ?? new PDFDict()) as PDFDict;
    for (let idx = 0; idx < fonts.length; idx++) {
      const [name, font] = fonts[idx];
      const fontRef = this.registerFont(font);
      fontsDict.set(name, fontRef);
    }
  }

  registerFont(font: PDFFont): PDFRef {
    return font._addToDocument(this);
  }

  private registerAnnotations(page: PDFPage) {
    const annots = page.pageDict.update('Annots', (prev) => prev ?? PDFArray.of([])) as PDFArray;

    for (const link of page.links()) {
      const annot = PDFDict.of({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: PDFArray.of([link.x, link.y, link.x + link.width, link.y + link.height]),
        ...(link.type === 'destination'
          ? { A: PDFDict.of({ Type: 'Action', S: 'GoTo', D: PDFString.of(link.destination) }) }
          : { A: PDFDict.of({ Type: 'Action', S: 'URI', URI: PDFString.of(link.url) }) }),
        C: PDFArray.of([]),
        F: 4, // required for PDF/A
      });
      const annotRef = this.context.addObject(annot);
      annots.push(annotRef);
    }
  }

  private registerDestinations(page: PDFPage, pageRef: PDFRef) {
    const names = this.catalog.update('Names', (prev) => prev ?? PDFDict.of({})) as PDFDict;
    const dests = names.update('Dests', (prev) => prev ?? PDFDict.of({})) as PDFDict;
    const destNames = dests.update('Names', (prev) => prev ?? PDFArray.of([])) as PDFArray;

    for (const { name, x, y } of page.destinations()) {
      for (let i = 0; i < destNames.size(); i += 2) {
        if ((destNames.at(i) as PDFString).string === name) {
          throw new Error(`Duplicate destination name ${name}`);
        }
      }
      destNames.push(PDFString.of(name));
      destNames.push(PDFArray.of([pageRef, 'XYZ', x, y, null]));
    }
  }

  private writeHeader(writer: PDFWriter) {
    writer.appendString(`%PDF-${this.version}\n`);
    // Binary marker: 4 bytes with high bit set to indicate binary content.
    // This helps tools identify the file as binary rather than text.
    writer.appendBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // %âãÏÓ\n
  }

  private writeObjects(writer: PDFWriter) {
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

  private writeXRef(writer: PDFWriter, xref: PDFXRefSection) {
    const offset = writer.position;
    xref.write(writer);
    return offset;
  }

  private writeTrailer(writer: PDFWriter, xrefOffset: number) {
    const fileId = this.generateFileId();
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
  private generateFileId(): PDFString {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return PDFString.ofBytes(bytes);
  }
}
