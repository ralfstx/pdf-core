import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PDFArray } from '../core/pdf-array.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFNumber } from '../core/pdf-number.ts';
import type { PDFRef } from '../core/pdf-ref.ts';
import type { PDFStream } from '../core/pdf-stream.ts';
import { PDFString } from '../core/pdf-string.ts';
import { DocumentBuilder } from './document-builder.ts';
import { embedFile } from './embedded-files.ts';
import { PDFDocument } from './pdf-document.ts';

describe('embedded files', () => {
  let docBuilder: DocumentBuilder;

  beforeEach(() => {
    const document = new PDFDocument();
    docBuilder = new DocumentBuilder(document);

    vi.stubEnv('TZ', 'UTC');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('embedFile', () => {
    it('creates all necessary PDF objects for an embedded file', () => {
      const embeddedFile = {
        content: new TextEncoder().encode('Hello, World!'),
        fileName: 'test.txt',
        mimeType: 'text/plain',
        description: 'A test file',
        creationDate: new Date('2024-01-01T12:00:00Z'),
        modDate: new Date('2024-01-02T12:00:00Z'),
        afRelationship: 'Data' as const,
      };

      embedFile(embeddedFile, docBuilder);

      // Check Names/EmbeddedFiles structure
      const names = docBuilder.catalog.get('Names') as PDFDict;
      const embeddedFiles = names.get('EmbeddedFiles') as PDFDict;
      const embeddedFilesNames = embeddedFiles.get('Names') as PDFArray;
      expect(embeddedFilesNames.size()).toBe(2); // [name, filespec ref]

      // Check file spec
      expect(embeddedFilesNames.at(0)).toEqual(PDFString.unicode('test.txt'));
      const fileSpecRef = embeddedFilesNames.at(1) as PDFRef;
      const fileSpec = docBuilder.context.getObject(fileSpecRef) as PDFDict;
      expect(fileSpec.get('Type')).toEqual(PDFName.of('Filespec'));
      expect(fileSpec.get('F')).toEqual(PDFString.of('test.txt'));
      expect(fileSpec.get('UF')).toEqual(PDFString.unicode('test.txt'));
      expect(fileSpec.get('Desc')).toEqual(PDFString.unicode('A test file'));
      expect(fileSpec.get('AFRelationship')).toEqual(PDFName.of('Data'));

      // Check embedded file stream
      const efDict = fileSpec.get('EF') as PDFDict;
      const embeddedFileRef = efDict.get('F') as PDFRef;
      const embeddedFileStream = docBuilder.context.getObject(embeddedFileRef) as PDFStream;
      expect(embeddedFileStream.dict.get('Type')).toEqual(PDFName.of('EmbeddedFile'));
      expect(embeddedFileStream.dict.get('Subtype')).toEqual(PDFName.of('text/plain'));
      const params = embeddedFileStream.dict.get('Params') as PDFDict;
      expect(params.get('Size')).toEqual(PDFNumber.of(embeddedFile.content.byteLength));
      expect(params.get('CreationDate')).toEqual(PDFString.of('D:20240101120000Z'));
      expect(params.get('ModDate')).toEqual(PDFString.of('D:20240102120000Z'));

      // Check AF array in catalog
      const af = docBuilder.catalog.get('AF') as PDFArray;
      expect(af.size()).toBe(1);
      expect(af.at(0)).toEqual(fileSpecRef);
    });

    it('adds multiple embedded files correctly', () => {
      const embeddedFile1 = {
        content: new TextEncoder().encode('File One Content'),
        fileName: 'file1.txt',
      };
      const embeddedFile2 = {
        content: new TextEncoder().encode('File Two Content'),
        fileName: 'file2.txt',
      };

      embedFile(embeddedFile1, docBuilder);
      embedFile(embeddedFile2, docBuilder);

      const names = docBuilder.catalog.get('Names') as PDFDict;
      const embeddedFiles = names.get('EmbeddedFiles') as PDFDict;
      const embeddedFilesNames = embeddedFiles.get('Names') as PDFArray;
      expect(embeddedFilesNames.size()).toBe(4); // [name1, filespecRef1, name2, filespecRef2]

      expect(embeddedFilesNames.at(0)).toEqual(PDFString.unicode('file1.txt'));
      expect(embeddedFilesNames.at(2)).toEqual(PDFString.unicode('file2.txt'));

      const af = docBuilder.catalog.get('AF') as PDFArray;
      expect(af.size()).toBe(2);
    });

    it('uses unique keys for files with the same name', () => {
      for (const fileName of ['a.txt', 'a.txt', 'a.txt (2)', 'a.txt']) {
        embedFile({ content: new Uint8Array([1, 2, 3]), fileName }, docBuilder);
      }

      const names = docBuilder.catalog.get('Names') as PDFDict;
      const embeddedFilesNames = (names.get('EmbeddedFiles') as PDFDict).get('Names') as PDFArray;
      const keys = [0, 2, 4, 6].map((i) => embeddedFilesNames.at(i));
      expect(keys).toEqual(['a.txt', 'a.txt (2)', 'a.txt (2) (2)', 'a.txt (3)'].map((key) => PDFString.unicode(key)));
      const fileSpecs = [1, 3, 5, 7].map((i) => docBuilder.context.getObject(embeddedFilesNames.at(i) as PDFRef));
      expect(fileSpecs.map((fileSpec) => (fileSpec as PDFDict).get('UF'))).toEqual(
        ['a.txt', 'a.txt', 'a.txt (2)', 'a.txt'].map((name) => PDFString.unicode(name)),
      );
    });

    it('supports file names with characters outside Latin-1', () => {
      embedFile({ content: new Uint8Array([1, 2, 3]), fileName: 'Größe Łódź 😀.xml' }, docBuilder);

      const names = docBuilder.catalog.get('Names') as PDFDict;
      const embeddedFilesNames = (names.get('EmbeddedFiles') as PDFDict).get('Names') as PDFArray;
      expect(embeddedFilesNames.at(0)).toEqual(PDFString.unicode('Größe Łódź 😀.xml'));
      const fileSpec = docBuilder.context.getObject(embeddedFilesNames.at(1) as PDFRef) as PDFDict;
      expect(fileSpec.get('F')).toEqual(PDFString.of('Größe _ód_ _.xml'));
      expect(fileSpec.get('UF')).toEqual(PDFString.unicode('Größe Łódź 😀.xml'));
    });
  });
});
