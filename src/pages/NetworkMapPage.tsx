import { Bookmark, BookmarkCheck, Layers, MessageSquareWarning, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MAP_METRIC_CONFIG, MunicipalMap } from '../components/MunicipalMap';
import { StatusIndicator } from '../components/StatusText';
import type {
  CitizenReport,
  MapMetric,
  OverheadTank,
  PipelineSegment,
  TreatmentPlant,
  Ward,
} from '../types/water';

interface NetworkMapPageProps {
  wards: Ward[];
  pipelines: PipelineSegment[];
  wtps: TreatmentPlant[];
  tanks: OverheadTank[];
  reports: CitizenReport[];
  selectedWardId: string | null;
  watchedWardIds: string[];
  onSelectWard: (wardId: string) => void;
  onToggleWatch: (wardId: string) => void;
  onReportForWard: (wardId: string) => void;
}

const METRIC_OPTIONS: MapMetric[] = ['pressure', 'wqi', 'storage', 'leakLoss', 'outageRisk'];

export function NetworkMapPage({
  wards,
  pipelines,
  wtps,
  tanks,
  reports,
  selectedWardId,
  watchedWardIds,
  onSelectWard,
  onToggleWatch,
  onReportForWard,
}: NetworkMapPageProps) {
  const [metric, setMetric] = useState<MapMetric>('pressure');
  const [showPipelines, setShowPipelines] = useState(true);
  const [showWtps, setShowWtps] = useState(true);
  const [showTanks, setShowTanks] = useState(true);
  const [showReports, setShowReports] = useState(true);
  const [query, setQuery] = useState('');

  const activeWard = useMemo(
    () => wards.find((w) => w.id === selectedWardId) ?? wards[8] ?? wards[0],
    [wards, selectedWardId]
  );

  const filteredWards = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return wards.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.code.toLowerCase().includes(q) ||
        w.zone.toLowerCase().includes(q)
    );
  }, [query, wards]);

  const activeWtp = wtps.find((p) => p.id === activeWard.assignedWtpId);
  const activeReports = reports.filter(
    (r) => r.wardId === activeWard.id && r.status !== 'Resolved'
  );
  const isWatched = watchedWardIds.includes(activeWard.id);

  const zoneCounts = useMemo(() => {
    const critical = wards.filter((w) => w.status === 'critical').length;
    const advisory = wards.filter((w) => w.status === 'advisory').length;
    const nominal = wards.filter((w) => w.status === 'nominal').length;
    return { critical, advisory, nominal };
  }, [wards]);

  return (
    <div className="space-y-4">
      {/* Header & Controls Toolbar */}
      <div className="surface-panel rounded-xl p-4 flex flex-col gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Metric Segmented Selector */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#081526] border border-[#94C5E8]/12 w-fit">
            {METRIC_OPTIONS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setMetric(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  metric === key
                    ? 'bg-[#133252] text-[#67E8F9]'
                    : 'text-[#8FA8C4] hover:text-[#F0F6FC]'
                }`}
              >
                {MAP_METRIC_CONFIG[key].shortLabel}
              </button>
            ))}
          </div>

          {/* Search Jump */}
          <div className="relative w-full lg:w-64">
            <Search
              className="w-4 h-4 text-[#6B829E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to ward or zone..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#081526] border border-[#94C5E8]/16 text-xs text-[#F0F6FC] placeholder:text-[#5C7694] focus:border-[#22D3EE]"
            />
            {filteredWards.length > 0 && (
              <div className="absolute right-0 left-0 top-10 z-40 rounded-lg bg-[#0B192D] border border-[#94C5E8]/20 shadow-xl py-1 max-h-56 overflow-y-auto">
                {filteredWards.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      onSelectWard(w.id);
                      setQuery('');
                    }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-[#142D4B] flex items-center justify-between"
                  >
                    <span className="text-[#F0F6FC] font-medium">{w.name}</span>
                    <span className="font-mono text-[#67E8F9]">{w.code}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Overlay Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 hairline-t">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#7B96B4] mr-1">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              Overlays
            </span>
            {[
              { label: 'Trunk Pipelines', active: showPipelines, toggle: () => setShowPipelines((v) => !v) },
              { label: 'Treatment Plants', active: showWtps, toggle: () => setShowWtps((v) => !v) },
              { label: 'Overhead Tanks', active: showTanks, toggle: () => setShowTanks((v) => !v) },
              { label: 'Open Reports', active: showReports, toggle: () => setShowReports((v) => !v) },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.toggle}
                aria-pressed={item.active}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                  item.active
                    ? 'bg-[#112A46] border-[#22D3EE]/45 text-[#67E8F9]'
                    : 'bg-transparent border-[#94C5E8]/14 text-[#7B96B4] hover:text-[#EBF3FA]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4 text-xs text-[#94A9C3] tabular-nums">
            <span className="text-emerald-400">{zoneCounts.nominal} Nominal</span>
            <span className="text-amber-400">{zoneCounts.advisory} Advisory</span>
            <span className="text-rose-400">{zoneCounts.critical} Critical</span>
          </div>
        </div>
      </div>

      {/* Map + Side Inspector Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 h-[500px] sm:h-[580px]">
          <MunicipalMap
            wards={wards}
            pipelines={pipelines}
            wtps={wtps}
            tanks={tanks}
            reports={reports}
            metric={metric}
            selectedWardId={activeWard.id}
            onSelectWard={onSelectWard}
            showPipelines={showPipelines}
            showWtps={showWtps}
            showTanks={showTanks}
            showReports={showReports}
          />
        </div>

        {/* Right Ward Inspector Column */}
        <aside className="xl:col-span-4 surface-panel rounded-xl p-5 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3 hairline-b pb-4">
            <div>
              <div className="text-xs font-mono text-[#67E8F9]">
                {activeWard.code} · {activeWard.zone} Zone
              </div>
              <h2 className="text-xl font-semibold text-[#F0F6FC] mt-0.5">{activeWard.name}</h2>
              <div className="mt-1.5 flex items-center gap-2.5 text-xs text-[#8FA8C4]">
                <StatusIndicator status={activeWard.status} />
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {(activeWard.population / 1000).toFixed(0)}k pop.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onToggleWatch(activeWard.id)}
              aria-label={isWatched ? 'Unwatch ward' : 'Watch ward'}
              className={`p-2 rounded-lg transition-colors shrink-0 ${
                isWatched
                  ? 'bg-[#143152] text-[#22D3EE]'
                  : 'bg-[#081526] text-[#94A9C3] hover:text-[#F0F6FC]'
              }`}
            >
              {isWatched ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            </button>
          </div>

          {/* Selected Ward KPIs */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Line Pressure', value: `${activeWard.pressureBar.toFixed(2)} bar` },
              { label: 'Quality WQI', value: `${activeWard.wqi} / 100` },
              { label: 'NRW Leak Loss', value: `${activeWard.leakLossPct.toFixed(1)}%` },
              { label: 'Outage Risk', value: `${Math.round(activeWard.outageRiskPct)}%` },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg bg-[#081526] border border-[#94C5E8]/10 p-3"
              >
                <div className="text-[11px] text-[#7B96B4]">{item.label}</div>
                <div className="mt-1 text-base font-mono font-semibold tabular-nums text-[#F0F6FC]">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* Mini 24h Pressure Profile */}
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-xs font-semibold text-[#EBF3FA]">
                Modeled Pressure Profile (24h)
              </h3>
              <span className="text-[10.5px] font-mono text-[#7B96B4]">bar</span>
            </div>
            <div className="h-36 w-full rounded-lg bg-[#081526] border border-[#94C5E8]/10 p-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={activeWard.hourlyProfile}>
                  <defs>
                    <linearGradient id="mapWardP" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="hour"
                    tick={{ fill: '#6B829E', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                    interval={5}
                  />
                  <YAxis
                    domain={[0.6, 2.8]}
                    tick={{ fill: '#6B829E', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                    width={28}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#071426',
                      border: '1px solid rgba(34,211,238,0.35)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F0F6FC',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="pressureBar"
                    name="Pressure (bar)"
                    stroke="#22D3EE"
                    fill="url(#mapWardP)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Operational Metadata */}
          <div className="space-y-2.5 text-xs pt-1 hairline-t">
            <div className="pt-2.5 flex justify-between gap-2">
              <span className="text-[#7B96B4]">Supply Window</span>
              <span className="font-mono text-[#EBF3FA] text-right">{activeWard.supplyWindow}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#7B96B4]">Source WTP</span>
              <span className="text-[#EBF3FA] text-right">{activeWtp?.name ?? '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#7B96B4]">Per-Capita Supply</span>
              <span className="font-mono tabular-nums text-[#EBF3FA]">{activeWard.lpcd} LPCD</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#7B96B4]">Open Incidents</span>
              <span className={`font-mono tabular-nums ${activeReports.length > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {activeReports.length}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onReportForWard(activeWard.id)}
            className="mt-auto w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#22D3EE] hover:bg-[#67E8F9] text-[#061224] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <MessageSquareWarning className="w-4 h-4" />
            <span>Log Report for {activeWard.code}</span>
          </button>
        </aside>
      </div>
    </div>
  );
}
