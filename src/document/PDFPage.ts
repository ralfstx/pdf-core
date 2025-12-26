import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { PDFName } from '../core/PDFName.ts';
import type { PDFFont } from '../font/PDFFont.ts';
import { PDFContentStream } from './PDFContentStream.ts';
import type { PDFInstruction } from './PDFInstruction.ts';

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

  #fonts: Map<PDFName, PDFFont> = new Map();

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

  fonts(): IterableIterator<[PDFName, PDFFont]> {
    return this.#fonts.entries();
  }

  /**
   * Adds a font to the page's resources and returns its PDFName.
   */
  addFont(font: PDFFont): PDFName {
    const name = PDFName.of('F' + (this.#fonts.size + 1));
    this.#fonts.set(name, font);
    return name;
  }

  /**
   * Appends a PDF instruction to the page's content stream.
   */
  append(instruction: PDFInstruction): void {
    this.contentStream.append(instruction);
  }
}
