import { atom, type WritableAtom } from 'nanostores';

/** Atom persisted to localStorage and synchronised across tabs. Safe during SSR. */
export function persistentAtom<T>(key: string, initial: T, validate: (v: unknown) => v is T): WritableAtom<T> {
  const store = atom<T>(initial);
  if (typeof window === 'undefined') return store;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (validate(parsed)) store.set(parsed);
    }
  } catch {
    /* corrupt or blocked storage — start fresh */
  }
  let writing = false;
  store.listen((value) => {
    if (writing) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full / private mode */
    }
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== key || event.newValue === null) return;
    try {
      const parsed: unknown = JSON.parse(event.newValue);
      if (validate(parsed)) {
        writing = true;
        store.set(parsed);
        writing = false;
      }
    } catch {
      /* ignore */
    }
  });
  return store;
}
