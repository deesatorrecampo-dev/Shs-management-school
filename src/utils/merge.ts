// Three-way merge so two people saving at once keep both sets of changes.
type Obj = Record<string, unknown>;

const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x as Obj).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x
  ) ?? 'undefined';

export const sameData = (a: unknown, b: unknown) => stable(a) === stable(b);

const isObj = (v: unknown): v is Obj => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

const keyOf = (x: unknown): string | null => {
  if (typeof x === 'string') return x;
  if (!isObj(x)) return null;
  if (x.assessmentId && x.learnerId) return `${x.assessmentId}|${x.learnerId}`;
  return typeof x.id === 'string' ? x.id : null;
};

export function merge3(base: unknown, local: unknown, remote: unknown): unknown {
  if (sameData(local, remote)) return local;
  if (sameData(local, base)) return remote;
  if (sameData(remote, base)) return local;

  if (Array.isArray(local) && Array.isArray(remote)) {
    const b = Array.isArray(base) ? base : [];
    if (![...b, ...local, ...remote].every((x) => keyOf(x) !== null)) return local;
    const toMap = (list: unknown[]) => new Map(list.map((x) => [keyOf(x) as string, x]));
    const [bm, lm, rm] = [toMap(b), toMap(local), toMap(remote)];
    const out: unknown[] = [];
    for (const k of new Set([...lm.keys(), ...rm.keys()])) {
      const v = merge3(bm.get(k), lm.get(k), rm.get(k));
      if (v !== undefined) out.push(v);
    }
    // Activity logs are kept newest first.
    if (out.every((x) => isObj(x) && typeof x.timestamp === 'string' && 'actorId' in x)) {
      (out as { timestamp: string }[]).sort((x, y) => y.timestamp.localeCompare(x.timestamp));
    }
    return out;
  }

  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : {};
    const out: Obj = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const v = merge3(b[k], local[k], remote[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }

  // Both changed the same value: the person saving now wins, and an edit beats a delete.
  return local === undefined ? remote : local;
}
