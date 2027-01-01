import { describe, expect, it } from 'vitest';
import { photoMime, stripPhotoMetadata } from './photo';

const seg = (marker: number, body: string | Buffer) => {
  const b = Buffer.from(body as string, 'latin1');
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(b.length + 2, 2);
  return Buffer.concat([head, b]);
};
const SOI = Buffer.from([0xff, 0xd8]), EOI = Buffer.from([0xff, 0xd9]);
// Stuffed zero and a restart marker must not end the scan.
const SCAN = Buffer.from([1, 2, 0xff, 0x00, 3, 0xff, 0xd0, 4]);
const jpeg = (...extra: Buffer[]) => Buffer.concat([SOI, seg(0xe0, 'JFIF\0'), ...extra, seg(0xdb, 'quant'), seg(0xda, 'sos'), SCAN, EOI]);

describe('stripPhotoMetadata', () => {
  it('removes EXIF, IPTC and comments and keeps the picture', () => {
    const dirty = jpeg(seg(0xe1, 'Exif\0\0GPS-50.85'), seg(0xed, 'Photoshop GPS'), seg(0xfe, 'GPS comment'));
    expect(stripPhotoMetadata(dirty)!.equals(jpeg())).toBe(true);
  });
  it('keeps the colour profile but not other APP2 data', () => {
    const icc = seg(0xe2, 'ICC_PROFILE\0abc');
    expect(stripPhotoMetadata(jpeg(icc, seg(0xe2, 'MPF\0GPS')))!.equals(jpeg(icc))).toBe(true);
  });
  it('drops data hidden after the end of the image', () => {
    expect(stripPhotoMetadata(Buffer.concat([jpeg(), Buffer.from('GPS trailer')]))!.equals(jpeg())).toBe(true);
  });
  it('removes text and EXIF chunks from PNG', () => {
    const chunk = (type: string, body: string) => {
      const len = Buffer.alloc(4); len.writeUInt32BE(body.length);
      return Buffer.concat([len, Buffer.from(type + body, 'latin1'), Buffer.alloc(4)]);
    };
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const clean = Buffer.concat([sig, chunk('IHDR', 'x'), chunk('IDAT', 'y'), chunk('IEND', '')]);
    const dirty = Buffer.concat([sig, chunk('IHDR', 'x'), chunk('eXIf', 'GPS'), chunk('tEXt', 'GPS'), chunk('IDAT', 'y'), chunk('IEND', '')]);
    expect(stripPhotoMetadata(dirty)!.equals(clean)).toBe(true);
    expect(photoMime(clean)).toBe('image/png');
  });
  it('refuses anything that is not a picture', () => {
    expect(stripPhotoMetadata(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
    expect(stripPhotoMetadata(Buffer.concat([SOI, Buffer.from('nonsense')]))).toBeNull();
  });
});
