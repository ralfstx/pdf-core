import { describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import type { PDFDict } from '../core/pdf-dict.ts';
import { PDFName } from '../core/pdf-name.ts';
import { PDFRef } from '../core/pdf-ref.ts';
import { PDFString } from '../core/pdf-string.ts';
import { DocumentBuilder } from './document-builder.ts';
import { ICCColorSpace } from './icc-color-space.ts';
import { registerOutputIntent } from './output-intent.ts';
import { PDFDocument } from './pdf-document.ts';

const sampleProfile = new Uint8Array([1, 2, 3, 4, 5]);

describe('registerOutputIntent', () => {
  it('adds OutputIntents array to catalog', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);
    const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });

    registerOutputIntent(
      {
        subtype: 'GTS_PDFA1',
        outputConditionIdentifier: 'sRGB IEC61966-2.1',
        destOutputProfile: icc,
      },
      docBuilder,
    );

    const outputIntents = docBuilder.catalog.get('OutputIntents') as PDFArray;
    expect(outputIntents).toBeInstanceOf(PDFArray);
    expect(outputIntents.size()).toBe(1);
  });

  it('creates output intent dict with required fields', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);
    const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });

    registerOutputIntent(
      {
        subtype: 'GTS_PDFA1',
        outputConditionIdentifier: 'sRGB IEC61966-2.1',
        destOutputProfile: icc,
      },
      docBuilder,
    );

    const outputIntents = docBuilder.catalog.get('OutputIntents') as PDFArray;
    const intentRef = outputIntents.at(0) as PDFRef;
    const intentDict = docBuilder.context.getObject(intentRef) as PDFDict;
    expect(intentDict.get('Type')).toEqual(PDFName.of('OutputIntent'));
    expect(intentDict.get('S')).toEqual(PDFName.of('GTS_PDFA1'));
    expect(intentDict.get('OutputConditionIdentifier')).toEqual(PDFString.of('sRGB IEC61966-2.1'));
    expect(intentDict.get('DestOutputProfile')).toBeInstanceOf(PDFRef);
  });

  it('includes optional fields when provided', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);
    const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });

    registerOutputIntent(
      {
        subtype: 'GTS_PDFA1',
        outputConditionIdentifier: 'sRGB IEC61966-2.1',
        destOutputProfile: icc,
        outputCondition: 'sRGB',
        registryName: 'http://www.color.org',
        info: 'sRGB IEC61966-2.1',
      },
      docBuilder,
    );

    const outputIntents = docBuilder.catalog.get('OutputIntents') as PDFArray;
    const intentRef = outputIntents.at(0) as PDFRef;
    const intentDict = docBuilder.context.getObject(intentRef) as PDFDict;
    expect(intentDict.get('OutputCondition')).toEqual(PDFString.of('sRGB'));
    expect(intentDict.get('RegistryName')).toEqual(PDFString.of('http://www.color.org'));
    expect(intentDict.get('Info')).toEqual(PDFString.unicode('sRGB IEC61966-2.1'));
  });

  it('omits optional fields when not provided', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);
    const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });

    registerOutputIntent(
      {
        subtype: 'GTS_PDFA1',
        outputConditionIdentifier: 'sRGB',
        destOutputProfile: icc,
      },
      docBuilder,
    );

    const outputIntents = docBuilder.catalog.get('OutputIntents') as PDFArray;
    const intentRef = outputIntents.at(0) as PDFRef;
    const intentDict = docBuilder.context.getObject(intentRef) as PDFDict;
    expect(intentDict.get('OutputCondition')).toBeUndefined();
    expect(intentDict.get('RegistryName')).toBeUndefined();
    expect(intentDict.get('Info')).toBeUndefined();
  });

  it('rejects non-ASCII string fields', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);
    const icc = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });
    const intent = { subtype: 'GTS_PDFA1', outputConditionIdentifier: 'sRGB', destOutputProfile: icc };

    expect(() => registerOutputIntent({ ...intent, outputConditionIdentifier: 'sRGB — Pro' }, docBuilder)).toThrow(
      'OutputConditionIdentifier must be an ASCII string',
    );
    expect(() => registerOutputIntent({ ...intent, outputCondition: 'Farbraum — Pro' }, docBuilder)).toThrow(
      'OutputCondition must be an ASCII string',
    );
    expect(() => registerOutputIntent({ ...intent, registryName: 'http://example.com/über' }, docBuilder)).toThrow(
      'RegistryName must be an ASCII string',
    );
  });

  it('appends multiple output intents', () => {
    const doc = new PDFDocument();
    const docBuilder = new DocumentBuilder(doc);
    const icc1 = ICCColorSpace.of({ data: sampleProfile, numComponents: 3 });
    const icc2 = ICCColorSpace.of({ data: new Uint8Array([10, 20, 30]), numComponents: 4 });

    registerOutputIntent(
      { subtype: 'GTS_PDFA1', outputConditionIdentifier: 'sRGB', destOutputProfile: icc1 },
      docBuilder,
    );
    registerOutputIntent(
      { subtype: 'GTS_PDFX', outputConditionIdentifier: 'FOGRA39', destOutputProfile: icc2 },
      docBuilder,
    );

    const outputIntents = docBuilder.catalog.get('OutputIntents') as PDFArray;
    expect(outputIntents.size()).toBe(2);
  });
});
