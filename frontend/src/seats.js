// Seat numbers: 1, 2, ... for a guest, or null for a shared item (an appetizer
// for the table). Orders from before seats existed have no seat on any item.

export function seatLabel(seat, short = false) {
  if (seat == null) return "Shared";
  return short ? `S${seat}` : `Seat ${seat}`;
}

// Split items into groups by seat: seat 1, seat 2, ..., then Shared.
// `seatOf` reads the seat from one item. If no item has a seat (an older order),
// returns one group with seat undefined, so screens can skip the headings.
export function groupBySeat(items, seatOf) {
  if (!items.some((item) => seatOf(item) != null)) return [{ seat: undefined, items }];
  const groups = new Map();
  for (const item of items) {
    const seat = seatOf(item) ?? null;
    if (!groups.has(seat)) groups.set(seat, []);
    groups.get(seat).push(item);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
    .map(([seat, groupItems]) => ({ seat, items: groupItems }));
}
