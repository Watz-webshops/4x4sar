import { describe, expect, it } from 'vitest';
import { photoRoom } from './vehicle-photos';

describe('photoRoom', () => {
  it('accepts up to five in total', () => {
    expect(photoRoom(0, 3)).toEqual({ accepted: 3, refused: 0 });
    expect(photoRoom(0, 5)).toEqual({ accepted: 5, refused: 0 });
    expect(photoRoom(2, 5)).toEqual({ accepted: 3, refused: 2 });
  });
  it('refuses the sixth photo', () => {
    expect(photoRoom(5, 1)).toEqual({ accepted: 0, refused: 1 });
    expect(photoRoom(0, 6)).toEqual({ accepted: 5, refused: 1 });
  });
});
