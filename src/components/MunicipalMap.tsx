import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type {
  CitizenReport,
  MapMetric,
  OverheadTank,
  PipelineSegment,
  TreatmentPlant,
  Ward,
} from '../types/water';

export const MAP_METRIC_CONFIG: Record<
  MapMetric,
  {
    label: string;
    shortLabel: string;
    unit: string;
    minLabel: string;
    maxLabel: string;
    gradientCss: string;
    format: (v: number) => string;
    getValue: (w: Ward) => number;
    getColor: (w: Ward) => string;
  }
> = {
  pressure: {
    label: 'Line Pressure',
    shortLabel: 'Pressure',
    unit: 'bar',
    minLabel: '1.0 bar',
    maxLabel: '2.6 bar',
    gradientCss: 'linear-gradient(90deg, #991B1B 0%, #D97706 42%, #0891B2 72%, #22D3EE 100%)',
    format: (v) => `${v.toFixed(2)} bar`,
    getValue: (w) => w.pressureBar,
    getColor: (w) => {
      if (w.pressureBar < 1.35) return '#7F2329';
      if (w.pressureBar < 1.75) return '#7B531D';
      if (w.pressureBar < 2.15) return '#155470';
      return '#0F6F87';
    },
  },
  wqi: {
    label: 'Water Quality Index',
    shortLabel: 'Quality WQI',
    unit: 'WQI',
    minLabel: '60',
    maxLabel: '95',
    gradientCss: 'linear-gradient(90deg, #991B1B 0%, #D97706 45%, #0D9488 78%, #34D399 100%)',
    format: (v) => `${v} WQI`,
    getValue: (w) => w.wqi,
    getColor: (w) => {
      if (w.wqi < 70) return '#7F2329';
      if (w.wqi < 80) return '#7B531D';
      if (w.wqi < 88) return '#115D63';
      return '#136D56';
    },
  },
  storage: {
    label: 'Tank Storage Level',
    shortLabel: 'Storage',
    unit: '%',
    minLabel: '25%',
    maxLabel: '90%',
    gradientCss: 'linear-gradient(90deg, #991B1B 0%, #CA8A04 42%, #0284C7 75%, #38BDF8 100%)',
    format: (v) => `${Math.round(v)}%`,
    getValue: (w) => w.storagePct,
    getColor: (w) => {
      if (w.storagePct < 40) return '#7F2329';
      if (w.storagePct < 60) return '#7A5618';
      if (w.storagePct < 78) return '#154D7A';
      return '#116891';
    },
  },
  leakLoss: {
    label: 'Estimated NRW Loss',
    shortLabel: 'Leak Loss',
    unit: '%',
    minLabel: '10%',
    maxLabel: '35%',
    gradientCss: 'linear-gradient(90deg, #0D9488 0%, #0284C7 35%, #D97706 68%, #991B1B 100%)',
    format: (v) => `${v.toFixed(1)}%`,
    getValue: (w) => w.leakLossPct,
    getColor: (w) => {
      if (w.leakLossPct >= 28) return '#7F2329';
      if (w.leakLossPct >= 21) return '#7B531D';
      if (w.leakLossPct >= 16) return '#155070';
      return '#12645D';
    },
  },
  outageRisk: {
    label: 'Outage Risk Index',
    shortLabel: 'Outage Risk',
    unit: '%',
    minLabel: '5%',
    maxLabel: '85%',
    gradientCss: 'linear-gradient(90deg, #12645D 0%, #155070 35%, #A16207 68%, #991B1B 100%)',
    format: (v) => `${Math.round(v)}%`,
    getValue: (w) => w.outageRiskPct,
    getColor: (w) => {
      if (w.outageRiskPct >= 60) return '#7F2329';
      if (w.outageRiskPct >= 35) return '#7B531D';
      if (w.outageRiskPct >= 18) return '#154C6E';
      return '#11615B';
    },
  },
};

interface MunicipalMapProps {
  wards: Ward[];
  pipelines: PipelineSegment[];
  wtps: TreatmentPlant[];
  tanks: OverheadTank[];
  reports: CitizenReport[];
  metric: MapMetric;
  selectedWardId: string | null;
  onSelectWard: (wardId: string) => void;
  showPipelines?: boolean;
  showWtps?: boolean;
  showTanks?: boolean;
  showReports?: boolean;
  compact?: boolean;
  className?: string;
}

export function MunicipalMap({
  wards,
  pipelines,
  wtps,
  tanks,
  reports,
  metric,
  selectedWardId,
  onSelectWard,
  showPipelines = true,
  showWtps = true,
  showTanks = false,
  showReports = true,
  compact = false,
  className = '',
}: MunicipalMapProps) {
  const [hoveredWard, setHoveredWard] = useState<Ward | null>(null);
  const [hoveredPoint, setHoveredPoint] = useState<{ x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const config = MAP_METRIC_CONFIG[metric];

  const openReports = useMemo(
    () => reports.filter((r) => r.status !== 'Resolved'),
    [reports]
  );

  // Average tank level per ward if tanks layer changes
  const wardStorageOverride = useMemo(() => {
    const map: Record<string, number> = {};
    tanks.forEach((t) => {
      map[t.wardId] = t.levelPct;
    });
    return map;
  }, [tanks]);

  const getAdjustedWard = (w: Ward): Ward => {
    if (wardStorageOverride[w.id] !== undefined) {
      return { ...w, storagePct: wardStorageOverride[w.id] };
    }
    return w;
  };

  const handleZoomIn = () => setZoom((z) => Math.min(2.2, Number((z + 0.25).toFixed(2))));
  const handleZoomOut = () => setZoom((z) => Math.max(0.85, Number((z - 0.25).toFixed(2))));
  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (compact) return;
    setHoveredWard(null);
    dragStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setHoveredPoint({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: Math.max(-220, Math.min(220, dragStartRef.current.px + dx)),
      y: Math.max(-160, Math.min(160, dragStartRef.current.py + dy)),
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (compact) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((z) => Math.max(0.85, Math.min(2.2, Number((z + delta).toFixed(2)))));
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full map-grid-bg overflow-hidden rounded-lg border border-[#94C5E8]/12 ${className}`}
    >
      {/* Top-left subtle model watermark */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 text-[11px] font-medium text-[#7B96B4]">
        <span>Synthetic Basin Schematic</span>
        <span className="mx-1.5" aria-hidden="true">·</span>
        <span>16 Wards</span>
      </div>

      {/* Top-right map zoom controls */}
      {!compact && (
        <div className="absolute top-3 right-3 z-20 flex flex-col bg-[#0A1628]/92 border border-[#94C5E8]/18 rounded-lg overflow-hidden backdrop-blur-xs">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in map"
            className="p-2 text-[#C8D7E8] hover:text-[#22D3EE] hover:bg-[#132642] transition-colors hairline-b"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out map"
            className="p-2 text-[#C8D7E8] hover:text-[#22D3EE] hover:bg-[#132642] transition-colors hairline-b"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset map view"
            className="p-2 text-[#C8D7E8] hover:text-[#22D3EE] hover:bg-[#132642] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main SVG GIS Canvas */}
      <svg
        viewBox="0 0 880 540"
        className={`w-full h-full block ${!compact ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          handlePointerUp();
          setHoveredWard(null);
        }}
        onWheel={handleWheel}
        role="img"
        aria-label="Interactive civic water distribution network map showing 16 municipal wards"
      >
        <defs>
          <linearGradient id="riverGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0E4A6D" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#0891B2" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#0D3C59" stopOpacity="0.82" />
          </linearGradient>
          <filter id="selectedGlow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#22D3EE" floodOpacity="0.55" />
          </filter>
        </defs>

        <g
          transform={`translate(${440 + pan.x}, ${270 + pan.y}) scale(${zoom}) translate(-440, -270)`}
          style={{ transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        >
          {/* Subtle topographic elevation contour curves */}
          <g fill="none" stroke="rgba(103, 232, 249, 0.055)" strokeWidth="1">
            <ellipse cx="145" cy="215" rx="190" ry="155" />
            <ellipse cx="145" cy="215" rx="280" ry="225" />
            <ellipse cx="740" cy="245" rx="210" ry="165" />
            <path d="M 0,480 Q 250,435 460,475 T 880,455" />
            <path d="M 0,88 Q 310,120 560,72 T 880,108" />
          </g>

          {/* Primary river corridor flowing underneath ward boundaries */}
          <path
            d="M 28,288 C 140,268 232,312 342,282 C 452,252 532,308 648,298 C 742,290 806,276 862,256"
            fill="none"
            stroke="url(#riverGrad)"
            strokeWidth="18"
            strokeLinecap="round"
          />
          <path
            d="M 28,288 C 140,268 232,312 342,282 C 452,252 532,308 648,298 C 742,290 806,276 862,256"
            fill="none"
            stroke="#67E8F9"
            strokeOpacity="0.32"
            strokeWidth="1.2"
            strokeDasharray="6 8"
          />

          {/* Secondary reservoir basin silhouette on the far west */}
          <path
            d="M 22,226 Q 68,205 94,258 Q 84,306 24,316 Z"
            fill="#0C3552"
            stroke="#22D3EE"
            strokeOpacity="0.38"
            strokeWidth="1"
          />
          {!compact && (
            <text
              x="54"
              y="265"
              fill="#67E8F9"
              fillOpacity="0.65"
              fontSize="8.5"
              fontFamily="IBM Plex Mono, monospace"
              textAnchor="middle"
            >
              Sahyadri
            </text>
          )}

          {/* Ward Polygons */}
          {wards.map((rawWard) => {
            const ward = getAdjustedWard(rawWard);
            const isSelected = selectedWardId === ward.id;
            const isHovered = hoveredWard?.id === ward.id;
            const fill = config.getColor(ward);
            const val = config.getValue(ward);

            return (
              <g key={ward.id}>
                <polygon
                  points={ward.polygon}
                  fill={fill}
                  fillOpacity={isSelected ? 0.94 : isHovered ? 0.88 : 0.72}
                  stroke={isSelected ? '#22D3EE' : isHovered ? '#67E8F9' : 'rgba(186, 230, 253, 0.24)'}
                  strokeWidth={isSelected ? 2.2 : isHovered ? 1.6 : 1}
                  filter={isSelected ? 'url(#selectedGlow)' : undefined}
                  className="cursor-pointer transition-opacity duration-150"
                  role="button"
                  tabIndex={0}
                  aria-label={`${ward.name}, ${config.label}: ${config.format(val)}`}
                  onClick={() => onSelectWard(ward.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectWard(ward.id);
                    }
                  }}
                  onMouseEnter={() => setHoveredWard(ward)}
                  onMouseLeave={() => setHoveredWard(null)}
                />
                {/* Ward Code & Numeric Reading */}
                <text
                  x={ward.centroid.x}
                  y={compact ? ward.centroid.y + 3 : ward.centroid.y - 4}
                  textAnchor="middle"
                  fill="#F0F6FC"
                  fontSize={compact ? 9.5 : 10}
                  fontWeight={600}
                  fontFamily="IBM Plex Mono, monospace"
                  className="pointer-events-none select-none"
                  style={{ textShadow: '0 1px 2px rgba(4, 10, 20, 0.85)' }}
                >
                  {compact ? ward.code : ward.code}
                </text>
                {!compact && (
                  <>
                    <text
                      x={ward.centroid.x}
                      y={ward.centroid.y + 10}
                      textAnchor="middle"
                      fill="#DCEBF7"
                      fontSize="9.5"
                      fontWeight={500}
                      fontFamily="DM Sans, sans-serif"
                      className="pointer-events-none select-none"
                      style={{ textShadow: '0 1px 2px rgba(4, 10, 20, 0.85)' }}
                    >
                      {ward.name.length > 15 ? ward.name.split(' ')[0] : ward.name}
                    </text>
                    <text
                      x={ward.centroid.x}
                      y={ward.centroid.y + 23}
                      textAnchor="middle"
                      fill="#A5F3FC"
                      fontSize="9"
                      fontFamily="IBM Plex Mono, monospace"
                      className="pointer-events-none select-none"
                      style={{ textShadow: '0 1px 2px rgba(4, 10, 20, 0.9)' }}
                    >
                      {metric === 'pressure'
                        ? `${val.toFixed(1)}b`
                        : metric === 'wqi'
                        ? `${val}`
                        : `${Math.round(val)}%`}
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* River label */}
          {!compact && (
            <text
              x="422"
              y="280"
              fill="#67E8F9"
              fillOpacity="0.62"
              fontSize="9"
              fontFamily="DM Sans, sans-serif"
              letterSpacing="0.14em"
              textAnchor="middle"
              className="pointer-events-none"
            >
              INDRA RIVER
            </text>
          )}

          {/* Trunk Pipelines Layer */}
          {showPipelines && (
            <g className="pointer-events-none">
              {pipelines.map((p) => {
                const strokeColor =
                  p.status === 'critical'
                    ? '#F87171'
                    : p.status === 'advisory'
                    ? '#FBBF24'
                    : '#67E8F9';
                const strokeWidth = Math.max(1.3, p.diameterMm / 480);
                return (
                  <g key={p.id}>
                    <line
                      x1={p.from.x}
                      y1={p.from.y}
                      x2={p.to.x}
                      y2={p.to.y}
                      stroke="#06101E"
                      strokeOpacity="0.6"
                      strokeWidth={strokeWidth + 1.8}
                      strokeLinecap="round"
                    />
                    <line
                      x1={p.from.x}
                      y1={p.from.y}
                      x2={p.to.x}
                      y2={p.to.y}
                      stroke={strokeColor}
                      strokeOpacity={p.status === 'nominal' ? 0.62 : 0.85}
                      strokeWidth={strokeWidth}
                      strokeDasharray={p.status === 'critical' ? '5 4' : undefined}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* Water Treatment Plants Layer */}
          {showWtps && (
            <g>
              {wtps.map((wtp) => (
                <g key={wtp.id} className="pointer-events-none">
                  <rect
                    x={wtp.x - 6}
                    y={wtp.y - 6}
                    width={12}
                    height={12}
                    rx={2.5}
                    fill="#061224"
                    stroke={wtp.status === 'advisory' ? '#FBBF24' : '#22D3EE'}
                    strokeWidth="2"
                  />
                  <rect
                    x={wtp.x - 2.2}
                    y={wtp.y - 2.2}
                    width={4.4}
                    height={4.4}
                    rx={1}
                    fill={wtp.status === 'advisory' ? '#FBBF24' : '#67E8F9'}
                  />
                </g>
              ))}
            </g>
          )}

          {/* Overhead Tanks Layer */}
          {showTanks && (
            <g>
              {tanks.map((t) => {
                const color =
                  t.levelPct < 40 ? '#F87171' : t.levelPct < 60 ? '#FBBF24' : '#38BDF8';
                return (
                  <g key={t.id} className="pointer-events-none">
                    <circle
                      cx={t.x}
                      cy={t.y}
                      r={5.5}
                      fill="#071324"
                      stroke={color}
                      strokeWidth="1.8"
                    />
                    <circle cx={t.x} cy={t.y} r={2} fill={color} />
                  </g>
                );
              })}
            </g>
          )}

          {/* Citizen Reports Markers Layer */}
          {showReports && (
            <g>
              {openReports.map((rep) => {
                const markerColor =
                  rep.severity === 'Critical'
                    ? '#F87171'
                    : rep.severity === 'High'
                    ? '#FBBF24'
                    : '#67E8F9';
                return (
                  <g
                    key={rep.id}
                    className="cursor-pointer"
                    onClick={() => onSelectWard(rep.wardId)}
                  >
                    <polygon
                      points={`${rep.coords.x},${rep.coords.y - 6.5} ${rep.coords.x + 6.5},${rep.coords.y} ${rep.coords.x},${rep.coords.y + 6.5} ${rep.coords.x - 6.5},${rep.coords.y}`}
                      fill={markerColor}
                      stroke="#060E1A"
                      strokeWidth="1.4"
                    />
                  </g>
                );
              })}
            </g>
          )}
        </g>
      </svg>

      {/* Bottom-left Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 bg-[#071324]/90 border border-[#94C5E8]/16 rounded-md px-3 py-2 backdrop-blur-xs">
        <div className="flex items-center justify-between gap-4 text-[10.5px] font-medium text-[#C8D7E8] mb-1">
          <span>{config.shortLabel}</span>
          <span className="font-mono text-[#7B96B4]">
            {config.minLabel} – {config.maxLabel}
          </span>
        </div>
        <div className="h-1.5 w-36 rounded-full" style={{ background: config.gradientCss }} />
        {!compact && (
          <div className="mt-2 flex items-center gap-3 text-[10px] text-[#94A9C3]">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 inline-block border border-[#22D3EE] bg-[#061224] rounded-[2px]" />
              WTP
            </span>
            {showTanks && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 inline-block border border-[#38BDF8] bg-[#071324] rounded-full" />
                Tank
              </span>
            )}
            {showReports && (
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 inline-block rotate-45 bg-[#F87171]" />
                Incident
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom-right Scale Bar */}
      {!compact && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-10 text-[10px] font-mono text-[#8FA8C4] flex flex-col items-end gap-1">
          <div className="flex items-center gap-1">
            <span>0</span>
            <div className="w-16 h-[2px] bg-[#8FA8C4]/70 relative">
              <span className="absolute left-0 -top-1 w-[1px] h-2 bg-[#8FA8C4]" />
              <span className="absolute left-1/2 -top-1 w-[1px] h-1.5 bg-[#8FA8C4]" />
              <span className="absolute right-0 -top-1 w-[1px] h-2 bg-[#8FA8C4]" />
            </div>
            <span>4 km</span>
          </div>
        </div>
      )}

      {/* Floating Hover Tooltip */}
      {hoveredWard && hoveredPoint && (
        <div
          className="pointer-events-none absolute z-30 w-52 rounded-lg bg-[#081629]/96 border border-[#22D3EE]/35 p-3 shadow-xl backdrop-blur-xs"
          style={{
            left: Math.min(
              hoveredPoint.x + 14,
              (containerRef.current?.clientWidth ?? 600) - 224
            ),
            top: Math.max(12, hoveredPoint.y - 96),
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[13px] font-semibold text-[#F0F6FC] truncate">
              {hoveredWard.name}
            </span>
            <span className="text-[11px] font-mono text-[#67E8F9] shrink-0">
              {hoveredWard.code}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#7B96B4]">
            {hoveredWard.zone} Zone · {(hoveredWard.population / 1000).toFixed(0)}k residents
          </div>
          <div className="mt-2 pt-2 hairline-t grid grid-cols-2 gap-y-1.5 gap-x-2 text-[11px]">
            <div>
              <div className="text-[#6B829E]">Pressure</div>
              <div className="font-mono tabular-nums text-[#EBF3FA]">
                {hoveredWard.pressureBar.toFixed(2)} bar
              </div>
            </div>
            <div>
              <div className="text-[#6B829E]">Quality WQI</div>
              <div className="font-mono tabular-nums text-[#EBF3FA]">
                {hoveredWard.wqi}
              </div>
            </div>
            <div>
              <div className="text-[#6B829E]">Storage</div>
              <div className="font-mono tabular-nums text-[#EBF3FA]">
                {Math.round(hoveredWard.storagePct)}%
              </div>
            </div>
            <div>
              <div className="text-[#6B829E]">NRW Loss</div>
              <div className="font-mono tabular-nums text-[#EBF3FA]">
                {hoveredWard.leakLossPct.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
