import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarOff,
  CheckCircle2,
  Clock,
  Plus,
  ScanLine,
  UserX,
  Users,
} from 'lucide-react';
import { SchoolCrest } from './SchoolCrest.tsx';
import {
  checkSchoolDayStatus,
  formatIndonesianDate,
  getJakartaDateString,
  getJakartaTimeString,
} from '../utils/attendance.ts';
import type {
  AttendanceLog,
  Holiday,
  MenuKey,
  SchoolSettings,
  Student,
  UserRole,
} from '../types.ts';

interface DashboardViewProps {
  settings: SchoolSettings;
  holidays: Holiday[];
  students: Student[];
  attendanceLogs: AttendanceLog[];
  role: UserRole;
  onSemesterChange: (semester: 'Ganjil' | 'Genap') => Promise<void>;
  onNavigate: (menu: MenuKey) => void;
}

const CLAY_BAR_GRADIENTS = [
  'from-[#BBA7FA] to-[#987FF5] shadow-[0_8px_16px_rgba(152,127,245,0.28)]',
  'from-[#FCA3C6] to-[#F37CA9] shadow-[0_8px_16px_rgba(243,124,169,0.28)]',
  'from-[#FFB878] to-[#FB9848] shadow-[0_8px_16px_rgba(251,152,72,0.28)]',
  'from-[#FFE07D] to-[#F9C646] shadow-[0_8px_16px_rgba(249,198,70,0.28)]',
  'from-[#8CE8B2] to-[#5BD28E] shadow-[0_8px_16px_rgba(91,210,142,0.28)]',
  'from-[#80C2FC] to-[#56A2F7] shadow-[0_8px_16px_rgba(86,162,247,0.28)]',
  'from-[#C89FFC] to-[#A678F6] shadow-[0_8px_16px_rgba(166,120,246,0.28)]',
];

const PASTEL_TILE_CLASSES = [
  'bg-gradient-to-b from-[#FCE1EA] to-[#F8CAD9] text-[#A23B60]',
  'bg-gradient-to-b from-[#FFF1CC] to-[#FCE2A6] text-[#8E611B]',
  'bg-gradient-to-b from-[#DCF7EA] to-[#C2EEDB] text-[#286B49]',
  'bg-gradient-to-b from-[#E1EEFF] to-[#C8DFFF] text-[#325E9E]',
  'bg-gradient-to-b from-[#EFEAF9] to-[#DDD2F7] text-[#5B45A6]',
];

const RANK_CIRCLE_CLASSES = [
  'bg-[#FFF0CC] text-[#9A6B16]',
  'bg-[#FFE3EC] text-[#A33C60]',
  'bg-[#E6E2FC] text-[#5643A8]',
  'bg-[#DCF7EA] text-[#276D4A]',
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  settings,
  holidays,
  students,
  attendanceLogs,
  role,
  onSemesterChange,
  onNavigate,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [updatingSemester, setUpdatingSemester] = useState(false);
  const [selectedClassIdx, setSelectedClassIdx] = useState<number>(0);
  const [activityTab, setActivityTab] = useState<'terbaru' | 'belum'>('terbaru');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const today = getJakartaDateString(now);
  const currentClock = getJakartaTimeString(now);
  const dayStatus = checkSchoolDayStatus(today, holidays);

  const todayLogs = useMemo(
    () =>
      attendanceLogs
        .filter((l) => l.date === today)
        .sort((a, b) => b.timestampMs - a.timestampMs),
    [attendanceLogs, today]
  );

  const scannedStudentIds = useMemo(
    () => new Set(todayLogs.map((l) => l.studentId)),
    [todayLogs]
  );

  const notScannedStudents = useMemo(
    () => students.filter((s) => !scannedStudentIds.has(s.id)),
    [students, scannedStudentIds]
  );

  const stats = useMemo(() => {
    const totalStudents = students.length;
    const onTimeCount = todayLogs.filter((l) => l.status === 'tepat_waktu').length;
    const lateCount = todayLogs.filter((l) => l.status === 'terlambat').length;
    const notScannedCount = Math.max(0, totalStudents - scannedStudentIds.size);
    const presentCount = onTimeCount + lateCount;

    const onTimePct = totalStudents ? Math.round((onTimeCount / totalStudents) * 100) : 0;
    const latePct = totalStudents ? Math.round((lateCount / totalStudents) * 100) : 0;
    const notScannedPct = totalStudents ? Math.round((notScannedCount / totalStudents) * 100) : 0;
    const presentPct = totalStudents ? Math.round((presentCount / totalStudents) * 100) : 0;

    return {
      totalStudents,
      onTimeCount,
      lateCount,
      notScannedCount,
      presentCount,
      onTimePct,
      latePct,
      notScannedPct,
      presentPct,
    };
  }, [students.length, todayLogs, scannedStudentIds.size]);

  const classHistogram = useMemo(() => {
    const logByStudent = new Map<string, AttendanceLog>();
    todayLogs.forEach((l) => logByStudent.set(l.studentId, l));

    const classMap = new Map<
      string,
      { className: string; total: number; onTime: number; late: number; absent: number; pct: number }
    >();

    students.forEach((s) => {
      const entry = classMap.get(s.className) || {
        className: s.className,
        total: 0,
        onTime: 0,
        late: 0,
        absent: 0,
        pct: 0,
      };
      entry.total += 1;
      const log = logByStudent.get(s.id);
      if (!log) {
        entry.absent += 1;
      } else if (log.status === 'tepat_waktu') {
        entry.onTime += 1;
      } else {
        entry.late += 1;
      }
      classMap.set(s.className, entry);
    });

    return Array.from(classMap.values())
      .map((c) => ({
        ...c,
        pct: c.total ? Math.round(((c.onTime + c.late) / c.total) * 100) : 0,
      }))
      .sort((a, b) => a.className.localeCompare(b.className));
  }, [students, todayLogs]);

  const topClasses = useMemo(
    () =>
      [...classHistogram]
        .sort((a, b) => b.pct - a.pct || b.onTime - a.onTime || a.className.localeCompare(b.className))
        .slice(0, 4),
    [classHistogram]
  );

  const safeActiveIdx =
    classHistogram.length > 0 ? Math.min(selectedClassIdx, classHistogram.length - 1) : 0;
  const activeClassItem = classHistogram[safeActiveIdx];

  // Donut Ring Geometry
  const donutSegments = useMemo(() => {
    const r = 45;
    const c = 2 * Math.PI * r;
    const total = stats.totalStudents;
    if (total === 0) {
      return { r, c, onTimeLen: 0, lateLen: 0, absentLen: c };
    }
    const onTimeLen = (stats.onTimeCount / total) * c;
    const lateLen = (stats.lateCount / total) * c;
    const absentLen = Math.max(0, c - onTimeLen - lateLen);
    return { r, c, onTimeLen, lateLen, absentLen };
  }, [stats]);

  const handleSemesterSelect = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value === 'Genap' ? 'Genap' : 'Ganjil';
    setUpdatingSemester(true);
    try {
      await onSemesterChange(val);
    } finally {
      setUpdatingSemester(false);
    }
  };

  return (
    <div className="space-y-5">
      {dayStatus.isLocked && (
        <div className="bg-[#FFE5EC] border border-[#FBC9D7] rounded-2xl px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-[#842D49] shadow-2xs">
          <CalendarOff className="w-4 h-4 shrink-0 text-[#E55B84]" />
          <span>
            <strong>Sistem Lima Hari Sekolah:</strong> {dayStatus.reason}. Pemindai RFID dan kamera otomatis dinonaktifkan hari ini.
          </span>
        </div>
      )}

      {/* Tier 1: Pastel Pink-to-Lavender Hero Banner (Matching "Grow Your Online Store") */}
      <section className="relative bg-gradient-to-r from-[#FFE3EA] via-[#FCE6F2] to-[#F1E8FF] rounded-[28px] overflow-hidden border border-white/80 shadow-[0_14px_34px_rgba(148,125,212,0.14)] grid grid-cols-1 lg:grid-cols-12 items-center">
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-4">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#1E1952] leading-[1.15] tracking-tight">
              Kelola Presensi {settings.schoolName}
            </h2>
            <p className="text-xs sm:text-sm text-[#5D547E] leading-relaxed">
              Pantau pemindaian kartu RFID &amp; QR kamera secara real-time, catat kedisiplinan siswa, serta kelola rekap wali kelas dengan akurat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            {role === 'admin' ? (
              <button
                type="button"
                onClick={() => onNavigate('scanner')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#9376F8] to-[#7456EC] hover:opacity-95 rounded-full shadow-[0_10px_22px_rgba(116,86,236,0.34),inset_0_1px_2px_rgba(255,255,255,0.45)] transition-all whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Buka Scanner RFID
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('live_report')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#9376F8] to-[#7456EC] hover:opacity-95 rounded-full shadow-[0_10px_22px_rgba(116,86,236,0.34),inset_0_1px_2px_rgba(255,255,255,0.45)] transition-all whitespace-nowrap"
              >
                <ScanLine className="w-4 h-4" />
                Lihat Live Report
              </button>
            )}

            <div className="text-xs text-[#544A75] font-medium flex items-center gap-2">
              <span className="font-mono font-bold text-[#1E1952] tabular-nums">
                {currentClock} WIB
              </span>
              <span aria-hidden="true">·</span>
              <span>Batas Masuk {settings.entryTime}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 h-52 sm:h-60 lg:h-full relative overflow-hidden">
          <img
            src="/src/assets/images/clay_rfid_hero_1797389393043.jpg"
            alt="Ilustrasi terminal presensi RFID siswa"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div className="hidden lg:block absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#F9E7F4] to-transparent pointer-events-none" />
        </div>
      </section>

      {/* Profil Sekolah Card */}
      <section className="bg-[#FFFDFB] border border-white rounded-[26px] p-5 sm:p-6 shadow-[0_10px_28px_rgba(95,92,160,0.08)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-[#EDE8FD] to-[#E0D7FA] border border-white flex items-center justify-center shrink-0 shadow-[0_6px_16px_rgba(120,105,215,0.18)]">
              <SchoolCrest logoUrl={settings.schoolLogoUrl} size={42} className="bg-white border-transparent" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6366E5]">
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                <span>Profil Satuan Pendidikan</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-[#1E1952] truncate">
                {settings.schoolName}
              </h3>
              <p className="text-xs text-[#736E92] truncate">
                {settings.statusAccreditation} · NPSN{' '}
                <span className="font-mono font-semibold text-[#1E1952]">{settings.npsn}</span>
              </p>
            </div>
          </div>

          {role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('pengaturan')}
              className="px-3.5 py-1.5 text-xs font-semibold text-[#5556DF] bg-[#F4F1FA] hover:bg-[#EAE5F7] rounded-full transition-colors whitespace-nowrap"
            >
              Ubah Profil Sekolah
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="rounded-2xl bg-[#F8F6FC] border border-[#EFEBF8] px-4 py-3 space-y-0.5">
            <p className="text-[11px] font-medium text-[#7D7998]">Kepala Sekolah</p>
            <p className="text-xs sm:text-sm font-bold text-[#1E1952] truncate">
              {settings.principalName}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FFF6EC] border border-[#FAECD9] px-4 py-3 space-y-0.5">
            <p className="text-[11px] font-medium text-[#8C6D46]">Tahun Pelajaran</p>
            <p className="text-xs sm:text-sm font-bold text-[#1E1952] font-mono tabular-nums truncate">
              {settings.academicYear} · {settings.semester}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F2FBF6] border border-[#DFF3E8] px-4 py-3 space-y-0.5">
            <p className="text-[11px] font-medium text-[#3F7358]">Batas Jam Masuk</p>
            <p className="text-xs sm:text-sm font-bold text-[#1E1952] font-mono tabular-nums">
              {settings.entryTime} WIB (5 Hari)
            </p>
          </div>
          <div className="rounded-2xl bg-[#FFF2F6] border border-[#FBE2EA] px-4 py-3 flex items-center gap-2.5 min-w-0">
            <img
              src={
                settings.adminPhotoUrl ||
                '/src/assets/images/admin_avatar_ratih_1797377510215.jpg'
              }
              alt={settings.adminName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-white shadow-2xs shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#8A4E62]">Penanggung Jawab</p>
              <p className="text-xs font-bold text-[#1E1952] truncate">{settings.adminName}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Tier 2: 4 Pastel 3D KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Soft Sky Blue */}
        <div className="bg-gradient-to-b from-[#E5F0FF] to-[#D8E8FE] border border-white/80 rounded-[24px] p-5 shadow-[0_10px_22px_rgba(92,146,235,0.12),inset_0_2px_4px_rgba(255,255,255,0.7)] space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#6AA9FB] to-[#4584EE] text-white flex items-center justify-center shadow-[0_8px_16px_rgba(69,132,238,0.34),inset_0_1px_2px_rgba(255,255,255,0.5)]">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#3B5178]">Total Siswa</p>
            <p className="text-3xl font-bold text-[#1B224A] font-mono tabular-nums mt-0.5">
              {stats.totalStudents}
            </p>
            <p className="text-[11px] font-semibold text-[#1E8558] mt-1">
              ↗ {classHistogram.length} kelas aktif terdaftar
            </p>
          </div>
        </div>

        {/* KPI 2: Soft Rose Pink */}
        <div className="bg-gradient-to-b from-[#FFE6ED] to-[#FADCE6] border border-white/80 rounded-[24px] p-5 shadow-[0_10px_22px_rgba(235,107,145,0.12),inset_0_2px_4px_rgba(255,255,255,0.7)] space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#FA84A8] to-[#EB5E89] text-white flex items-center justify-center shadow-[0_8px_16px_rgba(235,94,137,0.34),inset_0_1px_2px_rgba(255,255,255,0.5)]">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#6F4151]">Tepat Waktu</p>
            <p className="text-3xl font-bold text-[#1B224A] font-mono tabular-nums mt-0.5">
              {stats.onTimeCount}
            </p>
            <p className="text-[11px] font-semibold text-[#1E8558] mt-1 tabular-nums">
              ↗ {stats.onTimePct}% hadir sebelum {settings.entryTime}
            </p>
          </div>
        </div>

        {/* KPI 3: Soft Butter Yellow */}
        <div className="bg-gradient-to-b from-[#FFF4D6] to-[#FDEBC2] border border-white/80 rounded-[24px] p-5 shadow-[0_10px_22px_rgba(235,180,68,0.12),inset_0_2px_4px_rgba(255,255,255,0.7)] space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#FFD25C] to-[#F2B129] text-white flex items-center justify-center shadow-[0_8px_16px_rgba(242,177,41,0.34),inset_0_1px_2px_rgba(255,255,255,0.5)]">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#755A22]">Siswa Terlambat</p>
            <p className="text-3xl font-bold text-[#1B224A] font-mono tabular-nums mt-0.5">
              {stats.lateCount}
            </p>
            <p className="text-[11px] font-semibold text-[#9C6514] mt-1 tabular-nums">
              • {stats.latePct}% melewati batas masuk
            </p>
          </div>
        </div>

        {/* KPI 4: Soft Mint Green */}
        <div className="bg-gradient-to-b from-[#DDF8EC] to-[#CEF2E2] border border-white/80 rounded-[24px] p-5 shadow-[0_10px_22px_rgba(74,196,138,0.12),inset_0_2px_4px_rgba(255,255,255,0.7)] space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#66D8A0] to-[#3DBA7E] text-white flex items-center justify-center shadow-[0_8px_16px_rgba(61,186,126,0.34),inset_0_1px_2px_rgba(255,255,255,0.5)]">
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#2E5D46]">Belum Absen</p>
            <p className="text-3xl font-bold text-[#1B224A] font-mono tabular-nums mt-0.5">
              {stats.notScannedCount}
            </p>
            <p className="text-[11px] font-semibold text-[#1E8558] mt-1 tabular-nums">
              ↗ {stats.presentPct}% sudah tercatat hadir
            </p>
          </div>
        </div>
      </div>

      {/* Tier 3: Multi-color 3D Bar Overview + Top Composition Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Ringkasan Kehadiran (Multi-colored 3D Bar Chart) */}
        <section className="lg:col-span-7 bg-[#FFFDFB] border border-white rounded-[26px] p-5 sm:p-6 shadow-[0_10px_28px_rgba(95,92,160,0.08)] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-[#1E1952]">Ringkasan Kehadiran Kelas</h3>
              {activeClassItem && (
                <p className="text-xs text-[#736E92] mt-0.5 tabular-nums">
                  Kelas <strong className="text-[#1E1952]">{activeClassItem.className}</strong>: {activeClassItem.onTime + activeClassItem.late}/{activeClassItem.total} hadir ({activeClassItem.pct}%)
                </p>
              )}
            </div>

            <select
              aria-label="Pilih Semester"
              value={settings.semester}
              disabled={role !== 'admin' || updatingSemester}
              onChange={handleSemesterSelect}
              className="px-3.5 py-1.5 text-xs font-semibold text-[#3C3768] bg-[#F4F1FA] border border-[#E7E2F4] rounded-full focus:outline-none cursor-pointer disabled:opacity-75"
            >
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
            </select>
          </div>

          {classHistogram.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#7D7998]">
              Belum ada data siswa di database. Tambahkan siswa terlebih dahulu di menu Database Siswa.
            </div>
          ) : (
            <div className="flex items-stretch gap-3 pt-2">
              <div className="flex flex-col justify-between text-[11px] font-mono text-[#8B86A5] pb-7 select-none">
                <span>100%</span>
                <span>50%</span>
                <span>0%</span>
              </div>

              <div className="flex-1 grid grid-cols-3 sm:grid-cols-6 gap-3 items-end">
                {classHistogram.slice(0, 6).map((item, idx) => {
                  const isActive = idx === safeActiveIdx;
                  const barHeight = Math.max(14, item.pct);
                  return (
                    <button
                      key={item.className}
                      type="button"
                      onClick={() => setSelectedClassIdx(idx)}
                      className="flex flex-col items-center gap-2 group focus:outline-none"
                      title={`${item.className}: ${item.onTime} tepat waktu, ${item.late} terlambat, ${item.absent} belum absen`}
                    >
                      <div className="w-full h-36 bg-[#F4F1FA] rounded-2xl p-1 flex items-end justify-center relative">
                        <div
                          style={{ height: `${barHeight}%` }}
                          className={`w-full max-w-[38px] rounded-xl bg-gradient-to-b ${
                            CLAY_BAR_GRADIENTS[idx % CLAY_BAR_GRADIENTS.length]
                          } transition-all duration-300 group-hover:scale-[1.03] ${
                            isActive ? 'ring-2 ring-[#5556DF]/40 ring-offset-2 ring-offset-[#F4F1FA]' : ''
                          }`}
                        />
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          isActive ? 'text-[#5556DF]' : 'text-[#5C577A]'
                        }`}
                      >
                        {item.className}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Right: Komposisi Kehadiran (Matching "Top Categories" Donut Card) */}
        <section className="lg:col-span-5 bg-[#FFFDFB] border border-white rounded-[26px] p-5 sm:p-6 shadow-[0_10px_28px_rgba(95,92,160,0.08)] flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h3 className="text-base font-bold text-[#1E1952]">Komposisi Kehadiran</h3>
            <button
              type="button"
              onClick={() => onNavigate(role === 'admin' ? 'rekap_bulanan' : 'live_report')}
              className="px-3 py-1 text-xs font-semibold text-[#5C577A] bg-[#F4F1FA] hover:bg-[#EAE5F7] rounded-full transition-colors whitespace-nowrap"
            >
              Lihat Semua
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 my-auto">
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90 drop-shadow-[0_6px_12px_rgba(120,110,190,0.16)]">
                <circle
                  cx="60"
                  cy="60"
                  r={donutSegments.r}
                  fill="none"
                  stroke="#EFEBF8"
                  strokeWidth="18"
                />
                {stats.totalStudents > 0 && (
                  <>
                    <circle
                      cx="60"
                      cy="60"
                      r={donutSegments.r}
                      fill="none"
                      stroke="#987FF5"
                      strokeWidth="18"
                      strokeDasharray={`${donutSegments.onTimeLen} ${donutSegments.c}`}
                      strokeDashoffset={0}
                      strokeLinecap="round"
                    />
                    {donutSegments.lateLen > 0 && (
                      <circle
                        cx="60"
                        cy="60"
                        r={donutSegments.r}
                        fill="none"
                        stroke="#F47CA8"
                        strokeWidth="18"
                        strokeDasharray={`${donutSegments.lateLen} ${donutSegments.c}`}
                        strokeDashoffset={-donutSegments.onTimeLen}
                      />
                    )}
                    {donutSegments.absentLen > 0 && (
                      <circle
                        cx="60"
                        cy="60"
                        r={donutSegments.r}
                        fill="none"
                        stroke="#FFD05C"
                        strokeWidth="18"
                        strokeDasharray={`${donutSegments.absentLen} ${donutSegments.c}`}
                        strokeDashoffset={-(donutSegments.onTimeLen + donutSegments.lateLen)}
                      />
                    )}
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-mono font-bold text-[#1E1952] tabular-nums leading-none">
                  {stats.presentPct}%
                </span>
                <span className="text-[10px] font-semibold text-[#7D7998] mt-1">Hadir</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[#454068] font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#987FF5]" />
                  Tepat Waktu
                </span>
                <span className="font-mono font-bold text-[#1E1952] tabular-nums">
                  {stats.onTimePct}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[#454068] font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F47CA8]" />
                  Terlambat
                </span>
                <span className="font-mono font-bold text-[#1E1952] tabular-nums">
                  {stats.latePct}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[#454068] font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFD05C]" />
                  Belum Absen
                </span>
                <span className="font-mono font-bold text-[#1E1952] tabular-nums">
                  {stats.notScannedPct}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[#454068] font-medium">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#5BD28E]" />
                  Total Hadir
                </span>
                <span className="font-mono font-bold text-[#1E1952] tabular-nums">
                  {stats.presentPct}%
                </span>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Tier 4: Recent Scans + Top Classes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Aktivitas Presensi Terbaru (Matching "Recent Orders") */}
        <section className="lg:col-span-6 bg-[#FFFDFB] border border-white rounded-[26px] p-5 sm:p-6 shadow-[0_10px_28px_rgba(95,92,160,0.08)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#1E1952]">Aktivitas Presensi Terbaru</h3>
            <div className="flex items-center gap-2">
              <div className="flex items-center p-0.5 bg-[#F4F1FA] rounded-full text-[11px]">
                <button
                  type="button"
                  onClick={() => setActivityTab('terbaru')}
                  className={`px-2.5 py-1 rounded-full font-semibold transition-colors ${
                    activityTab === 'terbaru'
                      ? 'bg-white text-[#5556DF] shadow-2xs'
                      : 'text-[#7D7998]'
                  }`}
                >
                  Hadir ({todayLogs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivityTab('belum')}
                  className={`px-2.5 py-1 rounded-full font-semibold transition-colors ${
                    activityTab === 'belum'
                      ? 'bg-white text-[#5556DF] shadow-2xs'
                      : 'text-[#7D7998]'
                  }`}
                >
                  Belum ({notScannedStudents.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('live_report')}
                className="px-3 py-1 text-xs font-semibold text-[#5C577A] bg-[#F4F1FA] hover:bg-[#EAE5F7] rounded-full transition-colors"
              >
                Lihat Semua
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {activityTab === 'terbaru' ? (
              todayLogs.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#7D7998]">
                  Belum ada pemindaian kartu RFID hari ini.
                </p>
              ) : (
                todayLogs.slice(0, 4).map((log, idx) => {
                  const initials = log.studentName
                    .split(' ')
                    .slice(0, 2)
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase();
                  return (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-3 py-2 border-b border-[#F3EFF8] last:border-b-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-bold shrink-0 shadow-xs ${
                            PASTEL_TILE_CLASSES[idx % PASTEL_TILE_CLASSES.length]
                          }`}
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1E1952] truncate">
                            {log.studentName}
                          </p>
                          <p className="text-xs text-[#7D7998] font-mono tabular-nums truncate">
                            #{log.nis} · {log.className} · {log.scanTime.slice(0, 5)} WIB
                          </p>
                        </div>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          log.status === 'tepat_waktu'
                            ? 'bg-[#DCF7EA] text-[#1E724D]'
                            : 'bg-[#FFF0CC] text-[#8E611B]'
                        }`}
                      >
                        {log.status === 'tepat_waktu'
                          ? 'Tepat Waktu'
                          : `Telat ${log.lateMinutes} mnt`}
                      </span>
                    </div>
                  );
                })
              )
            ) : notScannedStudents.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#1E724D] font-medium">
                Seluruh siswa sudah melakukan pemindaian hari ini.
              </p>
            ) : (
              notScannedStudents.slice(0, 4).map((st, idx) => {
                const initials = st.name
                  .split(' ')
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join('')
                  .toUpperCase();
                return (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-[#F3EFF8] last:border-b-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-bold shrink-0 shadow-xs ${
                          PASTEL_TILE_CLASSES[(idx + 1) % PASTEL_TILE_CLASSES.length]
                        }`}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1E1952] truncate">
                          {st.name}
                        </p>
                        <p className="text-xs text-[#7D7998] font-mono truncate">
                          #{st.nis} · {st.className}
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#FFE3EC] text-[#A23B60] text-[11px] font-semibold whitespace-nowrap shrink-0">
                      Belum Scan
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Kelas Paling Disiplin (Matching "Best Selling Products") */}
        <section className="lg:col-span-6 bg-[#FFFDFB] border border-white rounded-[26px] p-5 sm:p-6 shadow-[0_10px_28px_rgba(95,92,160,0.08)] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#1E1952]">Kehadiran Terbaik per Kelas</h3>
            <button
              type="button"
              onClick={() => onNavigate(role === 'admin' ? 'kedisiplinan' : 'live_report')}
              className="px-3 py-1 text-xs font-semibold text-[#5C577A] bg-[#F4F1FA] hover:bg-[#EAE5F7] rounded-full transition-colors"
            >
              Lihat Semua
            </button>
          </div>

          <div className="space-y-2.5">
            {topClasses.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#7D7998]">
                Belum ada kelas terdaftar di database.
              </p>
            ) : (
              topClasses.map((cls, idx) => (
                <div
                  key={cls.className}
                  className="flex items-center justify-between gap-3 py-2 border-b border-[#F3EFF8] last:border-b-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold font-mono shrink-0 ${
                        RANK_CIRCLE_CLASSES[idx % RANK_CIRCLE_CLASSES.length]
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center text-xs font-bold shrink-0 shadow-xs ${
                        PASTEL_TILE_CLASSES[(idx + 2) % PASTEL_TILE_CLASSES.length]
                      }`}
                    >
                      {cls.className.slice(0, 3)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1E1952] truncate">
                        Kelas {cls.className}
                      </p>
                      <p className="text-xs text-[#7D7998] font-mono tabular-nums">
                        {cls.onTime + cls.late} dari {cls.total} siswa hadir
                      </p>
                    </div>
                  </div>

                  <span className="text-xs font-bold font-mono text-[#1E8558] tabular-nums whitespace-nowrap shrink-0">
                    ↑ {cls.pct}%
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Tier 5: Full-Width Bottom Lavender Banner (Matching "Festival Sale is Live!") */}
      <section className="bg-gradient-to-r from-[#DFD3FF] via-[#D8CBFD] to-[#CDBBFB] border border-white/75 rounded-[26px] px-5 sm:px-7 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-[0_12px_28px_rgba(148,125,212,0.18)]">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 bg-[#D8CBFD] shadow-xs">
            <img
              src="/src/assets/images/clay_banner_calendar_1797389393303.jpg"
              alt="Rekap kalender bulanan"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-110"
            />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-[#1E1952] truncate">
              Rekap Bulanan &amp; Kalender Sekolah Siap!
            </h3>
            <p className="text-xs text-[#4F447E] truncate">
              {formatIndonesianDate(today)} · Kepsek: {settings.principalName} · NPSN {settings.npsn}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate(role === 'admin' ? 'rekap_bulanan' : 'live_report')}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#9376F8] to-[#7456EC] hover:opacity-95 rounded-full shadow-[0_10px_20px_rgba(116,86,236,0.34)] transition-all whitespace-nowrap shrink-0"
        >
          {role === 'admin' ? 'Buka Rekap Bulanan' : 'Buka Live Report'}
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    </div>
  );
};
