import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Info, Search, UserX } from 'lucide-react';
import {
  checkSchoolDayStatus,
  formatIndonesianDate,
  getJakartaDateString,
  resolveMainRekapCell,
} from '../utils/attendance.ts';
import type {
  AttendanceLog,
  Holiday,
  Student,
  WaliRekap,
  WaliStatus,
} from '../types.ts';

interface WaliRekapViewProps {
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
  notify: (
    type: 'success' | 'error' | 'info',
    title: string,
    description?: string,
    speechText?: string
  ) => void;
}

export const WaliRekapView: React.FC<WaliRekapViewProps> = ({
  students,
  attendanceLogs,
  waliRekap,
  holidays,
  onSaveWaliRekap,
  notify,
}) => {
  const today = getJakartaDateString();
  const [selectedDate, setSelectedDate] = useState(today);
  const [classFilter, setClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'spreadsheet' | 'belum_absen'>('spreadsheet');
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

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (!q) return true;
        return s.name.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q);
      })
      .sort((a, b) => a.className.localeCompare(b.className) || a.name.localeCompare(b.name));
  }, [students, classFilter, search]);

  const notScannedStudents = useMemo(
    () => filteredStudents.filter((s) => !dateLogsByStudent.has(s.id)),
    [filteredStudents, dateLogsByStudent]
  );

  const handleStatusSelect = async (student: Student, nextStatus: WaliStatus | '') => {
    const key = `${selectedDate}_${student.id}`;
    const existingWali = dateWaliByStudent.get(student.id);
    const note = noteDrafts[key] ?? existingWali?.note ?? '';
    setSavingId(student.id);
    try {
      await onSaveWaliRekap(student, selectedDate, nextStatus, note);
      const statusLabels: Record<WaliStatus | '', string> = {
        S: 'Sakit',
        I: 'Izin',
        A: 'Alpa',
        H: 'Hadir manual',
        '': 'dikosongkan',
      };
      if (nextStatus === 'H' && !dateLogsByStudent.has(student.id)) {
        notify(
          'info',
          'Hadir Manual Disimpan',
          `${student.name}: Hadir manual dicatat di Rekap Wali Kelas, namun Rekap Utama tetap TA karena belum scan RFID.`,
          `${student.name} dicatat hadir manual di rekap wali kelas, namun rekap utama tetap tidak absen sebelum pemindaian kartu.`
        );
      } else {
        notify(
          'success',
          'Rekap Wali Kelas Tersinkronisasi',
          `${student.name} diperbarui untuk tanggal ${selectedDate}.`,
          `Status ${student.name} diubah menjadi ${statusLabels[nextStatus]}.`
        );
      }
    } catch (err) {
      notify('error', 'Gagal Menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSavingId(null);
    }
  };

  const handleNoteBlur = async (student: Student) => {
    const key = `${selectedDate}_${student.id}`;
    const existingWali = dateWaliByStudent.get(student.id);
    const draft = noteDrafts[key];
    if (draft === undefined || draft === (existingWali?.note ?? '')) return;
    if (!existingWali) return;
    setSavingId(student.id);
    try {
      await onSaveWaliRekap(student, selectedDate, existingWali.status, draft);
      notify('success', 'Catatan Disimpan', `Catatan wali kelas untuk ${student.name} diperbarui.`);
    } catch (err) {
      notify('error', 'Gagal Menyimpan Catatan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-[#EFEAF9] border border-[#E2DAF5] text-[#2D243C] rounded-[26px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_10px_24px_rgba(145,122,224,0.1)]">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#B4A0F2] to-[#8F76DE] text-white flex items-center justify-center shrink-0 shadow-[0_8px_16px_rgba(143,118,222,0.3)]">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#2D243C]">Rekap Kehadiran Wali Kelas</h2>
            <p className="text-xs text-[#6B5E8C] mt-0.5">
              {formatIndonesianDate(selectedDate)} · Status S, I, A tersinkronisasi otomatis ke Rekap Utama
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white/80 border border-[#E2DAF5] rounded-full self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('spreadsheet')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
              activeTab === 'spreadsheet'
                ? 'bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] text-white shadow-xs'
                : 'text-[#6B5E8C] hover:text-[#2D243C]'
            }`}
          >
            Spreadsheet Wali Kelas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('belum_absen')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
              activeTab === 'belum_absen'
                ? 'bg-gradient-to-r from-[#F2917D] to-[#DE6E58] text-white shadow-xs'
                : 'text-[#6B5E8C] hover:text-[#2D243C]'
            }`}
          >
            <UserX className="w-3.5 h-3.5" />
            Belum Absen RFID ({notScannedStudents.length})
          </button>
        </div>
      </div>

      {/* Sync Policy Banner */}
      <div className="bg-[#FAF7FF] border border-[#E6DDF7] rounded-[20px] p-4 flex items-start gap-3 text-xs text-[#4C3F7A]">
        <Info className="w-4 h-4 text-[#8B78E6] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Aturan Sinkronisasi Otomatis:</strong> Pengisian status <strong>Sakit (S)</strong>, <strong>Izin (I)</strong>, dan <strong>Alpa (A)</strong> otomatis memperbarui Rekap Kehadiran Utama menjadi <strong>S</strong>, <strong>I</strong>, atau <strong>TA</strong>. Pengisian status <strong>Hadir (H) manual</strong> dicatat sebagai catatan wali kelas dan <strong>tidak mengubah TA</strong> pada Rekap Utama apabila siswa tidak melakukan pemindaian RFID.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#F0EAE4] rounded-[22px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
          />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
          >
            <option value="ALL">Semua Kelas ({students.length})</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                Kelas {c}
              </option>
            ))}
          </select>
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari NIS atau nama..."
              className="w-full pl-10 pr-3 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
            />
          </div>
        </div>

        {dayStatus.isLocked && (
          <span className="text-xs font-semibold text-rose-600">
            Tanggal ini berstatus {dayStatus.reason}
          </span>
        )}
      </div>

      {activeTab === 'spreadsheet' ? (
        <div className="bg-white border border-[#F0EAE4] rounded-[22px] overflow-hidden shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FBF8F5] border-b border-[#F0EAE4] text-xs text-slate-600">
                <tr>
                  <th className="py-3.5 px-3 text-left font-semibold w-10">No</th>
                  <th className="py-3.5 px-3 text-left font-semibold">NIS</th>
                  <th className="py-3.5 px-3 text-left font-semibold">Nama Siswa</th>
                  <th className="py-3.5 px-3 text-left font-semibold">Kelas</th>
                  <th className="py-3.5 px-3 text-left font-semibold">Scan RFID</th>
                  <th className="py-3.5 px-3 text-left font-semibold">Input Wali Kelas (H/S/I/A)</th>
                  <th className="py-3.5 px-3 text-left font-semibold min-w-[200px]">Keterangan</th>
                  <th className="py-3.5 px-3 text-center font-semibold">Sinkron Rekap Utama</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4EFEA]">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-sm text-slate-500">
                      Tidak ada siswa untuk ditampilkan.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((student, idx) => {
                    const rfidLog = dateLogsByStudent.get(student.id);
                    const waliEntry = dateWaliByStudent.get(student.id);
                    const draftKey = `${selectedDate}_${student.id}`;
                    const currentNote = noteDrafts[draftKey] ?? waliEntry?.note ?? '';
                    const mainCell = resolveMainRekapCell(
                      selectedDate,
                      today,
                      student,
                      rfidLog,
                      waliEntry,
                      holidays
                    );

                    return (
                      <tr key={student.id} className="hover:bg-[#FBF8F5] transition-colors">
                        <td className="py-3 px-3 font-mono text-xs text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-3 font-mono text-slate-900">{student.nis}</td>
                        <td className="py-3 px-3 font-semibold text-slate-900">{student.name}</td>
                        <td className="py-3 px-3 text-slate-700">{student.className}</td>
                        <td className="py-3 px-3 text-xs font-mono">
                          {rfidLog ? (
                            <span className="text-emerald-700 font-semibold">
                              Scan {rfidLog.scanTime}
                            </span>
                          ) : (
                            <span className="text-slate-400">Belum Scan</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="inline-flex items-center gap-1">
                            {(['H', 'S', 'I', 'A'] as WaliStatus[]).map((code) => {
                              const active = waliEntry?.status === code;
                              let activeCls = 'bg-[#8B78E6] text-white border-[#8B78E6]';
                              if (active && code === 'H') activeCls = 'bg-emerald-600 text-white border-emerald-600';
                              if (active && code === 'S') activeCls = 'bg-sky-600 text-white border-sky-600';
                              if (active && code === 'I') activeCls = 'bg-amber-500 text-white border-amber-500';
                              if (active && code === 'A') activeCls = 'bg-rose-600 text-white border-rose-600';

                              return (
                                <button
                                  key={code}
                                  type="button"
                                  disabled={savingId === student.id || dayStatus.isLocked}
                                  onClick={() =>
                                    handleStatusSelect(student, active ? '' : code)
                                  }
                                  className={`w-8 h-8 text-xs font-mono font-bold rounded-xl border transition-colors disabled:opacity-50 ${
                                    active
                                      ? activeCls
                                      : 'bg-[#F5F0EB] text-slate-700 border-transparent hover:bg-slate-200/70'
                                  }`}
                                >
                                  {code}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <input
                            type="text"
                            disabled={!waliEntry || dayStatus.isLocked}
                            value={currentNote}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                            }
                            onBlur={() => handleNoteBlur(student)}
                            placeholder={waliEntry ? 'Catatan wali kelas...' : 'Pilih status dahulu'}
                            className="w-full px-3 py-1.5 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white disabled:opacity-50"
                          />
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            title={mainCell.waliOverrideNote || ''}
                            className={`font-mono text-xs font-bold ${
                              mainCell.code === 'H'
                                ? 'text-emerald-700'
                                : mainCell.code === 'S'
                                ? 'text-sky-700'
                                : mainCell.code === 'I'
                                ? 'text-amber-700'
                                : mainCell.code === 'TA'
                                ? 'text-rose-600'
                                : 'text-slate-500'
                            }`}
                          >
                            {mainCell.code}
                          </span>
                          {waliEntry?.status === 'H' && !rfidLog && (
                            <p className="text-[10px] text-amber-700 mt-0.5">
                              Tanpa scan RFID
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Unscanned Students Panel */
        <div className="bg-white border border-[#F0EAE4] rounded-[22px] overflow-hidden shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
          <div className="p-5 border-b border-[#F0EAE4] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Daftar Siswa Tidak Melakukan Absensi RFID ({formatIndonesianDate(selectedDate)})
              </h3>
              <p className="text-xs text-slate-500">
                {notScannedStudents.length} siswa tercatat belum melakukan pemindaian kartu RFID/kamera
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FBF8F5] border-b border-[#F0EAE4] text-xs text-slate-600">
                <tr>
                  <th className="py-3.5 px-4 text-left font-semibold w-12">No</th>
                  <th className="py-3.5 px-4 text-left font-semibold">NIS</th>
                  <th className="py-3.5 px-4 text-left font-semibold">Nama Siswa</th>
                  <th className="py-3.5 px-4 text-left font-semibold">Kelas</th>
                  <th className="py-3.5 px-4 text-left font-semibold">Status Wali Kelas</th>
                  <th className="py-3.5 px-4 text-right font-semibold">Tandai Cepat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4EFEA]">
                {notScannedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-emerald-700 font-medium">
                      Seluruh siswa telah melakukan pemindaian absensi pada tanggal ini.
                    </td>
                  </tr>
                ) : (
                  notScannedStudents.map((student, idx) => {
                    const waliEntry = dateWaliByStudent.get(student.id);
                    return (
                      <tr key={student.id} className="hover:bg-[#FBF8F5]">
                        <td className="py-3 px-4 font-mono text-xs text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-4 font-mono text-slate-900">{student.nis}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{student.name}</td>
                        <td className="py-3 px-4 text-slate-700">{student.className}</td>
                        <td className="py-3 px-4 text-xs">
                          {waliEntry ? (
                            <span className="font-semibold text-slate-900">
                              {waliEntry.status === 'S'
                                ? 'Sakit (S)'
                                : waliEntry.status === 'I'
                                ? 'Izin (I)'
                                : waliEntry.status === 'A'
                                ? 'Alpa (A)'
                                : 'Hadir Manual (Rekap Utama tetap TA)'}
                            </span>
                          ) : (
                            <span className="text-rose-600 font-medium">Belum Ada Keterangan (TA)</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {(['S', 'I', 'A'] as WaliStatus[]).map((code) => (
                              <button
                                key={code}
                                type="button"
                                disabled={savingId === student.id || dayStatus.isLocked}
                                onClick={() => handleStatusSelect(student, code)}
                                className="px-2.5 py-1 text-xs font-mono font-semibold bg-[#F5F0EB] hover:bg-[#EFEAF9] hover:text-[#8B78E6] rounded-lg disabled:opacity-50 transition-colors"
                              >
                                {code}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
