// Storage for published entries, in Cloudflare D1 (SQLite). One row per
// GitHub account. The schema is created on first use, so there is no
// migration step to run.

const COLUMN = { hours: 'hours', tokens: 'tokens', cost: 'cost' };

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS entries (
     gh_id INTEGER PRIMARY KEY,
     login TEXT NOT NULL,
     login_lc TEXT NOT NULL UNIQUE,
     year INTEGER NOT NULL,
     listed INTEGER NOT NULL DEFAULT 0,
     hours REAL NOT NULL,
     tokens REAL NOT NULL,
     cost REAL NOT NULL,
     sessions INTEGER NOT NULL,
     type TEXT NOT NULL,
     stats TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS entries_hours ON entries (year, listed, hours DESC)',
  'CREATE INDEX IF NOT EXISTS entries_tokens ON entries (year, listed, tokens DESC)',
  'CREATE INDEX IF NOT EXISTS entries_cost ON entries (year, listed, cost DESC)',
  // Accounts you remove by hand: INSERT INTO blocked VALUES ('somelogin');
  'CREATE TABLE IF NOT EXISTS blocked (login_lc TEXT PRIMARY KEY)',
];

let ready = null;

export function d1Store(db) {
  const fromRow = (r) =>
    r && {
      id: r.gh_id,
      login: r.login,
      year: r.year,
      listed: !!r.listed,
      hours: r.hours,
      updatedAt: r.updated_at,
      stats: JSON.parse(r.stats),
    };
  return {
    init() {
      ready ??= db.batch(SCHEMA.map((q) => db.prepare(q))).catch((e) => {
        ready = null;
        throw e;
      });
      return ready;
    },
    async get(loginLc) {
      return fromRow(await db.prepare('SELECT * FROM entries WHERE login_lc = ?').bind(loginLc).first());
    },
    async byId(id) {
      return fromRow(await db.prepare('SELECT * FROM entries WHERE gh_id = ?').bind(id).first());
    },
    async put(e) {
      const lc = e.login.toLowerCase();
      await db.batch([
        // A renamed GitHub account frees its old login; drop any stale row holding it.
        db.prepare('DELETE FROM entries WHERE login_lc = ? AND gh_id != ?').bind(lc, e.id),
        db
          .prepare(
            `INSERT INTO entries (gh_id, login, login_lc, year, listed, hours, tokens, cost, sessions, type, stats, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (gh_id) DO UPDATE SET login = excluded.login, login_lc = excluded.login_lc, year = excluded.year,
               listed = excluded.listed, hours = excluded.hours, tokens = excluded.tokens, cost = excluded.cost,
               sessions = excluded.sessions, type = excluded.type, stats = excluded.stats, updated_at = excluded.updated_at`,
          )
          .bind(e.id, e.login, lc, e.year, e.listed ? 1 : 0, e.row.hours, e.row.tokens, e.row.cost, e.row.sessions, e.row.type, JSON.stringify(e.stats), e.updatedAt),
      ]);
    },
    async remove(id) {
      await db.prepare('DELETE FROM entries WHERE gh_id = ?').bind(id).run();
    },
    async top(by, year, limit) {
      const col = COLUMN[by] || 'hours';
      const { results } = await db
        .prepare(`SELECT login, hours, tokens, cost, sessions, type, year FROM entries WHERE year = ? AND listed = 1 ORDER BY ${col} DESC, updated_at ASC LIMIT ?`)
        .bind(year, limit)
        .all();
      return results;
    },
    async rank(by, year, value) {
      const col = COLUMN[by] || 'hours';
      const r = await db.prepare(`SELECT COUNT(*) AS n FROM entries WHERE year = ? AND listed = 1 AND ${col} > ?`).bind(year, value).first();
      return (r ? r.n : 0) + 1;
    },
    async isBlocked(loginLc) {
      return !!(await db.prepare('SELECT 1 AS x FROM blocked WHERE login_lc = ?').bind(loginLc).first());
    },
  };
}

// Same interface, in memory. Used by the tests.
export function memoryStore() {
  const rows = new Map();
  const blocked = new Set();
  const col = (by) => (COLUMN[by] ? by : 'hours');
  return {
    blocked,
    rows,
    async init() {},
    async get(lc) {
      return [...rows.values()].find((r) => r.login.toLowerCase() === lc) || null;
    },
    async byId(id) {
      return rows.get(id) || null;
    },
    async put(e) {
      for (const [id, r] of rows) if (r.login.toLowerCase() === e.login.toLowerCase() && id !== e.id) rows.delete(id);
      rows.set(e.id, { ...e, hours: e.row.hours });
    },
    async remove(id) {
      rows.delete(id);
    },
    async top(by, year, limit) {
      const c = col(by);
      return [...rows.values()]
        .filter((r) => r.year === year && r.listed)
        .sort((a, b) => b.row[c] - a.row[c] || a.updatedAt - b.updatedAt)
        .slice(0, limit)
        .map((r) => ({ ...r.row }));
    },
    async rank(by, year, value) {
      const c = col(by);
      return [...rows.values()].filter((r) => r.year === year && r.listed && r.row[c] > value).length + 1;
    },
    async isBlocked(lc) {
      return blocked.has(lc);
    },
  };
}
