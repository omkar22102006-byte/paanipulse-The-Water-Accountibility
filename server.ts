import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const ML_SCRIPT_PATH = path.resolve(process.cwd(), 'ml', 'water_intelligence_engine.py');
const PYTHON_TIMEOUT_MS = 10_000;
const MAX_PAYLOAD_BYTES = 512_000;
const MAX_STDOUT_BYTES = 2_000_000;
const MAX_WARDS = 100;
const MAX_REPORTS = 500;
const MAX_TANKS = 200;
const MAX_CONCURRENT_WORKERS = 4;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

interface EngineHealth {
  pythonAvailable: boolean;
  pythonVersion: string | null;
  sklearnAvailable: boolean;
  scriptReady: boolean;
  engineMode: 'python-sklearn' | 'python-stdlib' | 'unavailable';
  safetyInvariant: string;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
let activeWorkers = 0;

function checkRateLimit(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '') ||
    req.ip ||
    'unknown';

  const bucket = rateBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    // Bound map growth in long-running pilot processes
    if (rateBuckets.size > 5_000) {
      for (const [key, entry] of rateBuckets.entries()) {
        if (now >= entry.resetAt) rateBuckets.delete(key);
      }
    }
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    next();
    return;
  }

  if (bucket.count >= RATE_LIMIT_MAX_REQUESTS) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    res.status(429).json({
      error: 'Too many analysis requests. Please wait a moment and retry.',
    });
    return;
  }

  bucket.count += 1;
  next();
}

function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  next();
}

function probeEngineHealth(): EngineHealth {
  const scriptReady = fs.existsSync(ML_SCRIPT_PATH);
  try {
    const pyCheck = spawnSync('python3', ['--version'], {
      shell: false,
      timeout: 3000,
      encoding: 'utf-8',
    });
    const pythonAvailable = pyCheck.status === 0;
    const pythonVersion = pythonAvailable
      ? (pyCheck.stdout || pyCheck.stderr || '').trim().replace(/^Python\s+/i, '')
      : null;

    let sklearnAvailable = false;
    if (pythonAvailable) {
      const skCheck = spawnSync(
        'python3',
        ['-c', 'import sklearn, numpy; print(sklearn.__version__)'],
        { shell: false, timeout: 4000, encoding: 'utf-8' }
      );
      sklearnAvailable = skCheck.status === 0;
    }

    return {
      pythonAvailable,
      pythonVersion,
      sklearnAvailable,
      scriptReady,
      engineMode:
        !pythonAvailable || !scriptReady
          ? 'unavailable'
          : sklearnAvailable
          ? 'python-sklearn'
          : 'python-stdlib',
      safetyInvariant: 'unverified_never_confirmed_leak',
    };
  } catch {
    return {
      pythonAvailable: false,
      pythonVersion: null,
      sklearnAvailable: false,
      scriptReady,
      engineMode: 'unavailable',
      safetyInvariant: 'unverified_never_confirmed_leak',
    };
  }
}

function isFiniteNum(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
}

function cleanStr(v: unknown, maxLen = 240): string {
  if (typeof v !== 'string') return '';
  // Strip ASCII control characters except standard space
  return v.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function cleanId(v: unknown): string {
  const raw = cleanStr(v, 64);
  return SAFE_ID_PATTERN.test(raw) ? raw : '';
}

function sanitizeAnalysisPayload(body: unknown): {
  wards: Record<string, unknown>[];
  reports: Record<string, unknown>[];
  tanks: Record<string, unknown>[];
} | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const obj = body as Record<string, unknown>;
  if (!Array.isArray(obj.wards) || !Array.isArray(obj.reports)) return null;
  if (obj.wards.length === 0 || obj.wards.length > MAX_WARDS) return null;
  if (obj.reports.length > MAX_REPORTS) return null;
  const rawTanks = Array.isArray(obj.tanks) ? obj.tanks : [];
  if (rawTanks.length > MAX_TANKS) return null;

  const wards: Record<string, unknown>[] = [];
  for (const item of obj.wards) {
    if (!item || typeof item !== 'object') continue;
    const w = item as Record<string, unknown>;
    const id = cleanId(w.id);
    if (!id) continue;
    const q = (w.quality && typeof w.quality === 'object' ? w.quality : {}) as Record<string, unknown>;
    const c = (w.centroid && typeof w.centroid === 'object' ? w.centroid : {}) as Record<string, unknown>;
    wards.push({
      id,
      code: cleanStr(w.code, 24),
      name: cleanStr(w.name, 80),
      zone: cleanStr(w.zone, 40),
      population: isFiniteNum(w.population, 0, 50_000_000) ? w.population : 100_000,
      pressureBar: isFiniteNum(w.pressureBar, 0, 20) ? w.pressureBar : 2.0,
      wqi: isFiniteNum(w.wqi, 0, 100) ? w.wqi : 80,
      storagePct: isFiniteNum(w.storagePct, 0, 100) ? w.storagePct : 65,
      leakLossPct: isFiniteNum(w.leakLossPct, 0, 100) ? w.leakLossPct : 18,
      lastSampleDate: cleanStr(w.lastSampleDate, 60),
      centroid: {
        x: isFiniteNum(c.x, -1000, 5000) ? c.x : 0,
        y: isFiniteNum(c.y, -1000, 5000) ? c.y : 0,
      },
      quality: {
        turbidity: isFiniteNum(q.turbidity, 0, 100) ? q.turbidity : 0.5,
      },
    });
  }

  if (wards.length === 0) return null;

  const reports = obj.reports
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const r = item as Record<string, unknown>;
      const coords = (r.coords && typeof r.coords === 'object' ? r.coords : {}) as Record<string, unknown>;
      return {
        id: cleanId(r.id) || `rep-${Math.random().toString(36).slice(2, 10)}`,
        ticketNumber: cleanStr(r.ticketNumber, 32),
        wardId: cleanId(r.wardId),
        wardName: cleanStr(r.wardName, 80),
        category: cleanStr(r.category, 48),
        severity: cleanStr(r.severity, 24),
        status: cleanStr(r.status, 32),
        title: cleanStr(r.title, 200),
        description: cleanStr(r.description, 600),
        createdAt: cleanStr(r.createdAt, 64),
        fieldVerified: r.fieldVerified === true,
        fieldVerifiedBy: cleanStr(r.fieldVerifiedBy, 100) || null,
        fieldVerifiedAt: cleanStr(r.fieldVerifiedAt, 64) || null,
        coords: {
          x: isFiniteNum(coords.x, -1000, 5000) ? coords.x : 0,
          y: isFiniteNum(coords.y, -1000, 5000) ? coords.y : 0,
        },
      };
    });

  const tanks = rawTanks
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const t = item as Record<string, unknown>;
      return {
        id: cleanId(t.id),
        name: cleanStr(t.name, 80),
        wardId: cleanId(t.wardId),
        levelPct: isFiniteNum(t.levelPct, 0, 100) ? t.levelPct : 50,
      };
    })
    .filter((t) => Boolean(t.id));

  return { wards, reports, tanks };
}

function runPythonEngine(payload: object): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const baseDir = path.resolve(process.cwd(), 'ml') + path.sep;
    const resolved = path.resolve(ML_SCRIPT_PATH);
    if (!resolved.startsWith(baseDir) || !fs.existsSync(resolved)) {
      reject(new Error('Intelligence engine script unavailable.'));
      return;
    }

    if (activeWorkers >= MAX_CONCURRENT_WORKERS) {
      reject(new Error('Engine busy'));
      return;
    }

    activeWorkers += 1;
    let settled = false;
    const finish = (err?: Error, data?: Record<string, unknown>) => {
      if (settled) return;
      settled = true;
      activeWorkers = Math.max(0, activeWorkers - 1);
      clearTimeout(timer);
      if (err) reject(err);
      else if (data) resolve(data);
    };

    const child = spawn('python3', [resolved], {
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stdoutBytes = 0;

    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      finish(new Error('Analysis timed out.'));
    }, PYTHON_TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > MAX_STDOUT_BYTES) {
        child.kill('SIGKILL');
        finish(new Error('Engine output exceeded maximum size.'));
        return;
      }
      stdout += chunk.toString('utf-8');
    });

    // Consume stderr to avoid pipe backpressure without exposing internals to callers
    child.stderr.resume();

    child.on('error', () => {
      finish(new Error('Failed to start Python engine.'));
    });

    child.on('close', (code) => {
      if (code !== 0) {
        finish(new Error(`Python process exited with code ${code}`));
        return;
      }
      try {
        const parsed = JSON.parse(stdout) as Record<string, unknown>;
        finish(undefined, parsed);
      } catch {
        finish(new Error('Invalid JSON output from intelligence engine.'));
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(express.json({ limit: MAX_PAYLOAD_BYTES }));

  const cachedHealth = probeEngineHealth();

  app.get('/api/intelligence/health', checkRateLimit, (_req: Request, res: Response) => {
    res.json({
      ...cachedHealth,
      activeWorkers,
      maxConcurrentWorkers: MAX_CONCURRENT_WORKERS,
    });
  });

  app.post('/api/intelligence/analyze', checkRateLimit, async (req: Request, res: Response) => {
    const sanitized = sanitizeAnalysisPayload(req.body);
    if (!sanitized) {
      res.status(400).json({ error: 'Invalid analysis request payload.' });
      return;
    }

    try {
      const result = await runPythonEngine(sanitized);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message === 'Engine busy') {
        res.status(503).json({
          error: 'Analysis queue is briefly full. Please retry in a second.',
        });
        return;
      }
      res.status(503).json({
        error: 'Python intelligence runtime unavailable. Verify python3 and ml/water_intelligence_engine.py.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '7d', index: false }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Final error handler to prevent stack trace leaks on malformed JSON bodies
  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err.status === 400 || err.status === 413) {
      res.status(err.status).json({ error: 'Malformed or oversized JSON request body.' });
      return;
    }
    next(err);
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `PAANIPULSE server listening on http://localhost:${PORT} (engine: ${cachedHealth.engineMode})`
    );
  });
}

startServer();
