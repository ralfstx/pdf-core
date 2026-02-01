import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
import { PDFWriter } from '../core/pdf-writer.ts';
import { formatPDFDate } from '../core/utils.ts';
import { embedFile } from './embedded-files.ts';
import { PageBuilder } from './page-builder.ts';
import { PDFContext } from './pdf-context.ts';
import type { PDFDocument, UnsafeRenderContext } from './pdf-document.ts';
import type { PDFResource } from './pdf-resource.ts';
import { PDFXRefSection } from './pdfx-ref-section.ts';

/**
 * Manages the construction and serialization of a PDF document.
 */
export class DocumentBuilder {
  private readonly doc: PDFDocument;
  private readonly catalogRef: PDFRef;
  private readonly registeredResources = new Map<string, PDFRef>();
  private readonly onRenderHooks: Array<(ctx: UnsafeRenderContext) => void> = [];

  readonly context: PDFContext;
  readonly catalog: PDFDict;

  constructor(doc: PDFDocument) {
    this.doc = doc;
    this.context = new PDFContext();
    this.catalog = PDFDict.of({ Type: 'Catalog' });
    this.catalogRef = this.context.addObject(this.catalog);
  }

  /**
   * Registers a resource in the document, returning its reference.
   * If the resource has already been registered, returns the cached reference.
   */
  registerResource(resource: PDFResource): PDFRef {
    let ref = this.registeredResources.get(resource.key);
    if (!ref) {
      ref = resource.register(this.context);
      this.registeredResources.set(resource.key, ref);
    }
    return ref;
  }

  addOnRenderHook(hook: (ctx: UnsafeRenderContext) => void): void {
    this.onRenderHooks.push(hook);
  }

  /**
   * Builds and writes the PDF document, returning the bytes.
   */
  write(opts?: { compress?: boolean }): Uint8Array {
    this.registerPages(opts);

    for (const file of this.doc.embeddedFiles) {
      embedFile(file, this);
    }

    for (const hook of this.onRenderHooks) {
      try {
        hook({
          context: this.context,
          catalog: this.catalog,
          registerResource: (res: PDFResource) => this.registerResource(res),
        });
      } catch (error) {
        throw new Error(`Error in onRender hook`, { cause: error });
      }
    }

    const infoRef = this.registerInfoDict();

    const writer = new PDFWriter();
    this.writeHeader(writer);
    const xref = this.writeObjects(writer);
    const xrefOffset = this.writeXRef(writer, xref);
    this.writeTrailer(writer, xrefOffset, infoRef);
    return writer.getBytes();
  }

  private registerPages(opts?: { compress?: boolean }): void {
    const pagesDict = PDFDict.of({ Type: 'Pages', Kids: new PDFArray() });
    const pagesRef = this.context.addObject(pagesDict);
    this.catalog.set('Pages', pagesRef);
    const kids = pagesDict.get('Kids') as PDFArray;
    for (const page of this.doc.pages) {
      const pageRef = new PageBuilder(page, this).build(opts);
      kids.push(pageRef);
    }
    pagesDict.set('Count', kids.size());
  }

  private writeHeader(writer: PDFWriter) {
    writer.appendString(`%PDF-${this.doc.version}\n`);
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

  private writeTrailer(writer: PDFWriter, xrefOffset: number, infoRef: PDFRef | undefined) {
    const fileId = this.generateFileId();
    writer.appendString('trailer\n');
    PDFDict.of({
      Size: PDFNumber.of(this.context.size + 1),
      Root: this.catalogRef,
      ...(infoRef && { Info: infoRef }),
      ID: PDFArray.of([fileId, fileId]),
    }).write(writer);
    writer.appendString('startxref\n');
    writer.appendString(`${xrefOffset}\n`);
    writer.appendString('%%EOF\n');
  }

  private registerInfoDict(): PDFRef | undefined {
    const infoDict = this.buildInfoDict();
    return infoDict ? this.context.addObject(infoDict) : undefined;
  }

  private buildInfoDict(): PDFDict | undefined {
    if (!this.doc.info) {
      return undefined;
    }
    const dict = new PDFDict();
    const fieldMapping: Record<string, string> = {
      title: 'Title',
      author: 'Author',
      subject: 'Subject',
      keywords: 'Keywords',
      creator: 'Creator',
      producer: 'Producer',
      creationDate: 'CreationDate',
      modDate: 'ModDate',
    };

    // Process all fields (standard and custom)
    for (const [key, value] of Object.entries(this.doc.info)) {
      if (value === undefined) continue;

      const pdfKey = fieldMapping[key] ?? key;
      if (value instanceof Date) {
        dict.set(pdfKey, PDFString.of(formatPDFDate(value)));
      } else if (typeof value === 'string') {
        // Standard text fields use Unicode encoding, custom fields too
        dict.set(pdfKey, PDFString.unicode(value));
      }
    }

    // Always set ModDate if not provided
    if (!this.doc.info.modDate) {
      dict.set('ModDate', PDFString.of(formatPDFDate(new Date())));
    }

    return dict;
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
