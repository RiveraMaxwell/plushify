/** Prompts before a destructive action. Returns true only when the user confirms. */
export function confirmAction(message: string): boolean {
  return window.confirm(message)
}
