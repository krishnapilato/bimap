/**
 * The key of a plain keyboard shortcut, or null when the key belongs to something else:
 * typing in a field, a modified key, or an open dialog or menu; a tip is neither.
 */
export function shortcutKey(event: KeyboardEvent): string | null {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return null;
  const target = event.target;
  if (target instanceof Element && target.closest('input, textarea, select, [contenteditable]')) return null;
  if (document.querySelector('dialog[open], :popover-open:not(.tip)')) return null;
  return event.key.length === 1 ? event.key.toLowerCase() : event.key;
}
