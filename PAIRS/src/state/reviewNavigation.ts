// Selection movement shared by the three curation steps.
//
// Reviewing is a queue, not a browse: after acting on an item the useful next
// item is the next one still needing attention. SQL review already worked this
// way; questions and paraphrases left the selection where it was, so every
// approval cost a second click to pick the next row by hand.

interface Reviewable {
  id: string | number
  status: string
}

/**
 * The item to select after acting on `itemId`: the next one that still needs
 * review, wrapping around the end of the list. Falls back to the plain next
 * item when everything else is already approved, and returns null when there
 * is nothing left to move to.
 */
export function nextToReview<T extends Reviewable>(items: T[], itemId: T['id']): T | null {
  const currentIndex = items.findIndex((item) => item.id === itemId)
  if (currentIndex < 0) return null

  const circular = [...items.slice(currentIndex + 1), ...items.slice(0, currentIndex)]
  return circular.find((item) => item.status !== 'approved') ?? items[currentIndex + 1] ?? null
}

/**
 * The item to select after `itemId` is removed from `items` — the neighbour
 * that visually takes its place, so the eye stays where it was instead of
 * jumping back to the top of the list.
 */
export function neighbourAfterRemoval<T extends Reviewable>(
  items: T[],
  itemId: T['id'],
): T | null {
  const index = items.findIndex((item) => item.id === itemId)
  if (index < 0) return null
  return items[index + 1] ?? items[index - 1] ?? null
}

/** Step through a list with the arrow keys, without wrapping past the ends. */
export function neighbourInDirection<T extends Reviewable>(
  items: T[],
  itemId: T['id'] | null,
  direction: 1 | -1,
): T | null {
  if (itemId === null) return items[0] ?? null
  const index = items.findIndex((item) => item.id === itemId)
  if (index < 0) return items[0] ?? null
  return items[index + direction] ?? null
}
