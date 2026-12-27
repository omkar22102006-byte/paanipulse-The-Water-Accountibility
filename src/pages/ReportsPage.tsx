import { Download, MapPin, Plus, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ReportStatusText, SeverityText } from '../components/StatusText';
import type { CitizenReport, ReportStatus } from '../types/water';
import { downloadCsv, formatShortTime } from '../utils/storage';

interface ReportsPageProps {
  reports: CitizenReport[];
  onOpenNewReport: () => void;
  onUpdateReport: (id: string, patch: Partial<CitizenReport>) => void;
  onDeleteReport: (id: string) => void;
  onViewOnMap: (wardId: string) => void;
}

const STATUS_TABS: ('All' | ReportStatus)[] = [
  'All',
  'Open',
  'Assigned',
  'In Progress',
  'Resolved',
];

const CREW_OPTIONS = [
  'Unassigned',
  'East Rapid Crew B',
  'Mobile Lab Unit 2',
  'Central Maintenance 1',
  'Instrumentation Team A',
  'South Crew A',
  'Audit Crew C',
];

export function ReportsPage({
  reports,
  onOpenNewReport,
  onUpdateReport,
  onDeleteReport,
  onViewOnMap,
}: ReportsPageProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | ReportStatus>('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedId) ?? null,
    [reports, selectedId]
  );

  const counts = useMemo(() => {
    return {
      total: reports.length,
      open: reports.filter((r) => r.status === 'Open').length,
      assigned: reports.filter((r) => r.status === 'Assigned').length,
      inProgress: reports.filter((r) => r.status === 'In Progress').length,
      resolved: reports.filter((r) => r.status === 'Resolved').length,
    };
  }, [reports]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !r.wardName.toLowerCase().includes(q) &&
        !r.ticketNumber.toLowerCase().includes(q) &&
        !r.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reports, statusFilter, search]);

  const handleExport = () => {
    downloadCsv(
      'paanipulse_citizen_reports.csv',
      ['Ticket', 'Ward', 'Category', 'Severity', 'Status', 'Title', 'Location', 'Assigned Crew', 'Reporter', 'Created'],
      filtered.map((r) => [
        r.ticketNumber,
        r.wardName,
        r.category,
        r.severity,
        r.status,
        r.title,
        r.location,
        r.assignedCrew,
        r.reporterName,
        r.createdAt,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#94C5E8]/12 rounded-xl overflow-hidden border border-[#94C5E8]/12">
        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Open Intake</div>
          <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-rose-400">
            {counts.open}
          </div>
          <div className="mt-1 text-xs text-[#7B96B4]">Awaiting crew dispatch</div>
        </div>
        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Assigned</div>
          <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-amber-400">
            {counts.assigned}
          </div>
          <div className="mt-1 text-xs text-[#7B96B4]">Scheduled for field check</div>
        </div>
        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">In Progress</div>
          <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-[#22D3EE]">
            {counts.inProgress}
          </div>
          <div className="mt-1 text-xs text-[#7B96B4]">Active repair or sampling</div>
        </div>
        <div className="bg-[#0D1C31] p-5">
          <div className="text-xs text-[#8FA8C4]">Resolved</div>
          <div className="mt-2 text-2xl font-mono font-semibold tabular-nums text-emerald-400">
            {counts.resolved}
          </div>
          <div className="mt-1 text-xs text-[#7B96B4]">Of {counts.total} total tickets</div>
        </div>
      </section>

      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#081526] border border-[#94C5E8]/12 w-fit">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-[#133252] text-[#67E8F9]'
                  : 'text-[#8FA8C4] hover:text-[#F0F6FC]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-[#6B829E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket, ward, category..."
              className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#081526] border border-[#94C5E8]/16 text-xs text-[#F0F6FC] placeholder:text-[#5C7694] focus:border-[#22D3EE]"
            />
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#11243E] hover:bg-[#193558] border border-[#94C5E8]/18 text-xs font-medium text-[#EBF3FA] whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewReport}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#22D3EE] hover:bg-[#67E8F9] text-[#061224] text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Report</span>
          </button>
        </div>
      </div>

      {/* Table + Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            selectedReport ? 'xl:col-span-8' : 'xl:col-span-12'
          } surface-panel rounded-xl overflow-hidden`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[11.5px] font-medium text-[#7B96B4] bg-[#0A1729] hairline-b">
                  <th className="py-2.5 pl-6 pr-3">Ticket</th>
                  <th className="py-2.5 px-3">Issue Summary</th>
                  <th className="py-2.5 px-3">Ward</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Logged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#94C5E8]/8 text-[13px]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center">
                      <p className="text-sm text-[#94A9C3]">No citizen reports match this view.</p>
                      <button
                        type="button"
                        onClick={onOpenNewReport}
                        className="mt-3 px-4 py-2 text-xs font-semibold bg-[#22D3EE] text-[#061224] rounded-lg"
                      >
                        Log First Report
                      </button>
                    </td>
                  </tr>
                ) : (
                  filtered.map((rep) => {
                    const isSelected = selectedId === rep.id;
                    return (
                      <tr
                        key={rep.id}
                        onClick={() => {
                          setSelectedId(rep.id);
                          setConfirmDeleteId(null);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#122B48]' : 'hover:bg-[#11243E]/70'
                        }`}
                      >
                        <td className="py-3 pl-6 pr-3 font-mono text-xs text-[#67E8F9] whitespace-nowrap">
                          {rep.ticketNumber}
                        </td>
                        <td className="py-3 px-3 min-w-[220px]">
                          <div className="font-medium text-[#F0F6FC] line-clamp-1">{rep.title}</div>
                          <div className="text-[11px] text-[#7B96B4]">
                            {rep.category} · {rep.assignedCrew}
                            {rep.category === 'Pipe Leak' && !rep.fieldVerified && (
                              <span className="text-amber-400"> · Unverified Claim</span>
                            )}
                            {rep.fieldVerified && (
                              <span className="text-emerald-400"> · Field Verified</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#C8D7E8] whitespace-nowrap">
                          {rep.wardName}
                        </td>
                        <td className="py-3 px-3">
                          <SeverityText severity={rep.severity} />
                        </td>
                        <td className="py-3 px-3">
                          <ReportStatusText status={rep.status} />
                        </td>
                        <td className="py-3 pl-3 pr-6 text-right font-mono text-[11px] text-[#7B96B4] whitespace-nowrap">
                          {formatShortTime(rep.createdAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Inline Dispatch Inspector */}
        {selectedReport && (
          <aside className="xl:col-span-4 surface-panel rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 hairline-b pb-3.5">
              <div>
                <div className="font-mono text-xs text-[#67E8F9]">
                  {selectedReport.ticketNumber} · {selectedReport.category}
                </div>
                <h3 className="text-base font-semibold text-[#F0F6FC] mt-1 leading-snug">
                  {selectedReport.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close ticket detail"
                className="p-1.5 rounded-md text-[#94A9C3] hover:text-[#F0F6FC] hover:bg-[#162E4D] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-[#B4C8DE] leading-relaxed">
              {selectedReport.description}
            </div>

            <div className="space-y-2 text-xs pt-2 hairline-t">
              <div className="flex justify-between gap-2 pt-2">
                <span className="text-[#7B96B4]">Landmark</span>
                <span className="text-[#EBF3FA] text-right">{selectedReport.location}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7B96B4]">Reporter</span>
                <span className="text-[#EBF3FA]">{selectedReport.reporterName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#7B96B4]">Severity</span>
                <SeverityText severity={selectedReport.severity} />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[#7B96B4]">Verification</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateReport(selectedReport.id, {
                      fieldVerified: !selectedReport.fieldVerified,
                      fieldVerifiedBy: !selectedReport.fieldVerified
                        ? 'Basin Planning Desk'
                        : null,
                      fieldVerifiedAt: !selectedReport.fieldVerified
                        ? new Date().toISOString()
                        : null,
                    })
                  }
                  className={`text-xs font-medium hover:underline ${
                    selectedReport.fieldVerified ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {selectedReport.fieldVerified
                    ? 'Field Verified (revert)'
                    : 'Unverified (mark verified)'}
                </button>
              </div>
            </div>

            <div className="space-y-3 pt-2 hairline-t">
              <label className="block pt-2">
                <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">
                  Workflow Status
                </span>
                <select
                  value={selectedReport.status}
                  onChange={(e) =>
                    onUpdateReport(selectedReport.id, {
                      status: e.target.value as ReportStatus,
                    })
                  }
                  className="w-full h-9 rounded-lg bg-[#081526] border border-[#94C5E8]/18 px-3 text-xs text-[#F0F6FC] focus:border-[#22D3EE]"
                >
                  {(['Open', 'Assigned', 'In Progress', 'Resolved'] as ReportStatus[]).map(
                    (s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    )
                  )}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">
                  Assigned Crew
                </span>
                <select
                  value={selectedReport.assignedCrew}
                  onChange={(e) =>
                    onUpdateReport(selectedReport.id, {
                      assignedCrew: e.target.value,
                    })
                  }
                  className="w-full h-9 rounded-lg bg-[#081526] border border-[#94C5E8]/18 px-3 text-xs text-[#F0F6FC] focus:border-[#22D3EE]"
                >
                  {CREW_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#A8BED6] mb-1.5">
                  Resolution Notes
                </span>
                <textarea
                  rows={3}
                  value={selectedReport.resolutionNotes}
                  onChange={(e) =>
                    onUpdateReport(selectedReport.id, {
                      resolutionNotes: e.target.value,
                    })
                  }
                  placeholder="Record field observations or repair update..."
                  className="w-full rounded-lg bg-[#081526] border border-[#94C5E8]/18 p-2.5 text-xs text-[#F0F6FC] placeholder:text-[#4C637E] focus:border-[#22D3EE] resize-none"
                />
              </label>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onViewOnMap(selectedReport.wardId)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#11243E] hover:bg-[#193558] border border-[#94C5E8]/18 text-xs font-medium text-[#67E8F9] whitespace-nowrap"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Locate on Map</span>
              </button>

              {confirmDeleteId !== selectedReport.id ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedReport.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="text-xs text-[#94A9C3] hover:text-[#F0F6FC]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteReport(selectedReport.id);
                      setSelectedId(null);
                      setConfirmDeleteId(null);
                    }}
                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                  >
                    Confirm
                  </button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
