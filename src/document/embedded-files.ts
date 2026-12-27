import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import { PDFStream } from '../core/pdf-stream.ts';
import { PDFString } from '../core/pdf-string.ts';
import { formatPDFDate } from '../core/utils.ts';
import type { DocumentBuilder } from './document-builder.ts';

/**
 * Options for embedding a file in the PDF document.
 */
export type EmbeddedFile = {
  /** The file content as a Uint8Array. */
  content: Uint8Array;
  /**
   * The file name to display for the embedded file. Can contain any
   * Unicode characters. Older PDF viewers may show characters outside
   * Latin-1 as underscores.
   */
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
    'Source' | 'Data' | 'Alternative' | 'Supplement' | 'EncryptedPayload' | 'FormData' | 'Schema' | 'Unspecified';
};

export function embedFile(file: EmbeddedFile, docBuilder: DocumentBuilder): void {
  const embeddedFile = PDFStream.compressed(
    file.content,
    PDFDict.of({
      Type: 'EmbeddedFile',
      Subtype: file.mimeType ? PDFName.of(file.mimeType) : undefined,
      Params: PDFDict.of({
        Size: PDFNumber.of(file.content.byteLength),
        CreationDate: file.creationDate ? PDFString.of(formatPDFDate(file.creationDate)) : undefined,
        ModDate: file.modDate ? PDFString.of(formatPDFDate(file.modDate)) : undefined,
      }),
    }),
  );
  const embeddedFileRef = docBuilder.context.addObject(embeddedFile);

  const fileSpec = PDFDict.of({
    Type: 'Filespec',
    // Only a fallback for viewers that don't support UF, cannot hold characters outside Latin-1
    F: PDFString.of(file.fileName.replaceAll(/[\u{100}-\u{10ffff}]/gu, '_')),
    UF: PDFString.unicode(file.fileName),
    EF: PDFDict.of({ F: embeddedFileRef }),
    Desc: file.description ? PDFString.unicode(file.description) : undefined,
    AFRelationship: file.afRelationship ? PDFName.of(file.afRelationship) : undefined,
  });
  const fileSpecRef = docBuilder.context.addObject(fileSpec);

  const names = docBuilder.catalog.update('Names', (prev) => prev ?? new PDFDict()) as PDFDict;
  const embeddedFiles = names.update('EmbeddedFiles', (prev) => prev ?? new PDFDict()) as PDFDict;
  const embeddedFilesNames = embeddedFiles.update('Names', (prev) => prev ?? new PDFArray()) as PDFArray;
  embeddedFilesNames.push(PDFString.unicode(createUniqueKey(docBuilder.embeddedFileKeys, file.fileName)));
  embeddedFilesNames.push(fileSpecRef);

  /**
   * The AF entry is required for PDF-A3 compliance
   * See https://www.pdfa.org/wp-content/uploads/2018/10/PDF20_AN002-AF.pdf
   */
  const AF = docBuilder.catalog.update('AF', (prev) => prev ?? new PDFArray()) as PDFArray;
  AF.push(fileSpecRef);
}

/**
 * Creates a key for the name tree. Keys must be unique, but files may
 * have the same name. The name to display is in the file specification.
 *
 * @param usedKeys Maps each key in use to the last number added to it
 */
function createUniqueKey(usedKeys: Map<string, number>, fileName: string): string {
  let key = fileName;
  let n = usedKeys.get(fileName) ?? 1;
  while (usedKeys.has(key)) {
    key = `${fileName} (${++n})`;
  }
  usedKeys.set(key, 1);
  usedKeys.set(fileName, n);
  return key;
}
