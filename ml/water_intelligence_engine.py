#!/usr/bin/env python3
"""
PAANIPULSE Water Intelligence Engine
====================================

Capabilities:
  1. Recurring shortage report detection (spatio-temporal clustering).
  2. Unusual pattern / anomaly detection across ward hydraulic & quality vectors.
  3. Explainable Area Reliability Scores (0-100) with transparent weighted factors.
  4. Evidence Confidence scoring based on corroboration, recency, and field verification.
  5. Strict Leak Verification Gate:
       NEVER classifies an unverified resident report as a confirmed water leakage.

Runtime Strategy:
  - Uses Scikit-learn (IsolationForest, DBSCAN, StandardScaler) and NumPy when available.
  - Falls back cleanly to deterministic pure-Python statistical equivalents when
    third-party ML packages are unavailable in minimal runtimes, and explicitly
    reports the active runtime in the JSON response (`engineMode`).

Input : JSON payload via stdin containing `wards`, `reports`, and `tanks`.
Output: Structured JSON result via stdout.
"""

from __future__ import annotations

import json
import math
import statistics
import sys
from datetime import datetime, timezone
from typing import Any, Dict, List, Tuple

try:
    import numpy as np  # type: ignore
    from sklearn.cluster import DBSCAN  # type: ignore
    from sklearn.ensemble import IsolationForest  # type: ignore
    from sklearn.preprocessing import StandardScaler  # type: ignore

    HAS_SKLEARN = True
    SKLEARN_VERSION = getattr(__import__("sklearn"), "__version__", "installed")
except Exception:
    HAS_SKLEARN = False
    SKLEARN_VERSION = None


# Categories treated as potential shortage / supply-disruption signals
SHORTAGE_CATEGORIES = {"Low Pressure", "Overflow", "Valve Fault"}
LEAK_KEYWORDS = ("leak", "seep", "rupture", "burst", "pipe", "ooz", "trickle", "joint")


def _safe_float(val: Any, default: float = 0.0) -> float:
    try:
        num = float(val)
        return num if math.isfinite(num) else default
    except Exception:
        return default


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _parse_iso(ts: str) -> datetime:
    try:
        normalized = ts.replace("Z", "+00:00")
        dt = datetime.fromisoformat(normalized)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return datetime.now(timezone.utc)


def _is_leak_report(report: Dict[str, Any]) -> bool:
    category = str(report.get("category", "")).strip().lower()
    if category == "pipe leak":
        return True
    text = f"{report.get('title', '')} {report.get('description', '')}".lower()
    return any(kw in text for kw in ("leak", "rupture", "burst", "seepage"))


def _is_shortage_report(report: Dict[str, Any]) -> bool:
    category = str(report.get("category", "")).strip()
    if category in ("Low Pressure", "Valve Fault"):
        return True
    text = f"{report.get('title', '')} {report.get('description', '')}".lower()
    return any(kw in text for kw in ("shortage", "no water", "trickle", "low pressure", "low head", "dry tap"))


def _confidence_tier(score: float) -> str:
    if score >= 75:
        return "High"
    if score >= 50:
        return "Moderate"
    return "Low"


def _reliability_band(score: float) -> str:
    if score >= 80:
        return "Reliable"
    if score >= 62:
        return "Watch"
    return "At Risk"


# ---------------------------------------------------------------------------
# 1. Recurring Shortage Report Detection (DBSCAN / Spatio-Temporal Fallback)
# ---------------------------------------------------------------------------

def detect_recurring_shortages(
    wards_by_id: Dict[str, Dict[str, Any]],
    reports: List[Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], str]:
    shortage_reports = [r for r in reports if _is_shortage_report(r)]
    clusters: List[Dict[str, Any]] = []
    if not shortage_reports:
        return clusters, "sklearn-dbscan" if HAS_SKLEARN else "stdlib-spatiotemporal"

    # Group by ward first to preserve administrative accountability, then cluster in space-time
    by_ward: Dict[str, List[Dict[str, Any]]] = {}
    for rep in shortage_reports:
        wid = str(rep.get("wardId", ""))
        if wid in wards_by_id:
            by_ward.setdefault(wid, []).append(rep)

    method_used = "sklearn-dbscan" if HAS_SKLEARN else "stdlib-spatiotemporal"

    for wid, w_reports in by_ward.items():
        if len(w_reports) < 2:
            continue

        ward = wards_by_id[wid]
        timestamps = [_parse_iso(str(r.get("createdAt", ""))) for r in w_reports]
        t_min = min(timestamps)

        # Build feature matrix: [normalized_x, normalized_y, normalized_days]
        features: List[List[float]] = []
        for r, dt in zip(w_reports, timestamps):
            coords = r.get("coords") or ward.get("centroid") or {"x": 0, "y": 0}
            days = (dt - t_min).total_seconds() / 86400.0
            features.append([
                _safe_float(coords.get("x")) / 48.0,   # ~48 px spatial tolerance
                _safe_float(coords.get("y")) / 48.0,
                days / 4.5,                             # ~4.5 day temporal tolerance
            ])

        labels: List[int]
        if HAS_SKLEARN and len(features) >= 2:
            arr = np.array(features, dtype=float)
            clustering = DBSCAN(eps=1.65, min_samples=2).fit(arr)
            labels = [int(lbl) for lbl in clustering.labels_]
        else:
            # Pure-Python connected-component clustering equivalent to DBSCAN(eps=1.65, min_samples=2)
            n = len(features)
            parent = list(range(n))

            def find(i: int) -> int:
                while parent[i] != i:
                    parent[i] = parent[parent[i]]
                    i = parent[i]
                return i

            def union(i: int, j: int) -> None:
                ri, rj = find(i), find(j)
                if ri != rj:
                    parent[ri] = rj

            for i in range(n):
                for j in range(i + 1, n):
                    dist = math.sqrt(sum((features[i][k] - features[j][k]) ** 2 for k in range(3)))
                    if dist <= 1.65:
                        union(i, j)

            groups: Dict[int, List[int]] = {}
            for idx in range(n):
                groups.setdefault(find(idx), []).append(idx)

            labels = [-1] * n
            cid = 0
            for members in groups.values():
                if len(members) >= 2:
                    for m in members:
                        labels[m] = cid
                    cid += 1

        # Assemble clusters
        grouped: Dict[int, List[Tuple[Dict[str, Any], datetime]]] = {}
        for r, dt, lbl in zip(w_reports, timestamps, labels):
            if lbl >= 0:
                grouped.setdefault(lbl, []).append((r, dt))

        for lbl, items in grouped.items():
            items.sort(key=lambda x: x[1])
            count = len(items)
            verified_count = sum(1 for r, _ in items if bool(r.get("fieldVerified", False)))
            open_count = sum(1 for r, _ in items if str(r.get("status", "")) != "Resolved")
            span_days = max(0.2, (items[-1][1] - items[0][1]).total_seconds() / 86400.0)

            # Hydraulic corroboration (low pressure, low storage, or high outage risk)
            pressure = _safe_float(ward.get("pressureBar"), 2.0)
            storage = _safe_float(ward.get("storagePct"), 65.0)
            corroborated_signals: List[str] = ["Resident Reports"]
            corroboration_pts = 0
            if pressure < 1.7:
                corroborated_signals.append(f"Low pressure ({pressure:.2f} bar)")
                corroboration_pts += 26
            if storage < 55:
                corroborated_signals.append(f"Low storage ({storage:.0f}%)")
                corroboration_pts += 18
            if verified_count > 0:
                corroborated_signals.append(f"{verified_count} field-verified ticket(s)")
                corroboration_pts += min(28, verified_count * 18)

            base_conf = 24 + min(26, count * 8) + corroboration_pts
            # Cap confidence if zero hydraulic corroboration AND zero field verification
            if verified_count == 0 and pressure >= 1.7 and storage >= 55:
                base_conf = min(base_conf, 46)
            conf_score = round(_clamp(base_conf, 18, 96))

            severity = "High" if (count >= 3 or (pressure < 1.4 and count >= 2)) else "Moderate"

            clusters.append({
                "id": f"cl-{wid}-{lbl}",
                "wardId": wid,
                "wardCode": ward.get("code", wid),
                "wardName": ward.get("name", wid),
                "zone": ward.get("zone", ""),
                "reportCount": count,
                "openCount": open_count,
                "verifiedCount": verified_count,
                "spanDays": round(span_days, 1),
                "ticketNumbers": [str(r.get("ticketNumber", "")) for r, _ in items],
                "severity": severity,
                "evidenceConfidence": conf_score,
                "confidenceTier": _confidence_tier(conf_score),
                "evidenceSources": corroborated_signals,
                "explanation": (
                    f"{count} shortage or low-pressure reports clustered in {ward.get('name', wid)} "
                    f"within {span_days:.1f} days"
                    + (
                        f", corroborated by {pressure:.2f} bar modeled pressure."
                        if pressure < 1.7
                        else "; awaiting hydraulic or field verification."
                    )
                ),
                "recommendedAction": (
                    "Prioritize pressure-logger check and booster valve inspection along feeder lane."
                    if pressure < 1.7 or verified_count > 0
                    else "Dispatch mobile pressure check before scheduling trunk repair."
                ),
            })

    clusters.sort(key=lambda c: (-c["reportCount"], -c["evidenceConfidence"]))
    return clusters, method_used


# ---------------------------------------------------------------------------
# 2. Unusual Pattern / Anomaly Detection (IsolationForest / Robust Z-Score)
# ---------------------------------------------------------------------------

def detect_anomalies(
    wards: List[Dict[str, Any]],
    reports_by_ward: Dict[str, List[Dict[str, Any]]],
) -> Tuple[Dict[str, Dict[str, Any]], str]:
    if not wards:
        return {}, "sklearn-isolation-forest" if HAS_SKLEARN else "stdlib-robust-zscore"

    # 6-feature multivariate vector per ward
    feature_names = [
        "pressureBar",
        "leakLossPct",
        "wqi",
        "storagePct",
        "turbidity",
        "reportDensity",
    ]
    raw_matrix: List[List[float]] = []
    for w in wards:
        wid = str(w.get("id", ""))
        w_reps = reports_by_ward.get(wid, [])
        pop_k = max(1.0, _safe_float(w.get("population"), 100000.0) / 1000.0)
        report_density = (len(w_reps) / pop_k) * 100.0
        turb = _safe_float((w.get("quality") or {}).get("turbidity"), 0.5)
        raw_matrix.append([
            _safe_float(w.get("pressureBar"), 2.0),
            _safe_float(w.get("leakLossPct"), 18.0),
            _safe_float(w.get("wqi"), 80.0),
            _safe_float(w.get("storagePct"), 65.0),
            turb,
            report_density,
        ])

    # Compute column medians and MADs for human-readable driver explanations
    col_medians: List[float] = []
    col_mads: List[float] = []
    for c_idx in range(len(feature_names)):
        vals = [row[c_idx] for row in raw_matrix]
        med = statistics.median(vals)
        abs_devs = [abs(v - med) for v in vals]
        mad = statistics.median(abs_devs) or (statistics.pstdev(vals) or 1.0)
        col_medians.append(med)
        col_mads.append(mad)

    # Anomaly scores scaled 0..100 (higher = more unusual)
    anomaly_scores: List[float]
    flagged: List[bool]
    if HAS_SKLEARN and len(raw_matrix) >= 6:
        arr = np.array(raw_matrix, dtype=float)
        scaler = StandardScaler()
        scaled = scaler.fit_transform(arr)
        iso = IsolationForest(
            n_estimators=150,
            contamination=0.22,
            random_state=42,
        )
        preds = iso.fit_predict(scaled)
        raw_decision = iso.decision_function(scaled)  # lower = more anomalous
        d_min = float(np.min(raw_decision))
        d_max = float(np.max(raw_decision))
        span = max(1e-6, d_max - d_min)
        anomaly_scores = [round(_clamp(((d_max - float(s)) / span) * 100.0, 4.0, 99.0), 1) for s in raw_decision]
        flagged = [int(p) == -1 for p in preds]
        method_used = "sklearn-isolation-forest"
    else:
        # Robust modified Z-score multivariate distance (pure Python equivalent)
        raw_dists: List[float] = []
        for row in raw_matrix:
            sq = 0.0
            for c_idx, val in enumerate(row):
                mod_z = 0.6745 * (val - col_medians[c_idx]) / col_mads[c_idx]
                sq += mod_z * mod_z
            raw_dists.append(math.sqrt(sq / len(row)))
        d_min = min(raw_dists)
        d_max = max(raw_dists)
        span = max(1e-6, d_max - d_min)
        anomaly_scores = [round(_clamp(((d - d_min) / span) * 92.0 + 6.0, 4.0, 99.0), 1) for d in raw_dists]
        flagged = [s >= 64.0 for s in anomaly_scores]
        method_used = "stdlib-robust-zscore"

    labels_meta = [
        ("Pressure", "bar", True),      # True = low is bad
        ("NRW Leak Loss", "%", False),  # False = high is bad
        ("Water Quality WQI", "", True),
        ("Tank Storage", "%", True),
        ("Turbidity", "NTU", False),
        ("Report Rate", "/100k", False),
    ]

    result_by_ward: Dict[str, Dict[str, Any]] = {}
    for idx, w in enumerate(wards):
        wid = str(w.get("id", ""))
        row = raw_matrix[idx]
        drivers: List[Dict[str, Any]] = []
        for c_idx, val in enumerate(row):
            med = col_medians[c_idx]
            mad = col_mads[c_idx]
            z = 0.6745 * (val - med) / mad
            name, unit, low_is_bad = labels_meta[c_idx]
            is_bad_dir = (z < -0.95) if low_is_bad else (z > 0.95)
            if is_bad_dir:
                delta = val - med
                pct_delta = (delta / med * 100.0) if abs(med) > 1e-5 else 0.0
                drivers.append({
                    "feature": name,
                    "value": round(val, 2),
                    "baselineMedian": round(med, 2),
                    "unit": unit,
                    "deviationZ": round(abs(z), 2),
                    "summary": (
                        f"{name} {val:.2f}{(' ' + unit) if unit else ''} "
                        f"vs {med:.2f} median ({pct_delta:+.0f}%)"
                    ),
                })

        drivers.sort(key=lambda d: -d["deviationZ"])
        result_by_ward[wid] = {
            "wardId": wid,
            "anomalyScore": anomaly_scores[idx],
            "isAnomaly": bool(flagged[idx]),
            "drivers": drivers[:3],
            "method": method_used,
        }

    return result_by_ward, method_used


# ---------------------------------------------------------------------------
# 3. Explainable Area Reliability Score + Evidence Confidence
# ---------------------------------------------------------------------------

def compute_reliability_and_confidence(
    wards: List[Dict[str, Any]],
    reports_by_ward: Dict[str, List[Dict[str, Any]]],
    tanks_by_ward: Dict[str, Dict[str, Any]],
    anomalies_by_ward: Dict[str, Dict[str, Any]],
    clusters_by_ward: Dict[str, List[Dict[str, Any]]],
) -> List[Dict[str, Any]]:
    results: List[Dict[str, Any]] = []

    for w in wards:
        wid = str(w.get("id", ""))
        w_reps = reports_by_ward.get(wid, [])
        w_clusters = clusters_by_ward.get(wid, [])
        w_tank = tanks_by_ward.get(wid)
        w_anom = anomalies_by_ward.get(wid, {"anomalyScore": 0, "isAnomaly": False, "drivers": []})

        pressure = _safe_float(w.get("pressureBar"), 2.0)
        wqi = _safe_float(w.get("wqi"), 80.0)
        leak_loss = _safe_float(w.get("leakLossPct"), 18.0)
        storage = _safe_float(w.get("storagePct"), 65.0)
        open_shortages = sum(
            1 for r in w_reps if _is_shortage_report(r) and str(r.get("status", "")) != "Resolved"
        )
        cluster_penalty = sum(c["reportCount"] * 6 for c in w_clusters)

        # Normalized 0..100 factor scores
        f_pressure = _clamp(((pressure - 0.8) / 1.8) * 100.0, 0.0, 100.0)
        f_continuity = _clamp(100.0 - open_shortages * 14.0 - cluster_penalty, 10.0, 100.0)
        f_quality = _clamp(((wqi - 50.0) / 48.0) * 100.0, 0.0, 100.0)
        f_efficiency = _clamp(((40.0 - leak_loss) / 30.0) * 100.0, 0.0, 100.0)
        f_storage = _clamp(((storage - 15.0) / 75.0) * 100.0, 0.0, 100.0)

        # Transparent fixed weights summing to 1.00
        factors = [
            {
                "key": "pressure",
                "label": "Pressure Stability",
                "weightPct": 25,
                "rawScore": round(f_pressure, 1),
                "contribution": round(f_pressure * 0.25, 1),
                "detail": f"{pressure:.2f} bar modeled mean",
            },
            {
                "key": "continuity",
                "label": "Supply Continuity",
                "weightPct": 25,
                "rawScore": round(f_continuity, 1),
                "contribution": round(f_continuity * 0.25, 1),
                "detail": f"{open_shortages} open shortage report(s), {len(w_clusters)} cluster(s)",
            },
            {
                "key": "quality",
                "label": "Water Quality (WQI)",
                "weightPct": 20,
                "rawScore": round(f_quality, 1),
                "contribution": round(f_quality * 0.20, 1),
                "detail": f"{int(round(wqi))} / 100 composite index",
            },
            {
                "key": "efficiency",
                "label": "Distribution Efficiency",
                "weightPct": 15,
                "rawScore": round(f_efficiency, 1),
                "contribution": round(f_efficiency * 0.15, 1),
                "detail": f"{leak_loss:.1f}% estimated NRW loss",
            },
            {
                "key": "storage",
                "label": "Storage Headroom",
                "weightPct": 15,
                "rawScore": round(f_storage, 1),
                "contribution": round(f_storage * 0.15, 1),
                "detail": f"{int(round(storage))}% reserve level",
            },
        ]

        total_score = round(_clamp(sum(f["contribution"] for f in factors), 0.0, 100.0), 1)

        # Evidence Confidence (0..100) — explicitly lowers confidence when data relies
        # purely on unverified citizen reports without tank/field corroboration
        verified_reps = sum(1 for r in w_reps if bool(r.get("fieldVerified", False)))
        unverified_reps = len(w_reps) - verified_reps
        sample_label = str(w.get("lastSampleDate", ""))
        recent_sample = "104" in sample_label

        conf_pts = 44  # Baseline modeled hydraulic profile
        evidence_notes: List[str] = ["Modeled hydraulic baseline"]
        if recent_sample:
            conf_pts += 16
            evidence_notes.append("Latest lab sample set (#104)")
        else:
            conf_pts += 6
            evidence_notes.append("Older lab sample set")

        if w_tank is not None:
            conf_pts += 14
            evidence_notes.append(f"Overhead tank reading ({w_tank.get('name', 'ESR')})")

        if verified_reps > 0:
            conf_pts += min(22, verified_reps * 14)
            evidence_notes.append(f"{verified_reps} field-verified report(s)")

        if unverified_reps > 0 and verified_reps == 0:
            conf_pts -= min(16, unverified_reps * 6)
            evidence_notes.append(f"{unverified_reps} unverified resident report(s) reduce confidence")

        conf_score = int(round(_clamp(conf_pts, 25, 96)))

        results.append({
            "wardId": wid,
            "wardCode": w.get("code", wid),
            "wardName": w.get("name", wid),
            "zone": w.get("zone", ""),
            "reliabilityScore": total_score,
            "reliabilityBand": _reliability_band(total_score),
            "evidenceConfidence": conf_score,
            "confidenceTier": _confidence_tier(conf_score),
            "evidenceNotes": evidence_notes,
            "factors": factors,
            "anomalyScore": w_anom["anomalyScore"],
            "isAnomaly": w_anom["isAnomaly"],
            "anomalyDrivers": w_anom["drivers"],
            "openReportsCount": sum(1 for r in w_reps if str(r.get("status", "")) != "Resolved"),
            "verifiedReportsCount": verified_reps,
            "unverifiedReportsCount": unverified_reps,
            "recurringClusterCount": len(w_clusters),
        })

    results.sort(key=lambda r: r["reliabilityScore"])
    return results


# ---------------------------------------------------------------------------
# 4. Strict Leak Verification Gate
# ---------------------------------------------------------------------------

def evaluate_leak_verification_gate(
    wards_by_id: Dict[str, Dict[str, Any]],
    reports: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    HARD SAFETY INVARIANT:
    Never classify an unverified resident report as a confirmed water leakage.
    A report may only carry classification 'Field-Confirmed Leakage' when
    `fieldVerified` is explicitly True.
    """
    evaluations: List[Dict[str, Any]] = []
    for r in reports:
        if not _is_leak_report(r):
            continue

        wid = str(r.get("wardId", ""))
        ward = wards_by_id.get(wid, {})
        pressure = _safe_float(ward.get("pressureBar"), 2.0)
        leak_loss = _safe_float(ward.get("leakLossPct"), 18.0)
        field_verified = bool(r.get("fieldVerified", False))

        evidence_sources: List[str] = ["Resident Report"]
        hydraulic_support = False
        if pressure < 1.55:
            evidence_sources.append(f"Low pressure ({pressure:.2f} bar)")
            hydraulic_support = True
        if leak_loss >= 26.0:
            evidence_sources.append(f"Elevated NRW ({leak_loss:.1f}%)")
            hydraulic_support = True

        if field_verified:
            verified_by = str(r.get("fieldVerifiedBy") or "Field Engineer")
            evidence_sources.append(f"Field Verified ({verified_by})")
            classification = "Field-Confirmed Leakage"
            is_confirmed = True
            confidence = 92 if hydraulic_support else 84
            held_by_gate = False
            rationale = (
                "Explicit field inspection recorded; confirmed as a verified pipe leakage."
            )
        elif hydraulic_support:
            classification = "Corroborated Signal · Pending Field Check"
            is_confirmed = False
            confidence = 62
            held_by_gate = True
            rationale = (
                "Resident claim aligns with modeled hydraulic stress, but remains unconfirmed "
                "until a field crew inspects the site."
            )
        else:
            classification = "Unverified Leak Claim"
            is_confirmed = False
            confidence = 28
            held_by_gate = True
            rationale = (
                "No field inspection or hydraulic anomaly corroborates this report. Held as an "
                "unverified citizen claim — never labeled as confirmed leakage."
            )

        evaluations.append({
            "reportId": str(r.get("id", "")),
            "ticketNumber": str(r.get("ticketNumber", "")),
            "wardId": wid,
            "wardName": ward.get("name", str(r.get("wardName", ""))),
            "title": str(r.get("title", "")),
            "category": str(r.get("category", "")),
            "status": str(r.get("status", "Open")),
            "fieldVerified": field_verified,
            "fieldVerifiedBy": r.get("fieldVerifiedBy") or None,
            "fieldVerifiedAt": r.get("fieldVerifiedAt") or None,
            "classification": classification,
            "isConfirmedLeak": is_confirmed,
            "heldBySafetyGate": held_by_gate,
            "evidenceConfidence": confidence,
            "confidenceTier": _confidence_tier(confidence),
            "evidenceSources": evidence_sources,
            "rationale": rationale,
        })

    # Show unverified claims held at the gate first for reviewer attention
    evaluations.sort(key=lambda e: (e["isConfirmedLeak"], -e["evidenceConfidence"]))
    return evaluations


def run_analysis(payload: Dict[str, Any]) -> Dict[str, Any]:
    wards = payload.get("wards") or []
    reports = payload.get("reports") or []
    tanks = payload.get("tanks") or []

    wards_by_id = {str(w.get("id", "")): w for w in wards}
    tanks_by_ward = {str(t.get("wardId", "")): t for t in tanks}
    reports_by_ward: Dict[str, List[Dict[str, Any]]] = {}
    for rep in reports:
        wid = str(rep.get("wardId", ""))
        reports_by_ward.setdefault(wid, []).append(rep)

    clusters, cluster_method = detect_recurring_shortages(wards_by_id, reports)
    clusters_by_ward: Dict[str, List[Dict[str, Any]]] = {}
    for c in clusters:
        clusters_by_ward.setdefault(c["wardId"], []).append(c)

    anomalies_by_ward, anomaly_method = detect_anomalies(wards, reports_by_ward)
    ward_scores = compute_reliability_and_confidence(
        wards, reports_by_ward, tanks_by_ward, anomalies_by_ward, clusters_by_ward
    )
    leak_gate = evaluate_leak_verification_gate(wards_by_id, reports)

    mean_reliability = (
        round(sum(w["reliabilityScore"] for w in ward_scores) / len(ward_scores), 1)
        if ward_scores
        else 0.0
    )
    mean_confidence = (
        round(sum(w["evidenceConfidence"] for w in ward_scores) / len(ward_scores), 1)
        if ward_scores
        else 0.0
    )
    anomaly_count = sum(1 for w in ward_scores if w["isAnomaly"])
    held_leak_claims = sum(1 for l in leak_gate if l["heldBySafetyGate"])
    confirmed_leaks = sum(1 for l in leak_gate if l["isConfirmedLeak"])

    # Hard assertion guaranteeing safety invariant before returning output
    for item in leak_gate:
        if not item["fieldVerified"] and item["isConfirmedLeak"]:
            raise RuntimeError("Safety invariant violated: unverified report marked confirmed leak.")

    return {
        "engineMode": "python-sklearn" if HAS_SKLEARN else "python-stdlib",
        "pythonVersion": sys.version.split(" ")[0],
        "sklearnVersion": SKLEARN_VERSION,
        "methods": {
            "shortageClustering": cluster_method,
            "anomalyDetection": anomaly_method,
            "reliabilityScoring": "weighted-additive-explainable-v1",
            "leakGate": "strict-field-verification-required",
        },
        "safetyInvariant": {
            "id": "unverified_never_confirmed_leak",
            "label": "Unverified resident reports are never classified as confirmed water leakage.",
            "verified": True,
        },
        "analyzedAt": datetime.now(timezone.utc).isoformat(),
        "summary": {
            "recurringClusterCount": len(clusters),
            "anomalyWardCount": anomaly_count,
            "meanReliabilityScore": mean_reliability,
            "meanEvidenceConfidence": mean_confidence,
            "totalLeakClaims": len(leak_gate),
            "heldUnverifiedLeakClaims": held_leak_claims,
            "confirmedLeakCount": confirmed_leaks,
        },
        "recurringClusters": clusters,
        "wardScores": ward_scores,
        "leakVerificationGate": leak_gate,
    }


def main() -> None:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw.strip() else {}
        result = run_analysis(payload)
        sys.stdout.write(json.dumps(result))
    except Exception as exc:
        sys.stderr.write(json.dumps({"error": str(exc)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
