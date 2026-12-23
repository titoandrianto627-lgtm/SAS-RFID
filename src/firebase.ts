import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  checkSchoolDayStatus,
  computePunctuality,
  generateRfidCode,
  getJakartaDateString,
  getJakartaTimeString,
} from './utils/attendance.ts';
import type {
  AttendanceLog,
  Holiday,
  RegisteredEmail,
  ScanSource,
  SchoolSettings,
  Student,
  UserRole,
  WaliRekap,
  WaliStatus,
} from './types.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Koneksi Firestore offline. Periksa konfigurasi Firebase.');
    }
  }
}

testConnection();

export const BOOTSTRAPPED_ADMIN_EMAIL = 'titoandrianto627@gmail.com';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function hashEmailDocId(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export type FirebaseEmailCheckResult =
  | { authorized: true; role: UserRole; email: string; displayName: string }
  | { authorized: false; reason: string };

export async function verifyAuthorizedFirebaseUser(fbUser: User): Promise<FirebaseEmailCheckResult> {
  const rawEmail = fbUser.email || '';
  const email = normalizeEmail(rawEmail);
  if (!email || !fbUser.emailVerified) {
    return {
      authorized: false,
      reason: 'Akses ditolak. Akun Google belum memiliki email terverifikasi.',
    };
  }

  if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return {
      authorized: true,
      role: 'admin',
      email,
      displayName: fbUser.displayName || email,
    };
  }

  try {
    const docId = await hashEmailDocId(email);
    const regSnap = await getDoc(doc(db, 'registeredEmails', docId));
    if (!regSnap.exists()) {
      return {
        authorized: false,
        reason: `Akses ditolak. Email ${email} belum terdaftar sebagai pengguna resmi oleh Admin.`,
      };
    }

    const regData = regSnap.data();
    const storedEmail = normalizeEmail(String(regData.email || ''));
    if (regData.active !== true || storedEmail !== email) {
      return {
        authorized: false,
        reason: `Akses ditolak. Email ${email} sedang dinonaktifkan atau tidak sesuai.`,
      };
    }

    const role: UserRole = regData.role === 'admin' ? 'admin' : 'operator';
    const displayName = fbUser.displayName || String(regData.displayName || '') || email;
    return {
      authorized: true,
      role,
      email,
      displayName,
    };
  } catch {
    return {
      authorized: false,
      reason: `Akses ditolak. Email ${email} tidak terdaftar atau tidak memiliki izin masuk.`,
    };
  }
}

export async function signInWithGoogleFirebase(): Promise<{
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  role: UserRole;
}> {
  let cred;
  try {
    cred = await signInWithPopup(auth, googleProvider);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        `Domain "${hostname}" belum diizinkan di Firebase Authentication. Tambahkan domain tersebut di Firebase Console → Authentication → Settings → Authorized domains.`
      );
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'Jendela login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.'
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Login Google dibatalkan sebelum selesai.');
    }
    throw err instanceof Error ? err : new Error('Gagal menghubungkan ke akun Google.');
  }
  const user = cred.user;
  const authCheck = await verifyAuthorizedFirebaseUser(user);

  if (!authCheck.authorized) {
    await signOut(auth);
    throw new Error(authCheck.reason);
  }

  const { email, role, displayName } = authCheck;
  const userRef = doc(db, 'users', user.uid);
  const safeDisplayName = (displayName || email.split('@')[0] || 'Pengguna').slice(0, 120);
  const safePhotoUrl = (user.photoURL || '').slice(0, 500);

  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      await updateDoc(userRef, {
        displayName: safeDisplayName,
        role,
        photoUrl: safePhotoUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: user.uid,
        email,
        displayName: safeDisplayName,
        role,
        photoUrl: safePhotoUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  // Ensure default school settings exist when admin first enters
  if (role === 'admin') {
    await ensureDefaultSettingsInFirestore();
  }

  return {
    uid: user.uid,
    email,
    displayName: safeDisplayName,
    photoUrl: user.photoURL || undefined,
    role,
  };
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function ensureDefaultSettingsInFirestore(): Promise<void> {
  const settingsRef = doc(db, 'settings', 'school');
  try {
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      await setDoc(settingsRef, {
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
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/school');
  }
}

export function subscribeFirestoreCollections(
  role: UserRole,
  onSettings: (settings: SchoolSettings) => void,
  onHolidays: (holidays: Holiday[]) => void,
  onStudents: (students: Student[]) => void,
  onLogs: (logs: AttendanceLog[]) => void,
  onWaliRekap: (rekap: WaliRekap[]) => void
): () => void {
  const unsubs: Array<() => void> = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'settings', 'school'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          onSettings({
            schoolName: d.schoolName || 'SMAN 1 MAJALAYA KAB. KARAWANG',
            npsn: d.npsn || '69915810',
            statusAccreditation: d.statusAccreditation || 'Negeri / Terakreditasi B',
            principalName: d.principalName || 'Dr. Ratih Komala, M.Pd.',
            academicYear: d.academicYear || '2026/2027',
            semester: d.semester === 'Genap' ? 'Genap' : 'Ganjil',
            entryTime: d.entryTime || '07:00',
            adminName: d.adminName || 'Dr. Ratih Komala, M.Pd.',
            adminPhotoUrl: d.adminPhotoUrl || '',
            schoolLogoUrl: d.schoolLogoUrl || '',
            updatedAt: new Date().toISOString(),
          });
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'settings/school')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'holidays'), limit(100)),
      (snap) => {
        const items: Holiday[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            title: v.title,
            startDate: v.startDate,
            endDate: v.endDate,
            description: v.description || '',
            createdBy: v.createdBy,
            createdAt: new Date().toISOString(),
          };
        });
        onHolidays(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'holidays')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'students'), limit(500)),
      (snap) => {
        const items: Student[] = snap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            nis: v.nis,
            name: v.name,
            className: v.className,
            rfidCode: v.rfidCode,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        });
        onStudents(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'students')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'attendanceLogs'), limit(1000)),
      (snap) => {
        const items: AttendanceLog[] = snap.docs
          .map((d) => {
            const v = d.data();
            return {
              id: d.id,
              studentId: v.studentId,
              nis: v.nis,
              studentName: v.studentName,
              className: v.className,
              rfidCode: v.rfidCode,
              date: v.date,
              scanTime: v.scanTime,
              timestampMs: Number(v.timestampMs || 0),
              status: v.status === 'terlambat' ? ('terlambat' as const) : ('tepat_waktu' as const),
              lateMinutes: Number(v.lateMinutes || 0),
              sanctionCategory: v.sanctionCategory || 'Tidak Ada (Tepat Waktu)',
              source: (v.source || 'rfid') as ScanSource,
              recordedBy: v.recordedBy,
              createdAt: new Date().toISOString(),
            };
          })
          .sort((a, b) => b.timestampMs - a.timestampMs);
        onLogs(items);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'attendanceLogs')
    )
  );

  if (role === 'admin') {
    unsubs.push(
      onSnapshot(
        query(collection(db, 'waliRekap'), limit(1000)),
        (snap) => {
          const items: WaliRekap[] = snap.docs.map((d) => {
            const v = d.data();
            return {
              id: d.id,
              studentId: v.studentId,
              nis: v.nis,
              studentName: v.studentName,
              className: v.className,
              date: v.date,
              status: v.status as WaliStatus,
              note: v.note || '',
              updatedBy: v.updatedBy,
              updatedAt: new Date().toISOString(),
            };
          });
          onWaliRekap(items);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'waliRekap')
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function addStudentFirestore(input: {
  nis: string;
  name: string;
  className: string;
  rfidCode?: string;
}): Promise<void> {
  const cleanNis = input.nis.trim();
  const cleanRfid = (input.rfidCode || generateRfidCode(cleanNis)).trim().toUpperCase();
  const path = `students/${cleanNis}`;
  try {
    await setDoc(doc(db, 'students', cleanNis), {
      nis: cleanNis,
      name: input.name.trim(),
      className: input.className.trim().toUpperCase(),
      rfidCode: cleanRfid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudentFirestore(
  id: string,
  input: { nis: string; name: string; className: string; rfidCode: string }
): Promise<void> {
  const path = `students/${id}`;
  try {
    await updateDoc(doc(db, 'students', id), {
      nis: input.nis.trim(),
      name: input.name.trim(),
      className: input.className.trim().toUpperCase(),
      rfidCode: input.rfidCode.trim().toUpperCase(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function deleteRefsInBatches(refs: DocumentReference[]): Promise<void> {
  const chunkSize = 400;
  for (let i = 0; i < refs.length; i += chunkSize) {
    const batch = writeBatch(db);
    refs.slice(i, i + chunkSize).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

export async function deleteRelatedStudentRecordsFirestore(studentIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(studentIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) return;

  const refs: DocumentReference[] = [];
  const inChunkSize = 25;

  for (let i = 0; i < uniqueIds.length; i += inChunkSize) {
    const idGroup = uniqueIds.slice(i, i + inChunkSize);

    try {
      const logsSnap = await getDocs(
        query(collection(db, 'attendanceLogs'), where('studentId', 'in', idGroup))
      );
      logsSnap.docs.forEach((d) => refs.push(d.ref));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'attendanceLogs');
    }

    try {
      const waliSnap = await getDocs(
        query(collection(db, 'waliRekap'), where('studentId', 'in', idGroup))
      );
      waliSnap.docs.forEach((d) => refs.push(d.ref));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'waliRekap');
    }
  }

  if (refs.length > 0) {
    try {
      await deleteRefsInBatches(refs);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'attendanceLogs');
    }
  }
}

async function clearCollectionInBatches(
  collectionName: 'students' | 'attendanceLogs' | 'waliRekap'
): Promise<void> {
  while (true) {
    const snap = await getDocs(query(collection(db, collectionName), limit(400)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    if (snap.size < 400) break;
  }
}

export async function deleteStudentFirestore(id: string): Promise<void> {
  const path = `students/${id}`;
  try {
    await deleteDoc(doc(db, 'students', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  await deleteRelatedStudentRecordsFirestore([id]);
}

export async function deleteSelectedStudentsFirestore(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  try {
    const chunkSize = 400;
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((id) => batch.delete(doc(db, 'students', id)));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'students');
  }
  await deleteRelatedStudentRecordsFirestore(ids);
  return ids.length;
}

export async function clearAllStudentsFirestore(): Promise<void> {
  try {
    await clearCollectionInBatches('students');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'students');
  }
  try {
    await clearCollectionInBatches('attendanceLogs');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'attendanceLogs');
  }
  try {
    await clearCollectionInBatches('waliRekap');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'waliRekap');
  }
}

export async function scanAttendanceFirestore(
  code: string,
  source: ScanSource,
  students: Student[],
  holidays: Holiday[],
  entryTime: string,
  existingLogs: AttendanceLog[]
): Promise<AttendanceLog> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Pengguna belum terautentikasi.');

  const now = new Date();
  const today = getJakartaDateString(now);
  const localDayCheck = checkSchoolDayStatus(today, holidays);
  if (localDayCheck.isLocked) {
    throw new Error(`Sistem absensi terkunci: ${localDayCheck.reason}.`);
  }

  // Re-verify live holidays from Firestore so newly added holidays immediately lock scanning
  try {
    const liveHolidaySnap = await getDocs(query(collection(db, 'holidays'), limit(200)));
    const liveHolidays: Holiday[] = liveHolidaySnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || 'Hari Libur'),
        startDate: String(data.startDate || ''),
        endDate: String(data.endDate || data.startDate || ''),
        description: data.description ? String(data.description) : undefined,
        createdBy: String(data.createdBy || ''),
        createdAt: '',
      };
    });
    const liveDayCheck = checkSchoolDayStatus(today, liveHolidays);
    if (liveDayCheck.isLocked) {
      throw new Error(`Sistem absensi terkunci: ${liveDayCheck.reason}.`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Sistem absensi terkunci:')) {
      throw err;
    }
  }

  const normalized = code.trim().toUpperCase();
  const student = students.find(
    (s) => s.rfidCode.toUpperCase() === normalized || s.nis.toUpperCase() === normalized
  );
  if (!student) {
    throw new Error(`Kartu/Barcode "${code}" tidak terdaftar di database siswa.`);
  }

  const duplicate = existingLogs.find((l) => l.date === today && l.studentId === student.id);
  if (duplicate) {
    throw new Error(
      `${student.name} (${student.nis}) sudah melakukan absensi hari ini pada pukul ${duplicate.scanTime}. Absensi ganda ditolak.`
    );
  }

  const scanTime = getJakartaTimeString(now);
  const punctuality = computePunctuality(scanTime, entryTime);
  const docId = `${today}_${student.id}`;

  const payload = {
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
    source,
    recordedBy: uid,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'attendanceLogs', docId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `attendanceLogs/${docId}`);
  }

  return {
    id: docId,
    ...payload,
    createdAt: now.toISOString(),
  };
}

export async function upsertWaliRekapFirestore(
  student: Student,
  date: string,
  status: WaliStatus | '',
  note: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Pengguna belum terautentikasi.');
  const docId = `${date}_${student.id}`;
  const ref = doc(db, 'waliRekap', docId);
  try {
    if (!status) {
      await deleteDoc(ref);
      return;
    }
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        nis: student.nis,
        studentName: student.name,
        className: student.className,
        status,
        note: note.slice(0, 300),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        studentId: student.id,
        nis: student.nis,
        studentName: student.name,
        className: student.className,
        date,
        status,
        note: note.slice(0, 300),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `waliRekap/${docId}`);
  }
}

export async function saveSettingsFirestore(settings: SchoolSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'school'), {
      schoolName: settings.schoolName.slice(0, 120),
      npsn: settings.npsn.slice(0, 20),
      statusAccreditation: settings.statusAccreditation.slice(0, 80),
      principalName: settings.principalName.slice(0, 120),
      academicYear: settings.academicYear.slice(0, 30),
      semester: settings.semester,
      entryTime: settings.entryTime,
      adminName: settings.adminName.slice(0, 120),
      adminPhotoUrl: (settings.adminPhotoUrl || '').slice(0, 2000),
      schoolLogoUrl: (settings.schoolLogoUrl || '').slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/school');
  }
}

export async function addHolidayFirestore(input: {
  title: string;
  startDate: string;
  endDate: string;
  description?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Pengguna belum terautentikasi.');
  const id = `hol-${Date.now()}`;
  try {
    await setDoc(doc(db, 'holidays', id), {
      title: input.title.trim().slice(0, 120),
      startDate: input.startDate,
      endDate: input.endDate,
      description: (input.description || '').trim().slice(0, 300),
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `holidays/${id}`);
  }
}

export async function deleteHolidayFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'holidays', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `holidays/${id}`);
  }
}

export function subscribeRegisteredEmailsFirestore(
  onEmails: (emails: RegisteredEmail[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'registeredEmails'), limit(200)),
    (snap) => {
      const items: RegisteredEmail[] = snap.docs
        .map((d) => {
          const v = d.data();
          return {
            id: d.id,
            email: String(v.email || ''),
            displayName: String(v.displayName || ''),
            role: v.role === 'admin' ? ('admin' as const) : ('operator' as const),
            active: v.active === true,
            addedBy: String(v.addedBy || ''),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        })
        .sort((a, b) => a.email.localeCompare(b.email));
      onEmails(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'registeredEmails')
  );
}

export async function addRegisteredEmailFirestore(input: {
  email: string;
  displayName: string;
  role: UserRole;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Pengguna belum terautentikasi.');

  const cleanEmail = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length < 5 || cleanEmail.length > 160) {
    throw new Error('Format alamat email tidak valid.');
  }
  if (cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL) {
    throw new Error('Email admin utama sudah terdaftar secara permanen di sistem.');
  }

  const cleanName = (input.displayName.trim() || cleanEmail.split('@')[0] || 'Pengguna').slice(0, 120);
  const docId = await hashEmailDocId(cleanEmail);
  const ref = doc(db, 'registeredEmails', docId);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName: cleanName,
        role: input.role,
        active: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email: cleanEmail,
        displayName: cleanName,
        role: input.role,
        active: true,
        addedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `registeredEmails/${docId}`);
  }
}

export async function toggleRegisteredEmailActiveFirestore(
  id: string,
  active: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'registeredEmails', id), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `registeredEmails/${id}`);
  }
}

export async function deleteRegisteredEmailFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'registeredEmails', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `registeredEmails/${id}`);
  }
}
