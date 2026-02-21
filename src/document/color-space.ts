import type { ICCColorSpace } from './icc-color-space.ts';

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

export function getNumComponents(colorSpace: ColorSpace): number {
  if (colorSpace === 'DeviceGray') return 1;
  if (colorSpace === 'DeviceRGB') return 3;
  if (colorSpace === 'DeviceCMYK') return 4;
  return colorSpace.numComponents;
}

export function colorSpaceKey(colorSpace: ColorSpace): string {
  return typeof colorSpace === 'string' ? colorSpace : colorSpace.key;
}
