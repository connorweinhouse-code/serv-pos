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

// "S1 ×2, S3, Shared" for a list of seats (one entry per portion).
export function formatSeats(seats) {
  const counts = new Map();
  for (const seat of seats) counts.set(seat ?? null, (counts.get(seat ?? null) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
    .map(([seat, count]) => `${seatLabel(seat, true)}${count > 1 ? ` ×${count}` : ""}`)
    .join(", ");
}

// Kitchen tickets: one entry per menu item with the combined quantity, so the
// cook reads "3 Classic Burger" instead of hunting through seats.
//   { key, name, quantity, plainSeats, variants }
// plainSeats: seats of the portions with no options or note (shown as a quiet tag).
// variants: portions with options and/or a note, merged when identical:
//   { key, quantity, modifiers, note, seats }
// Seats are only listed if the order uses seats at all (older orders don't).
export function combineForKitchen(items) {
  const usesSeats = items.some((item) => item.seat != null);
  const portions = (item) => (usesSeats ? Array(item.quantity).fill(item.seat ?? null) : []);
  const groups = new Map();
  for (const item of items) {
    let group = groups.get(item.menu_item_id);
    if (!group) {
      group = { key: item.menu_item_id, name: item.name, quantity: 0, plainSeats: [], variants: [] };
      groups.set(item.menu_item_id, group);
    }
    group.quantity += item.quantity;
    if (item.modifiers.length === 0 && !item.special_instructions) {
      group.plainSeats.push(...portions(item));
      continue;
    }
    const key = `${item.modifiers.map((m) => m.id).join(",")}|${item.special_instructions ?? ""}`;
    let variant = group.variants.find((v) => v.key === key);
    if (!variant) {
      variant = { key, quantity: 0, modifiers: item.modifiers, note: item.special_instructions, seats: [] };
      group.variants.push(variant);
    }
    variant.quantity += item.quantity;
    variant.seats.push(...portions(item));
  }
  return [...groups.values()];
}
