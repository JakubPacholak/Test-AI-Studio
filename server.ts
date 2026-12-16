import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || '';
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    })
  : null;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral in-memory fallback signing key when SESSION_SECRET env var is unset
const SESSION_SIGNING_KEY = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface ClaimedAdmHash {
  salt: string;
  hashHex: string;
}

let claimedAdmHash: ClaimedAdmHash | null = null;

// Simple per-IP login rate limiter
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 20) {
    return false;
  }
  entry.count += 1;
  return true;
}

function getEnvPasscode(): string {
  return process.env.ADM_PASSCODE?.trim() || '';
}

function getAuthMode(): { configured: boolean; mode: 'env' | 'claimed' | 'unclaimed' } {
  if (getEnvPasscode()) {
    return { configured: true, mode: 'env' };
  }
  if (claimedAdmHash) {
    return { configured: true, mode: 'claimed' };
  }
  return { configured: false, mode: 'unclaimed' };
}

function constantTimeMatchStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signAdmToken(): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + 12 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ role: 'adm', iat: now, exp: expiresAt, jti: crypto.randomUUID() }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdmToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { role?: string; exp?: number };
    return parsed.role === 'adm' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdmAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Wymagane uwierzytelnienie administratora ADM.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!verifyAdmToken(token)) {
    res.status(401).json({ error: 'Sesja ADM wygasła lub token jest nieprawidłowy.' });
    return;
  }
  next();
}

// --- Receptionists (6 operators) & Weekly Shift Roster prepared by ADM ---
type DayKey = 'Pn' | 'Wt' | 'Sr' | 'Cz' | 'Pt' | 'So' | 'Nd';
type ShiftKey = '06-14' | '14-22' | '22-06';

interface ReceptionistProfile {
  id: string;
  name: string;
  shortName: string;
  phone: string;
}

type WeeklyShiftSchedule = Record<DayKey, Record<ShiftKey, string>>;

const VALID_DAYS: DayKey[] = ['Pn', 'Wt', 'Sr', 'Cz', 'Pt', 'So', 'Nd'];
const VALID_SHIFTS: ShiftKey[] = ['06-14', '14-22', '22-06'];

let receptionistsStore: ReceptionistProfile[] = [
  { id: 'rec1', name: 'Anna Kowalska', shortName: 'Anna K.', phone: '+48 601 214 101' },
  { id: 'rec2', name: 'Marta Nowak', shortName: 'Marta N.', phone: '+48 601 214 102' },
  { id: 'rec3', name: 'Zuzanna Grabowska', shortName: 'Zuzanna G.', phone: '+48 601 214 103' },
  { id: 'rec4', name: 'Kamil Zieliński', shortName: 'Kamil Z.', phone: '+48 601 214 104' },
  { id: 'rec5', name: 'Piotr Wiśniewski', shortName: 'Piotr W.', phone: '+48 601 214 105' },
  { id: 'rec6', name: 'Karolina Mazur', shortName: 'Karolina M.', phone: '+48 601 214 106' }
];

let shiftScheduleStore: WeeklyShiftSchedule = {
  Pn: { '06-14': 'rec1', '14-22': 'rec2', '22-06': 'rec5' },
  Wt: { '06-14': 'rec3', '14-22': 'rec4', '22-06': 'rec6' },
  Sr: { '06-14': 'rec1', '14-22': 'rec3', '22-06': 'rec5' },
  Cz: { '06-14': 'rec2', '14-22': 'rec4', '22-06': 'rec6' },
  Pt: { '06-14': 'rec1', '14-22': 'rec6', '22-06': 'rec4' },
  So: { '06-14': 'rec2', '14-22': 'rec3', '22-06': 'rec5' },
  Nd: { '06-14': 'rec3', '14-22': 'rec6', '22-06': 'rec4' }
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const json100kb = express.json({ limit: '100kb' });
  app.use((req, res, next) => {
    if (req.path === '/api/residents/parse-photo') {
      next();
      return;
    }
    json100kb(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ADM Auth Status
  app.get('/api/auth/adm-status', (_req, res) => {
    res.json(getAuthMode());
  });

  // One-time ADM Password Claim (only active when ADM_PASSCODE env var is unset and not yet claimed)
  app.post('/api/auth/adm-claim', (req, res) => {
    const status = getAuthMode();
    if (status.configured) {
      res.status(409).json({ error: 'Hasło ADM jest już skonfigurowane.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Hasło ADM musi mieć od 6 do 128 znaków.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64);
    claimedAdmHash = { salt, hashHex: derived.toString('hex') };

    const { token, expiresAt } = signAdmToken();
    res.status(201).json({ token, expiresAt, mode: 'claimed' });
  });

  // ADM Login (verifies against env ADM_PASSCODE first, then claimed fallback hash)
  app.post('/api/auth/adm-login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip)) {
      res.status(429).json({ error: 'Zbyt wiele prób logowania. Odczekaj kilka minut.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password || password.length > 128) {
      res.status(400).json({ error: 'Podaj hasło konta ADM.' });
      return;
    }

    const envPass = getEnvPasscode();
    if (envPass) {
      if (!constantTimeMatchStrings(password, envPass)) {
        res.status(401).json({ error: 'Nieprawidłowe hasło ADM.' });
        return;
      }
      const { token, expiresAt } = signAdmToken();
      res.json({ token, expiresAt });
      return;
    }

    if (!claimedAdmHash) {
      res.status(400).json({ error: 'Hasło ADM nie zostało jeszcze ustawione.' });
      return;
    }

    const derived = crypto.scryptSync(password, claimedAdmHash.salt, 64);
    const storedBuf = Buffer.from(claimedAdmHash.hashHex, 'hex');
    if (derived.length !== storedBuf.length || !crypto.timingSafeEqual(derived, storedBuf)) {
      res.status(401).json({ error: 'Nieprawidłowe hasło ADM.' });
      return;
    }

    const { token, expiresAt } = signAdmToken();
    res.json({ token, expiresAt });
  });

  app.get('/api/auth/verify', requireAdmAuth, (_req, res) => {
    res.json({ valid: true, role: 'adm' });
  });

  // Shift Roster Endpoints
  app.get('/api/shifts/schedule', (_req, res) => {
    res.json({
      receptionists: receptionistsStore,
      schedule: shiftScheduleStore
    });
  });

  app.put('/api/shifts/schedule', requireAdmAuth, (req, res) => {
    const incomingReceptionists = req.body?.receptionists;
    const incomingSchedule = req.body?.schedule;

    if (!Array.isArray(incomingReceptionists) || incomingReceptionists.length !== 6) {
      res.status(400).json({ error: 'Wymagana jest lista dokładnie 6 recepcjonistów.' });
      return;
    }

    const sanitizedReceptionists: ReceptionistProfile[] = [];
    const validIds = new Set<string>();
    for (const item of incomingReceptionists) {
      if (
        !item ||
        typeof item.id !== 'string' ||
        typeof item.name !== 'string' ||
        typeof item.shortName !== 'string' ||
        !item.id.trim() ||
        !item.name.trim() ||
        !item.shortName.trim()
      ) {
        res.status(400).json({ error: 'Nieprawidłowe dane recepcjonisty.' });
        return;
      }
      const id = item.id.trim().slice(0, 24);
      validIds.add(id);
      sanitizedReceptionists.push({
        id,
        name: item.name.trim().slice(0, 64),
        shortName: item.shortName.trim().slice(0, 32),
        phone: typeof item.phone === 'string' && item.phone.trim() ? item.phone.trim().slice(0, 32) : '+48 601 000 000'
      });
    }

    if (!incomingSchedule || typeof incomingSchedule !== 'object') {
      res.status(400).json({ error: 'Nieprawidłowy harmonogram zmian.' });
      return;
    }

    const sanitizedSchedule: WeeklyShiftSchedule = { ...shiftScheduleStore };
    for (const day of VALID_DAYS) {
      const dayEntry = incomingSchedule[day];
      if (!dayEntry || typeof dayEntry !== 'object') {
        res.status(400).json({ error: `Brak wpisów dla dnia ${day}.` });
        return;
      }
      const nextDay: Record<ShiftKey, string> = {
        '06-14': '',
        '14-22': '',
        '22-06': ''
      };
      for (const shift of VALID_SHIFTS) {
        const recId = typeof dayEntry[shift] === 'string' ? dayEntry[shift].trim() : '';
        if (!validIds.has(recId)) {
          res.status(400).json({ error: `Nieprawidłowy recepcjonista dla ${day} (${shift}).` });
          return;
        }
        nextDay[shift] = recId;
      }
      sanitizedSchedule[day] = nextDay;
    }

    receptionistsStore = sanitizedReceptionists;
    shiftScheduleStore = sanitizedSchedule;
    res.json({
      ok: true,
      receptionists: receptionistsStore,
      schedule: shiftScheduleStore
    });
  });

  // Monthly Roster & Shift Swap Requests (Kodeks Pracy workflow)
  type MonthlyCellCode = '' | '6' | '14' | '22' | 'u';
  interface MonthlyRosterState {
    monthKey: string; // e.g. '2026-12'
    etats: Record<string, number>;
    cells: Record<string, Record<number, MonthlyCellCode>>;
  }
  interface ShiftSwapRequest {
    id: string;
    requesterId: string;
    targetId: string;
    requesterDay: number;
    targetDay: number;
    monthKey: string;
    requesterShift: MonthlyCellCode;
    targetShift: MonthlyCellCode;
    reason: string;
    status: 'pending' | 'accepted' | 'rejected';
    createdAt: string;
  }

  let monthlyRosterStore: MonthlyRosterState | null = null;
  let shiftSwapRequestsStore: ShiftSwapRequest[] = [];

  app.get('/api/shifts/monthly', (_req, res) => {
    res.json({
      monthlyRoster: monthlyRosterStore,
      swapRequests: shiftSwapRequestsStore
    });
  });

  app.put('/api/shifts/monthly', requireAdmAuth, (req, res) => {
    const incoming = req.body?.monthlyRoster;
    if (!incoming || typeof incoming !== 'object' || typeof incoming.monthKey !== 'string') {
      res.status(400).json({ error: 'Nieprawidłowy format miesięcznego grafiku.' });
      return;
    }
    const roster = incoming as MonthlyRosterState;
    const cells = roster.cells || {};
    const getWin = (c: MonthlyCellCode): [number, number] | null =>
      c === '6' ? [6, 14] : c === '14' ? [14, 22] : c === '22' ? [22, 30] : null;
    for (const [recId, dayMap] of Object.entries(cells)) {
      if (!dayMap || typeof dayMap !== 'object') continue;
      for (let d = 1; d < 31; d++) {
        const cur = getWin((dayMap[d] || '') as MonthlyCellCode);
        const nxt = getWin((dayMap[d + 1] || '') as MonthlyCellCode);
        if (cur && nxt && 24 + nxt[0] - cur[1] < 11) {
          res.status(400).json({
            error: `Naruszenie Kodeksu Pracy (Art. 132 KP) dla ${recId} między dniem ${d} (${dayMap[d]}) a ${d + 1} (${dayMap[d + 1]}).`
          });
          return;
        }
      }
    }
    monthlyRosterStore = roster;
    res.json({ ok: true, monthlyRoster: monthlyRosterStore });
  });

  app.post('/api/shifts/swap-requests', (req, res) => {
    const body = req.body || {};
    const requesterId = typeof body.requesterId === 'string' ? body.requesterId.trim() : '';
    const targetId = typeof body.targetId === 'string' ? body.targetId.trim() : '';
    const monthKey = typeof body.monthKey === 'string' ? body.monthKey.trim() : '';
    const requesterDay = Number(body.requesterDay);
    const targetDay = Number(body.targetDay);
    const requesterShift = (body.requesterShift || '') as MonthlyCellCode;
    const targetShift = (body.targetShift || '') as MonthlyCellCode;
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 200) : '';

    if (!requesterId || !targetId || requesterId === targetId || !monthKey || !Number.isInteger(requesterDay) || !Number.isInteger(targetDay)) {
      res.status(400).json({ error: 'Nieprawidłowe dane prośby o zamianę zmiany.' });
      return;
    }

    const newReq: ShiftSwapRequest = {
      id: 'swap_' + crypto.randomUUID().slice(0, 8),
      requesterId,
      targetId,
      requesterDay,
      targetDay,
      monthKey,
      requesterShift,
      targetShift,
      reason,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    shiftSwapRequestsStore = [newReq, ...shiftSwapRequestsStore].slice(0, 50);
    res.status(201).json({ ok: true, request: newReq, swapRequests: shiftSwapRequestsStore });
  });

  app.post('/api/shifts/swap-requests/:id/decide', requireAdmAuth, (req, res) => {
    const id = req.params.id;
    const decision = req.body?.decision === 'accepted' ? 'accepted' : req.body?.decision === 'rejected' ? 'rejected' : null;
    if (!decision) {
      res.status(400).json({ error: 'Wymagana decyzja: accepted lub rejected.' });
      return;
    }
    let found = false;
    shiftSwapRequestsStore = shiftSwapRequestsStore.map(r => {
      if (r.id === id) {
        found = true;
        return { ...r, status: decision };
      }
      return r;
    });
    if (!found) {
      res.status(404).json({ error: 'Nie znaleziono wniosku o zamianę.' });
      return;
    }
    if (req.body?.updatedMonthlyRoster && typeof req.body.updatedMonthlyRoster === 'object') {
      monthlyRosterStore = req.body.updatedMonthlyRoster as MonthlyRosterState;
    }
    res.json({ ok: true, swapRequests: shiftSwapRequestsStore, monthlyRoster: monthlyRosterStore });
  });

  // Parse photo of room & student assignments via Gemini Vision (server-side, ADM only)
  app.post('/api/residents/parse-photo', requireAdmAuth, express.json({ limit: '10mb' }), async (req, res) => {
    if (!ai) {
      res.status(503).json({
        error: 'Klucz GEMINI_API_KEY nie jest skonfigurowany na serwerze (Settings > Secrets).'
      });
      return;
    }

    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
    const allowedMime = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

    if (!imageBase64 || !allowedMime.has(mimeType)) {
      res.status(400).json({ error: 'Prześlij poprawny plik obrazu (PNG, JPG, WEBP lub GIF).' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64
              }
            },
            {
              text:
                'Odczytaj ze zdjęcia listę przypisanych studentów do pokoi w akademiku DS Horyzont (format pokoju np. N.2.06, E.3.10, S.2.14, W.2.12). ' +
                'Dla każdego pokoju określ czy to pokój 1-osobowy ("1-os") czy 2-osobowy ("2-os") oraz wypisz imiona i nazwiska przypisanych studentów. ' +
                'Ignoruj puste pokoje bez nazwisk.'
            }
          ]
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                room: { type: Type.STRING, description: 'Room identifier such as N.2.06 or E.3.09' },
                roomType: { type: Type.STRING, description: 'Either "1-os" or "2-os"' },
                students: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Full names of students assigned to this room'
                },
                nationality: { type: Type.STRING, description: 'Optional nationality if shown, otherwise Polska' }
              }
            }
          }
        }
      });

      const raw = (response.text ?? '[]').trim();
      const parsed = JSON.parse(raw);
      res.json({ assignments: Array.isArray(parsed) ? parsed : [] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd analizy zdjęcia przez model AI.';
      res.status(502).json({ error: msg });
    }
  });

  // Frontend middleware / static serving
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DS Horyzont server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start DS Horyzont server:', err);
  process.exit(1);
});
