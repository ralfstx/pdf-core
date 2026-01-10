import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { PDFString } from '../core/pdf-string.ts';
import { PDFWriter } from '../core/pdf-writer.ts';
import { formatPDFDate } from '../core/utils.ts';
import { PDFFont } from '../font/pdf-font.ts';
import type { EmbeddedFile } from './embedded-files.ts';
import { embedFile } from './embedded-files.ts';
import { PDFContext } from './pdf-context.ts';
import type { PDFLink, PDFPage } from './pdf-page.ts';
import { PDFResource } from './pdf-resource.ts';
import { PDFXRefSection } from './pdfx-ref-section.ts';

/**
 * Supported PDF versions.
 */
export type PDFVersion = '1.0' | '1.1' | '1.2' | '1.3' | '1.4' | '1.5' | '1.6' | '1.7' | '2.0';

/**
 * Metadata for a PDF document, included in the document's Info dictionary.
 * Supports both standard PDF metadata fields and custom fields.
 */
export type PDFDocumentInfo = {
  /** The document's title. */
  title?: string;
  /** The name of the person who created the document. */
  author?: string;
  /** The subject of the document. */
  subject?: string;
  /** Keywords associated with the document. */
  keywords?: string;
  /** The application that created the original document. */
  creator?: string;
  /** The application that produced the PDF. */
  producer?: string;
  /** The date the document was created. */
  creationDate?: Date;
  /** The date the document was last modified. */
  modDate?: Date;
  /** Custom metadata fields. */
  [key: string]: string | Date | undefined;
};

export type PDFDocumentOptions = {
  /**
   * The PDF version to use. Defaults to '1.7'.
   */
  version?: PDFVersion;
  /**
   * Metadata for the document.
   */
  info?: PDFDocumentInfo;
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

  private readonly _pages: PDFPage[] = [];
  private readonly embeddedFiles: EmbeddedFile[] = [];
  private info: PDFDocumentInfo | undefined;

  /**
   * Creates a new PDFDocument.
   */
  constructor(options?: PDFDocumentOptions) {
    this.version = options?.version ?? '1.7';
    this.info = options?.info ? { ...options.info } : undefined;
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
    this._pages.push(page);
  }

  /**
   * Returns an array of all pages in the document.
   */
  get pages(): readonly PDFPage[] {
    return this._pages;
  }

  /**
   * Sets metadata for the document. Overwrite previous info on each call.
   */
  setInfo(info: PDFDocumentInfo): void {
    this.info = info;
  }

  /**
   * Adds an embedded file to the document.
   */
  addEmbeddedFile(embeddedFile: EmbeddedFile): void {
    this.embeddedFiles.push(embeddedFile);
  }

  /**
   * Writes the PDF document and returns the bytes as a Uint8Array.
   */
  write(opts?: { compress?: boolean }): Uint8Array {
    this.finalizePages(opts);
    for (const embeddedFile of this.embeddedFiles) {
      embedFile(embeddedFile, this);
    }
    const infoRef = this.registerInfoDict();
    const writer = new PDFWriter();
    this.writeHeader(writer);
    const xref = this.writeObjects(writer);
    const xrefOffset = this.writeXRef(writer, xref);
    this.writeTrailer(writer, xrefOffset, infoRef);
    return writer.getBytes();
  }

  private finalizePages(opts?: { compress?: boolean }): void {
    const kids = this.pagesDict.get('Kids') as PDFArray;

    for (const page of this._pages) {
      const resourcesDict = PDFDict.of({});
      const pageDict = PDFDict.of({
        Type: 'Page',
        Resources: resourcesDict,
        MediaBox: PDFArray.of([0, 0, page.width, page.height]),
        Parent: this.pagesRef,
      });

      const pageResources: Record<string, Record<string, { resource: PDFResource; name: PDFName }>> = {};
      const addResourceToPage = (resource: PDFResource): PDFName => {
        const { dictKey, prefix } = getResourceConfig(resource);
        pageResources[dictKey] ??= {};
        if (!pageResources[dictKey][resource.key]) {
          const resourceName = PDFName.of(prefix + (Object.keys(pageResources[dictKey]).length + 1));
          pageResources[dictKey][resource.key] = { resource, name: resourceName };
        }
        return pageResources[dictKey][resource.key].name;
      };

      // Create content stream
      const writer = new PDFWriter();
      for (const instruction of page.content) {
        for (const operand of instruction.operands) {
          if (operand instanceof PDFResource) {
            const resourceName = addResourceToPage(operand);
            resourceName.write(writer);
          } else {
            operand.write(writer);
          }
          writer.appendString(' ');
        }
        writer.appendString(instruction.operator + '\n');
      }
      const bytes = writer.getBytes();
      const contentStream = opts?.compress ? PDFStream.compressed(bytes) : PDFStream.of(bytes);

      const contentRef = this.context.addObject(contentStream);
      pageDict.set('Contents', contentRef);

      // Register resources
      for (const [dictKey, typeResources] of Object.entries(pageResources)) {
        if (dictKey === 'Font') {
          const fonts = Object.entries(typeResources);
          if (fonts.length === 0) continue;
          const fontDict = resourcesDict.update('Font', (prev) => prev ?? new PDFDict()) as PDFDict;
          for (let idx = 0; idx < fonts.length; idx++) {
            const [, { resource, name }] = fonts[idx];
            const fontRef = resource.register(this.context);
            fontDict.set(name.name, fontRef);
          }
        }
      }

      this.registerAnnotations(pageDict, [...page.links()]);
      const pageRef = this.context.addObject(pageDict);
      kids.push(pageRef);
      this.registerDestinations(page, pageRef);
    }
    this.pagesDict.set('Count', kids.size());
  }

  private registerAnnotations(pageDict: PDFDict, links: PDFLink[]) {
    if (links.length === 0) return;

    const annots = pageDict.update('Annots', (prev) => prev ?? PDFArray.of([])) as PDFArray;

    for (const link of links) {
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
    if (!this.info) {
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
    for (const [key, value] of Object.entries(this.info)) {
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
    if (!this.info.modDate) {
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

function getResourceConfig(resource: PDFResource): { dictKey: string; prefix: string } {
  if (resource instanceof PDFFont) return { dictKey: 'Font', prefix: 'F' };
  throw new Error(`Unsupported resource type: ${resource.constructor.name}`);
}
