import { ArrowUpDown, Download, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusIndicator } from '../components/StatusText';
import { QUALITY_PARAM_META } from '../data/municipalData';
import type { QualityParamKey, StatusLevel, Ward } from '../types/water';
import { downloadCsv } from '../utils/storage';

interface WaterQualityPageProps {
  wards: Ward[];
  onSelectWard: (wardId: string) => void;
}

type ComplianceFilter = 'all' | 'compliant' | 'exceedance';
type SortField = 'code' | 'wqi' | 'value';

function evaluateCompliance(
  value: number,
  param: (typeof QUALITY_PARAM_META)[number]
): StatusLevel {
  if (param.direction === 'max') {
    if (value > param.bisLimit) return 'critical';
    if (value > param.bisLimit * 0.85) return 'advisory';
    return 'nominal';
  }
  if (param.direction === 'min') {
    if (value < param.bisLimit) return 'critical';
    if (value < param.bisLimit * 1.15) return 'advisory';
    return 'nominal';
  }
  // Range check (pH, Chlorine)
  if (param.bisMin !== undefined && (value < param.bisMin || value > param.bisLimit)) {
    return 'critical';
  }
  if (param.bisMin !== undefined && value < param.bisMin * 1.25) {
    return 'advisory';
  }
  return 'nominal';
}

export function WaterQualityPage({ wards, onSelectWard }: WaterQualityPageProps) {
  const [selectedParam, setSelectedParam] = useState<QualityParamKey>('turbidity');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ComplianceFilter>('all');
  const [sortField, setSortField] = useState<SortField>('value');
  const [sortAsc, setSortAsc] = useState(false);

  const paramMeta = QUALITY_PARAM_META.find((p) => p.key === selectedParam)!;

  const stats = useMemo(() => {
    const vals = wards.map((w) => w.quality[selectedParam]);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const exceeding = wards.filter(
      (w) => evaluateCompliance(w.quality[selectedParam], paramMeta) === 'critical'
    ).length;
    return { avg, min, max, exceeding, compliant: wards.length - exceeding };
  }, [wards, selectedParam, paramMeta]);

  const chartData = useMemo(
    () =>
      wards.map((w) => {
        const value = w.quality[selectedParam];
        return {
          code: w.code,
          name: w.name,
          value,
          status: evaluateCompliance(value, paramMeta),
        };
      }),
    [wards, selectedParam, paramMeta]
  );

  const tableRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return wards
      .filter((w) => {
        if (q && !w.name.toLowerCase().includes(q) && !w.code.toLowerCase().includes(q)) {
          return false;
        }
        const status = evaluateCompliance(w.quality[selectedParam], paramMeta);
        if (filter === 'compliant') return status !== 'critical';
        if (filter === 'exceedance') return status === 'critical';
        return true;
      })
      .sort((a, b) => {
        let diff = 0;
        if (sortField === 'code') diff = a.code.localeCompare(b.code);
        else if (sortField === 'wqi') diff = a.wqi - b.wqi;
        else diff = a.quality[selectedParam] - b.quality[selectedParam];
        return sortAsc ? diff : -diff;
      });
  }, [wards, search, filter, selectedParam, paramMeta, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortAsc((v) => !v);
    else {
      setSortField(field);
      setSortAsc(field === 'code');
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `paanipulse_water_quality_${selectedParam}.csv`,
      ['Ward Code', 'Ward Name', 'Zone', 'WQI', 'pH', 'Turbidity (NTU)', 'Free Chlorine (mg/L)', 'TDS (ppm)', 'DO (mg/L)', 'Nitrate (mg/L)'],
      wards.map((w) => [
        w.code,
        w.name,
        w.zone,
        w.wqi,
        w.quality.ph,
        w.quality.turbidity,
        w.quality.chlorine,
        w.quality.tds,
        w.quality.dissolvedOxygen,
        w.quality.nitrate,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Parameter Selector Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#081526] border border-[#94C5E8]/12">
          {QUALITY_PARAM_META.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setSelectedParam(p.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                selectedParam === p.key
                  ? 'bg-[#133252] text-[#67E8F9]'
                  : 'text-[#8FA8C4] hover:text-[#F0F6FC]'
              }`}
            >
              {p.shortLabel}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#11243E] hover:bg-[#193558] border border-[#94C5E8]/18 text-xs font-medium text-[#EBF3FA] transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 text-[#22D3EE]" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-[#94C5E8]/12 rounded-xl overflow-hidden border border-[#94C5E8]/12">
        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Basin Mean ({paramMeta.shortLabel})</div>
          <div className="mt-2.5 text-2xl font-mono font-semibold tabular-nums text-[#F0F6FC]">
            {stats.avg.toFixed(2)}{' '}
            <span className="text-xs font-normal text-[#7B96B4]">{paramMeta.unit}</span>
          </div>
          <div className="mt-1.5 text-xs text-[#7B96B4]">
            Range: {stats.min} – {stats.max} {paramMeta.unit}
          </div>
        </div>

        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">BIS 10500 Guideline</div>
          <div className="mt-2.5 text-2xl font-mono font-semibold tabular-nums text-[#67E8F9]">
            {paramMeta.direction === 'range'
              ? `${paramMeta.bisMin}–${paramMeta.bisLimit}`
              : paramMeta.direction === 'min'
              ? `≥ ${paramMeta.bisLimit}`
              : `≤ ${paramMeta.bisLimit}`}{' '}
            <span className="text-xs font-normal text-[#7B96B4]">{paramMeta.unit}</span>
          </div>
          <div className="mt-1.5 text-xs text-[#7B96B4]">Acceptable potable threshold</div>
        </div>

        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Compliant Wards</div>
          <div className="mt-2.5 text-2xl font-mono font-semibold tabular-nums text-emerald-400">
            {stats.compliant}{' '}
            <span className="text-xs font-normal text-[#7B96B4]">of {wards.length}</span>
          </div>
          <div className="mt-1.5 text-xs text-[#7B96B4]">Within statutory standard band</div>
        </div>

        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Threshold Exceedances</div>
          <div className="mt-2.5 text-2xl font-mono font-semibold tabular-nums text-rose-400">
            {stats.exceeding}
          </div>
          <div className="mt-1.5 text-xs text-[#7B96B4]">
            {stats.exceeding > 0
              ? 'Flagged for flushing / resampling'
              : 'No threshold violations detected'}
          </div>
        </div>
      </section>

      {/* Bar Chart vs BIS Reference Line */}
      <section className="surface-panel rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-[#F0F6FC]">
              {paramMeta.label} Across Municipal Wards
            </h2>
            <p className="text-xs text-[#7B96B4] mt-0.5">{paramMeta.description}</p>
          </div>
          <span className="text-xs font-mono text-[#7B96B4]">Simulated Lab Readings</span>
        </div>

        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 12, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="rgba(148,197,232,0.08)" vertical={false} />
              <XAxis
                dataKey="code"
                tick={{ fill: '#8FA8C4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#7B96B4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#071426',
                  border: '1px solid rgba(34,211,238,0.35)',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#F0F6FC',
                }}
                formatter={(val) => [`${val} ${paramMeta.unit}`, paramMeta.label]}
              />
              <ReferenceLine
                y={paramMeta.bisLimit}
                stroke="#FBBF24"
                strokeDasharray="5 4"
                label={{
                  value: `Limit ${paramMeta.bisLimit}`,
                  fill: '#FBBF24',
                  fontSize: 11,
                  position: 'insideTopRight',
                }}
              />
              {paramMeta.direction === 'range' && paramMeta.bisMin !== undefined && (
                <ReferenceLine
                  y={paramMeta.bisMin}
                  stroke="#FBBF24"
                  strokeDasharray="5 4"
                />
              )}
              <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={36}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.code}
                    fill={
                      entry.status === 'critical'
                        ? '#F87171'
                        : entry.status === 'advisory'
                        ? '#FBBF24'
                        : '#22D3EE'
                    }
                    fillOpacity={0.85}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Lab Compliance Matrix Table */}
      <section className="surface-panel rounded-xl overflow-hidden">
        <div className="px-6 py-4 hairline-b flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#081526] border border-[#94C5E8]/12 w-fit">
            {([
              ['all', 'All Wards'],
              ['compliant', 'Compliant'],
              ['exceedance', 'Exceedance'],
            ] as [ComplianceFilter, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filter === key
                    ? 'bg-[#133252] text-[#67E8F9]'
                    : 'text-[#8FA8C4] hover:text-[#F0F6FC]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-[#6B829E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter ward name or code..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#081526] border border-[#94C5E8]/16 text-xs text-[#F0F6FC] placeholder:text-[#5C7694] focus:border-[#22D3EE]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-[#7B96B4] bg-[#0A1729] hairline-b">
                <th
                  className="py-2.5 pl-6 pr-3"
                  aria-sort={
                    sortField === 'code' ? (sortAsc ? 'ascending' : 'descending') : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('code')}
                    className="inline-flex items-center gap-1 hover:text-[#F0F6FC]"
                  >
                    <span>Ward</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Compliance</th>
                <th
                  className="py-2.5 px-3 text-right"
                  aria-sort={
                    sortField === 'wqi' ? (sortAsc ? 'ascending' : 'descending') : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('wqi')}
                    className="inline-flex items-center gap-1 hover:text-[#F0F6FC] ml-auto"
                  >
                    <span>WQI</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th
                  className="py-2.5 px-3 text-right"
                  aria-sort={
                    sortField === 'value' ? (sortAsc ? 'ascending' : 'descending') : 'none'
                  }
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('value')}
                    className="inline-flex items-center gap-1 hover:text-[#F0F6FC] ml-auto"
                  >
                    <span>{paramMeta.shortLabel}</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">pH</th>
                <th className="py-2.5 px-3 text-right">Free Cl₂</th>
                <th className="py-2.5 px-3 text-right">TDS</th>
                <th className="py-2.5 pl-3 pr-6 text-right">Sample</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#94C5E8]/8 text-[13px]">
              {tableRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#7B96B4]">
                    No wards match the active filter.
                  </td>
                </tr>
              ) : (
                tableRows.map((w) => {
                  const status = evaluateCompliance(w.quality[selectedParam], paramMeta);
                  return (
                    <tr
                      key={w.id}
                      onClick={() => onSelectWard(w.id)}
                      className="cursor-pointer hover:bg-[#122640] transition-colors"
                    >
                      <td className="py-3 pl-6 pr-3">
                        <div className="font-medium text-[#F0F6FC] whitespace-nowrap">{w.name}</div>
                        <div className="text-[11px] font-mono text-[#6B829E]">
                          {w.code} · {w.zone}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusIndicator
                          status={status}
                          label={
                            status === 'critical'
                              ? 'Exceedance'
                              : status === 'advisory'
                              ? 'Watch'
                              : 'Compliant'
                          }
                        />
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#EBF3FA]">
                        {w.wqi}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#67E8F9]">
                        {w.quality[selectedParam]} {paramMeta.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#C8D7E8]">
                        {w.quality.ph}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#C8D7E8]">
                        {w.quality.chlorine}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#C8D7E8]">
                        {w.quality.tds}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right font-mono text-[11px] text-[#7B96B4]">
                        {w.lastSampleDate}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
