/**
 * Parses an Intel HEX string into a flat flash byte array.
 */
export function parseIntelHex(hex: string, flashSize = 32768): Uint8Array {
  const target = new Uint8Array(flashSize);
  let upperAddr = 0;

  const lines = hex.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || !line.startsWith(":")) continue;

    const byteCount = parseInt(line.slice(1, 3), 16);
    const addr = parseInt(line.slice(3, 7), 16);
    const recordType = parseInt(line.slice(7, 9), 16);

    if (recordType === 0x01) {
      break; // EOF
    } else if (recordType === 0x02) {
      upperAddr = parseInt(line.slice(9, 13), 16) << 4;
    } else if (recordType === 0x04) {
      upperAddr = parseInt(line.slice(9, 13), 16) << 16;
    } else if (recordType === 0x00) {
      for (let i = 0; i < byteCount; i++) {
        const val = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16);
        const fullAddr = upperAddr + addr + i;
        if (fullAddr >= 0 && fullAddr < target.length && !Number.isNaN(val)) {
          target[fullAddr] = val;
        }
      }
    }
  }

  return target;
}
