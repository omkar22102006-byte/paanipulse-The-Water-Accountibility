import { RotateCcw } from 'lucide-react';
import { useMemo } from 'react';
import {
  Area,
  AreaChart,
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
import {
  MONTHLY_DEMAND_INDEX,
  MONTHLY_FORECAST_MONTHS,
  MONTHLY_INFLOW_INDEX,
} from '../data/municipalData';
import type { ForecastScenario, Reservoir, Ward } from '../types/water';

interface ForecastPageProps {
  wards: Ward[];
  reservoirs: Reservoir[];
  scenario: ForecastScenario;
  onChangeScenario: (next: ForecastScenario) => void;
  onSelectWard: (wardId: string) => void;
}

const PRESETS: { label: string; values: ForecastScenario }[] = [
  { label: 'Baseline', values: { populationGrowthPct: 2.5, rainfallAnomalyPct: 0, leakRecoveryPct: 0 } },
  { label: 'Dry Summer', values: { populationGrowthPct: 3.5, rainfallAnomalyPct: -22, leakRecoveryPct: 5 } },
  { label: 'Leak Drive', values: { populationGrowthPct: 2.5, rainfallAnomalyPct: 0, leakRecoveryPct: 35 } },
  { label: 'High Growth', values: { populationGrowthPct: 6.5, rainfallAnomalyPct: -8, leakRecoveryPct: 10 } },
];

export function ForecastPage({
  wards,
  reservoirs,
  scenario,
  onChangeScenario,
  onSelectWard,
}: ForecastPageProps) {
  const basinCap = useMemo(
    () => reservoirs.reduce((s, r) => s + r.capacityMcm, 0),
    [reservoirs]
  );
  const startStorage = useMemo(
    () => reservoirs.reduce((s, r) => s + r.currentMcm, 0),
    [reservoirs]
  );
  const baseDailyDemandMld = useMemo(
    () => wards.reduce((s, w) => s + w.dailyDemandMld, 0),
    [wards]
  );
  const baseDeadStorage = useMemo(
    () => reservoirs.reduce((s, r) => s + r.deadStorageMcm, 0),
    [reservoirs]
  );

  // Dynamic 12-month water-balance simulation
  const { monthlyData, minStorage, yearEndStorage, savedMcm, daysBuffer, rationingTier } =
    useMemo(() => {
      let baseLevel = startStorage;
      let scenLevel = startStorage;
      let minVal = scenLevel;

      const avgAnnualInflowPerMonth = 32; // MCM/mo illustrative baseline
      const leakSavingsFraction = (scenario.leakRecoveryPct / 100) * 0.14;
      let cumulativeSaved = 0;

      const rows = MONTHLY_FORECAST_MONTHS.map((month, i) => {
        const inflowBase = avgAnnualInflowPerMonth * MONTHLY_INFLOW_INDEX[i];
        const inflowScen = inflowBase * (1 + scenario.rainfallAnomalyPct / 100);

        const baseDemandMcm = ((baseDailyDemandMld * 30.4) / 1000) * MONTHLY_DEMAND_INDEX[i];
        const growthFactor = 1 + (scenario.populationGrowthPct / 100) * ((i + 1) / 12);
        const scenDemandMcm = baseDemandMcm * growthFactor * (1 - leakSavingsFraction);

        cumulativeSaved += Math.max(0, baseDemandMcm * growthFactor - scenDemandMcm);

        baseLevel = Math.max(baseDeadStorage * 0.7, Math.min(basinCap, baseLevel + inflowBase - baseDemandMcm));
        scenLevel = Math.max(baseDeadStorage * 0.5, Math.min(basinCap, scenLevel + inflowScen - scenDemandMcm));

        if (scenLevel < minVal) minVal = scenLevel;

        return {
          month,
          baselineMcm: Number(baseLevel.toFixed(1)),
          scenarioMcm: Number(scenLevel.toFixed(1)),
          reserveFloor: baseDeadStorage,
          baselinePct: Math.round((baseLevel / basinCap) * 100),
          scenarioPct: Math.round((scenLevel / basinCap) * 100),
        };
      });

      const usableAtMin = Math.max(0, minVal - baseDeadStorage);
      const dailyMcm = baseDailyDemandMld / 1000;
      const buffer = Math.round(usableAtMin / dailyMcm);

      let tier = 'Standard Supply';
      if (minVal < baseDeadStorage + 25) tier = 'Emergency Rationing';
      else if (minVal < baseDeadStorage + 95) tier = 'Scheduled Zoning';
      else if (minVal < baseDeadStorage + 165) tier = 'Advisory Conservation';

      return {
        monthlyData: rows,
        minStorage: minVal,
        yearEndStorage: scenLevel,
        savedMcm: cumulativeSaved,
        daysBuffer: buffer,
        rationingTier: tier,
      };
    }, [basinCap, startStorage, baseDailyDemandMld, baseDeadStorage, scenario]);

  const lpcdData = useMemo(
    () =>
      [...wards]
        .sort((a, b) => a.lpcd - b.lpcd)
        .map((w) => ({
          id: w.id,
          code: w.code,
          name: w.name,
          lpcd: w.lpcd,
        })),
    [wards]
  );

  const energyData = useMemo(
    () =>
      wards.map((w) => ({
        name: w.name,
        code: w.code,
        output: w.dailySupplyMld,
        energy: w.pumpEnergyKwhPerMld,
        leakLoss: w.leakLossPct,
      })),
    [wards]
  );

  const tierColor =
    rationingTier === 'Emergency Rationing'
      ? 'text-rose-400'
      : rationingTier === 'Scheduled Zoning' || rationingTier === 'Advisory Conservation'
      ? 'text-amber-400'
      : 'text-emerald-400';

  return (
    <div className="space-y-6">
      {/* Interactive Scenario Simulator */}
      <section className="surface-panel rounded-xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h2 className="text-base font-semibold text-[#F0F6FC]">
              12-Month Reservoir Stress Scenario Model
            </h2>
            <p className="text-xs text-[#7B96B4] mt-0.5">
              Adjust growth, rainfall, and leak-repair levers to simulate projected storage trajectories.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((p) => {
              const isPresetActive =
                scenario.populationGrowthPct === p.values.populationGrowthPct &&
                scenario.rainfallAnomalyPct === p.values.rainfallAnomalyPct &&
                scenario.leakRecoveryPct === p.values.leakRecoveryPct;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onChangeScenario(p.values)}
                  className={`px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                    isPresetActive
                      ? 'bg-[#133252] border-[#22D3EE]/45 text-[#67E8F9]'
                      : 'bg-[#081526] hover:bg-[#132C4A] border-[#94C5E8]/14 text-[#C8D7E8] hover:text-[#67E8F9]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onChangeScenario(PRESETS[0].values)}
              aria-label="Reset scenario sliders"
              className="p-1.5 rounded-md text-[#8FA8C4] hover:text-[#F0F6FC] hover:bg-[#132C4A]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Sliders Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-6 hairline-b">
          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="slider-growth" className="font-medium text-[#C8D7E8]">
                Demand Growth (Annual)
              </label>
              <span className="font-mono tabular-nums text-[#67E8F9]">
                +{scenario.populationGrowthPct.toFixed(1)}%
              </span>
            </div>
            <input
              id="slider-growth"
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={scenario.populationGrowthPct}
              onChange={(e) =>
                onChangeScenario({
                  ...scenario,
                  populationGrowthPct: Number(e.target.value),
                })
              }
              className="w-full aqua-slider"
            />
            <div className="mt-1.5 flex justify-between text-[10.5px] font-mono text-[#6B829E]">
              <span>0%</span>
              <span>+10%</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="slider-rain" className="font-medium text-[#C8D7E8]">
                Monsoon Rainfall Anomaly
              </label>
              <span className="font-mono tabular-nums text-[#67E8F9]">
                {scenario.rainfallAnomalyPct >= 0 ? '+' : ''}
                {scenario.rainfallAnomalyPct}%
              </span>
            </div>
            <input
              id="slider-rain"
              type="range"
              min={-35}
              max={25}
              step={1}
              value={scenario.rainfallAnomalyPct}
              onChange={(e) =>
                onChangeScenario({
                  ...scenario,
                  rainfallAnomalyPct: Number(e.target.value),
                })
              }
              className="w-full aqua-slider"
            />
            <div className="mt-1.5 flex justify-between text-[10.5px] font-mono text-[#6B829E]">
              <span>-35% drought</span>
              <span>+25% wet</span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="slider-leak" className="font-medium text-[#C8D7E8]">
                NRW Leak Recovery Effort
              </label>
              <span className="font-mono tabular-nums text-[#67E8F9]">
                {scenario.leakRecoveryPct}%
              </span>
            </div>
            <input
              id="slider-leak"
              type="range"
              min={0}
              max={50}
              step={5}
              value={scenario.leakRecoveryPct}
              onChange={(e) =>
                onChangeScenario({
                  ...scenario,
                  leakRecoveryPct: Number(e.target.value),
                })
              }
              className="w-full aqua-slider"
            />
            <div className="mt-1.5 flex justify-between text-[10.5px] font-mono text-[#6B829E]">
              <span>0% none</span>
              <span>50% intensive</span>
            </div>
          </div>
        </div>

        {/* Simulated Outputs Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 py-5 hairline-b">
          <div>
            <div className="text-xs text-[#7B96B4]">Projected Year-End Storage</div>
            <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#F0F6FC]">
              {yearEndStorage.toFixed(0)} <span className="text-xs font-normal text-[#7B96B4]">MCM</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[#7B96B4]">Minimum Seasonal Trough</div>
            <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#F0F6FC]">
              {minStorage.toFixed(0)} <span className="text-xs font-normal text-[#7B96B4]">MCM</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[#7B96B4]">Usable Supply Buffer</div>
            <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#67E8F9]">
              {daysBuffer} <span className="text-xs font-normal text-[#7B96B4]">days</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[#7B96B4]">Recommended Policy Tier</div>
            <div className={`mt-1 text-lg font-semibold ${tierColor}`}>{rationingTier}</div>
            <div className="text-[11px] text-[#7B96B4] font-mono">
              {savedMcm.toFixed(1)} MCM saved via leak work
            </div>
          </div>
        </div>

        {/* 12-Month Area Chart */}
        <div className="pt-5 h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthlyData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="scenFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#22D3EE" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(148,197,232,0.08)" vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fill: '#8FA8C4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, basinCap]}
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
              />
              <ReferenceLine
                y={baseDeadStorage}
                stroke="#F87171"
                strokeDasharray="5 4"
                label={{
                  value: `Dead Storage Floor (${baseDeadStorage} MCM)`,
                  fill: '#F87171',
                  fontSize: 10.5,
                  position: 'insideTopRight',
                }}
              />
              <Area
                type="monotone"
                dataKey="baselineMcm"
                name="Baseline Storage (MCM)"
                stroke="#647E9E"
                fill="transparent"
                strokeWidth={1.8}
                strokeDasharray="4 4"
              />
              <Area
                type="monotone"
                dataKey="scenarioMcm"
                name="Scenario Storage (MCM)"
                stroke="#22D3EE"
                fill="url(#scenFill)"
                strokeWidth={2.4}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Secondary Analytics Split: LPCD Equity + Energy Efficiency Scatter */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <div className="surface-panel rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#F0F6FC]">
              Supply Equity Across Wards (LPCD)
            </h2>
            <p className="text-xs text-[#7B96B4] mt-0.5">
              Liters per capita per day compared against the 135 LPCD urban benchmark
            </p>
          </div>
          <div className="h-[270px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lpcdData} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
                <CartesianGrid stroke="rgba(148,197,232,0.08)" vertical={false} />
                <XAxis
                  dataKey="code"
                  tick={{ fill: '#8FA8C4', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 170]}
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
                />
                <ReferenceLine
                  y={135}
                  stroke="#34D399"
                  strokeDasharray="4 4"
                  label={{
                    value: '135 LPCD Target',
                    fill: '#34D399',
                    fontSize: 10,
                    position: 'insideTopRight',
                  }}
                />
                <Bar
                  dataKey="lpcd"
                  name="Supply (LPCD)"
                  radius={[4, 4, 0, 0]}
                  onClick={(entry) => {
                    const payload = (entry as { payload?: { id?: string }; id?: string }) ?? {};
                    const wardId = payload.payload?.id ?? payload.id;
                    if (wardId) onSelectWard(String(wardId));
                  }}
                  className="cursor-pointer"
                >
                  {lpcdData.map((entry) => (
                    <Cell
                      key={entry.code}
                      fill={
                        entry.lpcd < 110
                          ? '#F87171'
                          : entry.lpcd < 135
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
        </div>

        <div className="surface-panel rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#F0F6FC]">
              Pumping Energy Intensity vs. Output
            </h2>
            <p className="text-xs text-[#7B96B4] mt-0.5">
              Bubble size represents estimated NRW loss % — higher losses inflate pumping kWh/MLD
            </p>
          </div>
          <div className="h-[270px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 16, left: -10, bottom: 8 }}>
                <CartesianGrid stroke="rgba(148,197,232,0.08)" />
                <XAxis
                  type="number"
                  dataKey="output"
                  name="Output"
                  unit=" MLD"
                  tick={{ fill: '#7B96B4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="energy"
                  name="Energy"
                  unit=" kWh"
                  domain={[260, 480]}
                  tick={{ fill: '#7B96B4', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <ZAxis type="number" dataKey="leakLoss" range={[70, 340]} name="NRW Loss" unit="%" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: 'rgba(103,232,249,0.35)' }}
                  contentStyle={{
                    backgroundColor: '#071426',
                    border: '1px solid rgba(34,211,238,0.35)',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#F0F6FC',
                  }}
                />
                <Scatter name="Wards" data={energyData} fill="#22D3EE" fillOpacity={0.72} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
