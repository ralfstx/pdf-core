import { describe, expect, it } from 'vitest';

import { PDFArray } from '../core/pdf-array.ts';
import { PDFDict } from '../core/pdf-dict.ts';
import { PDFString } from '../core/pdf-string.ts';
import { findDuplicateKey, sortNameTree } from './name-tree.ts';

describe('sortNameTree', () => {
  it('sorts entries by key', () => {
    const tree = createNameTree(['b', 'c', 'a', 'bb']);

    sortNameTree(tree);

    expect(tree.get('Names')!.toString()).toBe('[(a) 2 (b) 0 (bb) 3 (c) 1]');
  });

  it('sorts by bytes, not by locale', () => {
    const tree = createNameTree(['\xe4', 'a', 'Z']);

    sortNameTree(tree);

    expect(tree.get('Names')!.toString()).toBe('[(Z) 2 (a) 1 (\\344) 0]');
  });

  it('keeps the order of entries with equal keys', () => {
    const tree = createNameTree(['b', 'a', 'b', 'a']);

    sortNameTree(tree);

    expect(tree.get('Names')!.toString()).toBe('[(a) 1 (a) 3 (b) 0 (b) 2]');
  });
});

describe('findDuplicateKey', () => {
  it('returns undefined if all keys are unique', () => {
    expect(findDuplicateKey(createNameTree([]))).toBeUndefined();
    expect(findDuplicateKey(createNameTree(['a', 'b', 'c']))).toBeUndefined();
  });

  it('returns the first duplicate key', () => {
    expect(findDuplicateKey(createNameTree(['a', 'b', 'b', 'c', 'c']))).toBe('b');
  });
});

function createNameTree(keys: string[]): PDFDict {
  return PDFDict.of({ Names: PDFArray.of(keys.flatMap((key, i) => [PDFString.of(key), i])) });
}
