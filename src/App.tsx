import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  ScanLine,
  Search,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getVoiceEnabled,
  setVoiceEnabledStorage,
  speakHumanVoice,
  stopHumanVoice,
} from './utils/voiceNotification.ts';
import { DashboardView } from './components/DashboardView.tsx';
import { DisciplineView } from './components/DisciplineView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { GuideView } from './components/GuideView.tsx';
import { LiveReportView } from './components/LiveReportView.tsx';
import { LoginPage } from './components/LoginPage.tsx';
import { MonthlyRekapView } from './components/MonthlyRekapView.tsx';
import { ScannerView } from './components/ScannerView.tsx';
import { SchoolCrest } from './components/SchoolCrest.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { StudentsView } from './components/StudentsView.tsx';
import { ToastContainer } from './components/Toast.tsx';
import type { ToastMessage } from './components/Toast.tsx';
import { WaliRekapView } from './components/WaliRekapView.tsx';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  addHolidayFirestore,
  addRegisteredEmailFirestore,
  addStudentFirestore,
  auth,
  clearAllStudentsFirestore,
  deleteHolidayFirestore,
  deleteRegisteredEmailFirestore,
  deleteRelatedStudentRecordsFirestore,
  deleteSelectedStudentsFirestore,
  deleteStudentFirestore,
  saveSettingsFirestore,
  scanAttendanceFirestore,
  signInWithGoogleFirebase,
  signOutFirebase,
  subscribeFirestoreCollections,
  subscribeRegisteredEmailsFirestore,
  toggleRegisteredEmailActiveFirestore,
  updateStudentFirestore,
  upsertWaliRekapFirestore,
  verifyAuthorizedFirebaseUser,
} from './firebase.ts';
import type {
  AttendanceLog,
  AuthSession,
  Holiday,
  LocalAccount,
  MenuKey,
  RegisteredEmail,
  ScanSource,
  SchoolSettings,
  Student,
  UserRole,
  WaliRekap,
  WaliStatus,
} from './types.ts';

const DEFAULT_SETTINGS: SchoolSettings = {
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
  updatedAt: new Date().toISOString(),
};

interface NavItem {
  key: MenuKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'live_report', label: 'Live Report', icon: Radio },
  { key: 'scanner', label: 'Scanner RFID', icon: ScanLine, adminOnly: true },
  { key: 'kedisiplinan', label: 'Kedisiplinan', icon: AlertTriangle, adminOnly: true },
  { key: 'students', label: 'Database Siswa', icon: Database, adminOnly: true },
  { key: 'rekap_bulanan', label: 'Rekap Bulanan', icon: Calendar, adminOnly: true },
  { key: 'rekap_wali', label: 'Rekap Wali Kelas', icon: ClipboardCheck, adminOnly: true },
  { key: 'pengaturan', label: 'Pengaturan', icon: Settings, adminOnly: true },
  { key: 'panduan', label: 'Panduan & Teknis', icon: BookOpen, adminOnly: true },
];

function AppShell() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeMenu, setActiveMenu] = useState<MenuKey>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [railCompact, setRailCompact] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => getVoiceEnabled());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [settings, setSettings] = useState<SchoolSettings>(DEFAULT_SETTINGS);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [waliRekap, setWaliRekap] = useState<WaliRekap[]>([]);
  const [accounts, setAccounts] = useState<LocalAccount[]>([]);
  const [registeredEmails, setRegisteredEmails] = useState<RegisteredEmail[]>([]);
  const popupAuthInProgressRef = useRef(false);

  const toggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      setVoiceEnabledStorage(next);
      if (next) {
        speakHumanVoice('Notifikasi suara manusia diaktifkan.', { force: true });
      } else {
        stopHumanVoice();
      }
      return next;
    });
  }, []);

  const notify = useCallback(
    (
      type: 'success' | 'error' | 'info',
      title: string,
      description?: string,
      speechText?: string,
      speechDelayMs?: number
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, title, description }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);

      if (voiceEnabled) {
        const spoken =
          speechText ||
          (description ? `${title}. ${description}` : title);
        speakHumanVoice(spoken, { delayMs: speechDelayMs });
      }
    },
    [voiceEnabled]
  );

  const notifyRef = useRef(notify);
  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let mounted = true;
    const unsubscribeFirebase = onAuthStateChanged(auth, async (fbUser) => {
      if (!mounted) return;
      if (fbUser) {
        if (popupAuthInProgressRef.current) return;
        const authCheck = await verifyAuthorizedFirebaseUser(fbUser);
        if (!mounted) return;
        if (!authCheck.authorized) {
          await signOutFirebase();
          setSession(null);
          setAuthChecking(false);
          notifyRef.current('error', 'Akses Ditolak', authCheck.reason);
          return;
        }
        setSession({
          id: fbUser.uid,
          username: authCheck.email.split('@')[0] || 'google-user',
          email: authCheck.email,
          displayName: authCheck.displayName,
          role: authCheck.role,
          photoUrl: fbUser.photoURL || undefined,
          authMode: 'firebase',
        });
        setAuthChecking(false);
        return;
      }

      try {
        const res = await fetch('/api/auth/me', { credentials: 'include' });
        if (res.ok) {
          const data = (await res.json()) as { user: AuthSession | null };
          if (mounted && data.user) {
            setSession(data.user);
            setAuthChecking(false);
            return;
          }
        }
      } catch {
        // Ignore network error
      }
      if (mounted) {
        setSession(null);
        setAuthChecking(false);
      }
    });

    return () => {
      mounted = false;
      unsubscribeFirebase();
    };
  }, []);

  const fetchLocalState = useCallback(async () => {
    const res = await fetch('/api/state', { credentials: 'include' });
    if (!res.ok) return;
    const data = (await res.json()) as {
      settings: SchoolSettings;
      holidays: Holiday[];
      students: Student[];
      attendanceLogs: AttendanceLog[];
      waliRekap: WaliRekap[];
      accounts: LocalAccount[];
    };
    setSettings(data.settings);
    setHolidays(data.holidays);
    setStudents(data.students);
    setAttendanceLogs(data.attendanceLogs);
    setWaliRekap(data.waliRekap);
    setAccounts(data.accounts || []);
  }, []);

  useEffect(() => {
    if (!session) return;

    if (session.authMode === 'firebase') {
      const unsubs: Array<() => void> = [
        subscribeFirestoreCollections(
          session.role,
          setSettings,
          setHolidays,
          setStudents,
          setAttendanceLogs,
          setWaliRekap
        ),
      ];
      if (session.role === 'admin') {
        unsubs.push(subscribeRegisteredEmailsFirestore(setRegisteredEmails));
      } else {
        setRegisteredEmails([]);
      }
      return () => {
        unsubs.forEach((u) => u());
      };
    }

    void fetchLocalState();
    const sse = new EventSource('/api/events', { withCredentials: true });
    const handleSync = () => {
      void fetchLocalState();
    };
    sse.addEventListener('state_changed', handleSync);
    sse.addEventListener('scan_recorded', handleSync);
    return () => {
      sse.close();
    };
  }, [session, fetchLocalState]);

  const visibleNavItems = useMemo(() => {
    if (!session) return [];
    return NAV_ITEMS.filter((item) => !item.adminOnly || session.role === 'admin');
  }, [session]);

  useEffect(() => {
    if (session?.role === 'operator' && activeMenu !== 'dashboard' && activeMenu !== 'live_report') {
      setActiveMenu('dashboard');
    }
  }, [session, activeMenu]);

  const validStudentIds = useMemo(() => new Set(students.map((s) => s.id)), [students]);

  const activeAttendanceLogs = useMemo(
    () => attendanceLogs.filter((l) => validStudentIds.has(l.studentId)),
    [attendanceLogs, validStudentIds]
  );

  const activeWaliRekap = useMemo(
    () => waliRekap.filter((w) => validStudentIds.has(w.studentId)),
    [waliRekap, validStudentIds]
  );

  const quickSearchMatches = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    return students
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [globalSearch, students]);

  const handleGoogleLogin = async () => {
    popupAuthInProgressRef.current = true;
    try {
      const profile = await signInWithGoogleFirebase();
      setSession({
        id: profile.uid,
        username: profile.email.split('@')[0],
        email: profile.email,
        displayName: profile.displayName,
        role: profile.role,
        photoUrl: profile.photoUrl,
        authMode: 'firebase',
      });
      notify('success', 'Berhasil Masuk via Google', `Masuk sebagai ${profile.displayName} (${profile.role}).`);
    } finally {
      popupAuthInProgressRef.current = false;
    }
  };

  const handleLogout = async () => {
    if (session?.authMode === 'firebase') {
      await signOutFirebase();
    } else {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    }
    setSession(null);
    setActiveMenu('dashboard');
    notify('info', 'Keluar dari Sistem', 'Sesi Anda telah diakhiri.');
  };

  const handleSaveSettings = async (next: SchoolSettings) => {
    if (!session || session.role !== 'admin') return;
    if (session.authMode === 'firebase') {
      await saveSettingsFirestore(next);
    } else {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(next),
      });
      const data = (await res.json()) as { settings?: SchoolSettings; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan pengaturan.');
      if (data.settings) setSettings(data.settings);
    }
    setSession((prev) =>
      prev && prev.role === 'admin'
        ? {
            ...prev,
            photoUrl: next.adminPhotoUrl || prev.photoUrl,
          }
        : prev
    );
  };

  const handleSemesterChange = async (semester: 'Ganjil' | 'Genap') => {
    await handleSaveSettings({ ...settings, semester });
    notify('success', 'Semester Diperbarui', `Semester aktif diubah menjadi ${semester}.`);
  };

  const handleAddStudent = async (input: {
    nis: string;
    name: string;
    className: string;
    rfidCode?: string;
  }) => {
    if (session?.authMode === 'firebase') {
      const cleanNis = input.nis.trim();
      const hasOrphanedRecords =
        attendanceLogs.some((l) => l.studentId === cleanNis) ||
        waliRekap.some((w) => w.studentId === cleanNis);
      if (hasOrphanedRecords) {
        await deleteRelatedStudentRecordsFirestore([cleanNis]);
      }
      await addStudentFirestore(input);
    } else {
      const res = await fetch('/api/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menambah siswa.');
      await fetchLocalState();
    }
  };

  const handleUpdateStudent = async (
    id: string,
    input: { nis: string; name: string; className: string; rfidCode: string }
  ) => {
    if (session?.authMode === 'firebase') {
      await updateStudentFirestore(id, input);
    } else {
      const res = await fetch(`/api/students/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui siswa.');
      await fetchLocalState();
    }
  };

  const handleDeleteStudent = async (id: string) => {
    if (session?.authMode === 'firebase') {
      await deleteStudentFirestore(id);
    } else {
      const res = await fetch(`/api/students/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus siswa.');
      await fetchLocalState();
    }
  };

  const handleDeleteSelectedStudents = async (ids: string[]) => {
    if (ids.length === 0) return;
    if (session?.authMode === 'firebase') {
      await deleteSelectedStudentsFirestore(ids);
    } else {
      const res = await fetch('/api/students/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ids }),
      });
      const data = (await res.json()) as { deletedCount?: number; error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus siswa terpilih.');
      await fetchLocalState();
    }
  };

  const handleImportStudents = async (
    rows: Array<{ nis: string; name: string; className: string; rfidCode?: string }>
  ) => {
    if (session?.authMode === 'firebase') {
      let added = 0;
      let skipped = 0;
      const errors: string[] = [];
      const existingNisSet = new Set(students.map((s) => s.nis.toLowerCase()));
      const orphanRecordIds = new Set([
        ...attendanceLogs.map((l) => l.studentId),
        ...waliRekap.map((w) => w.studentId),
      ]);
      const orphanedToClean: string[] = [];
      const toAdd: Array<{ nis: string; name: string; className: string; rfidCode?: string }> = [];

      for (const r of rows) {
        const cleanNis = r.nis.trim();
        if (existingNisSet.has(cleanNis.toLowerCase())) {
          skipped++;
          errors.push(`NIS ${r.nis} duplikat.`);
          continue;
        }
        existingNisSet.add(cleanNis.toLowerCase());
        if (orphanRecordIds.has(cleanNis)) {
          orphanedToClean.push(cleanNis);
        }
        toAdd.push(r);
      }

      if (orphanedToClean.length > 0) {
        await deleteRelatedStudentRecordsFirestore(orphanedToClean);
      }

      for (const r of toAdd) {
        await addStudentFirestore(r);
        added++;
      }
      return { added, skipped, errors };
    }

    const res = await fetch('/api/students/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ rows }),
    });
    const data = (await res.json()) as {
      added?: number;
      skipped?: number;
      errors?: string[];
      error?: string;
    };
    if (!res.ok) throw new Error(data.error || 'Gagal mengimpor Excel.');
    await fetchLocalState();
    return {
      added: data.added || 0,
      skipped: data.skipped || 0,
      errors: data.errors || [],
    };
  };

  const handleClearAllStudents = async () => {
    if (session?.authMode === 'firebase') {
      await clearAllStudentsFirestore();
    } else {
      const res = await fetch('/api/students', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ confirmPhrase: 'HAPUS SEMUA' }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal mengosongkan database.');
      await fetchLocalState();
    }
  };

  const handleScan = async (code: string, source: ScanSource): Promise<AttendanceLog> => {
    if (session?.authMode === 'firebase') {
      return await scanAttendanceFirestore(
        code,
        source,
        students,
        holidays,
        settings.entryTime,
        activeAttendanceLogs
      );
    }

    const res = await fetch('/api/attendance/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ code, source }),
    });
    const data = (await res.json()) as { log?: AttendanceLog; error?: string };
    if (!res.ok || !data.log) {
      throw new Error(data.error || 'Pemindaian gagal.');
    }
    await fetchLocalState();
    return data.log;
  };

  const handleSaveWaliRekap = async (
    student: Student,
    date: string,
    status: WaliStatus | '',
    note: string
  ) => {
    if (session?.authMode === 'firebase') {
      await upsertWaliRekapFirestore(student, date, status, note);
    } else {
      const res = await fetch('/api/wali-rekap', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ studentId: student.id, date, status, note }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan rekap wali kelas.');
      await fetchLocalState();
    }
  };

  const handleAddHoliday = async (input: {
    title: string;
    startDate: string;
    endDate: string;
    description?: string;
  }) => {
    if (session?.authMode === 'firebase') {
      await addHolidayFirestore(input);
    } else {
      const res = await fetch('/api/holidays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menambah hari libur.');
      await fetchLocalState();
    }
  };

  const handleDeleteHoliday = async (id: string) => {
    if (session?.authMode === 'firebase') {
      await deleteHolidayFirestore(id);
    } else {
      const res = await fetch(`/api/holidays/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Gagal menghapus hari libur.');
      await fetchLocalState();
    }
  };

  const handleAddAccount = async (input: {
    username: string;
    displayName: string;
    password: string;
    role: UserRole;
  }) => {
    const res = await fetch('/api/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(input),
    });
    const data = (await res.json()) as { accounts?: LocalAccount[]; error?: string };
    if (!res.ok) throw new Error(data.error || 'Gagal membuat akun.');
    if (data.accounts) setAccounts(data.accounts);
  };

  const handleDeleteAccount = async (id: string) => {
    const res = await fetch(`/api/accounts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    const data = (await res.json()) as { accounts?: LocalAccount[]; error?: string };
    if (!res.ok) throw new Error(data.error || 'Gagal menghapus akun.');
    if (data.accounts) setAccounts(data.accounts);
  };

  const handleAddRegisteredEmail = async (input: {
    email: string;
    displayName: string;
    role: UserRole;
  }) => {
    await addRegisteredEmailFirestore(input);
  };

  const handleToggleRegisteredEmail = async (id: string, active: boolean) => {
    await toggleRegisteredEmailActiveFirestore(id, active);
  };

  const handleDeleteRegisteredEmail = async (id: string) => {
    await deleteRegisteredEmailFirestore(id);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F5EDE7] flex items-center justify-center">
        <p className="text-sm text-[#4A3F6E] font-medium">Memuat sistem presensi...</p>
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <LoginPage
          onLocalLoginSuccess={(user) => setSession(user)}
          onGoogleLogin={handleGoogleLogin}
          notify={notify}
        />
      </>
    );
  }

  const currentNavLabel =
    NAV_ITEMS.find((i) => i.key === activeMenu)?.label || 'Dashboard';

  const todayLogsCount = activeAttendanceLogs.filter((l) => {
    const todayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    return l.date === todayStr;
  }).length;

  const firstName = session.displayName.split(' ')[0] || 'Admin';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#BEC3FC] via-[#B3B8FA] to-[#A4AAFA] lg:p-5 xl:p-6 flex justify-center">
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <div className="w-full max-w-[1440px] bg-[#FAF6F1] lg:rounded-[34px] lg:shadow-[0_28px_72px_rgba(67,65,158,0.24)] lg:border-[3px] lg:border-white/75 flex min-h-screen lg:min-h-[calc(100vh-3rem)] lg:p-3.5 gap-4 overflow-x-clip">
        {/* Mobile Sidebar Backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#1E1952]/35 backdrop-blur-[1px] lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Vibrant 3D Periwinkle Clay Sidebar */}
        <aside
          className={`no-print fixed lg:sticky top-0 left-0 z-40 h-screen lg:h-auto lg:min-h-[calc(100vh-4.75rem)] bg-gradient-to-b from-[#7C80F7] via-[#6D71ED] to-[#6164E3] text-white lg:rounded-[28px] shadow-[0_18px_38px_rgba(97,100,227,0.36),inset_0_2px_4px_rgba(255,255,255,0.35)] flex flex-col justify-between transition-all duration-200 shrink-0 ${
            railCompact ? 'w-[86px]' : 'w-[228px]'
          } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
        >
          <div className="p-4 space-y-5 overflow-y-auto">
            {/* Centered 3D Medallion Crest & Greeting */}
            <div className="relative pt-1 pb-2 flex flex-col items-center text-center">
              <button
                type="button"
                onClick={() => setRailCompact((prev) => !prev)}
                className="hidden lg:inline-flex absolute right-0 top-0 p-1.5 rounded-xl text-white/75 hover:text-white hover:bg-white/15 transition-colors"
                title={railCompact ? 'Perluas menu' : 'Ciutkan menu'}
                aria-label={railCompact ? 'Perluas menu' : 'Ciutkan menu'}
              >
                {railCompact ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden absolute right-0 top-0 p-1 text-white/80 hover:text-white"
                aria-label="Tutup menu"
              >
                <X className="w-5 h-5" />
              </button>

              <div
                className={`${
                  railCompact ? 'w-11 h-11 mt-5' : 'w-16 h-16'
                } rounded-full bg-white shadow-[0_10px_22px_rgba(40,38,118,0.26),inset_0_-3px_6px_rgba(212,216,252,0.75)] flex items-center justify-center transition-all`}
              >
                <SchoolCrest
                  logoUrl={settings.schoolLogoUrl}
                  size={railCompact ? 30 : 44}
                  className="border-transparent bg-transparent shadow-none"
                />
              </div>

              {!railCompact && (
                <div className="mt-2.5 space-y-0.5 max-w-full px-2">
                  <p className="text-sm font-bold text-white tracking-tight truncate">
                    SAS-RFID
                  </p>
                  <p className="text-xs font-medium text-white/85 truncate">
                    Halo, {firstName}! 👋
                  </p>
                </div>
              )}
            </div>

            {/* Menu Items */}
            <nav className="space-y-1.5">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeMenu === item.key;
                const showBadge = item.key === 'live_report' && todayLogsCount > 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    title={railCompact ? item.label : undefined}
                    onClick={() => {
                      setActiveMenu(item.key);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center ${
                      railCompact ? 'justify-center px-2' : 'justify-between px-3.5'
                    } py-2.5 text-sm font-medium rounded-2xl transition-all whitespace-nowrap ${
                      active
                        ? 'bg-[#FDFBF8] text-[#5556DF] shadow-[0_10px_20px_rgba(44,42,126,0.22)] font-semibold'
                        : 'text-white/90 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#5556DF]' : 'text-white/90'
                        }`}
                      />
                      {!railCompact && <span className="truncate">{item.label}</span>}
                    </span>
                    {!railCompact && showBadge && (
                      <span className="px-2 py-0.5 rounded-full bg-[#FF6E91] text-white text-[10px] font-bold font-mono tabular-nums shadow-xs">
                        {todayLogsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Bottom 3D Coral-Peach Promo Card & Logout */}
          <div className="p-4 space-y-2.5">
            {!railCompact && (
              <div className="bg-gradient-to-b from-[#FFD2CB] to-[#FFBDB5] text-[#4E2223] rounded-[22px] p-3.5 text-center space-y-2 shadow-[0_12px_24px_rgba(43,39,122,0.24),inset_0_2px_4px_rgba(255,255,255,0.65)]">
                <div className="w-11 h-11 rounded-2xl overflow-hidden mx-auto shadow-[0_6px_14px_rgba(220,108,108,0.25)] bg-[#FFC8C1]">
                  <img
                    src="/src/assets/images/clay_sidebar_crown_1797389392461.jpg"
                    alt="Mahkota sekolah"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover scale-110"
                  />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#3C191B]">
                    {session.role === 'admin' ? 'Terminal Cepat' : 'Pantau Live'}
                  </p>
                  <p className="text-[11px] text-[#784346] leading-snug mt-0.5">
                    {session.role === 'admin'
                      ? 'Scan kartu RFID & QR siswa real-time'
                      : 'Pantau kehadiran siswa hari ini'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveMenu(session.role === 'admin' ? 'scanner' : 'live_report');
                    setSidebarOpen(false);
                  }}
                  className="w-full py-2 text-xs font-bold text-white bg-gradient-to-r from-[#FF7596] to-[#F45A7F] hover:opacity-95 rounded-full shadow-[0_6px_14px_rgba(244,90,127,0.35)] transition-opacity"
                >
                  {session.role === 'admin' ? 'Buka Scanner' : 'Live Report'}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleLogout}
              title="Keluar dari sistem"
              className={`w-full flex items-center ${
                railCompact ? 'justify-center px-2' : 'justify-center gap-2 px-3.5'
              } py-2 text-xs font-semibold text-white/95 bg-white/15 hover:bg-white/25 rounded-2xl transition-colors`}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              {!railCompact && <span>Keluar</span>}
            </button>
          </div>
        </aside>

        {/* Main Workspace Viewport */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Playful 3D Clay Header Bar */}
          <header className="no-print px-4 sm:px-6 pt-4 pb-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 text-[#5556DF] hover:text-[#1E1952] bg-white rounded-2xl shadow-xs"
                aria-label="Buka navigasi"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-xl sm:text-2xl font-bold text-[#1E1952] tracking-tight truncate">
                {currentNavLabel}
              </h1>
            </div>

            {/* Centered Pill Search */}
            <div className="relative hidden md:block w-72 lg:w-80">
              <Search className="w-4 h-4 text-[#8D8AA8] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Cari siswa, NIS, atau kelas..."
                className="w-full pl-11 pr-4 py-2.5 text-xs bg-white border border-white rounded-full shadow-[0_6px_18px_rgba(95,92,160,0.08)] focus:outline-none focus:ring-2 focus:ring-[#7C80F7] text-[#1E1952] placeholder:text-[#9693B0]"
              />
              {quickSearchMatches.length > 0 && (
                <div className="absolute left-0 right-0 top-12 z-30 bg-white border border-[#EEEAF7] rounded-2xl shadow-xl p-1.5 space-y-0.5">
                  {quickSearchMatches.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setGlobalSearch('');
                        setActiveMenu(session.role === 'admin' ? 'students' : 'live_report');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#EFEAF9] text-xs flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-[#1E1952] truncate">{st.name}</span>
                      <span className="font-mono text-[11px] text-[#6366E5] shrink-0">
                        {st.className}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={toggleVoice}
                title={
                  voiceEnabled
                    ? 'Suara notifikasi manusia aktif (klik untuk membisukan)'
                    : 'Suara notifikasi manusia nonaktif (klik untuk mengaktifkan)'
                }
                aria-label={voiceEnabled ? 'Bisukan suara notifikasi' : 'Aktifkan suara notifikasi'}
                className={`relative inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-full transition-all whitespace-nowrap shadow-[0_6px_16px_rgba(95,92,160,0.1)] border ${
                  voiceEnabled
                    ? 'text-[#5556DF] bg-white border-white hover:bg-[#F5F3FF]'
                    : 'text-[#8884A0] bg-white/80 border-white hover:bg-white'
                }`}
              >
                {voiceEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#6366E5]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[#9693B0]" />
                )}
                <span className="hidden xl:inline">{voiceEnabled ? 'Suara Aktif' : 'Bisukan'}</span>
              </button>

              {session.role === 'admin' && activeMenu !== 'scanner' && (
                <button
                  type="button"
                  onClick={() => setActiveMenu('scanner')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#877CF7] to-[#686DF0] hover:opacity-95 rounded-full transition-all whitespace-nowrap shadow-[0_8px_18px_rgba(104,109,240,0.32)]"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  Scanner
                </button>
              )}

              {/* Circular Clay Avatar & Name */}
              <div className="flex items-center gap-2 pl-1">
                <img
                  src={
                    session.role === 'admin'
                      ? session.authMode === 'local'
                        ? settings.adminPhotoUrl ||
                          session.photoUrl ||
                          DEFAULT_SETTINGS.adminPhotoUrl
                        : settings.adminPhotoUrl &&
                            settings.adminPhotoUrl !== DEFAULT_SETTINGS.adminPhotoUrl
                          ? settings.adminPhotoUrl
                          : session.photoUrl ||
                            settings.adminPhotoUrl ||
                            DEFAULT_SETTINGS.adminPhotoUrl
                      : session.photoUrl || DEFAULT_SETTINGS.adminPhotoUrl
                  }
                  alt={session.displayName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-[0_6px_14px_rgba(95,92,160,0.18)] shrink-0"
                />
                <div className="hidden sm:block min-w-0 max-w-[130px]">
                  <p className="text-xs font-bold text-[#1E1952] truncate">
                    {session.displayName}
                  </p>
                  <p className="text-[11px] text-[#7D7998]">
                    {session.role === 'admin' ? 'Admin' : 'Operator'}
                  </p>
                </div>
              </div>
            </div>
          </header>

          <main className="flex-1 px-4 sm:px-6 lg:px-8 pb-8 pt-2">
            {activeMenu === 'dashboard' && (
              <DashboardView
                settings={settings}
                holidays={holidays}
                students={students}
                attendanceLogs={activeAttendanceLogs}
                role={session.role}
                onSemesterChange={handleSemesterChange}
                onNavigate={setActiveMenu}
              />
            )}

            {activeMenu === 'live_report' && (
              <LiveReportView
                attendanceLogs={activeAttendanceLogs}
                students={students}
                notify={notify}
              />
            )}

            {activeMenu === 'scanner' && session.role === 'admin' && (
              <ScannerView
                settings={settings}
                holidays={holidays}
                students={students}
                attendanceLogs={activeAttendanceLogs}
                voiceEnabled={voiceEnabled}
                onToggleVoice={toggleVoice}
                onScan={handleScan}
                notify={notify}
              />
            )}

            {activeMenu === 'kedisiplinan' && session.role === 'admin' && (
              <DisciplineView
                attendanceLogs={activeAttendanceLogs}
                students={students}
                settings={settings}
                notify={notify}
              />
            )}

            {activeMenu === 'students' && session.role === 'admin' && (
              <StudentsView
                students={students}
                settings={settings}
                onAddStudent={handleAddStudent}
                onUpdateStudent={handleUpdateStudent}
                onDeleteStudent={handleDeleteStudent}
                onDeleteSelectedStudents={handleDeleteSelectedStudents}
                onImportStudents={handleImportStudents}
                onClearAllStudents={handleClearAllStudents}
                notify={notify}
              />
            )}

            {activeMenu === 'rekap_bulanan' && session.role === 'admin' && (
              <MonthlyRekapView
                students={students}
                attendanceLogs={activeAttendanceLogs}
                waliRekap={activeWaliRekap}
                holidays={holidays}
                notify={notify}
              />
            )}

            {activeMenu === 'rekap_wali' && session.role === 'admin' && (
              <WaliRekapView
                students={students}
                attendanceLogs={activeAttendanceLogs}
                waliRekap={activeWaliRekap}
                holidays={holidays}
                onSaveWaliRekap={handleSaveWaliRekap}
                notify={notify}
              />
            )}

            {activeMenu === 'pengaturan' && session.role === 'admin' && (
              <SettingsView
                settings={settings}
                holidays={holidays}
                accounts={accounts}
                registeredEmails={registeredEmails}
                bootstrappedAdminEmail={BOOTSTRAPPED_ADMIN_EMAIL}
                authMode={session.authMode}
                onSaveSettings={handleSaveSettings}
                onAddHoliday={handleAddHoliday}
                onDeleteHoliday={handleDeleteHoliday}
                onAddAccount={handleAddAccount}
                onDeleteAccount={handleDeleteAccount}
                onAddRegisteredEmail={handleAddRegisteredEmail}
                onToggleRegisteredEmail={handleToggleRegisteredEmail}
                onDeleteRegisteredEmail={handleDeleteRegisteredEmail}
                notify={notify}
              />
            )}

            {activeMenu === 'panduan' && session.role === 'admin' && <GuideView />}
          </main>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
