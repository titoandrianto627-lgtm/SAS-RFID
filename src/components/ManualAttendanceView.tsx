import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Info,
  RotateCcw,
  Search,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  checkSchoolDayStatus,
  formatIndonesianDate,
  getJakartaDateString,
} from '../utils/attendance.ts';
import type {
  AttendanceLog,
  Holiday,
  MenuKey,
  Student,
  WaliRekap,
  WaliStatus,
} from '../types.ts';

interface ManualAttendanceViewProps {
  students: Student[];
  attendanceLogs: AttendanceLog[];
  waliRekap: WaliRekap[];
  holidays: Holiday[];
  onSaveWaliRekap: (
    student: Student,
    date: string,
    status: WaliStatus | '',
    note: string
  ) => Promise<void>;
  onNavigate?: (menu: MenuKey) => void;
  notify: (
    type: 'success' | 'error' | 'info',
    title: string,
    description?: string,
    speechText?: string
  ) => void;
}

type ManualFilterMode = 'all' | 'pending' | 'filled';

const STATUS_OPTIONS: Array<{
  code: WaliStatus;
  label: string;
  activeClass: string;
  idleClass: string;
  textClass: string;
}> = [
  {
    code: 'H',
    label: 'Hadir',
    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
    idleClass: 'bg-[#F3F8F5] text-emerald-700 border-emerald-200/80 hover:bg-emerald-50',
    textClass: 'text-emerald-700',
  },
  {
    code: 'S',
    label: 'Sakit',
    activeClass: 'bg-violet-600 text-white border-violet-600 shadow-xs',
    idleClass: 'bg-[#F5F2FC] text-violet-700 border-violet-200/80 hover:bg-violet-50',
    textClass: 'text-violet-700',
  },
  {
    code: 'I',
    label: 'Izin',
    activeClass: 'bg-blue-600 text-white border-blue-600 shadow-xs',
    idleClass: 'bg-[#EFF5FF] text-blue-700 border-blue-200/80 hover:bg-blue-50',
    textClass: 'text-blue-700',
  },
  {
    code: 'A',
    label: 'Alpa',
    activeClass: 'bg-rose-600 text-white border-rose-600 shadow-xs',
    idleClass: 'bg-[#FFF1F3] text-rose-700 border-rose-200/80 hover:bg-rose-50',
    textClass: 'text-rose-700',
  },
];

export const ManualAttendanceView: React.FC<ManualAttendanceViewProps> = ({
  students,
  attendanceLogs,
  waliRekap,
  holidays,
  onSaveWaliRekap,
  onNavigate,
  notify,
}) => {
  const today = getJakartaDateString();
  const [selectedDate, setSelectedDate] = useState(today);
  const [classFilter, setClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<ManualFilterMode>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const dayStatus = checkSchoolDayStatus(selectedDate, holidays);

  const classes = useMemo(() => {
    const set = new Set(students.map((s) => s.className));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const dateLogsByStudent = useMemo(() => {
    const map = new Map<string, AttendanceLog>();
    attendanceLogs
      .filter((l) => l.date === selectedDate)
      .forEach((l) => map.set(l.studentId, l));
    return map;
  }, [attendanceLogs, selectedDate]);

  const dateWaliByStudent = useMemo(() => {
    const map = new Map<string, WaliRekap>();
    waliRekap
      .filter((w) => w.date === selectedDate)
      .forEach((w) => map.set(w.studentId, w));
    return map;
  }, [waliRekap, selectedDate]);

  // Base list: ONLY students who did NOT perform RFID/camera attendance on selectedDate
  const unscannedInFilter = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => !dateLogsByStudent.has(s.id))
      .filter((s) => {
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students, dateLogsByStudent, classFilter, search]);

  const filledCount = useMemo(
    () => unscannedInFilter.filter((s) => dateWaliByStudent.has(s.id)).length,
    [unscannedInFilter, dateWaliByStudent]
  );
  const pendingCount = unscannedInFilter.length - filledCount;

  const displayedStudents = useMemo(() => {
    if (viewMode === 'pending') {
      return unscannedInFilter.filter((s) => !dateWaliByStudent.has(s.id));
    }
    if (viewMode === 'filled') {
      return unscannedInFilter.filter((s) => dateWaliByStudent.has(s.id));
    }
    return unscannedInFilter;
  }, [unscannedInFilter, dateWaliByStudent, viewMode]);

  const handleStatusChange = async (student: Student, nextStatus: WaliStatus | '') => {
    const key = `${selectedDate}_${student.id}`;
    const existing = dateWaliByStudent.get(student.id);
    const note = noteDrafts[key] ?? existing?.note ?? '';
    setSavingId(student.id);
    try {
      await onSaveWaliRekap(student, selectedDate, nextStatus, note);
      const labelMap: Record<WaliStatus | '', string> = {
        H: 'Hadir',
        S: 'Sakit',
        I: 'Izin',
        A: 'Alpa',
        '': 'Belum Diisi (TA)',
      };
      notify(
        nextStatus === 'H' ? 'info' : 'success',
        'Tersinkron ke Rekap Wali Kelas',
        `${student.name}: ${labelMap[nextStatus]} (${selectedDate})${
          nextStatus === 'H' ? ' — tercatat sebagai Hadir tanpa scan di Rekap Wali Kelas.' : ''
        }`,
        `${student.name} ditandai ${labelMap[nextStatus]} dan tersinkron ke rekap wali kelas.`
      );
    } catch (err) {
      notify(
        'error',
        'Gagal Menyimpan Absen Manual',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleNoteCommit = async (student: Student) => {
    const key = `${selectedDate}_${student.id}`;
    const existing = dateWaliByStudent.get(student.id);
    const draft = noteDrafts[key];
    if (!existing || draft === undefined || draft === (existing.note ?? '')) return;
    setSavingId(student.id);
    try {
      await onSaveWaliRekap(student, selectedDate, existing.status, draft);
      notify('success', 'Catatan Disimpan', `Catatan untuk ${student.name} ikut tersinkron ke Rekap Wali Kelas.`);
    } catch (err) {
      notify('error', 'Gagal Menyimpan Catatan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSavingId(null);
    }
  };

  const getStatusLabel = (status: WaliStatus) => {
    switch (status) {
      case 'H':
        return 'Hadir (Manual)';
      case 'S':
        return 'Sakit (S)';
      case 'I':
        return 'Izin (I)';
      case 'A':
        return 'Alpa (A)';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#EDE8FD] via-[#F2EEFE] to-[#FFE7EE] border border-white/80 rounded-[26px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_12px_28px_rgba(116,104,212,0.12)]">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#9376F8] to-[#6164E3] text-white flex items-center justify-center shrink-0 shadow-[0_8px_18px_rgba(97,100,227,0.32)]">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1E1952]">Absen Manual</h2>
            <p className="text-xs text-[#6B668E] mt-0.5">
              Daftar siswa yang belum melakukan absen RFID pada {formatIndonesianDate(selectedDate)}
            </p>
          </div>
        </div>

        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('rekap_wali')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#877CF7] to-[#6164E3] hover:opacity-95 rounded-full shadow-[0_8px_18px_rgba(97,100,227,0.3)] transition-opacity self-start lg:self-auto whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Lihat Rekap Wali Kelas</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-gradient-to-b from-[#FFE6ED] to-[#FADCE6] border border-white/80 rounded-[22px] p-4 shadow-[0_8px_20px_rgba(235,107,145,0.10)] flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-b from-[#FA84A8] to-[#EB5E89] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(235,94,137,0.3)]">
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#7C3A52]">Belum Scan RFID</p>
            <p className="text-2xl font-extrabold text-[#1E1952] font-mono tabular-nums">
              {unscannedInFilter.length}
            </p>
          </div>
        </div>

        <div className="bg-gradient-to-b from-[#DDF8EC] to-[#CEF2E2] border border-white/80 rounded-[22px] p-4 shadow-[0_8px_20px_rgba(74,196,138,0.10)] flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-b from-[#66D8A0] to-[#3DBA7E] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(61,186,126,0.3)]">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#226143]">Sudah Diisi Manual</p>
            <p className="text-2xl font-extrabold text-[#1E1952] font-mono tabular-nums">
              {filledCount}
            </p>
          </div>
        </div>

        <div className="bg-gradient-to-b from-[#FFF4D6] to-[#FDEBC2] border border-white/80 rounded-[22px] p-4 shadow-[0_8px_20px_rgba(235,180,68,0.10)] flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-b from-[#FFD25C] to-[#F2B129] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_rgba(242,177,41,0.3)]">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-[#7C5313]">Belum Ada Keterangan (TA)</p>
            <p className="text-2xl font-extrabold text-[#1E1952] font-mono tabular-nums">
              {pendingCount}
            </p>
          </div>
        </div>
      </div>

      {/* Integration Note */}
      <div className="bg-[#FDFBF8] border border-[#E6E0F5] rounded-[18px] px-4 py-3 flex items-start gap-2.5 text-xs text-[#4C3F7A]">
        <Info className="w-4 h-4 text-[#6D71ED] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Setiap perubahan <strong>Hadir (H)</strong>, <strong>Sakit (S)</strong>, <strong>Izin (I)</strong>, atau <strong>Alpa (A)</strong> pada menu ini langsung tersinkronisasi dua arah dengan <strong>Rekap Kehadiran Wali Kelas</strong>. Status <strong>S</strong> dan <strong>I</strong> juga otomatis diperbarui ke Rekap Bulanan Utama.
        </p>
      </div>

      {/* Filter Card & Unscanned Student Table */}
      <div className="bg-white border border-[#ECE7F4] rounded-[24px] overflow-hidden shadow-[0_10px_28px_rgba(30,25,82,0.06)]">
        {/* Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#F1EDF7] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              aria-label="Pilih tanggal absen manual"
              className="px-3.5 py-2 text-xs sm:text-sm bg-[#FAF8FC] border border-[#E3DEF2] rounded-xl text-[#1E1952] font-medium focus:outline-none focus:ring-2 focus:ring-[#7C80F7] focus:bg-white"
            />
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter kelas"
              className="px-3.5 py-2 text-xs sm:text-sm bg-[#FAF8FC] border border-[#E3DEF2] rounded-xl text-[#1E1952] font-medium focus:outline-none focus:ring-2 focus:ring-[#7C80F7] focus:bg-white"
            >
              <option value="ALL">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  Kelas {c}
                </option>
              ))}
            </select>
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-[#8D8AA8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama siswa atau NIS..."
                className="w-full pl-10 pr-3 py-2 text-xs sm:text-sm bg-[#FAF8FC] border border-[#E3DEF2] rounded-xl text-[#1E1952] placeholder:text-[#9693B0] focus:outline-none focus:ring-2 focus:ring-[#7C80F7] focus:bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: `Semua (${unscannedInFilter.length})` },
                { key: 'pending', label: `Belum Diisi (${pendingCount})` },
                { key: 'filled', label: `Sudah Diisi (${filledCount})` },
              ] as Array<{ key: ManualFilterMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setViewMode(tab.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                  viewMode === tab.key
                    ? 'bg-[#6D71ED] text-white border-[#6D71ED]'
                    : 'bg-[#FAF8FC] text-[#6B668E] border-[#E3DEF2] hover:bg-[#F0ECFA] hover:text-[#1E1952]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {dayStatus.isLocked && (
          <div className="px-5 py-3 bg-[#FFF1F2] border-b border-rose-200/70 text-xs font-semibold text-rose-700">
            Tanggal ini berstatus {dayStatus.reason}. Input absen manual dinonaktifkan.
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FAF8FC] border-b border-[#ECE7F4] text-xs text-[#6B668E]">
              <tr>
                <th className="py-3.5 px-4 text-left font-semibold w-12">No</th>
                <th className="py-3.5 px-3 text-left font-semibold whitespace-nowrap">NIS</th>
                <th className="py-3.5 px-3 text-left font-semibold min-w-[180px]">Nama Siswa</th>
                <th className="py-3.5 px-3 text-left font-semibold whitespace-nowrap">Kelas</th>
                <th className="py-3.5 px-3 text-left font-semibold whitespace-nowrap">
                  Status Wali Kelas
                </th>
                <th className="py-3.5 px-3 text-left font-semibold whitespace-nowrap">
                  Input Hadir / Sakit / Izin / Alpa
                </th>
                <th className="py-3.5 px-4 text-left font-semibold min-w-[190px]">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EEF7]">
              {displayedStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center">
                    <div className="flex flex-col items-center gap-2 text-sm text-[#6B668E]">
                      <ClipboardList className="w-8 h-8 text-[#B7B2D3]" />
                      <p className="font-semibold text-[#1E1952]">
                        {unscannedInFilter.length === 0
                          ? 'Seluruh siswa telah melakukan absensi RFID pada tanggal ini.'
                          : 'Tidak ada siswa yang sesuai dengan filter saat ini.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                displayedStudents.map((student, idx) => {
                  const waliEntry = dateWaliByStudent.get(student.id);
                  const key = `${selectedDate}_${student.id}`;
                  const currentNote = noteDrafts[key] ?? waliEntry?.note ?? '';
                  const busy = savingId === student.id || dayStatus.isLocked;
                  const statusMeta = STATUS_OPTIONS.find((opt) => opt.code === waliEntry?.status);

                  return (
                    <tr key={student.id} className="hover:bg-[#FAF8FE] transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-[#7D7998] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs sm:text-sm text-[#393460] tabular-nums whitespace-nowrap">
                        {student.nis}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#1E1952] whitespace-nowrap">
                        {student.name}
                      </td>
                      <td className="py-3 px-3 text-xs sm:text-sm font-medium text-[#5E5880] whitespace-nowrap">
                        {student.className}
                      </td>
                      <td className="py-3 px-3 text-xs whitespace-nowrap">
                        {waliEntry && statusMeta ? (
                          <span className={`font-bold ${statusMeta.textClass}`}>
                            {getStatusLabel(waliEntry.status)}
                          </span>
                        ) : (
                          <span className="font-semibold text-slate-500">Belum Diisi (TA)</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 flex-nowrap">
                          {STATUS_OPTIONS.map((opt) => {
                            const active = waliEntry?.status === opt.code;
                            return (
                              <button
                                key={opt.code}
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleStatusChange(student, active ? '' : opt.code)
                                }
                                className={`px-2.5 py-1.5 text-xs font-bold rounded-lg border transition-all whitespace-nowrap disabled:opacity-50 cursor-pointer ${
                                  active ? opt.activeClass : opt.idleClass
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                          {waliEntry && (
                            <button
                              type="button"
                              disabled={busy}
                              title="Kembalikan ke Belum Diisi (TA)"
                              aria-label={`Reset status ${student.name}`}
                              onClick={() => handleStatusChange(student, '')}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          disabled={!waliEntry || busy}
                          value={currentNote}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          onBlur={() => handleNoteCommit(student)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur();
                            }
                          }}
                          placeholder={waliEntry ? 'Tambah keterangan...' : 'Pilih status dahulu'}
                          className="w-full px-3 py-1.5 text-xs bg-[#FAF8FC] border border-[#E3DEF2] rounded-lg text-[#1E1952] placeholder:text-[#9D98B6] focus:outline-none focus:ring-2 focus:ring-[#7C80F7] focus:bg-white disabled:opacity-55"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
