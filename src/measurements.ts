/**
 * Body measurements (waist, belly, chest, hips, arm, body fat %). One synced doc per date: `measure:<YYYY-MM-DD>`.
 * Pure helpers here; the screen is in ui/measurementsView.ts.
 */
import { docsWithPrefix, getDoc, putDoc } from './docs';

export const METRICS = ['waist', 'belly', 'chest', 'hips', 'arm', 'fat'] as const;
export type Metric = (typeof METRICS)[number];
export type Values = Partial<Record<Metric, number>>;
export interface Measurement { date: string; values: Values }
export interface Point { date: string; value: number }
export interface Change { first: Point; last: Point; delta: number; pct: number }

/** Hebrew label, unit and accepted range (the app translates the label with t()). */
export const METRIC_INFO: Record<Metric, { name: string; unit: 'cm' | '%'; min: number; max: number }> = {
  waist: { name: 'היקף מותניים', unit: 'cm', min: 30, max: 250 },
  belly: { name: 'היקף בטן', unit: 'cm', min: 30, max: 250 },
  chest: { name: 'היקף חזה', unit: 'cm', min: 30, max: 250 },
  hips: { name: 'היקף ירכיים', unit: 'cm', min: 30, max: 250 },
  arm: { name: 'היקף זרוע', unit: 'cm', min: 10, max: 100 },
  fat: { name: 'אחוז שומן (לא חובה)', unit: '%', min: 2, max: 70 },
};

const ID = (date: string) => 'measure:' + date;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Keep only valid numbers inside each metric's range (one decimal); empty or bad input is dropped. */
export function cleanValues(raw: Record<string, unknown>): Values {
  const out: Values = {};
  for (const m of METRICS) {
    const v = typeof raw[m] === 'string' ? Number(String(raw[m]).replace(',', '.').trim() || NaN) : Number(raw[m]);
    const { min, max } = METRIC_INFO[m];
    if (Number.isFinite(v) && v >= min && v <= max) out[m] = round1(v);
  }
  return out;
}

export const hasValues = (v: Values) => METRICS.some((m) => v[m] !== undefined);

export const listMeasurements = (): Measurement[] =>
  docsWithPrefix<Measurement>('measure:').map(([, x]) => x).filter((x) => x && x.date && x.values).sort((a, b) => (a.date < b.date ? -1 : 1));

/** Saves (or merges into) the measurement for a date. Returns false when nothing valid was entered. */
export function saveMeasurement(date: string, raw: Record<string, unknown>): boolean {
  const values = cleanValues(raw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !hasValues(values)) return false;
  const prev = getDoc<Measurement>(ID(date));
  putDoc(ID(date), { date, values: { ...(prev?.values ?? {}), ...values } } satisfies Measurement);
  return true;
}

export const deleteMeasurement = (date: string) => putDoc(ID(date), null);

/** Oldest to newest points of one metric. */
export function series(list: Measurement[], metric: Metric): Point[] {
  return list.filter((x) => typeof x.values[metric] === 'number').map((x) => ({ date: x.date, value: x.values[metric] as number })).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Change from the first measurement to the latest; null with fewer than two points. */
export function changeFromFirst(points: Point[]): Change | null {
  if (points.length < 2) return null;
  const first = points[0], last = points[points.length - 1];
  const delta = round1(last.value - first.value);
  return { first, last, delta, pct: first.value ? Math.round(((last.value - first.value) / first.value) * 1000) / 10 : 0 };
}
