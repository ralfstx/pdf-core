import { PDFArray } from '../core/PDFArray.ts';
import { PDFDict } from '../core/PDFDict.ts';
import { PDFName } from '../core/PDFName.ts';
import { PDFNumber } from '../core/PDFNumber.ts';
import { FlateDecodeFilter, PDFStream } from '../core/PDFStream.ts';
import { PDFString } from '../core/PDFString.ts';
import { formatPDFDate } from '../core/utils.ts';
import type { PDFDocument } from '../index.ts';

/**
 * Options for embedding a file in the PDF document.
 */
export type EmbeddedFile = {
  /** The file content as a Uint8Array. */
  content: Uint8Array;
  /** The file name to display for the embedded file. */
  fileName: string;
  /** MIME type of the file (e.g., 'application/xml', 'text/plain'). */
  mimeType?: string;
  /** Description of the embedded file. */
  description?: string;
  /** Creation date of the original file. */
  creationDate?: Date;
  /** Modification date of the original file. */
  modDate?: Date;
  /**
   * The relationship of the embedded file to the document. Required for
   * PDF/A-3 compliance. See
   * https://www.pdfa.org/wp-content/uploads/2018/10/PDF20_AN002-AF.pdf
   */
  afRelationship?:
    | 'Source'
    | 'Data'
    | 'Alternative'
    | 'Supplement'
    | 'EncryptedPayload'
    | 'FormData'
    | 'Schema'
    | 'Unspecified';
};

export function embedFile(file: EmbeddedFile, document: PDFDocument): void {
  const embeddedFile = new PDFStream(file.content, { filter: new FlateDecodeFilter() });
  embeddedFile.dict.set('Type', 'EmbeddedFile');
  if (file.mimeType) {
    embeddedFile.dict.set('Subtype', PDFName.of(file.mimeType));
  }
  embeddedFile.dict.set(
    'Params',
    PDFDict.of({
      Size: PDFNumber.of(file.content.byteLength),
      CreationDate: file.creationDate ? PDFString.of(formatPDFDate(file.creationDate)) : undefined,
      ModDate: file.modDate ? PDFString.of(formatPDFDate(file.modDate)) : undefined,
    }),
  );
  const embeddedFileRef = document.context.addObject(embeddedFile);

  const fileSpec = PDFDict.of({
    Type: 'Filespec',
    F: PDFString.of(file.fileName),
    UF: PDFString.unicode(file.fileName),
    EF: PDFDict.of({ F: embeddedFileRef }),
    Desc: file.description ? PDFString.unicode(file.description) : undefined,
    AFRelationship: file.afRelationship ? PDFName.of(file.afRelationship) : undefined,
  });
  const fileSpecRef = document.context.addObject(fileSpec);

  const names = document.catalog.update('Names', (prev) => prev ?? new PDFDict()) as PDFDict;
  const embeddedFiles = names.update('EmbeddedFiles', (prev) => prev ?? new PDFDict()) as PDFDict;
  const embeddedFilesNames = embeddedFiles.update('Names', (prev) => prev ?? new PDFArray()) as PDFArray;
  embeddedFilesNames.push(PDFString.unicode(file.fileName));
  embeddedFilesNames.push(fileSpecRef);

  /**
   * The AF entry is required for PDF-A3 compliance
   * See https://www.pdfa.org/wp-content/uploads/2018/10/PDF20_AN002-AF.pdf
   */
  const AF = document.catalog.update('AF', (prev) => prev ?? new PDFArray()) as PDFArray;
  AF.push(fileSpecRef);
}
