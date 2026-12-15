/**
 * Spending limits that need no database. Every paid call asks first (check), and is written down after it succeeds (record).
 * Free work (estimate 0) always passes. A broken usage file stops the call instead of silently resetting the count.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export type UsageUnit = 'chars' | 'images' | 'clips' | 'tokens';

export interface UsageEvent {
  /** What was used: a provider name such as "google-tts". */
  provider: string;
  unit: UsageUnit;
  units: number;
  usd: number;
}

export interface UsageTotal {
  usd: number;
  units: number;
}

/** Where the numbers are kept. The default is a JSON file; an app can keep them in its own database. */
export interface UsageLedger {
  /** What was recorded in `month` ("YYYY-MM"); `provider` narrows it. */
  total(month: string, provider?: string): Promise<UsageTotal>;
  record(month: string, e: UsageEvent): Promise<void>;
  /** True the first time `key` is seen, false afterwards (used to warn once per month). */
  once(key: string): Promise<boolean>;
}

export class BudgetExceededError extends Error {
  constructor(
    message: string,
    readonly details: { provider: string; spentUsd: number; estimateUsd: number; limitUsd: number; month: string },
  ) {
    super(message);
    this.name = 'BudgetExceededError';
  }
}

export class UnitLimitError extends Error {
  constructor(
    message: string,
    readonly details: { provider: string; used: number; wanted: number; limit: number; month: string },
  ) {
    super(message);
    this.name = 'UnitLimitError';
  }
}

/** "YYYY-MM" of `now` in time zone `tz` (default UTC), so a month ends when the user's month ends. */
export function monthKey(now: Date, tz = 'UTC'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit' }).format(now);
}

interface Data {
  months: Record<string, Record<string, UsageTotal>>;
  seen: Record<string, true>;
}

const empty = (): Data => ({ months: {}, seen: {} });

function add(d: Data, month: string, e: UsageEvent): void {
  const m = (d.months[month] ??= {});
  const cur = (m[e.provider] ??= { usd: 0, units: 0 });
  cur.usd += e.usd;
  cur.units += e.units;
}

function sum(d: Data, month: string, provider?: string): UsageTotal {
  const m = d.months[month] ?? {};
  const rows = provider ? [m[provider]] : Object.values(m);
  return rows.reduce<UsageTotal>((t, r) => ({ usd: t.usd + (r?.usd ?? 0), units: t.units + (r?.units ?? 0) }), { usd: 0, units: 0 });
}

/** Keeps everything in memory (tests, one-off scripts). */
export class MemoryLedger implements UsageLedger {
  private d = empty();
  async total(month: string, provider?: string) {
    return sum(this.d, month, provider);
  }
  async record(month: string, e: UsageEvent) {
    add(this.d, month, e);
  }
  async once(key: string) {
    if (this.d.seen[key]) return false;
    this.d.seen[key] = true;
    return true;
  }
}

/** A JSON file, written atomically. `file` may be a function so the path can be decided late. */
export class FileLedger implements UsageLedger {
  constructor(private readonly file: string | (() => string)) {}
  private path = () => (typeof this.file === 'function' ? this.file() : this.file);

  private read(): Data {
    const f = this.path();
    if (!existsSync(f)) return empty();
    try {
      const j = JSON.parse(readFileSync(f, 'utf8')) as Partial<Data>;
      return { months: j.months ?? {}, seen: j.seen ?? {} };
    } catch {
      // Resetting a broken file would quietly lift the limit: stop and say so.
      throw new Error(`Usage file could not be read (${f}). Check it; if it is broken, compare your provider's dashboard before deleting it.`);
    }
  }
  private write(d: Data): void {
    const f = this.path();
    mkdirSync(dirname(f), { recursive: true });
    const tmp = `${f}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(d, null, 2)}\n`);
    renameSync(tmp, f);
  }
  async total(month: string, provider?: string) {
    return sum(this.read(), month, provider);
  }
  async record(month: string, e: UsageEvent) {
    const d = this.read();
    add(d, month, e);
    this.write(d);
  }
  async once(key: string) {
    const d = this.read();
    if (d.seen[key]) return false;
    d.seen[key] = true;
    this.write(d);
    return true;
  }
}

export interface BudgetOptions {
  /** Monthly limit in US dollars for all paid calls together. */
  monthlyUsd?: number;
  /** Per-provider monthly limit in its own unit (e.g. 800000 characters keeps a free quota safe). */
  unitLimits?: Record<string, number>;
  /** Warn once per month when spending reaches this share of the limit. Default 0.8. */
  warnAt?: number;
  /** Month boundaries follow this time zone. Default UTC. */
  timezone?: string;
  ledger?: UsageLedger;
  onWarning?: (message: string) => void;
  /** For tests. */
  now?: () => Date;
}

export interface Charge {
  provider: string;
  unit: UsageUnit;
  units: number;
  /** Estimated cost before the call (0 for free). */
  estimateUsd: number;
  /** Unit limit used when the studio set none for this provider (a provider's own safe default). */
  defaultUnitLimit?: number;
}

const usd = (n: number) => `$${n.toFixed(2)}`;

export class Budget {
  readonly ledger: UsageLedger;
  constructor(private readonly o: BudgetOptions & { ledger: UsageLedger }) {
    this.ledger = o.ledger;
  }

  private month = () => monthKey((this.o.now ?? (() => new Date()))(), this.o.timezone);

  /** Ask before a call. Throws if it would pass a limit; free calls only count units. */
  async check(c: Charge): Promise<void> {
    const month = this.month();
    const limit = this.o.unitLimits?.[c.provider] ?? c.defaultUnitLimit;
    if (limit !== undefined) {
      const used = (await this.ledger.total(month, c.provider)).units;
      if (used + c.units > limit) {
        throw new UnitLimitError(
          `${c.provider}: monthly limit would be passed (${used.toLocaleString('en-US')} used + ${c.units.toLocaleString('en-US')} wanted > ${limit.toLocaleString('en-US')} ${c.unit}, ${month}). Nothing was called.`,
          { provider: c.provider, used, wanted: c.units, limit, month },
        );
      }
    }
    const cap = this.o.monthlyUsd;
    if (cap === undefined || c.estimateUsd <= 0) return;
    const spent = (await this.ledger.total(month)).usd;
    if (spent + c.estimateUsd > cap) {
      throw new BudgetExceededError(
        `Monthly budget would be passed: ${usd(spent)} spent this month, ${c.provider} ≈ ${usd(c.estimateUsd)}, limit ${usd(cap)} (${month}). Nothing was called.`,
        { provider: c.provider, spentUsd: spent, estimateUsd: c.estimateUsd, limitUsd: cap, month },
      );
    }
    const share = (spent + c.estimateUsd) / cap;
    if (share >= (this.o.warnAt ?? 0.8) && (await this.ledger.once(`warned:${month}`))) {
      this.o.onWarning?.(`Budget at ${Math.round(share * 100)}% (${usd(spent + c.estimateUsd)} of ${usd(cap)}, ${month}).`);
    }
  }

  /** Write down what a successful call really used. A failed call is not recorded. */
  async record(e: UsageEvent): Promise<void> {
    await this.ledger.record(this.month(), e);
  }
}
