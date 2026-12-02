/** Maximum document states kept on the undo stack. */
export const MAX_HISTORY = 50

/** Appends `entry`, dropping the oldest entry when the stack is at capacity. Immutable. */
export function pushHistory<T>(stack: readonly T[], entry: T): T[] {
  return [...stack.slice(-(MAX_HISTORY - 1)), entry]
}
