/**
 * Minimal document-database interface implemented by:
 *  - functions/src/lib/firestore-db.ts  (Cloud Firestore, production)
 *  - shared/services/memory-db.ts       (tests and the in-browser preview backend)
 *
 * Semantics follow Firestore: transactions read before they write, `create` fails if the
 * document exists, and transactions are retried on contention by the implementation.
 */
export type WhereOp = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains' | 'array-contains-any';
export interface QuerySpec {
  where?: [field: string, op: WhereOp, value: unknown][];
  orderBy?: [field: string, dir: 'asc' | 'desc'][];
  limit?: number;
  /** Skip documents up to and including this id in the ordered result (cursor pagination). */
  startAfterId?: string;
}

export type Doc = Record<string, unknown>;

export interface Tx {
  get<T = Doc>(collection: string, id: string): Promise<T | null>;
  getMany<T = Doc>(collection: string, ids: string[]): Promise<(T | null)[]>;
  query<T = Doc>(collection: string, spec: QuerySpec): Promise<(T & { id: string })[]>;
  set(collection: string, id: string, data: Doc, opts?: { merge?: boolean }): void;
  create(collection: string, id: string, data: Doc): void;
  update(collection: string, id: string, data: Doc): void;
  delete(collection: string, id: string): void;
}

export interface Db {
  get<T = Doc>(collection: string, id: string): Promise<T | null>;
  getMany<T = Doc>(collection: string, ids: string[]): Promise<(T | null)[]>;
  query<T = Doc>(collection: string, spec?: QuerySpec): Promise<(T & { id: string })[]>;
  count(collection: string, spec?: QuerySpec): Promise<number>;
  set(collection: string, id: string, data: Doc, opts?: { merge?: boolean }): Promise<void>;
  create(collection: string, id: string, data: Doc): Promise<void>;
  update(collection: string, id: string, data: Doc): Promise<void>;
  delete(collection: string, id: string): Promise<void>;
  transaction<R>(fn: (tx: Tx) => Promise<R>): Promise<R>;
}

export class AlreadyExistsError extends Error {
  constructor(path: string) {
    super(`Document already exists: ${path}`);
    this.name = 'AlreadyExistsError';
  }
}

export class NotFoundDocError extends Error {
  constructor(path: string) {
    super(`Document not found: ${path}`);
    this.name = 'NotFoundDocError';
  }
}
