export function navLinks(lat: number, lng: number) {
  return [
    ['Google Maps', `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`],
    ['Waze', `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`],
    ['Apple Maps', `https://maps.apple.com/?daddr=${lat},${lng}&dirflg=d`],
    ['geo:', `geo:${lat},${lng}?q=${lat},${lng}`],
  ] as const;
}
