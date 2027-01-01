/**
 * Photos are reachable by anyone who has the link, and phones write the GPS position into them.
 * Returns the same picture without metadata, or null when it is not a JPEG or PNG.
 */
export function stripPhotoMetadata(buf: Buffer): Buffer | null {
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) return stripJpeg(buf);
  if (buf.length > 8 && buf.subarray(0, 8).equals(PNG_SIG)) return stripPng(buf);
  return null;
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_META = ['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'];

export const photoMime = (data: Uint8Array) => (data[0] === 0x89 && data[1] === 0x50 ? 'image/png' : 'image/jpeg');

/** Application segments that matter for decoding: JFIF, ICC colour profile, Adobe colour transform. */
function keepSegment(marker: number, body: Buffer) {
  if (marker === 0xfe) return false; // comment
  if (marker < 0xe0 || marker > 0xef) return true;
  if (marker === 0xe0 || marker === 0xee) return true;
  return marker === 0xe2 && body.subarray(0, 11).toString('latin1') === 'ICC_PROFILE';
}

function stripJpeg(buf: Buffer): Buffer | null {
  const out: Buffer[] = [buf.subarray(0, 2)];
  let i = 2;
  let sawScan = false;
  while (i + 1 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker === 0xff) { i++; continue; } // fill byte
    if (marker === 0xd9) { out.push(buf.subarray(i, i + 2)); return sawScan ? Buffer.concat(out) : null; } // whatever follows EOI is dropped
    if (i + 4 > buf.length) break;
    const end = i + 2 + buf.readUInt16BE(i + 2);
    if (end < i + 4 || end > buf.length) return null;
    if (keepSegment(marker, buf.subarray(i + 4, end))) out.push(buf.subarray(i, end));
    i = end;
    if (marker === 0xda) {
      sawScan = true;
      const start = i;
      // Entropy-coded data runs until a marker that is neither a stuffed zero nor a restart marker.
      while (i + 1 < buf.length && !(buf[i] === 0xff && buf[i + 1] !== 0 && !(buf[i + 1] >= 0xd0 && buf[i + 1] <= 0xd7))) i++;
      if (i + 1 >= buf.length) i = buf.length;
      out.push(buf.subarray(start, i));
    }
  }
  // Truncated file without EOI: still viewable, and everything kept so far is clean.
  return sawScan ? Buffer.concat([...out, Buffer.from([0xff, 0xd9])]) : null;
}

function stripPng(buf: Buffer): Buffer | null {
  const out: Buffer[] = [PNG_SIG];
  let i = 8;
  while (i + 12 <= buf.length) {
    const end = i + 12 + buf.readUInt32BE(i);
    if (end > buf.length) return null;
    const type = buf.subarray(i + 4, i + 8).toString('latin1');
    if (!PNG_META.includes(type)) out.push(buf.subarray(i, end));
    if (type === 'IEND') return Buffer.concat(out);
    i = end;
  }
  return null;
}
