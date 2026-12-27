import { ContentStream } from './content-stream.ts';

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
  /**
   * The name of the destination, must be unique in the document. Can
   * contain any Unicode characters. Names that differ only in how their
   * accents are stored are treated as the same name.
   */
  name: string;
  x: number;
  y: number;
};

/**
 * Page rotation in degrees, clockwise.
 */
export type PageRotation = 0 | 90 | 180 | 270;

/**
 * Represents a single page within a PDF document.
 */
export class PDFPage {
  private readonly _links: PDFLink[] = [];
  private readonly _destinations: PDFDestination[] = [];

  /**
   * The content stream of this page.
   */
  readonly contentStream: ContentStream = new ContentStream();

  /** The width of the page in user space units. */
  readonly width: number;
  /** The height of the page in user space units. */
  readonly height: number;
  /** The rotation of the page in degrees, clockwise. Must be a multiple of 90. */
  rotation: PageRotation = 0;

  /**
   * Creates a new PDFPage instance.
   */
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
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
