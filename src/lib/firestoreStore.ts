import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { CitizenReport, ForecastScenario, OverheadTank } from '../types/water';
import { OperationType, db, handleFirestoreError } from './firebase';

function clampNum(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function clampStr(v: string | null | undefined, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function sanitizeTicket(v: string): string {
  const cleaned = v.trim();
  return /^PP-[0-9]{1,8}$/.test(cleaned) ? cleaned : `PP-${Math.floor(Math.random() * 9000 + 1000)}`;
}

function sanitizeId(v: string): string {
  const cleaned = v.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `doc-${Date.now()}`;
}

export async function ensureUserWorkspaceDoc(
  uid: string,
  defaults: { watchedWardIds: string[]; scenario: ForecastScenario }
): Promise<boolean> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        watchedWardIds: defaults.watchedWardIds.slice(0, 20),
        populationGrowthPct: clampNum(defaults.scenario.populationGrowthPct, 0, 10),
        rainfallAnomalyPct: clampNum(defaults.scenario.rainfallAnomalyPct, -35, 25),
        leakRecoveryPct: clampNum(defaults.scenario.leakRecoveryPct, 0, 50),
        demoSeeded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return false;
    }
    return Boolean(snap.data()?.demoSeeded);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveWorkspacePrefs(
  uid: string,
  patch: { watchedWardIds?: string[]; scenario?: ForecastScenario }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.watchedWardIds !== undefined) {
      payload.watchedWardIds = patch.watchedWardIds.slice(0, 20);
    }
    if (patch.scenario !== undefined) {
      payload.populationGrowthPct = clampNum(patch.scenario.populationGrowthPct, 0, 10);
      payload.rainfallAnomalyPct = clampNum(patch.scenario.rainfallAnomalyPct, -35, 25);
      payload.leakRecoveryPct = clampNum(patch.scenario.leakRecoveryPct, 0, 50);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedDemoDatasetToCloud(
  uid: string,
  reports: CitizenReport[],
  tanks: OverheadTank[],
  watchedWardIds: string[],
  scenario: ForecastScenario
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const workspaceRef = doc(db, 'users', uid);
    const workspaceSnap = await getDoc(workspaceRef);
    const batch = writeBatch(db);

    if (workspaceSnap.exists()) {
      batch.update(workspaceRef, {
        watchedWardIds: watchedWardIds.slice(0, 20),
        populationGrowthPct: clampNum(scenario.populationGrowthPct, 0, 10),
        rainfallAnomalyPct: clampNum(scenario.rainfallAnomalyPct, -35, 25),
        leakRecoveryPct: clampNum(scenario.leakRecoveryPct, 0, 50),
        demoSeeded: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(workspaceRef, {
        ownerId: uid,
        watchedWardIds: watchedWardIds.slice(0, 20),
        populationGrowthPct: clampNum(scenario.populationGrowthPct, 0, 10),
        rainfallAnomalyPct: clampNum(scenario.rainfallAnomalyPct, -35, 25),
        leakRecoveryPct: clampNum(scenario.leakRecoveryPct, 0, 50),
        demoSeeded: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const r of reports) {
      const id = sanitizeId(r.id);
      const ref = doc(collection(db, 'users', uid, 'reports'), id);
      batch.set(ref, {
        ownerId: uid,
        ticketNumber: sanitizeTicket(r.ticketNumber),
        wardId: sanitizeId(r.wardId),
        wardName: clampStr(r.wardName, 80),
        category: r.category,
        severity: r.severity,
        status: r.status,
        title: clampStr(r.title, 200) || 'Water issue report',
        location: clampStr(r.location, 200) || 'Unspecified landmark',
        description: clampStr(r.description, 600),
        reporterName: clampStr(r.reporterName, 100),
        assignedCrew: clampStr(r.assignedCrew, 80) || 'Unassigned',
        resolutionNotes: clampStr(r.resolutionNotes, 600),
        coordX: clampNum(r.coords.x, -1000, 5000),
        coordY: clampNum(r.coords.y, -1000, 5000),
        fieldVerified: Boolean(r.fieldVerified),
        fieldVerifiedBy: r.fieldVerifiedBy ? clampStr(r.fieldVerifiedBy, 100) : null,
        fieldVerifiedAt: r.fieldVerifiedAt ? clampStr(r.fieldVerifiedAt, 64) : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const t of tanks) {
      const id = sanitizeId(t.id);
      const ref = doc(collection(db, 'users', uid, 'tanks'), id);
      batch.set(ref, {
        ownerId: uid,
        name: clampStr(t.name, 80),
        wardId: sanitizeId(t.wardId),
        wardName: clampStr(t.wardName, 80),
        zone: t.zone,
        capacityMl: clampNum(t.capacityMl, 0.1, 500),
        levelPct: clampNum(t.levelPct, 0, 100),
        inflowLps: clampNum(t.inflowLps, 0, 5000),
        outflowLps: clampNum(t.outflowLps, 0, 5000),
        valveMode: t.valveMode,
        nextScheduledAction: clampStr(t.nextScheduledAction, 120),
        lastInspection: clampStr(t.lastInspection, 32),
        notes: clampStr(t.notes, 400),
        x: clampNum(t.x, -1000, 5000),
        y: clampNum(t.y, -1000, 5000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetCloudWorkspace(
  uid: string,
  existingReportIds: string[],
  existingTankIds: string[],
  reports: CitizenReport[],
  tanks: OverheadTank[],
  watchedWardIds: string[],
  scenario: ForecastScenario
): Promise<void> {
  const path = `users/${uid}`;
  try {
    if (existingReportIds.length > 0 || existingTankIds.length > 0) {
      const delBatch = writeBatch(db);
      for (const rId of existingReportIds) {
        delBatch.delete(doc(db, 'users', uid, 'reports', sanitizeId(rId)));
      }
      for (const tId of existingTankIds) {
        delBatch.delete(doc(db, 'users', uid, 'tanks', sanitizeId(tId)));
      }
      await delBatch.commit();
    }
    await seedDemoDatasetToCloud(uid, reports, tanks, watchedWardIds, scenario);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createCloudReport(uid: string, report: CitizenReport): Promise<void> {
  const id = sanitizeId(report.id);
  const path = `users/${uid}/reports/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'reports', id), {
      ownerId: uid,
      ticketNumber: sanitizeTicket(report.ticketNumber),
      wardId: sanitizeId(report.wardId),
      wardName: clampStr(report.wardName, 80),
      category: report.category,
      severity: report.severity,
      status: report.status,
      title: clampStr(report.title, 200) || 'Water issue report',
      location: clampStr(report.location, 200) || 'Unspecified landmark',
      description: clampStr(report.description, 600),
      reporterName: clampStr(report.reporterName, 100),
      assignedCrew: clampStr(report.assignedCrew, 80) || 'Unassigned',
      resolutionNotes: clampStr(report.resolutionNotes, 600),
      coordX: clampNum(report.coords.x, -1000, 5000),
      coordY: clampNum(report.coords.y, -1000, 5000),
      fieldVerified: false, // New citizen reports always start unverified
      fieldVerifiedBy: null,
      fieldVerifiedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudReportWorkflow(
  uid: string,
  reportId: string,
  patch: Pick<CitizenReport, 'status' | 'assignedCrew' | 'resolutionNotes'>
): Promise<void> {
  const id = sanitizeId(reportId);
  const path = `users/${uid}/reports/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'reports', id), {
      status: patch.status,
      assignedCrew: clampStr(patch.assignedCrew, 80) || 'Unassigned',
      resolutionNotes: clampStr(patch.resolutionNotes, 600),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudReportVerification(
  uid: string,
  reportId: string,
  verified: boolean,
  verifiedBy: string | null,
  verifiedAt: string | null
): Promise<void> {
  const id = sanitizeId(reportId);
  const path = `users/${uid}/reports/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'reports', id), {
      fieldVerified: verified,
      fieldVerifiedBy: verifiedBy ? clampStr(verifiedBy, 100) : null,
      fieldVerifiedAt: verifiedAt ? clampStr(verifiedAt, 64) : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudReport(uid: string, reportId: string): Promise<void> {
  const id = sanitizeId(reportId);
  const path = `users/${uid}/reports/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reports', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCloudTank(
  uid: string,
  tankId: string,
  patch: Pick<OverheadTank, 'levelPct' | 'valveMode' | 'notes' | 'lastInspection'>
): Promise<void> {
  const id = sanitizeId(tankId);
  const path = `users/${uid}/tanks/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tanks', id), {
      levelPct: clampNum(patch.levelPct, 0, 100),
      valveMode: patch.valveMode,
      notes: clampStr(patch.notes, 400),
      lastInspection: clampStr(patch.lastInspection, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
