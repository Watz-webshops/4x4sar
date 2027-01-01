export const MAX_VEHICLE_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;

/** How many of the incoming photos still fit next to the ones a vehicle already has. */
export function photoRoom(existing: number, incoming: number, max = MAX_VEHICLE_PHOTOS): { accepted: number; refused: number } {
  const accepted = Math.max(0, Math.min(incoming, max - existing));
  return { accepted, refused: incoming - accepted };
}
