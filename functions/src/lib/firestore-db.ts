import type { Firestore, Query, Transaction, DocumentData } from 'firebase-admin/firestore';
import { AlreadyExistsError, type Db, type Doc, type QuerySpec, type Tx } from '../../../shared/services/db';
import { sitePath } from './collections';

/** Firestore implementation of the shared Db interface. Collection names may be slash paths (subcollections). */
export class FirestoreDb implements Db {
  constructor(private readonly fs: Firestore) {}

  private col(path: string) {
    return this.fs.collection(sitePath(path));
  }

  private async buildQuery(path: string, spec: QuerySpec = {}, tx?: Transaction): Promise<Query> {
    let q: Query = this.col(path);
    for (const [field, op, value] of spec.where ?? []) q = q.where(field, op, value);
    for (const [field, dir] of spec.orderBy ?? []) q = q.orderBy(field, dir);
    if (spec.startAfterId) {
      const cursor = tx ? await tx.get(this.col(path).doc(spec.startAfterId)) : await this.col(path).doc(spec.startAfterId).get();
      if (cursor.exists) q = q.startAfter(cursor);
    }
    if (spec.limit) q = q.limit(spec.limit);
    return q;
  }

  async get<T = Doc>(collection: string, id: string): Promise<T | null> {
    const s = await this.col(collection).doc(id).get();
    return s.exists ? ({ ...(s.data() as DocumentData), id: s.id } as T) : null;
  }

  async getMany<T = Doc>(collection: string, ids: string[]): Promise<(T | null)[]> {
    if (!ids.length) return [];
    const snaps = await this.fs.getAll(...ids.map((id) => this.col(collection).doc(id)));
    return snaps.map((s) => (s.exists ? ({ ...(s.data() as DocumentData), id: s.id } as T) : null));
  }

  async query<T = Doc>(collection: string, spec?: QuerySpec): Promise<(T & { id: string })[]> {
    const snap = await (await this.buildQuery(collection, spec)).get();
    return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  }

  async count(collection: string, spec?: QuerySpec): Promise<number> {
    const q = await this.buildQuery(collection, { ...spec, limit: undefined });
    return (await q.count().get()).data().count;
  }

  async set(collection: string, id: string, data: Doc, opts?: { merge?: boolean }) {
    await this.col(collection).doc(id).set(strip(data), { merge: !!opts?.merge });
  }

  async create(collection: string, id: string, data: Doc) {
    try {
      await this.col(collection).doc(id).create(strip(data));
    } catch (e) {
      if ((e as { code?: number }).code === 6) throw new AlreadyExistsError(`${collection}/${id}`);
      throw e;
    }
  }

  async update(collection: string, id: string, data: Doc) {
    await this.col(collection).doc(id).update(strip(data));
  }

  async delete(collection: string, id: string) {
    await this.col(collection).doc(id).delete();
  }

  async transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R> {
    try {
      return await this.fs.runTransaction(async (t) => {
        const tx: Tx = {
          get: async <T>(c: string, id: string) => {
            const s = await t.get(this.col(c).doc(id));
            return s.exists ? ({ ...(s.data() as DocumentData), id: s.id } as T) : null;
          },
          getMany: async <T>(c: string, ids: string[]) => {
            if (!ids.length) return [];
            const snaps = await t.getAll(...ids.map((id) => this.col(c).doc(id)));
            return snaps.map((s) => (s.exists ? ({ ...(s.data() as DocumentData), id: s.id } as T) : null));
          },
          query: async <T>(c: string, spec: QuerySpec) => {
            const snap = await t.get(await this.buildQuery(c, spec, t));
            return snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
          },
          set: (c, id, data, opts) => void t.set(this.col(c).doc(id), strip(data), { merge: !!opts?.merge }),
          create: (c, id, data) => void t.create(this.col(c).doc(id), strip(data)),
          update: (c, id, data) => void t.update(this.col(c).doc(id), strip(data)),
          delete: (c, id) => void t.delete(this.col(c).doc(id)),
        };
        return fn(tx);
      });
    } catch (e) {
      if ((e as { code?: number }).code === 6) throw new AlreadyExistsError('transaction create');
      throw e;
    }
  }
}

/** Firestore rejects `undefined`; drop such keys recursively (and the synthetic `id` field for top-level docs is kept intentionally). */
function strip(data: Doc): Doc {
  return JSON.parse(JSON.stringify(data)) as Doc;
}
