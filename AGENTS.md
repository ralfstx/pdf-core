# Agent Instructions

This document guides automated coding agents working in this repository.
It defines conventions, constraints, architecture, workflows, and
patterns required to make correct and consistent changes in TypeScript
code.

## Repository Overview

This project develops a library that provides building blocks for
creating PDF documents.

## Project Architecture

### Module Structure

The codebase is organized into three main directories under `src/`:

- `core/` - Low-level PDF primitives (PDFObject, PDFDict, PDFArray,
  PDFName, PDFNumber, PDFString, PDFBool, PDFNull, PDFRef, PDFStream,
  PDFWriter). These represent the fundamental PDF data types.
- `document/` - Higher-level document structure (PDFDocument, PDFPage,
  PDFContext, PDFContentStream, PDFInstruction, PDFXRefSection).
- `font/` - Font handling (PDFFont interface, PDFStandardFont,
  PDFEmbeddedFont).

### Class Hierarchy

All PDF primitives extend the abstract `PDFObject` base class, which
defines a `write(writer: PDFWriter)` method for serialization.

### Key Patterns

**Factory methods over constructors**: Classes often provide static
`of()` factory methods for convenient instantiation (e.g.,
`PDFName.of('Foo')`, `PDFNumber.of(42)`, `PDFDict.of({ Key: value })`).

**PDFWriter for serialization**: All PDF objects serialize themselves
via a `write(writer: PDFWriter)` method. The `PDFWriter` handles byte
output with indentation support.

**PDFContext for object management**: The `PDFContext` class manages
PDF objects and assigns `PDFRef` references. Use
`context.addObject(obj)` to register objects and get their references.

**Primitive conversion**: Use `toPDFObject()` from `core/utils.ts` to
convert JavaScript primitives (string, number, boolean, null) to their
corresponding PDF objects.

**PDFInstruction for content streams**: Content stream operators are
represented as `PDFInstruction` objects with an operator and operands.

### Import Conventions

- Always include `.ts` extension in imports (for Deno compatibility).
- Use inline type imports: `import { type Foo } from './file.ts'`.
- Imports are sorted automatically by `simple-import-sort`.
- No default exports allowed (`import/no-default-export` rule).

### Module Dependencies

External dependencies are minimal:

- `@ralfstx/opentype` - Font parsing and subsetting.
- `pako` - Compression (FlateDecode filter for streams).

## Coding Conventions

### TypeScript Standards

Always use strict typing, avoid the use of `any`.
Use readonly arrays and objects where possible to enforce immutability.
Use type aliases instead of interfaces.

Use async/await—avoid raw Promises where possible, avoid promise chains.

Only use TypeScript features that support type stripping, i.e., no
enums, parameter properties, etc.

Order functions so that called functions appear after their callers.
This helps keeping the relevant code in view when reading from top to
bottom.

### Naming Conventions

- PascalCase for classes, types.
- camelCase for variables, functions.
- UPPER_SNAKE_CASE for constants and env keys.
- File naming: PascalCase for class files (`PDFDict.ts`), otherwise
  kebab-case (`test-utils.ts`).

### Error Handling

Use try/catch for async operations that may fail.

Do not try to stringify errors, add them as causes to new Error objects
instead.

Use graceful degradation: one tenant failure doesn't stop others.
Collect all outcomes for final reporting.

## Tools and Development Workflow

### Linting / Formatting

Prettier is used to enforce the code formatting.

Run `npm run lint` before committing.
Run `npm run format` to auto-format code.

### Testing

Vitest is used for testing.

Tests are located alongside source files in the `src/` folder.
Test files are named with `.test.ts` suffix (e.g., `PDFDict.test.ts`).

Use expect assertions to verify behavior.

Run `npm test` to execute tests.

**Test patterns**:

- Use `describe` blocks to group related tests, often by method name.
- Use the `write()` helper from `core/test-utils.ts` to serialize
  PDF objects to strings for assertions.
- Test both valid inputs and error cases.

Example test structure:

```typescript
import { describe, expect, it } from 'vitest';
import { write } from './test-utils.ts';

describe('PDFDict', () => {
  describe('set', () => {
    it('sets entry', () => {
      const dict = new PDFDict();
      dict.set('Name', 'Foo');
      expect(write(dict)).toBe('<<\n  /Name /Foo\n>>\n');
    });
  });
});
```

### Commit Messages

Follow these guidelines when writing commit messages:

### Format

```
<gitmoji> <summary>

[body]
```

### Gitmojis

- ✨: Use for a commit that adds a new feature
- 🐛: Use for a commit that fixes a bug
- 📝: Use for a commit that only changes documentation
- ♻️: Use for a commit that refactors code and neither fixes a bug nor adds a feature
- ⚡: Use for a commit that improves performance

### Summary

- Use imperative mood ("add feature" not "added feature").
- Capitalize the first letter.
- No period at the end.
- Keep it concise but descriptive.

### Body (optional)

- Start with the problem or requirement that motivated the change.
- Then describe what this commit does to address it.
- Explain what and why, not how.
- Focus on the effective change, only mention technical details when they are relevant.
- Use markdown formatting: wrap code identifiers, permissions, role names,
  API endpoints, file names, and technical terms in backticks.
- Write complete sentences.
- Do not use bullet points.
- Wrap at 72 characters.
- Use blank line to separate from header.
