import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import type { PDFObject } from '../core/pdf-object.ts';
import type { ObjectStreamEntry } from '../core/pdf-object-stream.ts';
import { PDFObjectStream } from '../core/pdf-object-stream.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { PDFString } from '../core/pdf-string.ts';
import { PDFWriter } from '../core/pdf-writer.ts';
import { formatPDFDate } from '../core/utils.ts';
import { embedFile } from './embedded-files.ts';
import { sortNameTree } from './name-tree.ts';
import { registerOutputIntent } from './output-intent.ts';
import { normalizeDestinationName, PageBuilder } from './page-builder.ts';
import { PDFContext } from './pdf-context.ts';
import type { PDFDocument, UnsafeRenderContext, WriteOptions } from './pdf-document.ts';
import type { PDFResource } from './pdf-resource.ts';
import { PDFXRefSection } from './pdf-x-ref-section.ts';
import { generateXMP, registerXMPMetadata } from './xmp-metadata.ts';

/**
 * Manages the construction and serialization of a PDF document.
 */
export class DocumentBuilder {
  private readonly doc: PDFDocument;
  private readonly catalogRef: PDFRef;
  private readonly onRenderHooks: Array<(ctx: UnsafeRenderContext) => void> = [];
  private written = false;

  readonly context: PDFContext;
  readonly catalog: PDFDict;
  /** Keys in use for embedded files, see `embedFile()`. */
  readonly embeddedFileKeys = new Map<string, number>();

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
    return this.context.registerResource(resource);
  }

  addOnRenderHook(hook: (ctx: UnsafeRenderContext) => void): void {
    this.onRenderHooks.push(hook);
  }

  /**
   * Builds and writes the PDF document, returning the bytes.
   */
  write(opts?: WriteOptions): Uint8Array {
    if (this.written) {
      throw new Error('write() can only be called once');
    }
    this.written = true;
    this.checkDestinationNames();
    this.registerPages(opts);

    if (this.doc.lang) {
      this.catalog.set('Lang', PDFString.of(this.doc.lang));
    }

    for (const file of this.doc.embeddedFiles) {
      embedFile(file, this);
    }

    this.sortNameTrees();

    for (const intent of this.doc.outputIntents) {
      registerOutputIntent(intent, this);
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

    const xmpString = this.resolveXMPMetadata();
    if (xmpString) {
      registerXMPMetadata(xmpString, this);
    }

    const infoRef = this.registerInfoDict();

    const writer = new PDFWriter();
    this.writeHeader(writer);

    const useObjectStreams = opts?.useObjectStreams ?? true;
    const xrefStyle = opts?.xrefStyle ?? 'stream';
    const compress = opts?.compression?.enabled ?? true;

    const xref = useObjectStreams ? this.writeObjectsWithStreams(writer, compress) : this.writeObjects(writer);

    // Object streams require xref stream (type 2 entries can't be in traditional xref)
    const effectiveXRefStyle = xref.hasObjectStreamEntries() ? 'stream' : xrefStyle;

    if (effectiveXRefStyle === 'stream') {
      const xrefOffset = this.writeXRefStream(writer, xref, infoRef, compress);
      this.writeXRefStreamTrailer(writer, xrefOffset);
    } else {
      const xrefOffset = this.writeXRef(writer, xref);
      this.writeTrailer(writer, xrefOffset, infoRef);
    }
    return writer.getBytes();
  }

  private checkDestinationNames(): void {
    const names = new Set<string>();
    for (const page of this.doc.pages) {
      for (const { name } of page.destinations()) {
        const normalized = normalizeDestinationName(name);
        if (names.has(normalized)) throw new Error(`Duplicate destination name ${name}`);
        names.add(normalized);
      }
    }
  }

  private registerPages(opts?: WriteOptions): void {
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

  private sortNameTrees(): void {
    const names = this.catalog.get('Names') as PDFDict | undefined;
    const embeddedFiles = names?.get('EmbeddedFiles') as PDFDict | undefined;
    if (embeddedFiles) sortNameTree(embeddedFiles);

    const dests = names?.get('Dests') as PDFDict | undefined;
    if (dests) sortNameTree(dests);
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

  private writeObjectsWithStreams(writer: PDFWriter, compress: boolean) {
    const xref = new PDFXRefSection();
    xref.addEntry(PDFRef.of(0, 65535), 0, true);

    // Partition objects into those that can go in object streams vs those that cannot
    const directObjects: Array<[PDFRef, PDFObject]> = [];
    const streamableObjects: Array<[PDFRef, PDFObject]> = [];

    for (const [ref, obj] of this.context.objects()) {
      if (this.canBeInObjectStream(ref, obj)) {
        streamableObjects.push([ref, obj]);
      } else {
        directObjects.push([ref, obj]);
      }
    }

    // Write direct objects (streams, catalog, etc.)
    for (const [ref, obj] of directObjects) {
      const offset = writer.position;
      xref.addEntry(ref, offset);
      writer.appendString(`${ref.obj} ${ref.gen} obj\n`);
      obj.write(writer);
      writer.ensureNewLine();
      writer.appendString('endobj\n');
    }

    // Pack streamable objects into object streams
    // TODO: Consider splitting into multiple object streams for large documents
    if (streamableObjects.length > 0) {
      const entries: ObjectStreamEntry[] = streamableObjects.map(([ref, object]) => ({ ref, object }));

      const objStm = PDFObjectStream.of(entries, compress);
      const objStmRef = this.context.addObject(objStm);

      // Write the object stream itself
      const objStmOffset = writer.position;
      xref.addEntry(objStmRef, objStmOffset);
      writer.appendString(`${objStmRef.obj} ${objStmRef.gen} obj\n`);
      objStm.write(writer);
      writer.ensureNewLine();
      writer.appendString('endobj\n');

      // Add xref entries for all objects in the stream
      for (let i = 0; i < streamableObjects.length; i++) {
        const [ref] = streamableObjects[i];
        xref.addObjectStreamEntry(ref, objStmRef.obj, i);
      }
    }

    return xref;
  }

  /**
   * Determines if an object can be stored in an object stream.
   * Objects that cannot be in object streams:
   * - Stream objects (they have their own stream data)
   * - Objects with generation number > 0
   * - The document catalog (must be directly accessible)
   * - Encryption dictionaries (not applicable here, but listed for completeness)
   */
  private canBeInObjectStream(ref: PDFRef, obj: PDFObject): boolean {
    // Generation must be 0
    if (ref.gen !== 0) return false;
    // Catalog must be direct
    if (ref === this.catalogRef) return false;
    // Streams cannot be in object streams
    if (obj instanceof PDFStream) return false;
    return true;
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

  private writeXRefStream(
    writer: PDFWriter,
    xref: PDFXRefSection,
    infoRef: PDFRef | undefined,
    compress: boolean,
  ): number {
    const fileId = this.generateFileId();
    return xref.writeAsStream(
      writer,
      this.context.size,
      {
        Root: this.catalogRef,
        ...(infoRef && { Info: infoRef }),
        ID: PDFArray.of([fileId, fileId]),
      },
      compress,
    );
  }

  private writeXRefStreamTrailer(writer: PDFWriter, xrefOffset: number) {
    writer.appendString('startxref\n');
    writer.appendString(`${xrefOffset}\n`);
    writer.appendString('%%EOF\n');
  }

  private resolveXMPMetadata(): string | undefined {
    if (this.doc.unsafeXMPMetadata) {
      return this.doc.unsafeXMPMetadata;
    }
    if (this.doc.info) {
      return generateXMP(this.doc.info, this.doc.xmpFragments);
    }
    return undefined;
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
