import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusIndicator, ValveModeText } from '../components/StatusText';
import { ASSET_IMAGES, NRW_ZONE_BREAKDOWN } from '../data/municipalData';
import type { OverheadTank, Reservoir, TreatmentPlant, ValveMode } from '../types/water';

interface DistributionPageProps {
  reservoirs: Reservoir[];
  tanks: OverheadTank[];
  wtps: TreatmentPlant[];
  onUpdateTank: (tankId: string, patch: Partial<OverheadTank>) => void;
}

const VALVE_MODES: ValveMode[] = ['Auto Schedule', 'Open', 'Throttled', 'Maintenance'];

export function DistributionPage({
  reservoirs,
  tanks,
  wtps,
  onUpdateTank,
}: DistributionPageProps) {
  const [zoneFilter, setZoneFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [editingTank, setEditingTank] = useState<OverheadTank | null>(null);
  const [editLevel, setEditLevel] = useState(50);
  const [editMode, setEditMode] = useState<ValveMode>('Auto Schedule');
  const [editNotes, setEditNotes] = useState('');
  const [facilityImgFailed, setFacilityImgFailed] = useState(false);

  useEffect(() => {
    if (!editingTank) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingTank(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingTank]);

  const openTankEditor = (tank: OverheadTank) => {
    setEditingTank(tank);
    setEditLevel(tank.levelPct);
    setEditMode(tank.valveMode);
    setEditNotes(tank.notes);
  };

  const handleSaveTank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTank) return;
    onUpdateTank(editingTank.id, {
      levelPct: editLevel,
      valveMode: editMode,
      notes: editNotes.trim() || editingTank.notes,
      lastInspection: new Date().toISOString().slice(0, 10),
    });
    setEditingTank(null);
  };

  const filteredTanks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tanks.filter((t) => {
      if (zoneFilter !== 'All' && t.zone !== zoneFilter) return false;
      if (
        q &&
        !t.name.toLowerCase().includes(q) &&
        !t.wardName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [tanks, zoneFilter, search]);

  return (
    <div className="space-y-6">
      {/* Reservoirs 3-column grid */}
      <section aria-label="Primary reservoirs">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-3">
          <h2 className="text-base font-semibold text-[#F0F6FC]">Primary Source Reservoirs</h2>
          <span className="text-xs text-[#7B96B4]">Illustrative basin storage snapshot</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {reservoirs.map((res) => {
            const pct = Math.round((res.currentMcm / res.capacityMcm) * 100);
            const barColor =
              res.status === 'critical'
                ? '#F87171'
                : res.status === 'advisory'
                ? '#FBBF24'
                : '#22D3EE';
            return (
              <div key={res.id} className="surface-panel rounded-xl p-5 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#F0F6FC]">{res.name}</h3>
                    <div className="text-xs text-[#7B96B4] mt-0.5 font-mono">
                      Elev. {res.elevationM} m · Dead {res.deadStorageMcm} MCM
                    </div>
                  </div>
                  <StatusIndicator status={res.status} />
                </div>

                <div className="mt-5 flex items-baseline justify-between">
                  <span className="text-3xl font-mono font-semibold tabular-nums text-[#F0F6FC]">
                    {pct}%
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#94A9C3]">
                    {res.currentMcm.toFixed(1)} / {res.capacityMcm} MCM
                  </span>
                </div>

                <div className="mt-2.5 h-2 rounded-full bg-[#081526] overflow-hidden border border-[#94C5E8]/10">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: barColor }}
                  />
                </div>

                <div className="mt-4 pt-3 hairline-t grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-[#6B829E]">Inflow</div>
                    <div className="font-mono tabular-nums text-[#EBF3FA] mt-0.5">
                      {res.inflowCumecs} m³/s
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6B829E]">Outflow</div>
                    <div className="font-mono tabular-nums text-[#EBF3FA] mt-0.5">
                      {res.outflowCumecs} m³/s
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6B829E]">Rain Δ</div>
                    <div className="font-mono tabular-nums text-amber-400 mt-0.5">
                      {res.rainfallDeltaPct}%
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* NRW Loss Decomposition + WTP Facility Card */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7 surface-panel rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#F0F6FC]">
                Non-Revenue Water (NRW) Breakdown by Zone
              </h2>
              <p className="text-xs text-[#7B96B4] mt-0.5">
                Estimated percentage share of supplied water lost before billed delivery
              </p>
            </div>
            <span className="text-xs font-mono text-[#7B96B4]">% of zone input</span>
          </div>

          <div className="h-[260px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={NRW_ZONE_BREAKDOWN}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(148,197,232,0.08)" vertical={false} />
                <XAxis
                  dataKey="zone"
                  tick={{ fill: '#94A9C3', fontSize: 12, fontFamily: 'DM Sans' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#7B96B4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  unit="%"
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
                <Legend wrapperStyle={{ fontSize: '12px', color: '#94A9C3' }} />
                <Bar dataKey="pipeLeaks" name="Physical Leaks" stackId="a" fill="#22D3EE" />
                <Bar dataKey="meteringDrift" name="Metering Drift" stackId="a" fill="#38BDF8" />
                <Bar dataKey="unmeteredTaps" name="Unmetered Taps" stackId="a" fill="#FBBF24" />
                <Bar
                  dataKey="overflow"
                  name="Tank Overflow"
                  stackId="a"
                  fill="#F87171"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Treatment Plant Capacity & Visual */}
        <div className="xl:col-span-5 surface-panel rounded-xl overflow-hidden flex flex-col">
          <div className="relative h-36 bg-[#081526] shrink-0">
            {!facilityImgFailed && (
              <img
                src={ASSET_IMAGES.treatmentFacility}
                alt="Circular water clarification tanks at twilight"
                referrerPolicy="no-referrer"
                onError={() => setFacilityImgFailed(true)}
                className="w-full h-full object-cover opacity-75"
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background: 'linear-gradient(180deg, rgba(6,14,26,0.18) 0%, rgba(13,28,49,1) 100%)',
              }}
            />
            <div className="absolute bottom-3 left-5">
              <h2 className="text-base font-semibold text-[#F0F6FC]">
                Treatment Plant Throughput
              </h2>
              <p className="text-xs text-[#94A9C3]">4 active municipal works (modeled)</p>
            </div>
          </div>

          <div className="p-5 divide-y divide-[#94C5E8]/8 flex-1">
            {wtps.map((wtp) => {
              const utilPct = Math.round((wtp.outputMld / wtp.capacityMld) * 100);
              return (
                <div key={wtp.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <div>
                      <div className="text-[13px] font-medium text-[#F0F6FC]">{wtp.name}</div>
                      <div className="text-[11px] text-[#7B96B4]">
                        {wtp.zone} Zone · {wtp.energyIntensity} kWh/MLD
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums text-xs">
                      <span className="text-[#67E8F9] font-semibold">{wtp.outputMld}</span>
                      <span className="text-[#6B829E]"> / {wtp.capacityMld} MLD</span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-[#081526] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${utilPct}%`,
                        backgroundColor: wtp.status === 'advisory' ? '#FBBF24' : '#22D3EE',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Overhead Tanks & Valve Schedule Table */}
      <section className="surface-panel rounded-xl overflow-hidden">
        <div className="px-6 py-4 hairline-b flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#F0F6FC]">
              Overhead Tanks &amp; Valve Control Log
            </h2>
            <p className="text-xs text-[#7B96B4] mt-0.5">
              Adjust simulated valve modes or record manual inspection readings (local preview or synced when signed in).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#081526] border border-[#94C5E8]/12 max-w-full overflow-x-auto">
              {['All', 'North', 'Central', 'East', 'South', 'West'].map((zone) => (
                <button
                  key={zone}
                  type="button"
                  onClick={() => setZoneFilter(zone)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    zoneFilter === zone
                      ? 'bg-[#133252] text-[#67E8F9]'
                      : 'text-[#8FA8C4] hover:text-[#F0F6FC]'
                  }`}
                >
                  {zone}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-52">
              <Search
                className="w-4 h-4 text-[#6B829E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tank or ward..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#081526] border border-[#94C5E8]/16 text-xs text-[#F0F6FC] placeholder:text-[#5C7694] focus:border-[#22D3EE]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11.5px] font-medium text-[#7B96B4] bg-[#0A1729] hairline-b">
                <th className="py-2.5 pl-6 pr-3">Tank</th>
                <th className="py-2.5 px-3">Zone / Ward</th>
                <th className="py-2.5 px-3">Fill Level</th>
                <th className="py-2.5 px-3 text-right">In / Out (LPS)</th>
                <th className="py-2.5 px-3">Valve Mode</th>
                <th className="py-2.5 px-3">Inspected</th>
                <th className="py-2.5 pl-3 pr-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#94C5E8]/8 text-[13px]">
              {filteredTanks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#7B96B4]">
                    No overhead tanks match your filter.
                  </td>
                </tr>
              ) : (
                filteredTanks.map((tank) => {
                  const barColor =
                    tank.levelPct < 40
                      ? '#F87171'
                      : tank.levelPct < 60
                      ? '#FBBF24'
                      : '#22D3EE';
                  return (
                    <tr key={tank.id} className="hover:bg-[#11243E]/70 transition-colors">
                      <td className="py-3 pl-6 pr-3">
                        <div className="font-medium text-[#F0F6FC] whitespace-nowrap">
                          {tank.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#6B829E]">
                          {tank.capacityMl.toFixed(1)} ML cap.
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#C8D7E8] whitespace-nowrap">
                        {tank.wardName}
                        <span className="text-[#6B829E] ml-1.5 text-xs">({tank.zone})</span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-20 h-1.5 rounded-full bg-[#081526] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${tank.levelPct}%`, backgroundColor: barColor }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-xs text-[#F0F6FC]">
                            {tank.levelPct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#C8D7E8]">
                        {tank.inflowLps} / {tank.outflowLps}
                      </td>
                      <td className="py-3 px-3">
                        <ValveModeText mode={tank.valveMode} />
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[#7B96B4] whitespace-nowrap">
                        {tank.lastInspection}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right">
                        <button
                          type="button"
                          onClick={() => openTankEditor(tank)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#11243E] hover:bg-[#193558] border border-[#94C5E8]/16 text-xs font-medium text-[#67E8F9] transition-colors whitespace-nowrap"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          <span>Adjust</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Adjust Tank Modal */}
      {editingTank && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#030914]/80 backdrop-blur-xs"
            onClick={() => setEditingTank(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tank-modal-title"
            className="relative z-10 w-full max-w-md rounded-xl bg-[#0D1C31] border border-[#94C5E8]/20 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 hairline-b flex items-center justify-between">
              <div>
                <h3 id="tank-modal-title" className="text-base font-semibold text-[#F0F6FC]">
                  {editingTank.name}
                </h3>
                <p className="text-xs text-[#7B96B4]">
                  {editingTank.wardName} · Simulated Valve Control
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTank(null)}
                aria-label="Close tank dialog"
                className="p-1.5 rounded-md text-[#94A9C3] hover:text-[#F0F6FC] hover:bg-[#162E4D]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveTank} className="p-6 space-y-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="tank-level" className="text-xs font-medium text-[#A8BED6]">
                    Simulated Fill Reading
                  </label>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#67E8F9]">
                    {editLevel}%
                  </span>
                </div>
                <input
                  id="tank-level"
                  type="range"
                  min={5}
                  max={100}
                  value={editLevel}
                  onChange={(e) => setEditLevel(Number(e.target.value))}
                  className="w-full aqua-slider"
                />
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">Valve Mode</span>
                <select
                  value={editMode}
                  onChange={(e) => setEditMode(e.target.value as ValveMode)}
                  className="w-full h-10 rounded-lg bg-[#081526] border border-[#94C5E8]/18 px-3 text-sm text-[#F0F6FC] focus:border-[#22D3EE]"
                >
                  {VALVE_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">
                  Inspection Notes
                </span>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-lg bg-[#081526] border border-[#94C5E8]/18 p-3 text-sm text-[#F0F6FC] focus:border-[#22D3EE] resize-none"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingTank(null)}
                  className="px-4 py-2 text-xs font-medium text-[#C8D7E8] hover:text-[#F0F6FC] rounded-lg hover:bg-[#162E4D]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-[#061224] bg-[#22D3EE] hover:bg-[#67E8F9] rounded-lg whitespace-nowrap"
                >
                  Save Tank Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
