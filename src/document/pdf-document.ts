import { DocumentBuilder } from './document-builder.ts';
import type { EmbeddedFile } from './embedded-files.ts';
import type { PDFPage } from './pdf-page.ts';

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
  private readonly _pages: PDFPage[] = [];
  private readonly _embeddedFiles: EmbeddedFile[] = [];
  private _info: PDFDocumentInfo | undefined;

  /**
   * The PDF version of this document.
   */
  readonly version: PDFVersion;

  /**
   * Creates a new PDFDocument.
   */
  constructor(options?: PDFDocumentOptions) {
    this.version = options?.version ?? '1.7';
    this._info = options?.info ? { ...options.info } : undefined;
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
    this._info = info;
  }

  /**
   * Returns the document metadata.
   */
  get info(): PDFDocumentInfo | undefined {
    return this._info;
  }

  /**
   * Adds an embedded file to the document.
   */
  addEmbeddedFile(embeddedFile: EmbeddedFile): void {
    this._embeddedFiles.push(embeddedFile);
  }

  /**
   * Returns an array of all embedded files in the document.
   */
  get embeddedFiles(): readonly EmbeddedFile[] {
    return this._embeddedFiles;
  }

  /**
   * Writes the PDF document and returns the bytes as a Uint8Array.
   */
  write(opts?: { compress?: boolean }): Uint8Array {
    const docBuilder = new DocumentBuilder(this);
    return docBuilder.write(opts);
  }
}
