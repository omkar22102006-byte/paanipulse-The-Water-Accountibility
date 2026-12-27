import { AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ReportSeverity, ReportStatus, StatusLevel, ValveMode } from '../types/water';

export function StatusIndicator({
  status,
  label,
}: {
  status: StatusLevel;
  label?: string;
}) {
  if (status === 'nominal') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label ?? 'Nominal'}</span>
      </span>
    );
  }
  if (status === 'advisory') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label ?? 'Advisory'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label ?? 'Critical'}</span>
    </span>
  );
}

export function SeverityText({ severity }: { severity: ReportSeverity }) {
  const colorMap: Record<ReportSeverity, string> = {
    Critical: 'text-rose-400',
    High: 'text-amber-400',
    Medium: 'text-sky-300',
    Low: 'text-[#8FA8C4]',
  };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${colorMap[severity]}`}>
      {severity}
    </span>
  );
}

export function ReportStatusText({ status }: { status: ReportStatus }) {
  const colorMap: Record<ReportStatus, string> = {
    Open: 'text-rose-400',
    Assigned: 'text-amber-400',
    'In Progress': 'text-[#22D3EE]',
    Resolved: 'text-emerald-400',
  };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${colorMap[status]}`}>
      {status}
    </span>
  );
}

export function ValveModeText({ mode }: { mode: ValveMode }) {
  const colorMap: Record<ValveMode, string> = {
    'Auto Schedule': 'text-[#22D3EE]',
    Open: 'text-emerald-400',
    Throttled: 'text-amber-400',
    Maintenance: 'text-rose-400',
  };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${colorMap[mode]}`}>
      {mode}
    </span>
  );
}
