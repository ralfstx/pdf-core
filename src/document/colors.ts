import { ICCColorSpace } from './icc-color-space.ts';

/**
 * A device color space supported in PDF: `DeviceGray`, `DeviceRGB`,
 * or `DeviceCMYK`.
 */
export type DeviceColorSpace = 'DeviceGray' | 'DeviceRGB' | 'DeviceCMYK';

/**
 * A color space used in PDF, which can be either a device color space
 * or an ICC-based color space.
 */
export type ColorSpace = DeviceColorSpace | ICCColorSpace;

/**
 * A color value that bundles a color space with its component values.
 */
export type Color = { colorSpace: ColorSpace; components: number[] };

export function verifyColor(color: Color): void {
  const expected = getNumComponents(color.colorSpace);
  if (color.components.length !== expected) {
    const s = expected === 1 ? '' : 's';
    throw new TypeError(`Expected ${expected} color component${s}, got ${color.components.length}`);
  }

  const range = color.colorSpace instanceof ICCColorSpace ? color.colorSpace.range : undefined;
  for (let i = 0; i < color.components.length; i++) {
    const v = color.components[i];
    const min = range ? range[2 * i] : 0;
    const max = range ? range[2 * i + 1] : 1;
    if (!isInRange(v, min, max)) {
      throw new TypeError(`Color component ${i + 1} must be in the range [${min}, ${max}]`);
    }
  }
}

function isInRange(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

export function deviceColorSpaceFrom(numComponents: 1 | 3 | 4): DeviceColorSpace {
  if (numComponents === 1) return 'DeviceGray';
  if (numComponents === 3) return 'DeviceRGB';
  if (numComponents === 4) return 'DeviceCMYK';
  throw new Error(`Unsupported number of color components: ${numComponents as number}`);
}

export function getNumComponents(colorSpace: ColorSpace): number {
  if (colorSpace === 'DeviceGray') return 1;
  if (colorSpace === 'DeviceRGB') return 3;
  if (colorSpace === 'DeviceCMYK') return 4;
  return colorSpace.numComponents;
}

export function colorSpaceKey(colorSpace: ColorSpace): string {
  return typeof colorSpace === 'string' ? colorSpace : colorSpace.key;
}
