import { AlreadyExistsError, NotFoundDocError, type Db, type Doc, type QuerySpec, type Tx } from './db';

type Store = Record<string, Record<string, Doc>>;

function getPath(doc: Doc, path: string): unknown {
  return path.split('.').reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined), doc);
}

function cmp(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

function matches(doc: Doc, spec: QuerySpec): boolean {
  for (const [field, op, value] of spec.where ?? []) {
    const v = getPath(doc, field);
    switch (op) {
      case '==': if (v !== value) return false; break;
      case '!=': if (v === value || v === undefined) return false; break;
      case '<': if (!(cmp(v, value) < 0) || v === undefined) return false; break;
      case '<=': if (!(cmp(v, value) <= 0) || v === undefined) return false; break;
      case '>': if (!(cmp(v, value) > 0) || v === undefined) return false; break;
      case '>=': if (!(cmp(v, value) >= 0) || v === undefined) return false; break;
      case 'in': if (!(value as unknown[]).includes(v)) return false; break;
      case 'array-contains': if (!Array.isArray(v) || !v.includes(value)) return false; break;
      case 'array-contains-any': if (!Array.isArray(v) || !(value as unknown[]).some((x) => v.includes(x))) return false; break;
    }
  }
  return true;
}

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

function runQuery<T>(store: Store, collection: string, spec: QuerySpec = {}): (T & { id: string })[] {
  let rows = Object.entries(store[collection] ?? {})
    .filter(([, d]) => matches(d, spec))
    .map(([id, d]) => ({ ...clone(d), id }) as T & { id: string });
  const order = spec.orderBy ?? [];
  rows.sort((a, b) => {
    for (const [field, dir] of order) {
      const c = cmp(getPath(a as Doc, field), getPath(b as Doc, field));
      if (c !== 0) return dir === 'desc' ? -c : c;
    }
    return a.id.localeCompare(b.id);
  });
  if (spec.startAfterId) {
    const i = rows.findIndex((r) => r.id === spec.startAfterId);
    if (i >= 0) rows = rows.slice(i + 1);
  }
  return spec.limit ? rows.slice(0, spec.limit) : rows;
}

function merge(base: Doc, patch: Doc): Doc {
  const out: Doc = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (k.includes('.')) {
      // dotted field path update, like Firestore update()
      const parts = k.split('.');
      let target: Doc = out;
      parts.slice(0, -1).forEach((p) => {
        target[p] = { ...((target[p] as Doc) ?? {}) };
        target = target[p] as Doc;
      });
      target[parts[parts.length - 1] as string] = v;
    } else out[k] = v;
  }
  return out;
}

/**
 * In-memory implementation of Db. Transactions are serialised with a mutex and their writes are
 * staged and applied atomically on success, mirroring Firestore semantics closely enough for tests
 * and the in-browser preview backend.
 */
export class MemoryDb implements Db {
  private lock: Promise<void> = Promise.resolve();

  constructor(protected store: Store = {}, private readonly onCommit?: (store: Store) => void) {}

  snapshot(): Store {
    return clone(this.store);
  }

  async get<T>(collection: string, id: string) {
    const d = this.store[collection]?.[id];
    return d ? (clone({ ...d, id }) as T) : null;
  }
  async getMany<T>(collection: string, ids: string[]) {
    return Promise.all(ids.map((id) => this.get<T>(collection, id)));
  }
  async query<T>(collection: string, spec?: QuerySpec) {
    return runQuery<T>(this.store, collection, spec);
  }
  async count(collection: string, spec?: QuerySpec) {
    return runQuery(this.store, collection, { ...spec, limit: undefined }).length;
  }
  async set(collection: string, id: string, data: Doc, opts?: { merge?: boolean }) {
    await this.transaction(async (tx) => tx.set(collection, id, data, opts));
  }
  async create(collection: string, id: string, data: Doc) {
    await this.transaction(async (tx) => tx.create(collection, id, data));
  }
  async update(collection: string, id: string, data: Doc) {
    await this.transaction(async (tx) => tx.update(collection, id, data));
  }
  async delete(collection: string, id: string) {
    await this.transaction(async (tx) => tx.delete(collection, id));
  }

  async transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    const previous = this.lock;
    let release!: () => void;
    this.lock = new Promise((r) => (release = r));
    await previous;
    try {
      const writes: ((s: Store) => void)[] = [];
      const store = this.store;
      const exists = (c: string, id: string) => !!store[c]?.[id];
      // Firestore requires every read in a transaction to happen before any write.
      const readGuard = () => {
        if (writes.length) throw new Error('Transaction read after write (Firestore requires reads before writes)');
      };
      const tx: Tx = {
        get: async <T>(c: string, id: string) => {
          readGuard();
          const d = store[c]?.[id];
          return d ? (clone({ ...d, id }) as T) : null;
        },
        getMany: async <T>(c: string, ids: string[]) => (readGuard(), ids.map((id) => (store[c]?.[id] ? (clone({ ...store[c]![id]!, id }) as T) : null))),
        query: async <T>(c: string, spec: QuerySpec) => (readGuard(), runQuery<T>(store, c, spec)),
        set: (c, id, data, opts) => writes.push((s) => {
          s[c] ??= {};
          s[c]![id] = opts?.merge ? merge(s[c]![id] ?? {}, clone(data)) : clone(data);
        }),
        create: (c, id, data) => {
          if (exists(c, id)) throw new AlreadyExistsError(`${c}/${id}`);
          writes.push((s) => {
            if (s[c]?.[id]) throw new AlreadyExistsError(`${c}/${id}`);
            s[c] ??= {};
            s[c]![id] = clone(data);
          });
        },
        update: (c, id, data) => writes.push((s) => {
          if (!s[c]?.[id]) throw new NotFoundDocError(`${c}/${id}`);
          s[c]![id] = merge(s[c]![id]!, clone(data));
        }),
        delete: (c, id) => writes.push((s) => {
          if (s[c]) delete s[c]![id];
        }),
      };
      const result = await fn(tx);
      const staged = clone(store);
      for (const w of writes) w(staged);
      for (const key of Object.keys(store)) delete store[key];
      Object.assign(store, staged);
      this.onCommit?.(store);
      return result;
    } finally {
      release();
    }
  }
}
