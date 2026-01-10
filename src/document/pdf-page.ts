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
  private readonly _content: PDFInstruction[] = [];
  private readonly _links: PDFLink[] = [];
  private readonly _destinations: PDFDestination[] = [];

  /** The width of the page in user space units. */
  readonly width: number;
  /** The height of the page in user space units. */
  readonly height: number;

  /**
   * Creates a new PDFPage instance.
   */
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  /**
   * The content of this page.
   * Use `addInstructions` instead of manipulating directly.
   */
  get content(): readonly PDFInstruction[] {
    return this._content;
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
   * Appends a PDF instruction to this page's content stream.
   */
  addInstructions(...instructions: readonly PDFInstruction[]): void {
    this._content.push(...instructions);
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
