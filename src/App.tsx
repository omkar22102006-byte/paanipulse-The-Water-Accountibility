/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { CloudUpload, Menu, Plus, ShieldAlert } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DataMethodologyModal,
  ReportIssueModal,
  WardInspectorDrawer,
} from './components/Modals';
import { PageSkeleton } from './components/PageSkeleton';
import { Sidebar } from './components/Sidebar';
import {
  DATASET_DISCLOSURE,
  INITIAL_PIPELINES,
  INITIAL_REPORTS,
  INITIAL_RESERVOIRS,
  INITIAL_TANKS,
  INITIAL_WARDS,
  INITIAL_WTPS,
} from './data/municipalData';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import {
  createCloudReport,
  deleteCloudReport,
  ensureUserWorkspaceDoc,
  resetCloudWorkspace,
  saveWorkspacePrefs,
  seedDemoDatasetToCloud,
  updateCloudReportVerification,
  updateCloudReportWorkflow,
  updateCloudTank,
} from './lib/firestoreStore';
import { OverviewPage } from './pages/OverviewPage';
import type {
  CitizenReport,
  ForecastScenario,
  IntelligenceResult,
  OverheadTank,
  PageId,
  ReportCategory,
  ReportSeverity,
  ReportStatus,
  ValveMode,
  Ward,
} from './types/water';
import {
  clearAllPaaniPulseStorage,
  isReportArray,
  isScenario,
  isStringArray,
  isTankArray,
  loadStored,
  saveStored,
} from './utils/storage';

// Lazy-load secondary routes to keep initial bundle fast for mobile pilots
const NetworkMapPage = lazy(() =>
  import('./pages/NetworkMapPage').then((m) => ({ default: m.NetworkMapPage }))
);
const WaterQualityPage = lazy(() =>
  import('./pages/WaterQualityPage').then((m) => ({ default: m.WaterQualityPage }))
);
const DistributionPage = lazy(() =>
  import('./pages/DistributionPage').then((m) => ({ default: m.DistributionPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const IntelligencePage = lazy(() =>
  import('./pages/IntelligencePage').then((m) => ({ default: m.IntelligencePage }))
);
const ForecastPage = lazy(() =>
  import('./pages/ForecastPage').then((m) => ({ default: m.ForecastPage }))
);

const PAGE_TITLES: Record<PageId, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Executive summary across reservoirs, supply balance, and wards',
  },
  map: {
    title: 'Network Map',
    subtitle: 'Interactive schematic GIS with choropleth layers and infrastructure overlays',
  },
  quality: {
    title: 'Water Quality',
    subtitle: 'Potable parameter compliance benchmarked against BIS 10500 guidelines',
  },
  distribution: {
    title: 'Distribution & Tanks',
    subtitle: 'Source reservoirs, NRW breakdown, and overhead tank valve schedules',
  },
  reports: {
    title: 'Citizen Reports',
    subtitle: 'Civic water incident intake, dispatch workflow, and crew tracking',
  },
  intelligence: {
    title: 'Water Intelligence',
    subtitle: 'Recurring shortage clustering, anomaly detection, reliability scoring, and leak gate',
  },
  forecast: {
    title: 'Analytics & Forecast',
    subtitle: '12-month drought stress simulator, LPCD equity, and pump energy efficiency',
  },
};

const DEFAULT_SCENARIO: ForecastScenario = {
  populationGrowthPct: 2.5,
  rainfallAnomalyPct: 0,
  leakRecoveryPct: 0,
};

function computeNextTicketNumber(reports: CitizenReport[]): string {
  let maxNum = 2614;
  for (const r of reports) {
    const match = /^PP-(\d+)$/.exec(r.ticketNumber);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `PP-${maxNum + 1}`;
}

function timestampToIso(value: unknown): string {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

function mapCloudReport(id: string, d: Record<string, unknown>): CitizenReport {
  return {
    id,
    ticketNumber: typeof d.ticketNumber === 'string' ? d.ticketNumber : 'PP-0000',
    wardId: typeof d.wardId === 'string' ? d.wardId : 'w-01',
    wardName: typeof d.wardName === 'string' ? d.wardName : 'Unknown Ward',
    category: (d.category as ReportCategory) || 'Low Pressure',
    severity: (d.severity as ReportSeverity) || 'Medium',
    status: (d.status as ReportStatus) || 'Open',
    title: typeof d.title === 'string' ? d.title : 'Water issue report',
    location: typeof d.location === 'string' ? d.location : '',
    description: typeof d.description === 'string' ? d.description : '',
    reporterName: typeof d.reporterName === 'string' ? d.reporterName : 'Anonymous',
    createdAt: timestampToIso(d.createdAt),
    assignedCrew: typeof d.assignedCrew === 'string' ? d.assignedCrew : 'Unassigned',
    resolutionNotes: typeof d.resolutionNotes === 'string' ? d.resolutionNotes : '',
    fieldVerified: Boolean(d.fieldVerified),
    fieldVerifiedBy: typeof d.fieldVerifiedBy === 'string' ? d.fieldVerifiedBy : null,
    fieldVerifiedAt: typeof d.fieldVerifiedAt === 'string' ? d.fieldVerifiedAt : null,
    coords: {
      x: typeof d.coordX === 'number' && Number.isFinite(d.coordX) ? d.coordX : 0,
      y: typeof d.coordY === 'number' && Number.isFinite(d.coordY) ? d.coordY : 0,
    },
  };
}

function mapCloudTank(id: string, d: Record<string, unknown>): OverheadTank {
  return {
    id,
    name: typeof d.name === 'string' ? d.name : 'Overhead Tank',
    wardId: typeof d.wardId === 'string' ? d.wardId : 'w-01',
    wardName: typeof d.wardName === 'string' ? d.wardName : 'Unknown Ward',
    zone: (d.zone as OverheadTank['zone']) || 'Central',
    capacityMl: typeof d.capacityMl === 'number' ? d.capacityMl : 1,
    levelPct: typeof d.levelPct === 'number' ? d.levelPct : 50,
    inflowLps: typeof d.inflowLps === 'number' ? d.inflowLps : 0,
    outflowLps: typeof d.outflowLps === 'number' ? d.outflowLps : 0,
    valveMode: (d.valveMode as ValveMode) || 'Auto Schedule',
    nextScheduledAction: typeof d.nextScheduledAction === 'string' ? d.nextScheduledAction : '',
    lastInspection: typeof d.lastInspection === 'string' ? d.lastInspection : '',
    notes: typeof d.notes === 'string' ? d.notes : '',
    x: typeof d.x === 'number' ? d.x : 0,
    y: typeof d.y === 'number' ? d.y : 0,
  };
}

function formatCloudErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('permission-denied') || raw.includes('PERMISSION_DENIED')) {
    return 'Permission denied by Firestore rules. Note: resolved tickets are locked from edits.';
  }
  return fallback;
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Persisted interactive app state with strict runtime validation
  const [reports, setReports] = useState<CitizenReport[]>(() =>
    loadStored('reports', INITIAL_REPORTS, isReportArray)
  );
  const [tanks, setTanks] = useState<OverheadTank[]>(() =>
    loadStored('tanks', INITIAL_TANKS, isTankArray)
  );
  const [watchedWardIds, setWatchedWardIds] = useState<string[]>(() =>
    loadStored('watchedWards', ['w-09', 'w-13', 'w-08'], isStringArray)
  );
  const [scenario, setScenario] = useState<ForecastScenario>(() =>
    loadStored('scenario', DEFAULT_SCENARIO, isScenario)
  );

  // Transient UI state
  const [drawerWardId, setDrawerWardId] = useState<string | null>(null);
  const [mapSelectedWardId, setMapSelectedWardId] = useState<string | null>('w-09');
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportModalWardId, setReportModalWardId] = useState<string | null>(null);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [intelResult, setIntelResult] = useState<IntelligenceResult | null>(null);
  const [intelLoading, setIntelLoading] = useState(false);
  const [intelError, setIntelError] = useState<string | null>(null);

  // Auth & cloud sync state
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudNeedsSeed, setCloudNeedsSeed] = useState(false);
  const [cloudSeeding, setCloudSeeding] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const intelAbortRef = useRef<AbortController | null>(null);
  const intelRequestIdRef = useRef(0);
  const scenarioDebounceRef = useRef<number | null>(null);
  const reportNoteTimersRef = useRef<Map<string, number>>(new Map());
  const latestWatchedRef = useRef<string[]>(watchedWardIds);
  const latestScenarioRef = useRef<ForecastScenario>(scenario);
  const latestReportsRef = useRef<CitizenReport[]>(reports);
  const latestTanksRef = useRef<OverheadTank[]>(tanks);

  useEffect(() => {
    latestWatchedRef.current = watchedWardIds;
  }, [watchedWardIds]);

  useEffect(() => {
    latestScenarioRef.current = scenario;
  }, [scenario]);

  useEffect(() => {
    latestReportsRef.current = reports;
  }, [reports]);

  useEffect(() => {
    latestTanksRef.current = tanks;
  }, [tanks]);

  useEffect(() => {
    saveStored('reports', reports);
  }, [reports]);

  useEffect(() => {
    saveStored('tanks', tanks);
  }, [tanks]);

  useEffect(() => {
    saveStored('watchedWards', watchedWardIds);
  }, [watchedWardIds]);

  useEffect(() => {
    saveStored('scenario', scenario);
  }, [scenario]);

  useEffect(() => {
    const noteTimers = reportNoteTimersRef.current;
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (scenarioDebounceRef.current !== null) window.clearTimeout(scenarioDebounceRef.current);
      noteTimers.forEach((timerId) => window.clearTimeout(timerId));
      noteTimers.clear();
      intelAbortRef.current?.abort();
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  // Verify Firestore reachability once on mount
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudSynced(false);
        setCloudNeedsSeed(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Attach bounded, owner-scoped Firestore listeners once verified user is signed in
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified) {
      setCloudSynced(false);
      setCloudNeedsSeed(false);
      return;
    }

    const uid = authUser.uid;
    let active = true;
    const unsubs: (() => void)[] = [];

    const startSync = async () => {
      try {
        const seeded = await ensureUserWorkspaceDoc(uid, {
          watchedWardIds: latestWatchedRef.current,
          scenario: latestScenarioRef.current,
        });
        if (!active) return;
        setCloudNeedsSeed(!seeded);
        setCloudSynced(true);

        // 1. Workspace preferences listener
        unsubs.push(
          onSnapshot(
            doc(db, 'users', uid),
            (snap) => {
              if (!active || !snap.exists()) return;
              const d = snap.data();
              setCloudNeedsSeed(!d.demoSeeded);
              if (Array.isArray(d.watchedWardIds) && isStringArray(d.watchedWardIds)) {
                setWatchedWardIds(d.watchedWardIds);
              }
              const nextScenario: ForecastScenario = {
                populationGrowthPct:
                  typeof d.populationGrowthPct === 'number'
                    ? d.populationGrowthPct
                    : DEFAULT_SCENARIO.populationGrowthPct,
                rainfallAnomalyPct:
                  typeof d.rainfallAnomalyPct === 'number'
                    ? d.rainfallAnomalyPct
                    : DEFAULT_SCENARIO.rainfallAnomalyPct,
                leakRecoveryPct:
                  typeof d.leakRecoveryPct === 'number'
                    ? d.leakRecoveryPct
                    : DEFAULT_SCENARIO.leakRecoveryPct,
              };
              if (isScenario(nextScenario)) {
                setScenario(nextScenario);
              }
            },
            (err) => {
              try {
                handleFirestoreError(err, OperationType.GET, `users/${uid}`);
              } catch {
                if (active) {
                  setCloudSynced(false);
                  showToast('Workspace preferences sync paused due to permissions or network.');
                }
              }
            }
          )
        );

        // 2. Citizen reports listener (owner-filtered, bounded)
        const reportsQ = query(
          collection(db, 'users', uid, 'reports'),
          where('ownerId', '==', uid),
          limit(100)
        );
        unsubs.push(
          onSnapshot(
            reportsQ,
            (snap) => {
              if (!active) return;
              if (snap.empty) {
                setReports([]);
                return;
              }
              const mapped = snap.docs
                .map((docSnap) => mapCloudReport(docSnap.id, docSnap.data()))
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
              setReports(mapped);
            },
            (err) => {
              try {
                handleFirestoreError(err, OperationType.LIST, `users/${uid}/reports`);
              } catch {
                if (active) {
                  setCloudSynced(false);
                  showToast('Report cloud sync paused due to permissions or network.');
                }
              }
            }
          )
        );

        // 3. Overhead tanks listener (owner-filtered, bounded)
        const tanksQ = query(
          collection(db, 'users', uid, 'tanks'),
          where('ownerId', '==', uid),
          limit(100)
        );
        unsubs.push(
          onSnapshot(
            tanksQ,
            (snap) => {
              if (!active) return;
              if (snap.empty) {
                setTanks([]);
                return;
              }
              const mapped = snap.docs
                .map((docSnap) => mapCloudTank(docSnap.id, docSnap.data()))
                .sort((a, b) => a.name.localeCompare(b.name));
              setTanks(mapped);
            },
            (err) => {
              try {
                handleFirestoreError(err, OperationType.LIST, `users/${uid}/tanks`);
              } catch {
                if (active) {
                  setCloudSynced(false);
                  showToast('Tank cloud sync paused due to permissions or network.');
                }
              }
            }
          )
        );
      } catch (err) {
        if (!active) return;
        setCloudSynced(false);
        showToast(formatCloudErrorMessage(err, 'Could not connect to Firestore workspace.'));
      }
    };

    void startSync();

    return () => {
      active = false;
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, authUser, showToast]);

  const canSyncCloud = Boolean(authUser && authUser.emailVerified && cloudSynced);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      showToast('Signed in with Google — connecting Firestore workspace');
    } catch {
      showToast('Sign-in cancelled or blocked by browser.');
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
      setCloudSynced(false);
      setCloudNeedsSeed(false);
      showToast('Signed out — switched back to local preview mode');
    } catch {
      showToast('Could not complete sign-out.');
    }
  }, [showToast]);

  const handleSeedDemoToCloud = useCallback(async () => {
    if (!authUser || !authUser.emailVerified || cloudSeeding) return;
    setCloudSeeding(true);
    try {
      await seedDemoDatasetToCloud(
        authUser.uid,
        INITIAL_REPORTS,
        INITIAL_TANKS,
        latestWatchedRef.current,
        latestScenarioRef.current
      );
      setCloudNeedsSeed(false);
      showToast('Demo dataset saved to your Firestore workspace');
    } catch (err) {
      showToast(formatCloudErrorMessage(err, 'Failed to save demo dataset to cloud.'));
    } finally {
      setCloudSeeding(false);
    }
  }, [authUser, cloudSeeding, showToast]);

  // Sync tank edits directly into ward storagePct so map, tables, and ML engine stay consistent
  const syncedWards: Ward[] = useMemo(() => {
    const tankByWard = new Map<string, number>();
    tanks.forEach((t) => tankByWard.set(t.wardId, t.levelPct));
    return INITIAL_WARDS.map((w) => {
      const override = tankByWard.get(w.id);
      return override !== undefined ? { ...w, storagePct: override } : w;
    });
  }, [tanks]);

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status !== 'Resolved').length,
    [reports]
  );

  const drawerWard = useMemo(
    () => syncedWards.find((w) => w.id === drawerWardId) ?? null,
    [syncedWards, drawerWardId]
  );

  const runIntelligenceAnalysis = useCallback(
    async (nextWards: Ward[], nextReports: CitizenReport[], nextTanks: OverheadTank[]) => {
      intelAbortRef.current?.abort();
      const controller = new AbortController();
      intelAbortRef.current = controller;
      const reqId = ++intelRequestIdRef.current;

      setIntelLoading(true);
      setIntelError(null);
      try {
        const response = await fetch('/api/intelligence/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            wards: nextWards,
            reports: nextReports,
            tanks: nextTanks,
          }),
        });
        if (!response.ok) {
          throw new Error('Backend analysis returned an error.');
        }
        const data = (await response.json()) as IntelligenceResult;
        if (reqId === intelRequestIdRef.current) {
          setIntelResult(data);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (reqId === intelRequestIdRef.current) {
          setIntelError(
            'Could not reach the Python water intelligence endpoint (/api/intelligence/analyze). Confirm the server is running and click Retry Analysis.'
          );
        }
      } finally {
        if (reqId === intelRequestIdRef.current) {
          setIntelLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (activePage === 'intelligence' && !intelResult && !intelLoading && !intelError) {
      void runIntelligenceAnalysis(syncedWards, reports, tanks);
    }
  }, [activePage, intelResult, intelLoading, intelError, runIntelligenceAnalysis, syncedWards, reports, tanks]);

  const handleToggleWatch = useCallback(
    (wardId: string) => {
      const prev = latestWatchedRef.current;
      const next = prev.includes(wardId)
        ? prev.filter((id) => id !== wardId)
        : [...prev, wardId];
      setWatchedWardIds(next);
      if (canSyncCloud && authUser) {
        void saveWorkspacePrefs(authUser.uid, { watchedWardIds: next }).catch((err) => {
          setWatchedWardIds(prev);
          showToast(formatCloudErrorMessage(err, 'Failed to sync watched wards.'));
        });
      }
    },
    [canSyncCloud, authUser, showToast]
  );

  const handleChangeScenario = useCallback(
    (nextScenario: ForecastScenario) => {
      setScenario(nextScenario);
      if (canSyncCloud && authUser) {
        if (scenarioDebounceRef.current !== null) {
          window.clearTimeout(scenarioDebounceRef.current);
        }
        const uid = authUser.uid;
        scenarioDebounceRef.current = window.setTimeout(() => {
          scenarioDebounceRef.current = null;
          void saveWorkspacePrefs(uid, { scenario: nextScenario }).catch((err) => {
            showToast(formatCloudErrorMessage(err, 'Failed to save forecast scenario to cloud.'));
          });
        }, 1100);
      }
    },
    [canSyncCloud, authUser, showToast]
  );

  const handleCreateReport = (payload: {
    wardId: string;
    category: ReportCategory;
    severity: ReportSeverity;
    title: string;
    location: string;
    description: string;
    reporterName: string;
  }) => {
    const ward = syncedWards.find((w) => w.id === payload.wardId) ?? syncedWards[0];
    const ticketNumber = computeNextTicketNumber(reports);
    const jitterX = (Math.random() - 0.5) * 32;
    const jitterY = (Math.random() - 0.5) * 24;
    const newReport: CitizenReport = {
      id: `rep-${Date.now()}`,
      ticketNumber,
      wardId: ward.id,
      wardName: ward.name,
      category: payload.category,
      severity: payload.severity,
      status: 'Open',
      title: payload.title,
      location: payload.location,
      description: payload.description,
      reporterName: payload.reporterName,
      createdAt: new Date().toISOString(),
      assignedCrew: 'Unassigned',
      resolutionNotes: '',
      fieldVerified: false,
      fieldVerifiedBy: null,
      fieldVerifiedAt: null,
      coords: {
        x: Math.round(ward.centroid.x + jitterX),
        y: Math.round(ward.centroid.y + jitterY),
      },
    };
    const updatedReports = [newReport, ...reports];
    setReports(updatedReports);
    if (intelResult) {
      void runIntelligenceAnalysis(syncedWards, updatedReports, tanks);
    }
    if (canSyncCloud && authUser) {
      void createCloudReport(authUser.uid, newReport).catch((err) => {
        showToast(formatCloudErrorMessage(err, 'Failed to save report to Firestore.'));
      });
    }
    showToast(`Ticket ${ticketNumber} submitted as unverified report`);
  };

  const handleToggleFieldVerified = (reportId: string, verified: boolean) => {
    const verifiedBy = verified
      ? authUser?.displayName || authUser?.email || 'Meera Kulkarni (Basin Desk)'
      : null;
    const verifiedAt = verified ? new Date().toISOString() : null;
    const previous = reports;
    const updatedReports = reports.map((r) =>
      r.id === reportId
        ? {
            ...r,
            fieldVerified: verified,
            fieldVerifiedBy: verifiedBy,
            fieldVerifiedAt: verifiedAt,
          }
        : r
    );
    setReports(updatedReports);
    void runIntelligenceAnalysis(syncedWards, updatedReports, tanks);
    if (canSyncCloud && authUser) {
      void updateCloudReportVerification(
        authUser.uid,
        reportId,
        verified,
        verifiedBy,
        verifiedAt
      ).catch((err) => {
        setReports(previous);
        showToast(formatCloudErrorMessage(err, 'Could not update verification in cloud.'));
      });
    }
    showToast(
      verified
        ? 'Field inspection recorded — intelligence re-evaluated'
        : 'Reverted to unverified citizen claim — intelligence re-evaluated'
    );
  };

  const handleUpdateReport = (id: string, patch: Partial<CitizenReport>) => {
    const existing = reports.find((r) => r.id === id);
    if (!existing) return;
    const merged: CitizenReport = { ...existing, ...patch };
    const previous = reports;
    const updatedReports = reports.map((r) => (r.id === id ? merged : r));
    setReports(updatedReports);
    if (intelResult && ('fieldVerified' in patch || 'status' in patch || 'category' in patch)) {
      void runIntelligenceAnalysis(syncedWards, updatedReports, tanks);
    }

    if (canSyncCloud && authUser) {
      const uid = authUser.uid;
      const isVerificationPatch =
        'fieldVerified' in patch || 'fieldVerifiedBy' in patch || 'fieldVerifiedAt' in patch;
      const isWorkflowPatch =
        'status' in patch || 'assignedCrew' in patch || 'resolutionNotes' in patch;

      if (isVerificationPatch) {
        void updateCloudReportVerification(
          uid,
          id,
          Boolean(merged.fieldVerified),
          merged.fieldVerifiedBy ?? null,
          merged.fieldVerifiedAt ?? null
        ).catch((err) => {
          setReports(previous);
          showToast(formatCloudErrorMessage(err, 'Failed to update verification status.'));
        });
      }

      if (isWorkflowPatch) {
        const onlyNotesChanged =
          'resolutionNotes' in patch && !('status' in patch) && !('assignedCrew' in patch);
        if (onlyNotesChanged) {
          const prevTimer = reportNoteTimersRef.current.get(id);
          if (prevTimer !== undefined) window.clearTimeout(prevTimer);
          const nextTimer = window.setTimeout(() => {
            reportNoteTimersRef.current.delete(id);
            void updateCloudReportWorkflow(uid, id, {
              status: merged.status,
              assignedCrew: merged.assignedCrew,
              resolutionNotes: merged.resolutionNotes,
            }).catch((err) => {
              showToast(formatCloudErrorMessage(err, 'Failed to sync resolution notes.'));
            });
          }, 700);
          reportNoteTimersRef.current.set(id, nextTimer);
        } else {
          void updateCloudReportWorkflow(uid, id, {
            status: merged.status,
            assignedCrew: merged.assignedCrew,
            resolutionNotes: merged.resolutionNotes,
          }).catch((err) => {
            setReports(previous);
            showToast(formatCloudErrorMessage(err, 'Failed to update report workflow.'));
          });
        }
      }
    }
  };

  const handleAdvanceReport = (id: string) => {
    const existing = reports.find((r) => r.id === id);
    if (!existing) return;
    const nextMap: Record<ReportStatus, ReportStatus> = {
      Open: 'Assigned',
      Assigned: 'In Progress',
      'In Progress': 'Resolved',
      Resolved: 'Resolved',
    };
    const nextStatus = nextMap[existing.status];
    const nextCrew =
      existing.assignedCrew === 'Unassigned' && nextStatus !== 'Open'
        ? 'Central Maintenance 1'
        : existing.assignedCrew;

    const previous = reports;
    const updatedReports = reports.map((r) =>
      r.id === id ? { ...r, status: nextStatus, assignedCrew: nextCrew } : r
    );
    setReports(updatedReports);
    if (intelResult) {
      void runIntelligenceAnalysis(syncedWards, updatedReports, tanks);
    }
    if (canSyncCloud && authUser) {
      void updateCloudReportWorkflow(authUser.uid, id, {
        status: nextStatus,
        assignedCrew: nextCrew,
        resolutionNotes: existing.resolutionNotes,
      }).catch((err) => {
        setReports(previous);
        showToast(formatCloudErrorMessage(err, 'Failed to advance ticket in Firestore.'));
      });
    }
    showToast('Report workflow status updated');
  };

  const handleDeleteReport = (id: string) => {
    const previous = reports;
    const updatedReports = reports.filter((r) => r.id !== id);
    setReports(updatedReports);
    if (intelResult) {
      void runIntelligenceAnalysis(syncedWards, updatedReports, tanks);
    }
    if (canSyncCloud && authUser) {
      void deleteCloudReport(authUser.uid, id).catch((err) => {
        setReports(previous);
        showToast(formatCloudErrorMessage(err, 'Failed to delete report from Firestore.'));
      });
    }
    showToast(canSyncCloud ? 'Report deleted from cloud workspace' : 'Report removed from local workspace');
  };

  const handleUpdateTank = (tankId: string, patch: Partial<OverheadTank>) => {
    const existing = tanks.find((t) => t.id === tankId);
    if (!existing) return;
    const merged: OverheadTank = { ...existing, ...patch };
    const previous = tanks;
    const updatedTanks = tanks.map((t) => (t.id === tankId ? merged : t));
    setTanks(updatedTanks);
    if (intelResult) {
      const tankByWard = new Map<string, number>();
      updatedTanks.forEach((t) => tankByWard.set(t.wardId, t.levelPct));
      const updatedWards = INITIAL_WARDS.map((w) => {
        const override = tankByWard.get(w.id);
        return override !== undefined ? { ...w, storagePct: override } : w;
      });
      void runIntelligenceAnalysis(updatedWards, reports, updatedTanks);
    }
    if (canSyncCloud && authUser) {
      void updateCloudTank(authUser.uid, tankId, {
        levelPct: merged.levelPct,
        valveMode: merged.valveMode,
        notes: merged.notes,
        lastInspection: merged.lastInspection,
      }).catch((err) => {
        setTanks(previous);
        showToast(formatCloudErrorMessage(err, 'Failed to save tank update to Firestore.'));
      });
    }
    showToast('Tank reading and valve mode saved');
  };

  const handleResetDemoData = () => {
    clearAllPaaniPulseStorage();
    const prevReportIds = latestReportsRef.current.map((r) => r.id);
    const prevTankIds = latestTanksRef.current.map((t) => t.id);
    setReports(INITIAL_REPORTS);
    setTanks(INITIAL_TANKS);
    setWatchedWardIds(['w-09', 'w-13', 'w-08']);
    setScenario(DEFAULT_SCENARIO);
    setIntelResult(null);
    setIntelError(null);
    if (canSyncCloud && authUser) {
      void resetCloudWorkspace(
        authUser.uid,
        prevReportIds,
        prevTankIds,
        INITIAL_REPORTS,
        INITIAL_TANKS,
        ['w-09', 'w-13', 'w-08'],
        DEFAULT_SCENARIO
      )
        .then(() => {
          setCloudNeedsSeed(false);
          showToast('Cloud workspace reset to baseline demo dataset');
        })
        .catch((err) => {
          showToast(formatCloudErrorMessage(err, 'Failed to reset cloud workspace.'));
        });
    } else {
      showToast('Workspace reset to baseline demo dataset');
    }
  };

  const openReportModalForWard = (wardId: string | null) => {
    setReportModalWardId(wardId);
    setReportModalOpen(true);
  };

  const pageMeta = PAGE_TITLES[activePage];

  return (
    <div className="min-h-screen bg-[#060E1A] text-[#EBF3FA]">
      {/* Accessible skip link for keyboard users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#22D3EE] focus:text-[#061224] focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        openReportsCount={openReportsCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenMethodology={() => setMethodologyOpen(true)}
        authUser={
          authUser
            ? {
                displayName: authUser.displayName,
                email: authUser.email,
                photoURL: authUser.photoURL,
              }
            : null
        }
        cloudSynced={cloudSynced}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
      />

      {/* Main Content Shell */}
      <div className="lg:pl-[248px] flex flex-col min-h-screen">
        {/* Clean SaaS Top Bar Contract */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 bg-[#060E1A]/92 backdrop-blur-md hairline-b flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-lg text-[#94A9C3] hover:text-[#F0F6FC] hover:bg-[#11243E]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm sm:text-[15px] font-semibold text-[#F0F6FC] whitespace-nowrap truncate">
                <span className="hidden sm:inline text-[#6B829E] font-medium">PAANIPULSE</span>
                <span className="hidden sm:inline text-[#3F5978]" aria-hidden="true">/</span>
                <span className="truncate">{pageMeta.title}</span>
              </div>
              <p className="hidden md:block text-[11.5px] text-[#6B829E] truncate">
                {DATASET_DISCLOSURE.shortLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openReportModalForWard(null)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#22D3EE] hover:bg-[#67E8F9] text-[#061224] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Report Issue</span>
            </button>
          </div>
        </header>

        {/* Active View Canvas */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 focus:outline-none space-y-5"
        >
          {authUser && !authUser.emailVerified && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/25 px-4 py-3 flex items-center gap-3 text-xs text-amber-200">
              <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>
                Please verify your email address ({authUser.email}) to enable Firestore cloud sync.
              </span>
            </div>
          )}

          {authUser && authUser.emailVerified && cloudSynced && cloudNeedsSeed && (
            <div className="rounded-xl bg-[#0D1F38] border border-[#22D3EE]/25 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#C8D7E8] leading-relaxed">
                <span className="font-semibold text-[#F0F6FC]">Cloud workspace is empty.</span>{' '}
                Load the illustrative Indra–Surya basin demo dataset (14 reports and 12 tanks) into
                your Firestore account to explore cloud-synced workflows.
              </div>
              <button
                type="button"
                disabled={cloudSeeding}
                onClick={() => void handleSeedDemoToCloud()}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#22D3EE] hover:bg-[#67E8F9] disabled:opacity-60 text-[#061224] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{cloudSeeding ? 'Saving...' : 'Save Demo Dataset to Cloud'}</span>
              </button>
            </div>
          )}

          <Suspense fallback={<PageSkeleton />}>
            {activePage === 'overview' && (
              <OverviewPage
                wards={syncedWards}
                reservoirs={INITIAL_RESERVOIRS}
                pipelines={INITIAL_PIPELINES}
                wtps={INITIAL_WTPS}
                tanks={tanks}
                reports={reports}
                watchedWardIds={watchedWardIds}
                onSelectWard={setDrawerWardId}
                onNavigate={setActivePage}
                onAdvanceReport={handleAdvanceReport}
              />
            )}

            {activePage === 'map' && (
              <NetworkMapPage
                wards={syncedWards}
                pipelines={INITIAL_PIPELINES}
                wtps={INITIAL_WTPS}
                tanks={tanks}
                reports={reports}
                selectedWardId={mapSelectedWardId}
                watchedWardIds={watchedWardIds}
                onSelectWard={setMapSelectedWardId}
                onToggleWatch={handleToggleWatch}
                onReportForWard={openReportModalForWard}
              />
            )}

            {activePage === 'quality' && (
              <WaterQualityPage wards={syncedWards} onSelectWard={setDrawerWardId} />
            )}

            {activePage === 'distribution' && (
              <DistributionPage
                reservoirs={INITIAL_RESERVOIRS}
                tanks={tanks}
                wtps={INITIAL_WTPS}
                onUpdateTank={handleUpdateTank}
              />
            )}

            {activePage === 'reports' && (
              <ReportsPage
                reports={reports}
                onOpenNewReport={() => openReportModalForWard(null)}
                onUpdateReport={handleUpdateReport}
                onDeleteReport={handleDeleteReport}
                onViewOnMap={(wardId) => {
                  setMapSelectedWardId(wardId);
                  setActivePage('map');
                }}
              />
            )}

            {activePage === 'intelligence' && (
              <IntelligencePage
                result={intelResult}
                loading={intelLoading}
                error={intelError}
                onRerunAnalysis={() => void runIntelligenceAnalysis(syncedWards, reports, tanks)}
                onToggleFieldVerified={handleToggleFieldVerified}
                onSelectWard={setDrawerWardId}
                onLocateWardOnMap={(wardId) => {
                  setMapSelectedWardId(wardId);
                  setActivePage('map');
                }}
              />
            )}

            {activePage === 'forecast' && (
              <ForecastPage
                wards={syncedWards}
                reservoirs={INITIAL_RESERVOIRS}
                scenario={scenario}
                onChangeScenario={handleChangeScenario}
                onSelectWard={setDrawerWardId}
              />
            )}
          </Suspense>
        </main>

        {/* Quiet Footer */}
        <footer className="px-4 sm:px-6 lg:px-8 py-4 hairline-t text-[11.5px] text-[#6B829E] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            PAANIPULSE · Illustrative civic water intelligence demo dataset (not live telemetry).
          </div>
          <button
            type="button"
            onClick={() => setMethodologyOpen(true)}
            className="text-[#8FA8C4] hover:text-[#67E8F9] transition-colors text-left sm:text-right whitespace-nowrap"
          >
            Data transparency &amp; methodology
          </button>
        </footer>
      </div>

      {/* Ward Inspector Slide-over */}
      <WardInspectorDrawer
        ward={drawerWard}
        wtp={INITIAL_WTPS.find((w) => w.id === drawerWard?.assignedWtpId)}
        reports={reports}
        isWatched={drawerWard ? watchedWardIds.includes(drawerWard.id) : false}
        onToggleWatch={handleToggleWatch}
        onClose={() => setDrawerWardId(null)}
        onReportForWard={(wardId) => {
          setDrawerWardId(null);
          openReportModalForWard(wardId);
        }}
        onOpenReportsPage={() => setActivePage('reports')}
      />

      {/* Submit Issue Modal */}
      <ReportIssueModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        wards={syncedWards}
        defaultWardId={reportModalWardId}
        onSubmit={handleCreateReport}
      />

      {/* Data Transparency Modal */}
      <DataMethodologyModal
        open={methodologyOpen}
        onClose={() => setMethodologyOpen(false)}
        onResetDemoData={handleResetDemoData}
      />

      {/* Subtle Action Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#0E243F] border border-[#22D3EE]/40 text-xs font-medium text-[#F0F6FC] shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
