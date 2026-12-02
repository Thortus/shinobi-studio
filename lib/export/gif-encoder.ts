/**
 * Lightweight, zero-dependency GIF89a LZW encoder with NETSCAPE2.0 infinite loop.
 * Uses a fast 256-color RGB332 global palette for reliable client-side GIF export.
 */

function buildRgb332Palette(): Uint8Array {
  const pal = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const r = ((i >> 5) & 0x07) * 36;
    const g = ((i >> 2) & 0x07) * 36;
    const b = (i & 0x03) * 85;
    pal[i * 3] = Math.min(255, r);
    pal[i * 3 + 1] = Math.min(255, g);
    pal[i * 3 + 2] = Math.min(255, b);
  }
  return pal;
}

function quantizeRgbaToRgb332(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    const r = rgba[p] >> 5;
    const g = rgba[p + 1] >> 5;
    const b = rgba[p + 2] >> 6;
    out[i] = (r << 5) | (g << 2) | b;
  }
  return out;
}

function lzwEncode(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const out: number[] = [];

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const dict = new Map<number, number>();

  let bitBuf = 0;
  let bitCount = 0;

  const pushCode = (code: number) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  pushCode(clearCode);

  if (indices.length > 0) {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const found = dict.get(key);
      if (found !== undefined) {
        prefix = found;
      } else {
        pushCode(prefix);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize++;
          }
        } else {
          pushCode(clearCode);
          dict.clear();
          codeSize = minCodeSize + 1;
          nextCode = eoiCode + 1;
        }
        prefix = k;
      }
    }
    pushCode(prefix);
  }

  pushCode(eoiCode);
  if (bitCount > 0) out.push(bitBuf & 0xff);
  return new Uint8Array(out);
}

export class SimpleGifEncoder {
  private bytes: number[] = [];
  private width: number;
  private height: number;
  private started = false;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  private writeU16(v: number) {
    this.bytes.push(v & 0xff, (v >> 8) & 0xff);
  }

  private writeStr(s: string) {
    for (let i = 0; i < s.length; i++) this.bytes.push(s.charCodeAt(i));
  }

  public start(loop = true) {
    if (this.started) return;
    this.started = true;
    this.writeStr('GIF89a');
    this.writeU16(this.width);
    this.writeU16(this.height);
    // Global color table flag (1) + color res (7) + sort (0) + size (7 => 256 colors)
    this.bytes.push(0xf7, 0x00, 0x00);

    const pal = buildRgb332Palette();
    for (let i = 0; i < pal.length; i++) this.bytes.push(pal[i]);

    if (loop) {
      // NETSCAPE2.0 infinite loop application extension
      this.bytes.push(0x21, 0xff, 0x0b);
      this.writeStr('NETSCAPE2.0');
      this.bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);
    }
  }

  public addFrame(rgba: Uint8ClampedArray, delayCs = 8) {
    if (!this.started) this.start(true);
    // Graphic Control Extension
    this.bytes.push(0x21, 0xf9, 0x04, 0x00);
    this.writeU16(Math.max(2, delayCs));
    this.bytes.push(0x00, 0x00);

    // Image Descriptor
    this.bytes.push(0x2c);
    this.writeU16(0);
    this.writeU16(0);
    this.writeU16(this.width);
    this.writeU16(this.height);
    this.bytes.push(0x00);

    // Image Data
    const minCodeSize = 8;
    this.bytes.push(minCodeSize);
    const indices = quantizeRgbaToRgb332(rgba, this.width, this.height);
    const compressed = lzwEncode(indices, minCodeSize);

    let offset = 0;
    while (offset < compressed.length) {
      const chunkLen = Math.min(255, compressed.length - offset);
      this.bytes.push(chunkLen);
      for (let i = 0; i < chunkLen; i++) {
        this.bytes.push(compressed[offset + i]);
      }
      offset += chunkLen;
    }
    this.bytes.push(0x00);
  }

  public finish(): Blob {
    this.bytes.push(0x3b); // GIF trailer
    return new Blob([new Uint8Array(this.bytes)], { type: 'image/gif' });
  }
}
