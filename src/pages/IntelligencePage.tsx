import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type {
  ConfidenceTier,
  IntelligenceResult,
  ReliabilityBand,
  WardReliabilityScore,
} from '../types/water';

interface IntelligencePageProps {
  result: IntelligenceResult | null;
  loading: boolean;
  error: string | null;
  onRerunAnalysis: () => void;
  onToggleFieldVerified: (reportId: string, verified: boolean) => void;
  onSelectWard: (wardId: string) => void;
  onLocateWardOnMap: (wardId: string) => void;
}

function ConfidenceText({ tier, score }: { tier: ConfidenceTier; score: number }) {
  const color =
    tier === 'High'
      ? 'text-emerald-400'
      : tier === 'Moderate'
      ? 'text-amber-400'
      : 'text-rose-400';
  return (
    <span className={`font-mono text-xs tabular-nums ${color}`}>
      {score}% · {tier}
    </span>
  );
}

function BandText({ band }: { band: ReliabilityBand }) {
  const color =
    band === 'Reliable'
      ? 'text-emerald-400'
      : band === 'Watch'
      ? 'text-amber-400'
      : 'text-rose-400';
  return <span className={`text-xs font-medium whitespace-nowrap ${color}`}>{band}</span>;
}

export function IntelligencePage({
  result,
  loading,
  error,
  onRerunAnalysis,
  onToggleFieldVerified,
  onSelectWard,
  onLocateWardOnMap,
}: IntelligencePageProps) {
  const [selectedWardId, setSelectedWardId] = useState<string | null>(null);
  const [showPipelineSpecs, setShowPipelineSpecs] = useState(false);

  useEffect(() => {
    if (result && !selectedWardId && result.wardScores.length > 0) {
      setSelectedWardId(result.wardScores[0].wardId);
    }
  }, [result, selectedWardId]);

  const selectedScore: WardReliabilityScore | null = useMemo(() => {
    if (!result) return null;
    return (
      result.wardScores.find((w) => w.wardId === selectedWardId) ??
      result.wardScores[0] ??
      null
    );
  }, [result, selectedWardId]);

  const anomalyWards = useMemo(
    () => (result ? result.wardScores.filter((w) => w.isAnomaly) : []),
    [result]
  );

  const scatterData = useMemo(
    () =>
      result
        ? result.wardScores.map((w) => ({
            wardId: w.wardId,
            code: w.wardCode,
            name: w.wardName,
            reliability: w.reliabilityScore,
            anomaly: w.anomalyScore,
            confidence: w.evidenceConfidence,
            isAnomaly: w.isAnomaly,
          }))
        : [],
    [result]
  );

  if (loading && !result) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="surface-panel rounded-xl p-6 h-24 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-panel rounded-xl p-5 h-28 animate-pulse" />
          ))}
        </div>
        <div className="surface-panel rounded-xl p-6 h-72 animate-pulse" />
      </div>
    );
  }

  if (error && !result) {
    return (
      <div className="surface-panel rounded-xl p-8 text-center space-y-4">
        <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
        <div>
          <h2 className="text-base font-semibold text-[#F0F6FC]">
            Intelligence Engine Unavailable
          </h2>
          <p className="text-sm text-[#8FA8C4] mt-1 max-w-md mx-auto">{error}</p>
        </div>
        <button
          type="button"
          onClick={onRerunAnalysis}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#22D3EE] hover:bg-[#67E8F9] text-[#061224] text-xs font-semibold"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry Analysis</span>
        </button>
      </div>
    );
  }

  if (!result) return null;

  const isSklearn = result.engineMode === 'python-sklearn';

  return (
    <div className="space-y-6">
      {/* Runtime Engine & Safeguard Banner */}
      <section className="surface-panel rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#67E8F9]">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Unverified Report Safeguard Active</span>
            </span>
            <span className="text-[#4C637E]" aria-hidden="true">·</span>
            <span className="font-mono text-[#94A9C3]">
              Python {result.pythonVersion}
              {isSklearn
                ? ` · Scikit-learn ${result.sklearnVersion}`
                : ' · stdlib mirror (Scikit-learn ready)'}
            </span>
          </div>
          <h2 className="text-lg font-semibold text-[#F0F6FC]">
            Explainable water intelligence &amp; evidence verification
          </h2>
          <p className="text-xs sm:text-[13px] text-[#9EB4CC] leading-relaxed">
            {result.safetyInvariant.label} Reports mentioning leaks remain classified as{' '}
            <span className="text-[#F0F6FC] font-medium">Unverified Leak Claim</span> or{' '}
            <span className="text-[#F0F6FC] font-medium">Corroborated Signal</span> until an
            explicit field inspection is logged.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowPipelineSpecs((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1B30] hover:bg-[#132B4A] border border-[#94C5E8]/18 text-xs font-medium text-[#C8D7E8] whitespace-nowrap"
          >
            <Code2 className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span>{showPipelineSpecs ? 'Hide Pipeline Specs' : 'Python Specs'}</span>
          </button>
          <button
            type="button"
            onClick={onRerunAnalysis}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#22D3EE] hover:bg-[#67E8F9] disabled:opacity-60 text-[#061224] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Analyzing...' : 'Re-run Analysis'}</span>
          </button>
        </div>
      </section>

      {/* Optional Expandable Python / Scikit-learn Specs */}
      {showPipelineSpecs && (
        <section className="surface-panel rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-[#F0F6FC] flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
                <span>Python &amp; Scikit-learn Engine Architecture</span>
              </h3>
              <p className="text-xs text-[#7B96B4] mt-1">
                Executed via <span className="font-mono text-[#A5F3FC]">POST /api/intelligence/analyze</span> invoking{' '}
                <span className="font-mono text-[#A5F3FC]">ml/water_intelligence_engine.py</span>.
              </p>
            </div>
            <span className="text-[11px] font-mono text-[#7B96B4]">
              Mode: {result.engineMode}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-lg bg-[#081526] border border-[#94C5E8]/12 p-3.5">
              <div className="font-medium text-[#F0F6FC]">Recurring Shortages</div>
              <div className="font-mono text-[#67E8F9] mt-1">
                {result.methods.shortageClustering}
              </div>
              <p className="text-[#7B96B4] mt-1.5 leading-relaxed">
                Uses Scikit-learn <span className="font-mono">DBSCAN(eps=1.65, min_samples=2)</span> over normalized spatial coordinates and rolling day windows (pure-Python equivalent when sklearn is absent).
              </p>
            </div>
            <div className="rounded-lg bg-[#081526] border border-[#94C5E8]/12 p-3.5">
              <div className="font-medium text-[#F0F6FC]">Unusual Patterns</div>
              <div className="font-mono text-[#67E8F9] mt-1">
                {result.methods.anomalyDetection}
              </div>
              <p className="text-[#7B96B4] mt-1.5 leading-relaxed">
                Uses <span className="font-mono">StandardScaler + IsolationForest(contamination=0.22)</span> across 6 hydraulic &amp; quality signals, paired with MAD z-score driver explanations.
              </p>
            </div>
            <div className="rounded-lg bg-[#081526] border border-[#94C5E8]/12 p-3.5">
              <div className="font-medium text-[#F0F6FC]">Deploy Full Scikit-learn</div>
              <div className="font-mono text-[#67E8F9] mt-1">
                pip install -r ml/requirements.txt
              </div>
              <p className="text-[#7B96B4] mt-1.5 leading-relaxed">
                Once <span className="font-mono">numpy</span> and <span className="font-mono">scikit-learn</span> are installed in the Python environment, the script automatically upgrades to full Scikit-learn inference with zero API changes.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 4-Column Hairline KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-[#94C5E8]/12 rounded-xl overflow-hidden border border-[#94C5E8]/12">
        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Recurring Shortage Clusters</div>
          <div className="mt-2.5 text-[28px] font-mono font-semibold tabular-nums text-amber-400 leading-none">
            {result.summary.recurringClusterCount}
          </div>
          <div className="mt-2 text-xs text-[#7B96B4]">
            Spatio-temporal complaint groups detected
          </div>
        </div>

        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Unusual Pattern Wards</div>
          <div className="mt-2.5 text-[28px] font-mono font-semibold tabular-nums text-rose-400 leading-none">
            {result.summary.anomalyWardCount}
          </div>
          <div className="mt-2 text-xs text-[#7B96B4]">
            Multivariate outliers vs. basin median
          </div>
        </div>

        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Mean Area Reliability</div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-[28px] font-mono font-semibold tabular-nums text-[#F0F6FC] leading-none">
              {result.summary.meanReliabilityScore.toFixed(1)}
            </span>
            <span className="text-xs font-mono text-[#67E8F9]">/ 100</span>
          </div>
          <div className="mt-2 text-xs text-[#7B96B4]">
            Avg evidence confidence {result.summary.meanEvidenceConfidence.toFixed(0)}%
          </div>
        </div>

        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Leak Claims Held at Gate</div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-[28px] font-mono font-semibold tabular-nums text-[#67E8F9] leading-none">
              {result.summary.heldUnverifiedLeakClaims}
            </span>
            <span className="text-xs font-mono text-[#8FA8C4]">
              / {result.summary.totalLeakClaims} claims
            </span>
          </div>
          <div className="mt-2 text-xs text-[#7B96B4]">
            {result.summary.confirmedLeakCount} field-verified leakage(s)
          </div>
        </div>
      </section>

      {/* Recurring Shortage Clusters + Anomaly Scatter Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Recurring Shortage Clusters */}
        <div className="xl:col-span-6 surface-panel rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-[#F0F6FC]">
              Recurring Shortage Report Clusters
            </h3>
            <p className="text-xs text-[#7B96B4] mt-0.5">
              Grouped low-pressure and dry-tap complaints occurring near each other within days
            </p>
          </div>

          {result.recurringClusters.length === 0 ? (
            <div className="flex-1 flex items-center justify-center rounded-lg bg-[#081526] border border-[#94C5E8]/10 p-8 text-center text-xs text-[#8FA8C4]">
              No recurring shortage clusters detected in the current report set.
            </div>
          ) : (
            <div className="space-y-3.5 flex-1">
              {result.recurringClusters.map((cl) => (
                <article
                  key={cl.id}
                  className="rounded-lg bg-[#081526] border border-[#94C5E8]/14 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-[#F0F6FC] text-[13.5px]">
                        {cl.wardName}
                      </span>
                      <span className="font-mono text-[#67E8F9]">{cl.wardCode}</span>
                      <span className="text-[#4C637E]" aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${
                          cl.severity === 'High' ? 'text-rose-400' : 'text-amber-400'
                        }`}
                      >
                        {cl.severity} Recurrence
                      </span>
                    </div>
                    <ConfidenceText tier={cl.confidenceTier} score={cl.evidenceConfidence} />
                  </div>

                  <p className="text-xs text-[#B4C8DE] leading-relaxed">{cl.explanation}</p>

                  <div className="h-1.5 w-full rounded-full bg-[#132642] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${cl.evidenceConfidence}%`,
                        backgroundColor:
                          cl.confidenceTier === 'High'
                            ? '#34D399'
                            : cl.confidenceTier === 'Moderate'
                            ? '#FBBF24'
                            : '#F87171',
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11.5px] text-[#7B96B4]">
                    <span className="font-mono">
                      Tickets: {cl.ticketNumbers.join(', ')}
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectWard(cl.wardId)}
                        className="text-[#22D3EE] hover:text-[#67E8F9] font-medium whitespace-nowrap"
                      >
                        Inspect ward
                      </button>
                      <button
                        type="button"
                        onClick={() => onLocateWardOnMap(cl.wardId)}
                        className="inline-flex items-center gap-1 text-[#C8D7E8] hover:text-[#F0F6FC] whitespace-nowrap"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Map</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Unusual Pattern / Anomaly Detection Scatter */}
        <div className="xl:col-span-6 surface-panel rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-semibold text-[#F0F6FC]">
                Unusual Pattern Detection
              </h3>
              <p className="text-xs text-[#7B96B4] mt-0.5">
                Anomaly score vs. reliability score — click any ward point to explain
              </p>
            </div>
            <span className="text-[11px] font-mono text-[#7B96B4]">
              {anomalyWards.length} flagged
            </span>
          </div>

          <div className="h-[236px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                <CartesianGrid stroke="rgba(148,197,232,0.08)" />
                <XAxis
                  type="number"
                  dataKey="reliability"
                  name="Reliability"
                  domain={[0, 100]}
                  tick={{ fill: '#7B96B4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="anomaly"
                  name="Anomaly Score"
                  domain={[0, 100]}
                  tick={{ fill: '#7B96B4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <ZAxis type="number" dataKey="confidence" range={[70, 260]} name="Confidence" unit="%" />
                <ReferenceLine
                  y={64}
                  stroke="#F87171"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Anomaly Threshold',
                    fill: '#F87171',
                    fontSize: 10,
                    position: 'insideTopRight',
                  }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: 'rgba(103,232,249,0.35)' }}
                  contentStyle={{
                    backgroundColor: '#071426',
                    border: '1px solid rgba(34,211,238,0.35)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F0F6FC',
                  }}
                  formatter={(value, name) => [`${value}`, name]}
                />
                <Scatter
                  name="Wards"
                  data={scatterData}
                  onClick={(entry) => {
                    const p = (entry as { wardId?: string; payload?: { wardId?: string } }) ?? {};
                    const id = p.wardId ?? p.payload?.wardId;
                    if (id) setSelectedWardId(id);
                  }}
                  className="cursor-pointer"
                >
                  {scatterData.map((pt) => (
                    <Cell
                      key={pt.wardId}
                      fill={pt.isAnomaly ? '#F87171' : '#22D3EE'}
                      fillOpacity={selectedWardId === pt.wardId ? 1 : 0.78}
                      stroke={selectedWardId === pt.wardId ? '#F0F6FC' : 'none'}
                      strokeWidth={1.5}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          {/* Flagged Anomaly Drivers Summary */}
          <div className="mt-4 pt-3 hairline-t space-y-2.5 flex-1">
            {anomalyWards.slice(0, 3).map((aw) => (
              <button
                key={aw.wardId}
                type="button"
                onClick={() => setSelectedWardId(aw.wardId)}
                className="w-full text-left rounded-lg px-3 py-2.5 bg-[#081526] hover:bg-[#112640] border border-[#94C5E8]/10 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#F0F6FC]">
                    {aw.wardCode} · {aw.wardName}
                  </span>
                  <span className="font-mono text-rose-400 tabular-nums">
                    Anomaly {aw.anomalyScore.toFixed(0)}/100
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-[#8FA8C4]">
                  {aw.anomalyDrivers.length > 0
                    ? aw.anomalyDrivers.map((d) => d.summary).join(' · ')
                    : 'Combined multi-signal deviation from basin median.'}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Explainable Area Reliability Score Breakdown */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7 surface-panel rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 hairline-b">
            <h3 className="text-base font-semibold text-[#F0F6FC]">
              Area Reliability Scores &amp; Evidence Confidence
            </h3>
            <p className="text-xs text-[#7B96B4] mt-0.5">
              Select any ward to inspect the weighted factor math behind its score
            </p>
          </div>

          <div className="overflow-x-auto flex-1 max-h-[420px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#0A1729] hairline-b">
                <tr className="text-[11.5px] font-medium text-[#7B96B4]">
                  <th className="py-2.5 pl-6 pr-3">Ward</th>
                  <th className="py-2.5 px-3">Band</th>
                  <th className="py-2.5 px-3 text-right">Reliability</th>
                  <th className="py-2.5 px-3 text-right">Anomaly</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#94C5E8]/8 text-[13px]">
                {result.wardScores.map((w) => {
                  const isSel = selectedScore?.wardId === w.wardId;
                  return (
                    <tr
                      key={w.wardId}
                      onClick={() => setSelectedWardId(w.wardId)}
                      className={`cursor-pointer transition-colors ${
                        isSel ? 'bg-[#122B48]' : 'hover:bg-[#11243E]/70'
                      }`}
                    >
                      <td className="py-2.5 pl-6 pr-3">
                        <div className="font-medium text-[#F0F6FC] whitespace-nowrap">
                          {w.wardName}
                        </div>
                        <div className="text-[11px] font-mono text-[#6B829E]">
                          {w.wardCode} · {w.zone}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <BandText band={w.reliabilityBand} />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-[#F0F6FC]">
                        {w.reliabilityScore.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        <span className={w.isAnomaly ? 'text-rose-400' : 'text-[#8FA8C4]'}>
                          {w.anomalyScore.toFixed(0)}
                          {w.isAnomaly ? ' !' : ''}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 pr-6 text-right">
                        <ConfidenceText
                          tier={w.confidenceTier}
                          score={w.evidenceConfidence}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Selected Ward Explainability Panel */}
        <aside className="xl:col-span-5 surface-panel rounded-xl p-5 sm:p-6 flex flex-col">
          {selectedScore && (
            <>
              <div className="flex items-start justify-between gap-3 hairline-b pb-4">
                <div>
                  <div className="text-xs font-mono text-[#67E8F9]">
                    {selectedScore.wardCode} · {selectedScore.zone} Zone
                  </div>
                  <h3 className="text-lg font-semibold text-[#F0F6FC] mt-0.5">
                    {selectedScore.wardName}
                  </h3>
                  <div className="mt-1 flex items-center gap-2 text-xs text-[#8FA8C4]">
                    <BandText band={selectedScore.reliabilityBand} />
                    <span aria-hidden="true">·</span>
                    <ConfidenceText
                      tier={selectedScore.confidenceTier}
                      score={selectedScore.evidenceConfidence}
                    />
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-3xl font-mono font-semibold tabular-nums text-[#F0F6FC] leading-none">
                    {selectedScore.reliabilityScore.toFixed(1)}
                  </div>
                  <div className="text-[11px] font-mono text-[#6B829E] mt-1">
                    / 100 score
                  </div>
                </div>
              </div>

              {/* Factor Weight Horizontal Chart */}
              <div className="mt-4 h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={selectedScore.factors}
                    layout="vertical"
                    margin={{ top: 0, right: 18, left: 6, bottom: 0 }}
                  >
                    <CartesianGrid stroke="rgba(148,197,232,0.08)" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      tick={{ fill: '#6B829E', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={120}
                      tick={{ fill: '#C8D7E8', fontSize: 11, fontFamily: 'DM Sans' }}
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
                      formatter={(val) => [`${val} / 100`, 'Sub-score']}
                    />
                    <Bar dataKey="rawScore" radius={[0, 4, 4, 0]} maxBarSize={18}>
                      {selectedScore.factors.map((f) => (
                        <Cell
                          key={f.key}
                          fill={
                            f.rawScore < 45
                              ? '#F87171'
                              : f.rawScore < 70
                              ? '#FBBF24'
                              : '#22D3EE'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Exact Additive Factor Table */}
              <div className="mt-3 divide-y divide-[#94C5E8]/8 text-xs">
                {selectedScore.factors.map((f) => (
                  <div key={f.key} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[#EBF3FA] font-medium">{f.label}</span>
                      <span className="text-[#6B829E] ml-1.5 font-mono">({f.weightPct}%)</span>
                      <div className="text-[11px] text-[#7B96B4] truncate">{f.detail}</div>
                    </div>
                    <span className="font-mono tabular-nums text-[#67E8F9] shrink-0">
                      +{f.contribution.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Evidence Basis */}
              <div className="mt-3 pt-3 hairline-t text-[11.5px] text-[#8FA8C4]">
                <div className="font-medium text-[#C8D7E8] mb-1">Evidence Confidence Basis</div>
                <p className="leading-relaxed">{selectedScore.evidenceNotes.join(' · ')}</p>
              </div>
            </>
          )}
        </aside>
      </section>

      {/* Strict Leak Verification Gate Table */}
      <section className="surface-panel rounded-xl overflow-hidden">
        <div className="px-6 py-4 hairline-b flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-[#F0F6FC] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
              <span>Leak Classification Verification Gate</span>
            </h3>
            <p className="text-xs text-[#7B96B4] mt-0.5">
              Unverified resident reports are strictly held as claims and never promoted to confirmed leakage.
            </p>
          </div>
          <span className="text-xs font-mono text-[#94A9C3]">
            {result.summary.heldUnverifiedLeakClaims} held · {result.summary.confirmedLeakCount} confirmed
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-[#7B96B4] bg-[#0A1729] hairline-b">
                <th className="py-2.5 pl-6 pr-3">Ticket / Report</th>
                <th className="py-2.5 px-3">Classification</th>
                <th className="py-2.5 px-3">Evidence Sources</th>
                <th className="py-2.5 px-3 text-right">Confidence</th>
                <th className="py-2.5 pl-3 pr-6 text-right">Field Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#94C5E8]/8 text-[13px]">
              {result.leakVerificationGate.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-[#7B96B4]">
                    No leak-related reports currently in the queue.
                  </td>
                </tr>
              ) : (
                result.leakVerificationGate.map((item) => (
                  <tr key={item.reportId} className="hover:bg-[#11243E]/70 transition-colors">
                    <td className="py-3.5 pl-6 pr-3 min-w-[230px]">
                      <div className="flex items-center gap-2 text-[11px] font-mono">
                        <span className="text-[#67E8F9]">{item.ticketNumber}</span>
                        <span className="text-[#4C637E]" aria-hidden="true">·</span>
                        <span className="text-[#8FA8C4]">{item.wardName}</span>
                      </div>
                      <div className="font-medium text-[#F0F6FC] mt-0.5">{item.title}</div>
                      <div className="text-[11.5px] text-[#7B96B4] mt-0.5 max-w-md">
                        {item.rationale}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {item.isConfirmedLeak ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{item.classification}</span>
                        </span>
                      ) : item.evidenceConfidence >= 50 ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Corroborated · Pending Field Check</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A9C3]">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span>Unverified Leak Claim</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#B4C8DE] max-w-[220px]">
                      {item.evidenceSources.join(' · ')}
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <ConfidenceText
                        tier={item.confidenceTier}
                        score={item.evidenceConfidence}
                      />
                    </td>
                    <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                      {item.fieldVerified ? (
                        <button
                          type="button"
                          onClick={() => onToggleFieldVerified(item.reportId, false)}
                          className="px-3 py-1.5 rounded-md bg-[#0B1B30] hover:bg-[#193558] border border-[#94C5E8]/18 text-xs font-medium text-[#C8D7E8] transition-colors whitespace-nowrap"
                        >
                          Revert to Unverified
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleFieldVerified(item.reportId, true)}
                          className="px-3 py-1.5 rounded-md bg-[#11314F] hover:bg-[#1A466F] border border-[#22D3EE]/35 text-xs font-medium text-[#67E8F9] transition-colors whitespace-nowrap"
                        >
                          Mark Field Verified
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
