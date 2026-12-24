// Manual preferences survive membership changes. A lock requests production,
// but does not certify that the source has a matching delivered movie.
export function motionLocked(areas) {
  return areas.length > 0;
}
export function motionWanted(c, areas, role) {
  return motionLocked(areas) || c.dyn[role];
}
