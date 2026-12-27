import type { CitizenReport, ForecastScenario, OverheadTank } from '../types/water';

const KEYS = {
  reports: 'paanipulse_reports_v2',
  tanks: 'paanipulse_tanks_v1',
  watchedWards: 'paanipulse_watched_wards_v1',
  scenario: 'paanipulse_scenario_v1',
};

export function loadStored<T>(
  key: keyof typeof KEYS,
  fallback: T,
  validator?: (val: unknown) => val is T
): T {
  try {
    const raw = window.localStorage.getItem(KEYS[key]);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (validator && !validator(parsed)) {
      return fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

export function isReportArray(val: unknown): val is CitizenReport[] {
  return (
    Array.isArray(val) &&
    val.every(
      (r) =>
        r &&
        typeof r === 'object' &&
        typeof (r as CitizenReport).id === 'string' &&
        typeof (r as CitizenReport).wardId === 'string' &&
        typeof (r as CitizenReport).title === 'string'
    )
  );
}

export function isTankArray(val: unknown): val is OverheadTank[] {
  return (
    Array.isArray(val) &&
    val.every(
      (t) =>
        t &&
        typeof t === 'object' &&
        typeof (t as OverheadTank).id === 'string' &&
        typeof (t as OverheadTank).levelPct === 'number'
    )
  );
}

export function isStringArray(val: unknown): val is string[] {
  return Array.isArray(val) && val.every((x) => typeof x === 'string');
}

export function isScenario(val: unknown): val is ForecastScenario {
  if (!val || typeof val !== 'object') return false;
  const s = val as ForecastScenario;
  return (
    typeof s.populationGrowthPct === 'number' &&
    typeof s.rainfallAnomalyPct === 'number' &&
    typeof s.leakRecoveryPct === 'number'
  );
}

export function saveStored<T>(key: keyof typeof KEYS, value: T): void {
  try {
    window.localStorage.setItem(KEYS[key], JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearAllPaaniPulseStorage(): void {
  Object.values(KEYS).forEach((k) => {
    try {
      window.localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  });
}

/**
 * RFC 4180 CSV escaping with spreadsheet formula-injection neutralization.
 * Any cell beginning with =, +, -, @, tab, or carriage return is prefixed
 * with a single quote so spreadsheet apps treat it strictly as literal text.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const csvContent = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', safeFilename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return (
      d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
      }) +
      ' · ' +
      d.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    );
  } catch {
    return iso;
  }
}
