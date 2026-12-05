// Local, append-mostly ledger of signed survey orders ("案卷").
// The signed terrain original (PNG data URL) and the actual walked profile
// (CSV text) are stored inside each record so an earlier case stays retrievable
// after a new case is opened. Works without localStorage (node tests).

export const CASEBOOK_KEY='saddle-traverse:casebook:v1';

export function localStorage() {
  try {
    if (typeof globalThis!=='undefined'&&globalThis.localStorage) return globalThis.localStorage;
  } catch { /* storage blocked */ }
  return null;
}

export function listCases() {
  const store=localStorage();
  if (!store) return [];
  try {
    const raw=store.getItem(CASEBOOK_KEY);
    const arr=raw?JSON.parse(raw):[];
    return Array.isArray(arr)?arr.filter(r=>r&&r.id):[];
  } catch { return []; }
}

function persist(records) {
  const store=localStorage();
  if (!store) return false;
  try { store.setItem(CASEBOOK_KEY,JSON.stringify(records)); return true; }
  catch { return false; }
}

export function getCase(id) { return listCases().find(r=>r.id===id)??null; }

export function addCase(record) {
  const all=listCases();
  all.unshift(record);
  persist(all);
  return record;
}

export function removeCase(id) {
  const all=listCases().filter(r=>r.id!==id);
  persist(all);
  return all;
}

// Merge an imported archive, deduplicating by case id; returns counts.
export function importCases(records) {
  if (!Array.isArray(records)) throw new Error('案卷文件格式不正确');
  const all=listCases();
  const known=new Set(all.map(r=>r.id));
  let added=0;
  for (const r of records) {
    if (!r||!r.id||!r.route||!Array.isArray(r.route.points)) continue;
    if (!known.has(r.id)) { all.push(r); known.add(r.id); added++; }
  }
  all.sort((a,b)=>String(b.signedAt??b.createdAt??'').localeCompare(String(a.signedAt??a.createdAt??'')));
  persist(all);
  return {added,total:all.length};
}

export function newCaseId(now=new Date()) {
  const stamp=now.toISOString().slice(0,10).replace(/-/g,'')+'-'+now.toTimeString().slice(0,2).replace(':','')+now.toTimeString().slice(3,5);
  return `ST-${stamp}-${Math.random().toString(36).slice(2,6)}`.toUpperCase();
}
