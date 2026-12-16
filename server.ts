import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {
  checkSchoolDayStatus,
  computePunctuality,
  generateRfidCode,
  getJakartaDateString,
  getJakartaTimeString,
} from './src/utils/attendance.ts';
import type {
  AttendanceLog,
  Holiday,
  LocalAccount,
  ScanSource,
  SchoolSettings,
  Student,
  UserRole,
  WaliRekap,
  WaliStatus,
} from './src/types.ts';

interface StoredAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface DatabaseSchema {
  settings: SchoolSettings;
  holidays: Holiday[];
  students: Student[];
  attendanceLogs: AttendanceLog[];
  waliRekap: WaliRekap[];
  accounts: StoredAccount[];
}

interface SessionPayload {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  exp: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');
const COOKIE_NAME = 'sman1m_session';

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  ensureDataDir();
  if (fs.existsSync(SECRET_FILE)) {
    return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, { mode: 0o600 });
  return secret;
}

const SESSION_SECRET = getSessionSecret();

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function signToken(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken<T>(token: string | undefined): T | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T & { exp?: number };
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

const usedCaptchaNonces = new Set<string>();

function generateCaptchaSvg(code: string): string {
  const chars = code.split('');
  const palette = ['#0f172a', '#1e3a8a', '#0f766e', '#334155', '#1d4ed8'];
  const charSvg = chars
    .map((ch, idx) => {
      const x = 22 + idx * 28;
      const y = 32 + ((idx % 2 === 0 ? -2 : 3));
      const rot = (idx % 2 === 0 ? -1 : 1) * (5 + (idx * 3) % 9);
      const color = palette[idx % palette.length];
      return `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" font-family="JetBrains Mono, monospace" font-size="23" font-weight="700" fill="${color}">${ch}</text>`;
    })
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="168" height="46" viewBox="0 0 168 46">
    <rect width="168" height="46" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
    <path d="M8 14 Q 60 34, 158 12" stroke="#94a3b8" stroke-width="1.1" fill="none" opacity="0.55"/>
    <path d="M12 34 Q 90 10, 156 32" stroke="#64748b" stroke-width="1" fill="none" opacity="0.45"/>
    <line x1="25" y1="6" x2="48" y2="42" stroke="#cbd5e1" stroke-width="1"/>
    <line x1="110" y1="5" x2="132" y2="41" stroke="#cbd5e1" stroke-width="1"/>
    ${charSvg}
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function createInitialDatabase(): DatabaseSchema {
  const today = getJakartaDateString();
  const nowIso = new Date().toISOString();
  const adminPwd = hashPassword('admin123');
  const opPwd = hashPassword('operator123');

  const seedStudents: Array<{ nis: string; name: string; className: string }> = [
    { nis: '2026001', name: 'Aditya Pratama Putra', className: 'X-A' },
    { nis: '2026002', name: 'Aulia Rahmawati', className: 'X-A' },
    { nis: '2026003', name: 'Bagas Kurniawan', className: 'X-A' },
    { nis: '2026004', name: 'Citra Dewi Lestari', className: 'X-B' },
    { nis: '2026005', name: 'Dimas Nugraha', className: 'X-B' },
    { nis: '2026006', name: 'Elsa Novita Sari', className: 'X-B' },
    { nis: '2026007', name: 'Fajar Maulana', className: 'XI-A' },
    { nis: '2026008', name: 'Gita Puspita Anggraini', className: 'XI-A' },
    { nis: '2026009', name: 'Hendra Wijaya', className: 'XI-A' },
    { nis: '2026010', name: 'Intan Permata Sari', className: 'XI-B' },
    { nis: '2026011', name: 'Jihan Khalisha', className: 'XI-B' },
    { nis: '2026012', name: 'Kevin Ramadhan', className: 'XI-B' },
    { nis: '2026013', name: 'Luthfi Hakim', className: 'XII-IPA-1' },
    { nis: '2026014', name: 'Melati Sukma Wardani', className: 'XII-IPA-1' },
    { nis: '2026015', name: 'Naufal Rizky Ramadhan', className: 'XII-IPA-1' },
    { nis: '2026016', name: 'Putri Ayu Wulandari', className: 'XII-IPS-1' },
    { nis: '2026017', name: 'Rafi Akbar Maulana', className: 'XII-IPS-1' },
    { nis: '2026018', name: 'Siti Nurhaliza', className: 'XII-IPS-1' },
  ];

  const students: Student[] = seedStudents.map((s) => ({
    id: s.nis,
    nis: s.nis,
    name: s.name,
    className: s.className,
    rfidCode: generateRfidCode(s.nis),
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const entryTime = '07:00';
  const attendanceLogs: AttendanceLog[] = [];
  const waliRekap: WaliRekap[] = [];

  // Populate past school days in the current month for realistic monthly spreadsheet
  const [yStr, mStr, dStr] = today.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const currentDay = Number(dStr);

  const sampleHolidays: Holiday[] = [
    {
      id: 'hol-natal-2026',
      title: 'Libur Hari Raya Natal',
      startDate: `${yStr}-12-25`,
      endDate: `${yStr}-12-25`,
      description: 'Libur Nasional Hari Raya Natal',
      createdBy: 'admin',
      createdAt: nowIso,
    },
  ];

  for (let day = 1; day < currentDay; day++) {
    const dateStr = `${yStr}-${mStr}-${String(day).padStart(2, '0')}`;
    const status = checkSchoolDayStatus(dateStr, sampleHolidays);
    if (status.isLocked) continue;

    students.forEach((student, idx) => {
      // Leave a few realistic absences (S/I/TA)
      if ((day + idx) % 17 === 0) {
        waliRekap.push({
          id: `${dateStr}_${student.id}`,
          studentId: student.id,
          nis: student.nis,
          studentName: student.name,
          className: student.className,
          date: dateStr,
          status: 'S',
          note: 'Surat keterangan sakit dari orang tua',
          updatedBy: 'admin',
          updatedAt: nowIso,
        });
        return;
      }
      if ((day + idx) % 23 === 0) {
        waliRekap.push({
          id: `${dateStr}_${student.id}`,
          studentId: student.id,
          nis: student.nis,
          studentName: student.name,
          className: student.className,
          date: dateStr,
          status: 'I',
          note: 'Izin keperluan keluarga',
          updatedBy: 'admin',
          updatedAt: nowIso,
        });
        return;
      }
      if ((day + idx) % 29 === 0) {
        return; // TA
      }

      const isLateSample = (day * 3 + idx) % 7 === 0;
      const scanTime = isLateSample
        ? `07:${String(5 + ((idx * 4) % 35)).padStart(2, '0')}:18`
        : `06:${String(35 + ((idx * 2) % 24)).padStart(2, '0')}:10`;
      const punctuality = computePunctuality(scanTime, entryTime);

      attendanceLogs.push({
        id: `${dateStr}_${student.id}`,
        studentId: student.id,
        nis: student.nis,
        studentName: student.name,
        className: student.className,
        rfidCode: student.rfidCode,
        date: dateStr,
        scanTime,
        timestampMs: Date.UTC(y, m - 1, day, Number(scanTime.slice(0, 2)), Number(scanTime.slice(3, 5)), 10),
        status: punctuality.status,
        lateMinutes: punctuality.lateMinutes,
        sanctionCategory: punctuality.sanctionCategory,
        source: 'rfid',
        recordedBy: 'admin',
        createdAt: nowIso,
      });
    });
  }

  // If today is a school day, add partial scans for today so dashboard & live report are immediately informative
  const todayCheck = checkSchoolDayStatus(today, sampleHolidays);
  if (!todayCheck.isLocked) {
    const todayScanTimes = [
      { idx: 0, time: '06:38:12' },
      { idx: 1, time: '06:42:05' },
      { idx: 3, time: '06:49:33' },
      { idx: 4, time: '07:08:45' },
      { idx: 6, time: '06:51:14' },
      { idx: 7, time: '07:16:22' },
      { idx: 9, time: '06:55:40' },
      { idx: 12, time: '06:44:19' },
      { idx: 13, time: '07:27:04' },
      { idx: 15, time: '06:58:51' },
    ];
    todayScanTimes.forEach(({ idx, time }, order) => {
      const student = students[idx];
      if (!student) return;
      const punctuality = computePunctuality(time, entryTime);
      attendanceLogs.push({
        id: `${today}_${student.id}`,
        studentId: student.id,
        nis: student.nis,
        studentName: student.name,
        className: student.className,
        rfidCode: student.rfidCode,
        date: today,
        scanTime: time,
        timestampMs: Date.now() - (todayScanTimes.length - order) * 60000,
        status: punctuality.status,
        lateMinutes: punctuality.lateMinutes,
        sanctionCategory: punctuality.sanctionCategory,
        source: 'rfid',
        recordedBy: 'admin',
        createdAt: nowIso,
      });
    });

    // Add 1 sample sakit on today's wali rekap
    const sickStudent = students[10];
    if (sickStudent) {
      waliRekap.push({
        id: `${today}_${sickStudent.id}`,
        studentId: sickStudent.id,
        nis: sickStudent.nis,
        studentName: sickStudent.name,
        className: sickStudent.className,
        date: today,
        status: 'S',
        note: 'Izin sakit demam (info wali murid)',
        updatedBy: 'admin',
        updatedAt: nowIso,
      });
    }
  }

  return {
    settings: {
      schoolName: 'SMAN 1 MAJALAYA KAB. KARAWANG',
      npsn: '69915810',
      statusAccreditation: 'Negeri / Terakreditasi B',
      principalName: 'Dr. Ratih Komala, M.Pd.',
      academicYear: '2026/2027',
      semester: 'Ganjil',
      entryTime: '07:00',
      adminName: 'Dr. Ratih Komala, M.Pd.',
      adminPhotoUrl: '/src/assets/images/admin_avatar_ratih_1797377510215.jpg',
      schoolLogoUrl: '',
      updatedAt: nowIso,
    },
    holidays: sampleHolidays,
    students,
    attendanceLogs,
    waliRekap,
    accounts: [
      {
        id: 'acc-admin',
        username: 'admin',
        displayName: 'Administrator SMAN 1 Majalaya',
        role: 'admin',
        salt: adminPwd.salt,
        passwordHash: adminPwd.hash,
        createdAt: nowIso,
      },
      {
        id: 'acc-operator',
        username: 'operator',
        displayName: 'Operator Piket Harian',
        role: 'operator',
        salt: opPwd.salt,
        passwordHash: opPwd.hash,
        createdAt: nowIso,
      },
    ],
  };
}

function loadDb(): DatabaseSchema {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(raw) as DatabaseSchema;
  } catch {
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
}

let dbState: DatabaseSchema = loadDb();

function saveDb(): void {
  ensureDataDir();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(dbState, null, 2));
  fs.renameSync(tmpFile, DB_FILE);
}

const sseClients = new Set<Response>();

function broadcastUpdate(eventName: string, payload: unknown): void {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(data);
    } catch {
      sseClients.delete(client);
    }
  }
}

function sanitizeAccounts(accounts: StoredAccount[]): LocalAccount[] {
  return accounts.map((a) => ({
    id: a.id,
    username: a.username,
    displayName: a.displayName,
    role: a.role,
    createdAt: a.createdAt,
  }));
}

function getClientState(role: UserRole) {
  const validStudentIds = new Set(dbState.students.map((s) => s.id));
  return {
    settings: dbState.settings,
    holidays: dbState.holidays,
    students: dbState.students,
    attendanceLogs: dbState.attendanceLogs
      .filter((l) => validStudentIds.has(l.studentId))
      .sort((a, b) => b.timestampMs - a.timestampMs),
    waliRekap:
      role === 'admin'
        ? dbState.waliRekap.filter((w) => validStudentIds.has(w.studentId))
        : [],
    accounts: role === 'admin' ? sanitizeAccounts(dbState.accounts) : [],
  };
}

interface AuthedRequest extends Request {
  sessionUser?: SessionPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = req.cookies?.[COOKIE_NAME] as string | undefined;
  const session = verifyToken<SessionPayload>(token);
  if (!session) {
    res.status(401).json({ error: 'Sesi autentikasi tidak valid atau telah berakhir. Silakan login kembali.' });
    return;
  }
  req.sessionUser = session;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.sessionUser || req.sessionUser.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak. Fitur ini khusus untuk peran Admin.' });
    return;
  }
  next();
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    maxAge: 1000 * 60 * 60 * 12,
    path: '/',
  });
}

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));
  app.use(cookieParser());

  // Captcha generation
  app.get('/api/auth/captcha', (_req: Request, res: Response) => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    const nonce = crypto.randomBytes(12).toString('hex');
    const token = signToken({
      nonce,
      code,
      exp: Date.now() + 5 * 60 * 1000,
    });
    res.json({
      token,
      svgDataUrl: generateCaptchaSvg(code),
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { username, password, captchaCode, captchaToken } = req.body as {
      username?: string;
      password?: string;
      captchaCode?: string;
      captchaToken?: string;
    };

    if (!username || !password || !captchaCode || !captchaToken) {
      res.status(400).json({ error: 'Lengkapi username, password, dan kode verifikasi.' });
      return;
    }

    const verifiedCaptcha = verifyToken<{ nonce: string; code: string; exp: number }>(captchaToken);
    if (!verifiedCaptcha || usedCaptchaNonces.has(verifiedCaptcha.nonce)) {
      res.status(400).json({ error: 'Kode verifikasi kedaluwarsa. Silakan muat ulang kode.' });
      return;
    }

    if (captchaCode.trim().toUpperCase() !== verifiedCaptcha.code) {
      res.status(400).json({ error: 'Kode verifikasi tidak sesuai.' });
      return;
    }

    const account = dbState.accounts.find((a) => a.username.toLowerCase() === username.trim().toLowerCase());
    if (!account || !verifyPassword(password, account.salt, account.passwordHash)) {
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    usedCaptchaNonces.add(verifiedCaptcha.nonce);
    if (usedCaptchaNonces.size > 500) {
      usedCaptchaNonces.clear();
    }

    const sessionPayload: SessionPayload = {
      id: account.id,
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    };

    const sessionToken = signToken(sessionPayload);
    setSessionCookie(req, res, sessionToken);

    res.json({
      user: {
        id: account.id,
        username: account.username,
        displayName: account.displayName,
        role: account.role,
        photoUrl: account.role === 'admin' ? dbState.settings.adminPhotoUrl : undefined,
        authMode: 'local',
      },
    });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
    const token = req.cookies?.[COOKIE_NAME] as string | undefined;
    const session = verifyToken<SessionPayload>(token);
    if (!session) {
      res.status(401).json({ user: null });
      return;
    }
    res.json({
      user: {
        id: session.id,
        username: session.username,
        displayName: session.displayName,
        role: session.role,
        photoUrl: session.role === 'admin' ? dbState.settings.adminPhotoUrl : undefined,
        authMode: 'local',
      },
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.clearCookie(COOKIE_NAME, {
      httpOnly: true,
      sameSite: isHttps ? 'none' : 'lax',
      secure: isHttps,
      path: '/',
    });
    res.json({ ok: true });
  });

  // Real-time SSE stream
  app.get('/api/events', requireAuth, (req: AuthedRequest, res: Response) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // State snapshot
  app.get('/api/state', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json(getClientState(req.sessionUser!.role));
  });

  // Students CRUD (Admin only)
  app.post('/api/students', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { nis, name, className, rfidCode } = req.body as {
      nis?: string;
      name?: string;
      className?: string;
      rfidCode?: string;
    };

    const cleanNis = (nis || '').trim();
    const cleanName = (name || '').trim();
    const cleanClass = (className || '').trim().toUpperCase();
    const cleanRfid = (rfidCode || generateRfidCode(cleanNis)).trim().toUpperCase();

    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(cleanNis)) {
      res.status(400).json({ error: 'NIS harus 3–30 karakter alfanumerik tanpa spasi.' });
      return;
    }
    if (cleanName.length < 2 || cleanName.length > 120) {
      res.status(400).json({ error: 'Nama siswa harus 2–120 karakter.' });
      return;
    }
    if (cleanClass.length < 2 || cleanClass.length > 30) {
      res.status(400).json({ error: 'Nama kelas harus 2–30 karakter.' });
      return;
    }
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(cleanRfid)) {
      res.status(400).json({ error: 'Kode RFID harus 4–64 karakter alfanumerik, strip, atau garis bawah.' });
      return;
    }

    if (dbState.students.some((s) => s.nis.toLowerCase() === cleanNis.toLowerCase())) {
      res.status(409).json({ error: `NIS ${cleanNis} sudah terdaftar di database.` });
      return;
    }
    if (dbState.students.some((s) => s.rfidCode.toLowerCase() === cleanRfid.toLowerCase())) {
      res.status(409).json({ error: `Kode RFID ${cleanRfid} sudah digunakan oleh siswa lain.` });
      return;
    }

    const now = new Date().toISOString();
    const student: Student = {
      id: cleanNis,
      nis: cleanNis,
      name: cleanName,
      className: cleanClass,
      rfidCode: cleanRfid,
      createdAt: now,
      updatedAt: now,
    };

    dbState.students.push(student);
    dbState.attendanceLogs = dbState.attendanceLogs.filter((l) => l.studentId !== student.id);
    dbState.waliRekap = dbState.waliRekap.filter((w) => w.studentId !== student.id);
    saveDb();
    broadcastUpdate('state_changed', { reason: 'student_added' });
    res.status(201).json({ student });
  });

  app.post('/api/students/import', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { rows } = req.body as {
      rows?: Array<{ nis?: string; name?: string; className?: string; rfidCode?: string }>;
    };

    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'Data impor Excel kosong atau format tidak valid.' });
      return;
    }

    const now = new Date().toISOString();
    let added = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const cleanNis = String(row.nis ?? '').trim();
      const cleanName = String(row.name ?? '').trim();
      const cleanClass = String(row.className ?? '').trim().toUpperCase();
      const cleanRfid = String(row.rfidCode || generateRfidCode(cleanNis)).trim().toUpperCase();

      if (!/^[a-zA-Z0-9_-]{3,30}$/.test(cleanNis) || cleanName.length < 2 || cleanClass.length < 2) {
        skipped++;
        errors.push(`Baris ${i + 2}: NIS/Nama/Kelas tidak valid.`);
        continue;
      }

      if (
        dbState.students.some((s) => s.nis.toLowerCase() === cleanNis.toLowerCase()) ||
        dbState.students.some((s) => s.rfidCode.toLowerCase() === cleanRfid.toLowerCase())
      ) {
        skipped++;
        errors.push(`Baris ${i + 2}: NIS ${cleanNis} atau RFID ${cleanRfid} duplikat.`);
        continue;
      }

      dbState.students.push({
        id: cleanNis,
        nis: cleanNis,
        name: cleanName,
        className: cleanClass,
        rfidCode: cleanRfid,
        createdAt: now,
        updatedAt: now,
      });
      dbState.attendanceLogs = dbState.attendanceLogs.filter((l) => l.studentId !== cleanNis);
      dbState.waliRekap = dbState.waliRekap.filter((w) => w.studentId !== cleanNis);
      added++;
    }

    saveDb();
    broadcastUpdate('state_changed', { reason: 'students_imported' });
    res.json({ added, skipped, errors: errors.slice(0, 10) });
  });

  app.put('/api/students/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { id } = req.params;
    const idx = dbState.students.findIndex((s) => s.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
      return;
    }

    const { nis, name, className, rfidCode } = req.body as {
      nis?: string;
      name?: string;
      className?: string;
      rfidCode?: string;
    };

    const cleanNis = (nis || '').trim();
    const cleanName = (name || '').trim();
    const cleanClass = (className || '').trim().toUpperCase();
    const cleanRfid = (rfidCode || '').trim().toUpperCase();

    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(cleanNis) || cleanName.length < 2 || cleanClass.length < 2) {
      res.status(400).json({ error: 'Input NIS, nama, atau kelas tidak valid.' });
      return;
    }
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(cleanRfid)) {
      res.status(400).json({ error: 'Format kode RFID tidak valid.' });
      return;
    }

    if (dbState.students.some((s) => s.id !== id && s.nis.toLowerCase() === cleanNis.toLowerCase())) {
      res.status(409).json({ error: `NIS ${cleanNis} sudah digunakan siswa lain.` });
      return;
    }
    if (dbState.students.some((s) => s.id !== id && s.rfidCode.toLowerCase() === cleanRfid.toLowerCase())) {
      res.status(409).json({ error: `Kode RFID ${cleanRfid} sudah digunakan siswa lain.` });
      return;
    }

    const updated: Student = {
      ...dbState.students[idx],
      nis: cleanNis,
      name: cleanName,
      className: cleanClass,
      rfidCode: cleanRfid,
      updatedAt: new Date().toISOString(),
    };
    dbState.students[idx] = updated;
    saveDb();
    broadcastUpdate('state_changed', { reason: 'student_updated' });
    res.json({ student: updated });
  });

  app.delete('/api/students/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { id } = req.params;
    const before = dbState.students.length;
    dbState.students = dbState.students.filter((s) => s.id !== id);
    if (dbState.students.length === before) {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      return;
    }
    dbState.attendanceLogs = dbState.attendanceLogs.filter((l) => l.studentId !== id);
    dbState.waliRekap = dbState.waliRekap.filter((w) => w.studentId !== id);
    saveDb();
    broadcastUpdate('state_changed', { reason: 'student_deleted' });
    res.json({ ok: true });
  });

  app.post('/api/students/bulk-delete', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { ids } = req.body as { ids?: string[] };
    if (!Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ error: 'Pilih minimal satu siswa untuk dihapus.' });
      return;
    }
    const idSet = new Set(ids.map((v) => String(v)));
    const before = dbState.students.length;
    dbState.students = dbState.students.filter((s) => !idSet.has(s.id));
    const deletedCount = before - dbState.students.length;
    if (deletedCount === 0) {
      res.status(404).json({ error: 'Tidak ada data siswa yang cocok untuk dihapus.' });
      return;
    }
    dbState.attendanceLogs = dbState.attendanceLogs.filter((l) => !idSet.has(l.studentId));
    dbState.waliRekap = dbState.waliRekap.filter((w) => !idSet.has(w.studentId));
    saveDb();
    broadcastUpdate('state_changed', { reason: 'students_bulk_deleted' });
    res.json({ deletedCount });
  });

  app.delete('/api/students', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { confirmPhrase } = req.body as { confirmPhrase?: string };
    if (confirmPhrase !== 'HAPUS SEMUA') {
      res.status(400).json({ error: 'Konfirmasi keamanan tidak sesuai. Ketik "HAPUS SEMUA".' });
      return;
    }
    dbState.students = [];
    dbState.attendanceLogs = [];
    dbState.waliRekap = [];
    saveDb();
    broadcastUpdate('state_changed', { reason: 'database_cleared' });
    res.json({ ok: true });
  });

  // RFID / Camera Scan endpoint (Admin only)
  app.post('/api/attendance/scan', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { code, source } = req.body as { code?: string; source?: ScanSource };
    const cleanCode = (code || '').trim();
    if (!cleanCode) {
      res.status(400).json({ error: 'Kode RFID atau barcode siswa tidak boleh kosong.' });
      return;
    }

    const now = new Date();
    const today = getJakartaDateString(now);
    const dayStatus = checkSchoolDayStatus(today, dbState.holidays);
    if (dayStatus.isLocked) {
      res.status(423).json({
        error: `Sistem absensi terkunci: ${dayStatus.reason}.`,
      });
      return;
    }

    const normalized = cleanCode.toUpperCase();
    const student = dbState.students.find(
      (s) => s.rfidCode.toUpperCase() === normalized || s.nis.toUpperCase() === normalized
    );
    if (!student) {
      res.status(404).json({
        error: `Kartu/Barcode "${cleanCode}" tidak terdaftar di database siswa.`,
      });
      return;
    }

    const existingToday = dbState.attendanceLogs.find(
      (log) => log.date === today && log.studentId === student.id
    );
    if (existingToday) {
      res.status(409).json({
        error: `${student.name} (${student.nis}) sudah tercatat absen hari ini pada pukul ${existingToday.scanTime}. Absensi ganda ditolak.`,
        existingLog: existingToday,
      });
      return;
    }

    const scanTime = getJakartaTimeString(now);
    const punctuality = computePunctuality(scanTime, dbState.settings.entryTime);
    const log: AttendanceLog = {
      id: `${today}_${student.id}`,
      studentId: student.id,
      nis: student.nis,
      studentName: student.name,
      className: student.className,
      rfidCode: student.rfidCode,
      date: today,
      scanTime,
      timestampMs: Date.now(),
      status: punctuality.status,
      lateMinutes: punctuality.lateMinutes,
      sanctionCategory: punctuality.sanctionCategory,
      source: source || 'rfid',
      recordedBy: req.sessionUser!.username,
      createdAt: now.toISOString(),
    };

    dbState.attendanceLogs.unshift(log);
    saveDb();
    broadcastUpdate('scan_recorded', log);
    res.status(201).json({ log });
  });

  // Wali Kelas Rekap upsert (Admin only)
  app.put('/api/wali-rekap', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { studentId, date, status, note } = req.body as {
      studentId?: string;
      date?: string;
      status?: WaliStatus | '';
      note?: string;
    };

    if (!studentId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: 'Data siswa dan tanggal tidak valid.' });
      return;
    }

    const student = dbState.students.find((s) => s.id === studentId);
    if (!student) {
      res.status(404).json({ error: 'Siswa tidak ditemukan.' });
      return;
    }

    const id = `${date}_${student.id}`;
    if (!status) {
      dbState.waliRekap = dbState.waliRekap.filter((r) => r.id !== id);
      saveDb();
      broadcastUpdate('state_changed', { reason: 'wali_rekap_cleared' });
      res.json({ deleted: true });
      return;
    }

    if (!['S', 'I', 'A', 'H'].includes(status)) {
      res.status(400).json({ error: 'Status wali kelas harus S, I, A, atau H.' });
      return;
    }

    const entry: WaliRekap = {
      id,
      studentId: student.id,
      nis: student.nis,
      studentName: student.name,
      className: student.className,
      date,
      status,
      note: (note || '').slice(0, 300),
      updatedBy: req.sessionUser!.username,
      updatedAt: new Date().toISOString(),
    };

    const existingIdx = dbState.waliRekap.findIndex((r) => r.id === id);
    if (existingIdx >= 0) {
      dbState.waliRekap[existingIdx] = entry;
    } else {
      dbState.waliRekap.push(entry);
    }

    saveDb();
    broadcastUpdate('state_changed', { reason: 'wali_rekap_updated' });
    res.json({ entry });
  });

  // School settings (Admin only)
  app.put('/api/settings', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<SchoolSettings>;
    const entryTime = (body.entryTime ?? dbState.settings.entryTime).trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(entryTime)) {
      res.status(400).json({ error: 'Format jam masuk harus HH:mm (misal 07:00).' });
      return;
    }

    const semester = body.semester === 'Genap' ? 'Genap' : 'Ganjil';
    dbState.settings = {
      schoolName: (body.schoolName ?? dbState.settings.schoolName).trim().slice(0, 120),
      npsn: (body.npsn ?? dbState.settings.npsn).trim().slice(0, 20),
      statusAccreditation: (body.statusAccreditation ?? dbState.settings.statusAccreditation).trim().slice(0, 80),
      principalName: (body.principalName ?? dbState.settings.principalName).trim().slice(0, 120),
      academicYear: (body.academicYear ?? dbState.settings.academicYear).trim().slice(0, 30),
      semester,
      entryTime,
      adminName: (body.adminName ?? dbState.settings.adminName).trim().slice(0, 120),
      adminPhotoUrl: body.adminPhotoUrl ?? dbState.settings.adminPhotoUrl,
      schoolLogoUrl: body.schoolLogoUrl ?? dbState.settings.schoolLogoUrl,
      updatedAt: new Date().toISOString(),
    };

    saveDb();
    broadcastUpdate('state_changed', { reason: 'settings_updated' });
    res.json({ settings: dbState.settings });
  });

  // Holidays CRUD (Admin only)
  app.post('/api/holidays', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { title, startDate, endDate, description } = req.body as {
      title?: string;
      startDate?: string;
      endDate?: string;
      description?: string;
    };

    if (!title || title.trim().length < 2) {
      res.status(400).json({ error: 'Nama hari libur minimal 2 karakter.' });
      return;
    }
    if (!startDate || !endDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      res.status(400).json({ error: 'Tanggal mulai dan selesai harus format YYYY-MM-DD.' });
      return;
    }
    if (endDate < startDate) {
      res.status(400).json({ error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.' });
      return;
    }

    const holiday: Holiday = {
      id: `hol-${Date.now()}`,
      title: title.trim().slice(0, 120),
      startDate,
      endDate,
      description: (description || '').trim().slice(0, 300),
      createdBy: req.sessionUser!.username,
      createdAt: new Date().toISOString(),
    };

    dbState.holidays.push(holiday);
    saveDb();
    broadcastUpdate('state_changed', { reason: 'holiday_added' });
    res.status(201).json({ holiday });
  });

  app.delete('/api/holidays/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { id } = req.params;
    const before = dbState.holidays.length;
    dbState.holidays = dbState.holidays.filter((h) => h.id !== id);
    if (dbState.holidays.length === before) {
      res.status(404).json({ error: 'Data hari libur tidak ditemukan.' });
      return;
    }
    saveDb();
    broadcastUpdate('state_changed', { reason: 'holiday_deleted' });
    res.json({ ok: true });
  });

  // Accounts management (Admin only)
  app.post('/api/accounts', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { username, displayName, password, role } = req.body as {
      username?: string;
      displayName?: string;
      password?: string;
      role?: UserRole;
    };

    const cleanUser = (username || '').trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,30}$/.test(cleanUser)) {
      res.status(400).json({ error: 'Username harus 3–30 karakter huruf kecil/angka.' });
      return;
    }
    if (!password || password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }
    if (dbState.accounts.some((a) => a.username === cleanUser)) {
      res.status(409).json({ error: 'Username sudah terdaftar.' });
      return;
    }

    const pwd = hashPassword(password);
    const acc: StoredAccount = {
      id: `acc-${Date.now()}`,
      username: cleanUser,
      displayName: (displayName || cleanUser).trim().slice(0, 80),
      role: role === 'admin' ? 'admin' : 'operator',
      salt: pwd.salt,
      passwordHash: pwd.hash,
      createdAt: new Date().toISOString(),
    };

    dbState.accounts.push(acc);
    saveDb();
    res.status(201).json({ accounts: sanitizeAccounts(dbState.accounts) });
  });

  app.delete('/api/accounts/:id', requireAuth, requireAdmin, (req: AuthedRequest, res: Response) => {
    const { id } = req.params;
    if (id === req.sessionUser!.id) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang aktif digunakan.' });
      return;
    }
    dbState.accounts = dbState.accounts.filter((a) => a.id !== id);
    saveDb();
    res.json({ accounts: sanitizeAccounts(dbState.accounts) });
  });

  // Vite dev middleware or production static
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server Absensi RFID SMAN 1 Majalaya berjalan di http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});
