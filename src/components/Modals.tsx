import {
  Bookmark,
  BookmarkCheck,
  Clock,
  Droplets,
  Gauge,
  MessageSquareWarning,
  RotateCcw,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ASSET_IMAGES, DATASET_DISCLOSURE } from '../data/municipalData';
import type {
  CitizenReport,
  ReportCategory,
  ReportSeverity,
  TreatmentPlant,
  Ward,
} from '../types/water';
import { SeverityText, StatusIndicator, ReportStatusText } from './StatusText';

/* -------------------------------------------------------------------------- */
/* Report Issue Modal                                                         */
/* -------------------------------------------------------------------------- */

interface ReportIssueModalProps {
  open: boolean;
  onClose: () => void;
  wards: Ward[];
  defaultWardId?: string | null;
  onSubmit: (payload: {
    wardId: string;
    category: ReportCategory;
    severity: ReportSeverity;
    title: string;
    location: string;
    description: string;
    reporterName: string;
  }) => void;
}

const CATEGORIES: ReportCategory[] = [
  'Pipe Leak',
  'Low Pressure',
  'Water Quality',
  'Valve Fault',
  'Unmetered Tap',
  'Overflow',
];

const SEVERITIES: ReportSeverity[] = ['Low', 'Medium', 'High', 'Critical'];

export function ReportIssueModal({
  open,
  onClose,
  wards,
  defaultWardId,
  onSubmit,
}: ReportIssueModalProps) {
  const [wardId, setWardId] = useState(defaultWardId || wards[0]?.id || 'w-01');
  const [category, setCategory] = useState<ReportCategory>('Pipe Leak');
  const [severity, setSeverity] = useState<ReportSeverity>('High');
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setWardId(defaultWardId || wards[0]?.id || 'w-01');
      setError('');
    }
  }, [open, defaultWardId, wards]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !location.trim()) {
      setError('Please enter both a short issue title and street landmark.');
      return;
    }
    onSubmit({
      wardId,
      category,
      severity,
      title: title.trim(),
      location: location.trim(),
      description: description.trim() || 'Logged through PAANIPULSE demo intake workflow.',
      reporterName: reporterName.trim() || 'Civic Desk Operator',
    });
    setTitle('');
    setLocation('');
    setDescription('');
    setReporterName('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#030914]/80 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        className="relative z-10 w-full max-w-lg rounded-xl bg-[#0D1C31] border border-[#94C5E8]/20 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 hairline-b">
          <div>
            <h2 id="report-modal-title" className="text-[17px] font-semibold text-[#F0F6FC]">
              Submit Water Issue Report
            </h2>
            <p className="text-xs text-[#7B96B4] mt-0.5">
              Logged as an unverified claim until field-inspected · plotted on Network Map.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-[#94A9C3] hover:text-[#F0F6FC] hover:bg-[#162E4D]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">Ward</span>
              <select
                value={wardId}
                onChange={(e) => setWardId(e.target.value)}
                className="w-full h-10 rounded-lg bg-[#081526] border border-[#94C5E8]/18 px-3 text-sm text-[#F0F6FC] focus:border-[#22D3EE]"
              >
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ReportCategory)}
                className="w-full h-10 rounded-lg bg-[#081526] border border-[#94C5E8]/18 px-3 text-sm text-[#F0F6FC] focus:border-[#22D3EE]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">Severity</span>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as ReportSeverity)}
                className="w-full h-10 rounded-lg bg-[#081526] border border-[#94C5E8]/18 px-3 text-sm text-[#F0F6FC] focus:border-[#22D3EE]"
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">Reporter Name</span>
              <input
                type="text"
                maxLength={100}
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Optional"
                className="w-full h-10 rounded-lg bg-[#081526] border border-[#94C5E8]/18 px-3 text-sm text-[#F0F6FC] placeholder:text-[#4C637E] focus:border-[#22D3EE]"
              />
            </label>
          </div>

          <label className="block">
            <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">Issue Summary *</span>
            <input
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Feeder main leak near community park"
              className="w-full h-10 rounded-lg bg-[#081526] border border-[#94C5E8]/18 px-3 text-sm text-[#F0F6FC] placeholder:text-[#4C637E] focus:border-[#22D3EE]"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">Location Landmark *</span>
            <input
              type="text"
              required
              maxLength={200}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Cross Road 6, Sector B"
              className="w-full h-10 rounded-lg bg-[#081526] border border-[#94C5E8]/18 px-3 text-sm text-[#F0F6FC] placeholder:text-[#4C637E] focus:border-[#22D3EE]"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">Notes</span>
            <textarea
              rows={3}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe flow impact, duration, or visible damage..."
              className="w-full rounded-lg bg-[#081526] border border-[#94C5E8]/18 p-3 text-sm text-[#F0F6FC] placeholder:text-[#4C637E] focus:border-[#22D3EE] resize-none"
            />
          </label>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#C8D7E8] hover:text-[#F0F6FC] rounded-lg hover:bg-[#162E4D] transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-[#061224] bg-[#22D3EE] hover:bg-[#67E8F9] rounded-lg transition-colors whitespace-nowrap"
            >
              Submit Report
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Data Transparency & Methodology Modal                                      */
/* -------------------------------------------------------------------------- */

interface DataMethodologyModalProps {
  open: boolean;
  onClose: () => void;
  onResetDemoData: () => void;
}

export function DataMethodologyModal({
  open,
  onClose,
  onResetDemoData,
}: DataMethodologyModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmReset(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#030914]/80 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="methodology-modal-title"
        className="relative z-10 w-full max-w-2xl rounded-xl bg-[#0D1C31] border border-[#94C5E8]/20 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 hairline-b shrink-0">
          <div>
            <h2 id="methodology-modal-title" className="text-[17px] font-semibold text-[#F0F6FC]">
              Data Source &amp; Methodology
            </h2>
            <p className="text-xs text-[#7B96B4] mt-0.5">{DATASET_DISCLOSURE.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close methodology dialog"
            className="p-1.5 rounded-md text-[#94A9C3] hover:text-[#F0F6FC] hover:bg-[#162E4D]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-5 text-sm leading-relaxed text-[#C2D4E6]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-lg overflow-hidden bg-[#081526] border border-[#94C5E8]/14 h-32">
              <img
                src={ASSET_IMAGES.reservoirAerial}
                alt="Municipal reservoir aerial illustration"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="rounded-lg overflow-hidden bg-[#081526] border border-[#94C5E8]/14 h-32">
              <img
                src={ASSET_IMAGES.treatmentFacility}
                alt="Water treatment facility settling basins"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <p>
            All hydrological readings, ward polygons, pressure profiles, reservoir storage figures,
            water quality laboratory values, and incident tickets in{' '}
            <strong className="text-[#F0F6FC]">PAANIPULSE</strong> belong to a{' '}
            <strong className="text-[#67E8F9]">simulated civic reference dataset</strong> built for
            product evaluation and demonstration. No telemetry in this workspace represents live
            utility SCADA feeds or real municipal service advisories.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 hairline-t">
            <div className="pt-3">
              <h3 className="text-xs font-semibold text-[#F0F6FC] mb-1">
                Water Quality Compliance
              </h3>
              <p className="text-xs text-[#8FA8C4]">
                Threshold reference lines reflect Indian Standard BIS 10500 acceptable limits
                (pH 6.5–8.5, Turbidity ≤ 1.0 NTU, Free Chlorine ≥ 0.2 mg/L, TDS ≤ 500 ppm, Nitrate ≤ 45 mg/L).
              </p>
            </div>
            <div className="pt-3">
              <h3 className="text-xs font-semibold text-[#F0F6FC] mb-1">
                Forecast Scenario Engine
              </h3>
              <p className="text-xs text-[#8FA8C4]">
                Interactive projections recompute a monthly water-balance differential using
                seasonal monsoon inflow weights, evapotranspiration, growth elasticity, and NRW recovery inputs.
              </p>
            </div>
          </div>

          <div className="pt-4 hairline-t flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#F0F6FC]">Local Browser Workspace</div>
              <div className="text-xs text-[#7B96B4]">
                Reports, tank valve changes, and watched wards are persisted in localStorage only.
              </div>
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#C8D7E8] bg-[#11243E] hover:bg-[#193558] border border-[#94C5E8]/18 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo Data</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs text-[#94A9C3] hover:text-[#F0F6FC]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetDemoData();
                    onClose();
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg whitespace-nowrap"
                >
                  Confirm Reset
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Ward Inspector Slide-Over Drawer                                           */
/* -------------------------------------------------------------------------- */

interface WardInspectorDrawerProps {
  ward: Ward | null;
  wtp?: TreatmentPlant;
  reports: CitizenReport[];
  isWatched: boolean;
  onToggleWatch: (wardId: string) => void;
  onClose: () => void;
  onReportForWard: (wardId: string) => void;
  onOpenReportsPage: () => void;
}

export function WardInspectorDrawer({
  ward,
  wtp,
  reports,
  isWatched,
  onToggleWatch,
  onClose,
  onReportForWard,
  onOpenReportsPage,
}: WardInspectorDrawerProps) {
  useEffect(() => {
    if (!ward) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ward, onClose]);

  if (!ward) return null;

  const wardReports = reports.filter((r) => r.wardId === ward.id);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#030914]/65 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${ward.name} details`}
        className="relative z-10 w-full max-w-md h-full bg-[#0B192D] hairline-l shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-4 hairline-b flex items-start justify-between gap-4 shrink-0">
          <div>
            <div className="text-xs font-mono text-[#67E8F9]">
              {ward.code} · {ward.zone} Zone
            </div>
            <h2 className="text-xl font-semibold text-[#F0F6FC] mt-0.5">{ward.name}</h2>
            <div className="mt-1.5 flex items-center gap-3 text-xs text-[#8FA8C4]">
              <StatusIndicator status={ward.status} />
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {(ward.population / 1000).toFixed(1)}k residents
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onToggleWatch(ward.id)}
              aria-label={isWatched ? 'Remove ward from watchlist' : 'Add ward to watchlist'}
              className={`p-2 rounded-lg transition-colors ${
                isWatched
                  ? 'text-[#22D3EE] bg-[#143152]'
                  : 'text-[#94A9C3] hover:text-[#F0F6FC] hover:bg-[#132642]'
              }`}
            >
              {isWatched ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ward inspector"
              className="p-2 rounded-lg text-[#94A9C3] hover:text-[#F0F6FC] hover:bg-[#132642]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Core Metrics Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-3.5 rounded-lg bg-[#0F2138] border border-[#94C5E8]/12">
              <div className="flex items-center gap-1.5 text-xs text-[#7B96B4]">
                <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pressure</span>
              </div>
              <div className="mt-1.5 text-xl font-mono font-semibold tabular-nums text-[#F0F6FC]">
                {ward.pressureBar.toFixed(2)}{' '}
                <span className="text-xs font-normal text-[#7B96B4]">bar</span>
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0F2138] border border-[#94C5E8]/12">
              <div className="flex items-center gap-1.5 text-xs text-[#7B96B4]">
                <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Quality WQI</span>
              </div>
              <div className="mt-1.5 text-xl font-mono font-semibold tabular-nums text-[#F0F6FC]">
                {ward.wqi}{' '}
                <span className="text-xs font-normal text-[#7B96B4]">/ 100</span>
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0F2138] border border-[#94C5E8]/12">
              <div className="text-xs text-[#7B96B4]">NRW Leak Loss</div>
              <div className="mt-1.5 text-xl font-mono font-semibold tabular-nums text-[#F0F6FC]">
                {ward.leakLossPct.toFixed(1)}%
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0F2138] border border-[#94C5E8]/12">
              <div className="text-xs text-[#7B96B4]">Per-Capita Supply</div>
              <div className="mt-1.5 text-xl font-mono font-semibold tabular-nums text-[#F0F6FC]">
                {ward.lpcd}{' '}
                <span className="text-xs font-normal text-[#7B96B4]">LPCD</span>
              </div>
            </div>
          </div>

          {/* 24H Diurnal Demand vs Supply */}
          <div>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-xs font-semibold text-[#F0F6FC]">
                24-Hour Supply vs. Demand (MLD/h)
              </h3>
              <span className="text-[11px] text-[#7B96B4]">Simulated curve</span>
            </div>
            <div className="h-44 w-full bg-[#081526] border border-[#94C5E8]/12 rounded-lg p-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={ward.hourlyProfile}>
                  <defs>
                    <linearGradient id="wardSupGrad" x1="0" y1="0" x2="0" y2="1">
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
                    tick={{ fill: '#6B829E', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                    width={30}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A192D',
                      border: '1px solid rgba(34,211,238,0.35)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F0F6FC',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="supplyMld"
                    name="Supply"
                    stroke="#22D3EE"
                    fill="url(#wardSupGrad)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="demandMld"
                    name="Demand"
                    stroke="#FBBF24"
                    fill="transparent"
                    strokeWidth={1.6}
                    strokeDasharray="4 3"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Schedule & Source Details */}
          <div className="space-y-3 pt-1 hairline-t text-xs">
            <div className="flex items-start justify-between gap-4 pt-3">
              <span className="text-[#7B96B4] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                Supply Window
              </span>
              <span className="font-mono text-[#EBF3FA] text-right">{ward.supplyWindow}</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-[#7B96B4]">Assigned Treatment Plant</span>
              <span className="text-[#EBF3FA] text-right">{wtp?.name ?? 'Central Grid'}</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-[#7B96B4]">Households Connected</span>
              <span className="font-mono tabular-nums text-[#EBF3FA]">
                {ward.households.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-[#7B96B4]">Sample Reading</span>
              <span className="font-mono text-[#EBF3FA]">
                pH {ward.quality.ph} · {ward.quality.turbidity} NTU · {ward.quality.chlorine} mg/L Cl₂
              </span>
            </div>
          </div>

          {/* Linked Citizen Reports */}
          <div className="pt-3 hairline-t">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-[#F0F6FC]">
                Ward Reports ({wardReports.length})
              </h3>
              {wardReports.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenReportsPage();
                  }}
                  className="text-xs text-[#22D3EE] hover:underline"
                >
                  Open queue
                </button>
              )}
            </div>
            {wardReports.length === 0 ? (
              <p className="text-xs text-[#7B96B4]">No citizen reports recorded for this ward.</p>
            ) : (
              <div className="space-y-2.5">
                {wardReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-3 rounded-lg bg-[#0F2138] border border-[#94C5E8]/12"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-[#67E8F9]">{rep.ticketNumber}</span>
                      <div className="flex items-center gap-2">
                        <SeverityText severity={rep.severity} />
                        <span aria-hidden="true" className="text-[#4C637E]">·</span>
                        <ReportStatusText status={rep.status} />
                      </div>
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#EBF3FA]">{rep.title}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-6 py-4 hairline-t shrink-0 flex items-center gap-3">
          <button
            type="button"
            onClick={() => onReportForWard(ward.id)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#061224] bg-[#22D3EE] hover:bg-[#67E8F9] rounded-lg transition-colors whitespace-nowrap"
          >
            <MessageSquareWarning className="w-4 h-4" />
            <span>Report Issue in Ward</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-medium text-[#C8D7E8] hover:text-[#F0F6FC] bg-[#132642] hover:bg-[#1B355B] rounded-lg transition-colors whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </aside>
    </div>
  );
}
