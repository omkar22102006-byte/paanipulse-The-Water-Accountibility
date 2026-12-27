# Security Summary

**Reviewed Files**: 17
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| CSV Formula Injection | `src/utils/storage.ts` | 73 | Exported CSV cells quoted delimiters but did not neutralize leading spreadsheet formula characters (`=`, `+`, `-`, `@`). | Medium | Fixed | Prefixed cells matching `/^[=+\-@\t\r]/` with a leading single quote and sanitized download filenames. |
| Missing Rate Limiting & Concurrency Cap | `server.ts` | 28 | `POST /api/intelligence/analyze` spawned Python per request without request throttling or concurrent worker limits. | High | Fixed | Added per-IP sliding-window rate limiting (`60 req/min`), capped concurrent Python workers at 4, and capped stdout output at 2 MB. |
| Missing Hardened Response Headers & Control-Char Filtering | `server.ts` | 61 | Express kept `X-Powered-By` enabled and omitted `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`. IDs accepted arbitrary characters. | Medium | Fixed | Disabled `x-powered-by`, added standard defensive HTTP headers, stripped control characters, and constrained IDs to `/^[a-zA-Z0-9_-]{1,64}$/`. |
| Unvalidated `localStorage` Deserialization | `src/utils/storage.ts` | 10 | `JSON.parse` results were cast directly without structural checks, risking boot crashes on tampered/corrupted storage. | Low | Fixed | Added runtime shape validators (`isReportArray`, `isTankArray`, `isStringArray`, `isScenario`) and wrapped the root app in `ErrorBoundary`. |
| Duplicate Ticket IDs & Stale Async Overwrite | `src/App.tsx` | 185 | Sequential ticket numbering collided after deletions, and rapid intelligence requests could resolve out of order. | Low | Fixed | Switched to `max(existing) + 1` ticket numbering and added `AbortController` + monotonic request ID guards. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Command Execution Safety | `server.ts` | Runs `python3` directly via `spawn` with `shell: false`, strict script path confinement inside `ml/`, and JSON passed over `stdin`. |
| Leak Classification Policy | `ml/water_intelligence_engine.py` | Asserts and enforces that no unverified resident report (`fieldVerified !== true`) is ever labeled as confirmed water leakage. |
| Safe UI Rendering | `src/**` | Uses React text bindings everywhere with zero `dangerouslySetInnerHTML`, `innerHTML`, or `eval`. |
| Dependency Audit | `bun.lock` | `bun audit` checked 295 packages and reported zero vulnerabilities. |
| Cloud Database Persistence | Pending | Firebase Firestore setup is pending user approval to replace browser-only storage with authenticated cloud persistence. |

## PoC Verification

### 1. CSV Formula Injection Neutralization

#### Summary
| Field | Value |
|---|---|
| Issue Type | Spreadsheet Formula Injection |
| Impact | Medium |
| Affected File | `src/utils/storage.ts:88` |
| Test Scenario | Report title `=HYPERLINK("https://example.invalid","check")` exported to CSV |

#### How It Was Fixed
`escapeCsvCell` now prefixes any cell value starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with a literal apostrophe (`'`), forcing spreadsheet software to display it as inert text.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious title enters `downloadCsv()` | Passed into `escapeCsvCell(value)` |
| 2 | `/^[=+\-@\t\r]/.test(raw)` matches leading `=` | Converted to `'=HYPERLINK(...)` |
| 3 | RFC 4180 quoting wraps embedded quotes/commas | **Handled Safely** |

#### Conclusion
**Fix Verified** - Formula-prefixed values export as harmless literal text.

### 2. Rate Limit & Payload Validation on `/api/intelligence/analyze`

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unthrottled Compute Endpoint / Invalid IDs |
| Impact | High |
| Affected File | `server.ts:30, 118, 224` |
| Test Scenario | Sending invalid ward IDs (`../../etc/passwd`) or >60 req/min burst |

#### How It Was Fixed
Added sliding-window per-IP rate limiting (`429 Too Many Requests`), a hard concurrency limit (`MAX_CONCURRENT_WORKERS = 4`), `SAFE_ID_PATTERN` filtering, and bounded numeric/string sanitization before spawning Python.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request arrives at `POST /api/intelligence/analyze` | Hits `checkRateLimit` middleware |
| 2 | Burst past 60 req/min returns `429` with `Retry-After` | Blocked before Python executes |
| 3 | Non-alphanumeric IDs fail `cleanId()` and are dropped; empty ward list returns `400` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Malformed payloads and request bursts cannot exhaust Python worker resources.
