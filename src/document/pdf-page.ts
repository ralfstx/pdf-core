import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import type { PDFFont } from '../font/pdf-font.ts';
import { PDFContentStream } from './pdf-content-stream.ts';
import type { PDFInstruction } from './pdf-instruction.ts';

/**
 * A link annotation on a page.
 * - `url`: Links to an external URL.
 * - `destination`: Links to a named destination within the document.
 */
export type PDFLink =
  | { type: 'url'; x: number; y: number; width: number; height: number; url: string }
  | { type: 'destination'; x: number; y: number; width: number; height: number; destination: string };

/**
 * A named destination on a page.
 */
export type PDFDestination = {
  name: string;
  x: number;
  y: number;
};

/**
 * Represents a single page within a PDF document.
 */
export class PDFPage {
  /** The width of the page in user space units. */
  readonly width: number;
  /** The height of the page in user space units. */
  readonly height: number;
  /**
   * The dictionary representing this page.
   * Direct manipulation is for advanced use cases.
   */
  readonly pageDict: PDFDict;
  /**
   * The resources dictionary for this page.
   * Direct manipulation is for advanced use cases.
   * Fonts should only be added using `addFont`.
   */
  readonly resourcesDict: PDFDict;
  /**
   * The content stream for this page.
   * Use `append` instead of manipulating directly.
   */
  readonly contentStream: PDFContentStream;

  private _fonts: Map<PDFName, PDFFont> = new Map();
  private _links: PDFLink[] = [];
  private _destinations: PDFDestination[] = [];

  /**
   * Creates a new PDFPage instance.
   */
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.pageDict = new PDFDict();
    this.resourcesDict = new PDFDict();
    this.pageDict.set('Type', 'Page');
    this.pageDict.set('Resources', this.resourcesDict);
    this.pageDict.set('MediaBox', PDFArray.of([0, 0, width, height]));
    this.contentStream = new PDFContentStream();
  }

  /**
   * Returns an iterator over all fonts added to this page.
   */
  fonts(): IterableIterator<[PDFName, PDFFont]> {
    return this._fonts.entries();
  }

  /**
   * Returns an iterator over all link annotations on this page.
   */
  links(): IterableIterator<PDFLink> {
    return this._links.values();
  }

  /**
   * Returns an iterator over all named destinations on this page.
   */
  destinations(): IterableIterator<PDFDestination> {
    return this._destinations.values();
  }

  /**
   * Adds a font to the page's resources and returns its PDFName.
   */
  addFont(font: PDFFont): PDFName {
    const name = PDFName.of('F' + (this._fonts.size + 1));
    this._fonts.set(name, font);
    return name;
  }

  /**
   * Appends a PDF instruction to the page's content stream.
   */
  addInstructions(...instructions: readonly PDFInstruction[]): void {
    this.contentStream.appendInstructions(...instructions);
  }

  /**
   * Adds a link annotation to this page.
   */
  addLink(link: PDFLink): void {
    this._links.push(link);
  }

  /**
   * Adds a named destination to this page.
   */
  addDestination(destination: PDFDestination): void {
    this._destinations.push(destination);
  }
}
