export function str(array: Uint8Array) {
  return new TextDecoder().decode(array);
}
