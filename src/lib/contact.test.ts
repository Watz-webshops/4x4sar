import { describe, expect, it } from 'vitest';
import { contactLinks } from './contact';

describe('contactLinks', () => {
  it('cleans up international numbers', () => {
    expect(contactLinks('+32 400 00 00 01')).toEqual({ tel: 'tel:+32400000001', whatsapp: 'https://wa.me/32400000001' });
    expect(contactLinks('0032 (0)400/00.00.01')).toEqual({ tel: 'tel:+32400000001', whatsapp: 'https://wa.me/32400000001' });
  });
  it('a local number can be called but has no WhatsApp link', () => {
    expect(contactLinks('0400 00 00 01')).toEqual({ tel: 'tel:0400000001', whatsapp: null });
  });
  it('no number, no buttons', () => {
    expect(contactLinks(null)).toBeNull();
    expect(contactLinks('bel me')).toBeNull();
    expect(contactLinks('12+34567890')).toBeNull();
  });
});
