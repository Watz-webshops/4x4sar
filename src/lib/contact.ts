/** Call and chat links for the other party of a running call; null when there is no usable number. */
export function contactLinks(phone: string | null | undefined): { tel: string; whatsapp: string | null } | null {
  if (!phone) return null;
  let n = phone.replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
  if (n.startsWith('00')) n = `+${n.slice(2)}`;
  if (!/^\+?\d{6,15}$/.test(n)) return null;
  // WhatsApp only understands international numbers; a local one would open somebody else's chat or none.
  return { tel: `tel:${n}`, whatsapp: n.startsWith('+') ? `https://wa.me/${n.slice(1)}` : null };
}
