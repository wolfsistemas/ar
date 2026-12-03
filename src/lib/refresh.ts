const listeners = new Set<() => void>();

/** Avisa as páginas abertas que os dados mudaram. */
export function bumpDataVersion() {
  for (const listener of Array.from(listeners)) listener();
}

export function subscribeData(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
