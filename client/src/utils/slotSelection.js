// One booking is always a single continuous run of slots on one court, so the
// selection is stored as a start index plus a count. This is the only place
// that decides what a click on a time slot does; keeping it pure means the
// rules can be reasoned about independently of the booking panel.

export const MAX_SLOTS_PER_BOOKING = 8;

/**
 * @param {{ selection: { courtId: string, index: number } | null, slotCount: number }} current
 * @param {{ courtId: string, index: number, maxSlots?: number }} click
 * @returns {{ selection: { courtId: string, index: number } | null, slotCount: number, blocked: boolean }}
 */
export function applySlotClick(current, { courtId, index, maxSlots = MAX_SLOTS_PER_BOOKING }) {
  const { selection, slotCount } = current;

  // Nothing selected yet, or a slot on another court: start a run here.
  if (!selection || selection.courtId !== courtId) {
    return { selection: { courtId, index }, slotCount: 1, blocked: false };
  }

  const start = selection.index;
  const end = start + slotCount - 1;

  // A click inside the run trims it back to (and excluding) the clicked slot.
  // Trimming is the only way to deselect without leaving a hole in the middle,
  // and clearing the first slot clears the selection.
  if (index >= start && index <= end) {
    const remaining = index - start;
    return {
      selection: remaining === 0 ? null : { courtId, index: start },
      slotCount: Math.max(1, remaining),
      blocked: false,
    };
  }

  // A gap would produce two disconnected bookings, so a click away from the run
  // deliberately starts over at the slot the visitor asked for.
  if (index !== end + 1 && index !== start - 1) {
    return { selection: { courtId, index }, slotCount: 1, blocked: false };
  }

  if (slotCount >= maxSlots) {
    return { selection, slotCount, blocked: true };
  }

  // Extending to an earlier slot moves the start; extending later keeps it.
  return {
    selection: { courtId, index: Math.min(start, index) },
    slotCount: slotCount + 1,
    blocked: false,
  };
}
