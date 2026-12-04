/**
 * Local reactive store replacing Firestore calls while Firebase Authentication-only
 * mode is active ("do not use Firestore yet"). Zero firebase/firestore SDK usage.
 */

const STORAGE_KEY = 'cottage_local_datastore_v1';

export class Timestamp {
  seconds: number;
  nanoseconds: number;

  constructor(seconds: number, nanoseconds = 0) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }

  toDate(): Date {
    return new Date(this.seconds * 1000 + Math.floor(this.nanoseconds / 1_000_000));
  }

  toMillis(): number {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1_000_000);
  }

  valueOf(): number {
    return this.toMillis();
  }

  toJSON() {
    return {
      __cottageType: 'Timestamp',
      seconds: this.seconds,
      nanoseconds: this.nanoseconds,
    };
  }

  static now(): Timestamp {
    return Timestamp.fromDate(new Date());
  }

  static fromDate(date: Date): Timestamp {
    const ms = date.getTime();
    return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1_000_000);
  }

  static fromMillis(ms: number): Timestamp {
    return new Timestamp(Math.floor(ms / 1000), (ms % 1000) * 1_000_000);
  }
}

interface ServerTimestampSentinel {
  __cottageSentinel: 'serverTimestamp';
}

interface IncrementSentinel {
  __cottageSentinel: 'increment';
  delta: number;
}

interface ArrayUnionSentinel {
  __cottageSentinel: 'arrayUnion';
  elements: unknown[];
}

type FieldSentinel = ServerTimestampSentinel | IncrementSentinel | ArrayUnionSentinel;

export function serverTimestamp(): ServerTimestampSentinel {
  return { __cottageSentinel: 'serverTimestamp' };
}

export function increment(n: number): IncrementSentinel {
  return { __cottageSentinel: 'increment', delta: n };
}

export function arrayUnion(...elements: unknown[]): ArrayUnionSentinel {
  return { __cottageSentinel: 'arrayUnion', elements };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DocumentData = Record<string, any>;

export interface LocalDbHandle {
  kind: 'local_db';
}

export const localDb: LocalDbHandle = { kind: 'local_db' };

export interface CollectionReference<T = DocumentData> {
  kind: 'collection';
  path: string;
  id: string;
  _type?: T;
}

export interface DocumentReference<T = DocumentData> {
  kind: 'doc';
  path: string;
  id: string;
  collectionPath: string;
  _type?: T;
}

export type WhereOp =
  | '=='
  | '!='
  | '<'
  | '<='
  | '>'
  | '>='
  | 'in'
  | 'array-contains'
  | 'array-contains-any';

export interface WhereConstraint {
  kind: 'where';
  field: string;
  op: WhereOp;
  value: unknown;
}

export interface OrConstraint {
  kind: 'or';
  filters: Array<WhereConstraint | OrConstraint>;
}

export interface OrderByConstraint {
  kind: 'orderBy';
  field: string;
  direction: 'asc' | 'desc';
}

export interface LimitConstraint {
  kind: 'limit';
  count: number;
}

export type QueryConstraint =
  | WhereConstraint
  | OrConstraint
  | OrderByConstraint
  | LimitConstraint;

export interface Query<T = DocumentData> {
  kind: 'query';
  path: string;
  constraints: QueryConstraint[];
  _type?: T;
}

export interface DocumentSnapshot<T = DocumentData> {
  id: string;
  exists: () => boolean;
  data: () => T;
}

export interface QuerySnapshot<T = DocumentData> {
  docs: Array<DocumentSnapshot<T>>;
  empty: boolean;
  size: number;
  forEach: (cb: (docSnap: DocumentSnapshot<T>) => void) => void;
}

function generateAutoId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < 20; i += 1) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function normalizePath(segments: string[]): string {
  return segments
    .flatMap((s) => String(s).split('/'))
    .map((s) => s.trim())
    .filter(Boolean)
    .join('/');
}

export function collection(
  parent: LocalDbHandle | DocumentReference,
  ...pathSegments: string[]
): CollectionReference {
  const prefix = parent.kind === 'doc' ? parent.path : '';
  const path = normalizePath(prefix ? [prefix, ...pathSegments] : pathSegments);
  const parts = path.split('/');
  return {
    kind: 'collection',
    path,
    id: parts[parts.length - 1] || '',
  };
}

export function doc(
  parent: LocalDbHandle | CollectionReference | DocumentReference,
  ...pathSegments: string[]
): DocumentReference {
  let path = '';
  if (parent.kind === 'collection' && pathSegments.length === 0) {
    path = normalizePath([parent.path, generateAutoId()]);
  } else if (parent.kind === 'collection' || parent.kind === 'doc') {
    path = normalizePath([parent.path, ...pathSegments]);
  } else {
    path = normalizePath(pathSegments);
  }
  const parts = path.split('/');
  const id = parts[parts.length - 1] || generateAutoId();
  const collectionPath = parts.slice(0, -1).join('/');
  return {
    kind: 'doc',
    path,
    id,
    collectionPath,
  };
}

export function where(field: string, op: WhereOp, value: unknown): WhereConstraint {
  return { kind: 'where', field, op, value };
}

export function or(...filters: Array<WhereConstraint | OrConstraint>): OrConstraint {
  return { kind: 'or', filters };
}

export function orderBy(field: string, direction: 'asc' | 'desc' = 'asc'): OrderByConstraint {
  return { kind: 'orderBy', field, direction };
}

export function limit(count: number): LimitConstraint {
  return { kind: 'limit', count };
}

export function query<T = DocumentData>(
  target: CollectionReference<T> | Query<T>,
  ...constraints: QueryConstraint[]
): Query<T> {
  const baseConstraints = target.kind === 'query' ? target.constraints : [];
  return {
    kind: 'query',
    path: target.path,
    constraints: [...baseConstraints, ...constraints],
  };
}

function reviveValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map(reviveValue);
  }
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (
      obj.__cottageType === 'Timestamp' &&
      typeof obj.seconds === 'number'
    ) {
      return new Timestamp(obj.seconds, Number(obj.nanoseconds || 0));
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = reviveValue(v);
    }
    return out;
  }
  return val;
}

function cloneRecord(obj: Record<string, unknown>): Record<string, unknown> {
  return reviveValue(JSON.parse(JSON.stringify(obj))) as Record<string, unknown>;
}

const memoryStore = new Map<string, Record<string, unknown>>();
let hydrated = false;

function ensureHydrated() {
  if (hydrated) return;
  hydrated = true;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, Record<string, unknown>>;
    for (const [docPath, docData] of Object.entries(parsed)) {
      if (docData && typeof docData === 'object') {
        memoryStore.set(docPath, reviveValue(docData) as Record<string, unknown>);
      }
    }
  } catch {
    // Ignore malformed localStorage cache
  }
}

function persistToStorage() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const plain: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of memoryStore.entries()) {
      plain[k] = v;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(plain));
  } catch {
    // Ignore storage quota overflow while keeping in-memory store intact
  }
}

function isSentinel(v: unknown): v is FieldSentinel {
  return Boolean(v && typeof v === 'object' && '__cottageSentinel' in v);
}

function resolveFieldValue(incoming: unknown, existing: unknown): unknown {
  if (isSentinel(incoming)) {
    if (incoming.__cottageSentinel === 'serverTimestamp') {
      return Timestamp.now();
    }
    if (incoming.__cottageSentinel === 'increment') {
      return (typeof existing === 'number' ? existing : 0) + incoming.delta;
    }
    if (incoming.__cottageSentinel === 'arrayUnion') {
      const base = Array.isArray(existing) ? [...existing] : [];
      for (const item of incoming.elements) {
        if (!base.includes(item)) base.push(item);
      }
      return base;
    }
  }
  if (incoming instanceof Timestamp || incoming instanceof Date) {
    return incoming instanceof Date ? Timestamp.fromDate(incoming) : incoming;
  }
  if (Array.isArray(incoming)) {
    return incoming.map((item) => resolveFieldValue(item, undefined));
  }
  if (incoming && typeof incoming === 'object') {
    const src = incoming as Record<string, unknown>;
    const prev = existing && typeof existing === 'object' ? (existing as Record<string, unknown>) : {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(src)) {
      if (v !== undefined) {
        out[k] = resolveFieldValue(v, prev[k]);
      }
    }
    return out;
  }
  return incoming;
}

function setNestedField(target: Record<string, unknown>, dottedKey: string, val: unknown) {
  const parts = dottedKey.split('.');
  let curr: Record<string, unknown> = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    if (!curr[key] || typeof curr[key] !== 'object') {
      curr[key] = {};
    }
    curr = curr[key] as Record<string, unknown>;
  }
  const leaf = parts[parts.length - 1];
  curr[leaf] = resolveFieldValue(val, curr[leaf]);
}

function getNestedField(obj: Record<string, unknown>, dottedKey: string): unknown {
  const parts = dottedKey.split('.');
  let curr: unknown = obj;
  for (const part of parts) {
    if (!curr || typeof curr !== 'object') return undefined;
    curr = (curr as Record<string, unknown>)[part];
  }
  return curr;
}

function toComparable(val: unknown): number | string | boolean | null {
  if (val === undefined || val === null) return null;
  if (val instanceof Timestamp) return val.toMillis();
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') {
    return val;
  }
  return String(val);
}

function matchesFilter(docData: Record<string, unknown>, filter: WhereConstraint | OrConstraint): boolean {
  if (filter.kind === 'or') {
    return filter.filters.some((f) => matchesFilter(docData, f));
  }
  const fieldVal = getNestedField(docData, filter.field);
  switch (filter.op) {
    case '==':
      return fieldVal === filter.value;
    case '!=':
      return fieldVal !== filter.value;
    case '<': {
      const a = toComparable(fieldVal);
      const b = toComparable(filter.value);
      return a !== null && b !== null && a < b;
    }
    case '<=': {
      const a = toComparable(fieldVal);
      const b = toComparable(filter.value);
      return a !== null && b !== null && a <= b;
    }
    case '>': {
      const a = toComparable(fieldVal);
      const b = toComparable(filter.value);
      return a !== null && b !== null && a > b;
    }
    case '>=': {
      const a = toComparable(fieldVal);
      const b = toComparable(filter.value);
      return a !== null && b !== null && a >= b;
    }
    case 'in':
      return Array.isArray(filter.value) && filter.value.includes(fieldVal);
    case 'array-contains':
      return Array.isArray(fieldVal) && fieldVal.includes(filter.value);
    case 'array-contains-any':
      return (
        Array.isArray(fieldVal) &&
        Array.isArray(filter.value) &&
        filter.value.some((v) => fieldVal.includes(v))
      );
    default:
      return true;
  }
}

function buildDocSnapshot<T = DocumentData>(
  docPath: string
): DocumentSnapshot<T> {
  ensureHydrated();
  const parts = docPath.split('/');
  const id = parts[parts.length - 1] || '';
  const raw = memoryStore.get(docPath);
  return {
    id,
    exists: () => Boolean(raw),
    data: () => (raw ? (cloneRecord(raw) as T) : undefined as unknown as T),
  };
}

function buildQuerySnapshot<T = DocumentData>(
  target: CollectionReference<T> | Query<T>
): QuerySnapshot<T> {
  ensureHydrated();
  const collectionPath = target.path;
  const constraints = target.kind === 'query' ? target.constraints : [];

  const rows: Array<{ id: string; docPath: string; data: Record<string, unknown> }> = [];
  const prefix = `${collectionPath}/`;

  for (const [docPath, data] of memoryStore.entries()) {
    if (!docPath.startsWith(prefix)) continue;
    const remainder = docPath.slice(prefix.length);
    if (!remainder || remainder.includes('/')) continue;
    rows.push({ id: remainder, docPath, data });
  }

  const filters = constraints.filter(
    (c): c is WhereConstraint | OrConstraint => c.kind === 'where' || c.kind === 'or'
  );
  const filtered = filters.length
    ? rows.filter((row) => filters.every((f) => matchesFilter(row.data, f)))
    : rows;

  const orders = constraints.filter((c): c is OrderByConstraint => c.kind === 'orderBy');
  if (orders.length > 0) {
    filtered.sort((a, b) => {
      for (const ord of orders) {
        const av = toComparable(getNestedField(a.data, ord.field));
        const bv = toComparable(getNestedField(b.data, ord.field));
        if (av === bv) continue;
        if (av === null) return ord.direction === 'asc' ? -1 : 1;
        if (bv === null) return ord.direction === 'asc' ? 1 : -1;
        if (av < bv) return ord.direction === 'asc' ? -1 : 1;
        if (av > bv) return ord.direction === 'asc' ? 1 : -1;
      }
      return 0;
    });
  }

  const limitC = constraints.find((c): c is LimitConstraint => c.kind === 'limit');
  const finalRows = limitC ? filtered.slice(0, limitC.count) : filtered;

  const docs = finalRows.map((r) => buildDocSnapshot<T>(r.docPath));
  return {
    docs,
    empty: docs.length === 0,
    size: docs.length,
    forEach: (cb) => docs.forEach(cb),
  };
}

interface ListenerEntry {
  kind: 'doc' | 'query';
  path: string;
  notify: () => void;
}

const listeners = new Set<ListenerEntry>();

function notifyPathChange(docPath: string) {
  const parts = docPath.split('/');
  const colPath = parts.slice(0, -1).join('/');
  for (const listener of Array.from(listeners)) {
    if (
      (listener.kind === 'doc' && listener.path === docPath) ||
      (listener.kind === 'query' && listener.path === colPath)
    ) {
      listener.notify();
    }
  }
}

export async function getDoc<T = DocumentData>(
  docRef: DocumentReference<T>
): Promise<DocumentSnapshot<T>> {
  return buildDocSnapshot<T>(docRef.path);
}

export async function getDocs<T = DocumentData>(
  target: CollectionReference<T> | Query<T>
): Promise<QuerySnapshot<T>> {
  return buildQuerySnapshot<T>(target);
}

function writeSetSync(
  docPath: string,
  data: Record<string, unknown>,
  options?: { merge?: boolean }
) {
  ensureHydrated();
  const prev = options?.merge ? memoryStore.get(docPath) || {} : {};
  const next: Record<string, unknown> = options?.merge ? { ...prev } : {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      next[k] = resolveFieldValue(v, prev[k]);
    }
  }
  memoryStore.set(docPath, next);
}

function writeUpdateSync(docPath: string, data: Record<string, unknown>) {
  ensureHydrated();
  const prev = memoryStore.get(docPath) ? cloneRecord(memoryStore.get(docPath)!) : {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      if (k.includes('.')) {
        setNestedField(prev, k, v);
      } else {
        prev[k] = resolveFieldValue(v, prev[k]);
      }
    }
  }
  memoryStore.set(docPath, prev);
}

export async function setDoc(
  docRef: DocumentReference,
  data: Record<string, unknown>,
  options?: { merge?: boolean }
): Promise<void> {
  writeSetSync(docRef.path, data, options);
  persistToStorage();
  notifyPathChange(docRef.path);
}

export async function updateDoc(
  docRef: DocumentReference,
  data: Record<string, unknown>
): Promise<void> {
  writeUpdateSync(docRef.path, data);
  persistToStorage();
  notifyPathChange(docRef.path);
}

export async function deleteDoc(docRef: DocumentReference): Promise<void> {
  ensureHydrated();
  memoryStore.delete(docRef.path);
  persistToStorage();
  notifyPathChange(docRef.path);
}

export async function addDoc(
  colRef: CollectionReference,
  data: Record<string, unknown>
): Promise<DocumentReference> {
  const ref = doc(colRef);
  await setDoc(ref, data);
  return ref;
}

export function writeBatch(_db?: LocalDbHandle) {
  const ops: Array<
    | { type: 'set'; path: string; data: Record<string, unknown>; options?: { merge?: boolean } }
    | { type: 'update'; path: string; data: Record<string, unknown> }
    | { type: 'delete'; path: string }
  > = [];

  return {
    set(docRef: DocumentReference, data: Record<string, unknown>, options?: { merge?: boolean }) {
      ops.push({ type: 'set', path: docRef.path, data, options });
    },
    update(docRef: DocumentReference, data: Record<string, unknown>) {
      ops.push({ type: 'update', path: docRef.path, data });
    },
    delete(docRef: DocumentReference) {
      ops.push({ type: 'delete', path: docRef.path });
    },
    async commit() {
      ensureHydrated();
      const touched = new Set<string>();
      for (const op of ops) {
        if (op.type === 'set') {
          writeSetSync(op.path, op.data, op.options);
        } else if (op.type === 'update') {
          writeUpdateSync(op.path, op.data);
        } else if (op.type === 'delete') {
          memoryStore.delete(op.path);
        }
        touched.add(op.path);
      }
      persistToStorage();
      for (const path of touched) {
        notifyPathChange(path);
      }
    },
  };
}

export function onSnapshot<T = DocumentData>(
  ref: DocumentReference<T>,
  onNext: (snapshot: DocumentSnapshot<T>) => void,
  onError?: (err: Error) => void
): () => void;
export function onSnapshot<T = DocumentData>(
  ref: CollectionReference<T> | Query<T>,
  onNext: (snapshot: QuerySnapshot<T>) => void,
  onError?: (err: Error) => void
): () => void;
export function onSnapshot<T = DocumentData>(
  ref: DocumentReference<T> | CollectionReference<T> | Query<T>,
  onNext: ((snapshot: DocumentSnapshot<T>) => void) | ((snapshot: QuerySnapshot<T>) => void),
  onError?: (err: Error) => void
): () => void {
  let active = true;

  const emit = () => {
    if (!active) return;
    try {
      if (ref.kind === 'doc') {
        (onNext as (s: DocumentSnapshot<T>) => void)(buildDocSnapshot<T>(ref.path));
      } else {
        (onNext as (s: QuerySnapshot<T>) => void)(buildQuerySnapshot<T>(ref));
      }
    } catch (err) {
      if (onError) onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const entry: ListenerEntry = {
    kind: ref.kind === 'doc' ? 'doc' : 'query',
    path: ref.path,
    notify: emit,
  };
  listeners.add(entry);

  queueMicrotask(emit);

  return () => {
    active = false;
    listeners.delete(entry);
  };
}
