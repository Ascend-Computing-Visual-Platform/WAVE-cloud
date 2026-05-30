export function closeAnnotateJobMenuThen(
  setMenuOpen: (open: boolean) => void,
  action: () => void,
) {
  setMenuOpen(false);
  window.setTimeout(action, 0);
}
