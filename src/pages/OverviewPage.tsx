import { ArrowRight, ArrowUpRight, Bookmark } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  ComposedChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ASSET_IMAGES,
  SEVEN_DAY_BASIN_SERIES,
  THIRTY_DAY_BASIN_SERIES,
} from '../data/municipalData';
import type {
  CitizenReport,
  MapMetric,
  OverheadTank,
  PageId,
  PipelineSegment,
  Reservoir,
  TreatmentPlant,
  Ward,
} from '../types/water';
import { formatShortTime } from '../utils/storage';
import { MunicipalMap } from '../components/MunicipalMap';
import { ReportStatusText, SeverityText, StatusIndicator } from '../components/StatusText';

interface OverviewPageProps {
  wards: Ward[];
  reservoirs: Reservoir[];
  pipelines: PipelineSegment[];
  wtps: TreatmentPlant[];
  tanks: OverheadTank[];
  reports: CitizenReport[];
  watchedWardIds: string[];
  onSelectWard: (wardId: string) => void;
  onNavigate: (page: PageId) => void;
  onAdvanceReport: (reportId: string) => void;
}

type HorizonKey = '24h' | '7d' | '30d';

export function OverviewPage({
  wards,
  reservoirs,
  pipelines,
  wtps,
  tanks,
  reports,
  watchedWardIds,
  onSelectWard,
  onNavigate,
  onAdvanceReport,
}: OverviewPageProps) {
  const [horizon, setHorizon] = useState<HorizonKey>('24h');
  const [previewMetric, setPreviewMetric] = useState<MapMetric>('pressure');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const summary = useMemo(() => {
    const totalCap = reservoirs.reduce((acc, r) => acc + r.capacityMcm, 0);
    const totalCur = reservoirs.reduce((acc, r) => acc + r.currentMcm, 0);
    const storagePct = (totalCur / totalCap) * 100;
    const totalSupply = wards.reduce((acc, w) => acc + w.dailySupplyMld, 0);
    const totalDemand = wards.reduce((acc, w) => acc + w.dailyDemandMld, 0);
    const avgWqi = Math.round(wards.reduce((acc, w) => acc + w.wqi, 0) / wards.length);
    const avgNrw = wards.reduce((acc, w) => acc + w.leakLossPct, 0) / wards.length;
    const criticalWards = wards.filter((w) => w.status === 'critical').length;
    const openReports = reports.filter((r) => r.status !== 'Resolved').length;
    const bisCompliantWards = wards.filter(
      (w) =>
        w.quality.ph >= 6.5 &&
        w.quality.ph <= 8.5 &&
        w.quality.turbidity <= 1.0 &&
        w.quality.chlorine >= 0.2 &&
        w.quality.tds <= 500
    ).length;
    return {
      totalCur,
      totalCap,
      storagePct,
      totalSupply,
      totalDemand,
      avgWqi,
      avgNrw,
      criticalWards,
      openReports,
      bisCompliantWards,
    };
  }, [reservoirs, wards, reports]);

  const chartData = useMemo(() => {
    if (horizon === '7d') return SEVEN_DAY_BASIN_SERIES;
    if (horizon === '30d') return THIRTY_DAY_BASIN_SERIES;
    // Aggregate 24-hour diurnal curve across all 16 wards
    return Array.from({ length: 24 }, (_, h) => {
      const supply = wards.reduce((s, w) => s + w.hourlyProfile[h].supplyMld, 0);
      const demand = wards.reduce((s, w) => s + w.hourlyProfile[h].demandMld, 0);
      const avgP = wards.reduce((s, w) => s + w.hourlyProfile[h].pressureBar, 0) / wards.length;
      return {
        label: `${String(h).padStart(2, '0')}:00`,
        supplyMld: Number(supply.toFixed(1)),
        demandMld: Number(demand.toFixed(1)),
        pressureBar: Number(avgP.toFixed(2)),
      };
    });
  }, [horizon, wards]);

  const priorityWards = useMemo(() => {
    const watchedSet = new Set(watchedWardIds);
    return [...wards]
      .sort((a, b) => {
        const wa = watchedSet.has(a.id) ? 1 : 0;
        const wb = watchedSet.has(b.id) ? 1 : 0;
        if (wa !== wb) return wb - wa;
        return a.pressureBar - b.pressureBar;
      })
      .slice(0, 6);
  }, [wards, watchedWardIds]);

  const recentOpenReports = useMemo(
    () => reports.filter((r) => r.status !== 'Resolved').slice(0, 5),
    [reports]
  );

  return (
    <div className="space-y-6">
      {/* Contextual Hero Banner with Measured Scrim */}
      <section className="relative overflow-hidden rounded-xl border border-[#94C5E8]/16 min-h-[168px] flex items-end bg-[#0B192D]">
        {!heroImgFailed && (
          <img
            src={ASSET_IMAGES.reservoirAerial}
            alt="Aerial view of municipal reservoir dam and treatment basins at blue hour"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(6,14,26,0.96) 0%, rgba(7,19,36,0.88) 48%, rgba(7,19,36,0.48) 100%)',
          }}
        />
        <div className="relative z-10 w-full px-6 py-6 sm:px-8 sm:py-7 flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-[#67E8F9] tracking-wide">
              Indra–Surya Basin · Simulated Reference Model
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-[28px] font-bold tracking-tight text-[#F0F6FC] leading-tight">
              Urban water balance &amp; distribution readiness
            </h1>
            <p className="mt-2 text-sm text-[#B4C8DE] max-w-xl leading-relaxed">
              Review modeled reservoir headroom, ward-level supply pressure, potable water
              compliance, and active field tickets across 16 municipal wards.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#22D3EE] hover:bg-[#67E8F9] text-[#061224] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <span>Open Network Map</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Flat Hairline KPI Strip */}
      <section
        aria-label="Key basin metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-[#94C5E8]/12 rounded-xl overflow-hidden border border-[#94C5E8]/12"
      >
        <button
          type="button"
          onClick={() => onNavigate('distribution')}
          className="text-left bg-[#0D1C31] hover:bg-[#11243E] transition-colors p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#8FA8C4]">
            <span>Reservoir Storage</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#5D7898]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-[28px] font-mono font-semibold tabular-nums text-[#F0F6FC] leading-none">
              {summary.storagePct.toFixed(1)}%
            </span>
            <span className="text-xs font-mono tabular-nums text-[#67E8F9]">
              {summary.totalCur.toFixed(1)} MCM
            </span>
          </div>
          <div className="mt-2.5 text-xs text-[#7B96B4]">
            Of {summary.totalCap} MCM active capacity · 3 dams
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('forecast')}
          className="text-left bg-[#0D1C31] hover:bg-[#11243E] transition-colors p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#8FA8C4]">
            <span>Daily Supply vs. Demand</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#5D7898]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-[28px] font-mono font-semibold tabular-nums text-[#F0F6FC] leading-none">
              {Math.round(summary.totalSupply)}
            </span>
            <span className="text-xs font-mono tabular-nums text-[#94A9C3]">
              / {Math.round(summary.totalDemand)} MLD
            </span>
          </div>
          <div className="mt-2.5 text-xs text-amber-400">
            {summary.totalSupply >= summary.totalDemand
              ? 'Net positive daily balance'
              : `${(summary.totalDemand - summary.totalSupply).toFixed(1)} MLD daily shortfall`}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('quality')}
          className="text-left bg-[#0D1C31] hover:bg-[#11243E] transition-colors p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#8FA8C4]">
            <span>Mean Water Quality</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#5D7898]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-[28px] font-mono font-semibold tabular-nums text-[#F0F6FC] leading-none">
              {summary.avgWqi}
            </span>
            <span className="text-xs font-mono text-emerald-400">WQI / 100</span>
          </div>
          <div className="mt-2.5 text-xs text-[#7B96B4]">
            {summary.bisCompliantWards} of {wards.length} wards within primary BIS band
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className="text-left bg-[#0D1C31] hover:bg-[#11243E] transition-colors p-5 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#8FA8C4]">
            <span>Estimated NRW Loss</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#5D7898]" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-[28px] font-mono font-semibold tabular-nums text-[#F0F6FC] leading-none">
              {summary.avgNrw.toFixed(1)}%
            </span>
            <span className="text-xs font-mono tabular-nums text-rose-400">
              {summary.criticalWards} critical wards
            </span>
          </div>
          <div className="mt-2.5 text-xs text-[#7B96B4]">
            {summary.openReports} open citizen tickets tracked
          </div>
        </button>
      </section>

      {/* Main Analytics Split: Supply/Demand Curve + Interactive Basin Map Preview */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left: Supply & Demand Chart */}
        <div className="xl:col-span-7 surface-panel rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#F0F6FC]">
                Basin Supply, Demand &amp; Pressure
              </h2>
              <p className="text-xs text-[#7B96B4] mt-0.5">
                {horizon === '24h'
                  ? 'Modeled hourly flow (MLD/h) and mean distribution pressure (bar)'
                  : `Simulated ${horizon === '7d' ? '7-day' : '30-day'} daily aggregate balance (MLD)`}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#081526] border border-[#94C5E8]/12">
              {(['24h', '7d', '30d'] as HorizonKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setHorizon(key)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    horizon === key
                      ? 'bg-[#133252] text-[#67E8F9]'
                      : 'text-[#8FA8C4] hover:text-[#F0F6FC]'
                  }`}
                >
                  {key.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[296px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="overviewSupplyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(148,197,232,0.08)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#7B96B4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={22}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fill: '#7B96B4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0.8, 2.5]}
                  tick={{ fill: '#5E7A99', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  unit="b"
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
                {horizon === '24h' && (
                  <Bar
                    yAxisId="left"
                    dataKey="supplyMld"
                    name="Hourly Supply (MLD)"
                    fill="rgba(56,189,248,0.16)"
                    radius={[3, 3, 0, 0]}
                  />
                )}
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="supplyMld"
                  name={horizon === '24h' ? 'Supply Curve' : 'Supply (MLD)'}
                  stroke="#22D3EE"
                  strokeWidth={2.2}
                  fill="url(#overviewSupplyFill)"
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="demandMld"
                  name="Demand (MLD)"
                  stroke="#FBBF24"
                  strokeWidth={2}
                  dot={false}
                  strokeDasharray="5 4"
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="pressureBar"
                  name="Mean Pressure (bar)"
                  stroke="#34D399"
                  strokeWidth={1.6}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 pt-3.5 hairline-t flex flex-wrap items-center justify-between gap-4 text-xs text-[#8FA8C4]">
            <div className="flex flex-wrap items-center gap-5">
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-0.5 bg-[#22D3EE] inline-block" />
                Supply
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-0.5 bg-[#FBBF24] inline-block border-t border-dashed border-[#FBBF24]" />
                Demand
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-3 h-0.5 bg-[#34D399] inline-block" />
                Mean Pressure (right axis)
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#6B829E]">Simulated Baseline</span>
          </div>
        </div>

        {/* Right: Interactive Compact Map Preview */}
        <div className="xl:col-span-5 surface-panel rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#F0F6FC]">Ward Network Snapshot</h2>
              <p className="text-xs text-[#7B96B4] mt-0.5">Select any ward to inspect</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="text-xs font-medium text-[#22D3EE] hover:text-[#67E8F9] transition-colors whitespace-nowrap"
            >
              Expand map
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#081526] border border-[#94C5E8]/12 mb-3 w-fit">
            {([
              ['pressure', 'Pressure'],
              ['wqi', 'Quality'],
              ['leakLoss', 'Loss'],
            ] as [MapMetric, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreviewMetric(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  previewMetric === key
                    ? 'bg-[#133252] text-[#67E8F9]'
                    : 'text-[#8FA8C4] hover:text-[#F0F6FC]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-[268px]">
            <MunicipalMap
              wards={wards}
              pipelines={pipelines}
              wtps={wtps}
              tanks={tanks}
              reports={reports}
              metric={previewMetric}
              selectedWardId={null}
              onSelectWard={onSelectWard}
              showPipelines
              showWtps
              showReports
              compact
            />
          </div>
        </div>
      </section>

      {/* Secondary Row: Watchlist Table + Recent Incident Queue */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Priority & Watched Wards */}
        <div className="xl:col-span-7 surface-panel rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 hairline-b flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#F0F6FC]">Priority Ward Watchlist</h2>
              <p className="text-xs text-[#7B96B4] mt-0.5">
                Lowest-pressure and bookmarked wards sorted first
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('quality')}
              className="text-xs font-medium text-[#22D3EE] hover:text-[#67E8F9] whitespace-nowrap"
            >
              All 16 wards
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[11.5px] font-medium text-[#7B96B4] hairline-b bg-[#0A1729]">
                  <th className="py-2.5 pl-6 pr-3">Ward</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Pressure</th>
                  <th className="py-2.5 px-3 text-right">WQI</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">NRW Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#94C5E8]/8 text-[13px]">
                {priorityWards.map((w) => {
                  const watched = watchedWardIds.includes(w.id);
                  return (
                    <tr
                      key={w.id}
                      onClick={() => onSelectWard(w.id)}
                      className="cursor-pointer hover:bg-[#122640] transition-colors"
                    >
                      <td className="py-3 pl-6 pr-3">
                        <div className="flex items-center gap-2">
                          {watched && (
                            <Bookmark
                              className="w-3.5 h-3.5 text-[#22D3EE] shrink-0"
                              aria-label="Watched ward"
                            />
                          )}
                          <div>
                            <div className="font-medium text-[#F0F6FC] whitespace-nowrap">
                              {w.name}
                            </div>
                            <div className="text-[11px] text-[#6B829E] font-mono">
                              {w.code} · {w.zone}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusIndicator status={w.status} />
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#EBF3FA]">
                        {w.pressureBar.toFixed(2)} bar
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#EBF3FA]">
                        {w.wqi}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right font-mono tabular-nums text-[#C8D7E8]">
                        {w.leakLossPct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Active Incident Queue */}
        <div className="xl:col-span-5 surface-panel rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 hairline-b flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#F0F6FC]">Active Field Queue</h2>
              <p className="text-xs text-[#7B96B4] mt-0.5">
                {summary.openReports} unresolved tickets in demo workflow
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-[#22D3EE] hover:text-[#67E8F9] whitespace-nowrap"
            >
              Manage queue
            </button>
          </div>
          <div className="divide-y divide-[#94C5E8]/8 flex-1">
            {recentOpenReports.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm text-[#94A9C3]">All citizen reports are resolved.</p>
              </div>
            ) : (
              recentOpenReports.map((rep) => (
                <div
                  key={rep.id}
                  className="px-6 py-3.5 hover:bg-[#11243E]/70 transition-colors flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[#67E8F9] shrink-0">{rep.ticketNumber}</span>
                      <span className="text-[#4C637E]" aria-hidden="true">·</span>
                      <SeverityText severity={rep.severity} />
                      <span className="text-[#4C637E]" aria-hidden="true">·</span>
                      <ReportStatusText status={rep.status} />
                    </div>
                  </div>
                  <div className="text-[13px] font-medium text-[#F0F6FC] leading-snug">
                    {rep.title}
                  </div>
                  <div className="flex items-center justify-between gap-3 text-[11.5px] text-[#7B96B4]">
                    <span className="truncate">
                      {rep.wardName} · {formatShortTime(rep.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAdvanceReport(rep.id)}
                      className="text-[#22D3EE] hover:text-[#67E8F9] font-medium whitespace-nowrap shrink-0"
                    >
                      {rep.status === 'Open'
                        ? 'Assign'
                        : rep.status === 'Assigned'
                        ? 'Start work'
                        : 'Resolve'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
