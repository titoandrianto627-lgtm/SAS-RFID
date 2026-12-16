import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { AlertTriangle, FileSpreadsheet, Search } from 'lucide-react';
import { getJakartaDateString } from '../utils/attendance.ts';
import type { AttendanceLog, SchoolSettings, Student } from '../types.ts';

interface DisciplineViewProps {
  attendanceLogs: AttendanceLog[];
  students: Student[];
  settings: SchoolSettings;
  notify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const DisciplineView: React.FC<DisciplineViewProps> = ({
  attendanceLogs,
  students,
  settings,
  notify,
}) => {
  const today = getJakartaDateString();
  const [scope, setScope] = useState<'today' | 'month' | 'all'>('month');
  const [classFilter, setClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const classes = useMemo(() => {
    const set = new Set(students.map((s) => s.className));
    attendanceLogs.forEach((l) => set.add(l.className));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, attendanceLogs]);

  const currentMonthPrefix = today.slice(0, 7);

  const lateLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...attendanceLogs]
      .filter((l) => l.status === 'terlambat' && l.lateMinutes > 0)
      .filter((l) => {
        if (scope === 'today' && l.date !== today) return false;
        if (scope === 'month' && !l.date.startsWith(currentMonthPrefix)) return false;
        if (classFilter !== 'ALL' && l.className !== classFilter) return false;
        if (!q) return true;
        return (
          l.studentName.toLowerCase().includes(q) ||
          l.nis.toLowerCase().includes(q) ||
          l.sanctionCategory.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.timestampMs - a.timestampMs);
  }, [attendanceLogs, scope, today, currentMonthPrefix, classFilter, search]);

  const handleExport = () => {
    const rows = lateLogs.map((l, idx) => ({
      No: idx + 1,
      NIS: l.nis,
      Nama: l.studentName,
      Kelas: l.className,
      Tanggal: l.date,
      Waktu_Scan: l.scanTime,
      Batas_Masuk: settings.entryTime,
      Keterlambatan_Menit: l.lateMinutes,
      Kategori_Sanksi: l.sanctionCategory,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 15 },
      { wch: 28 },
      { wch: 12 },
      { wch: 13 },
      { wch: 13 },
      { wch: 13 },
      { wch: 20 },
      { wch: 38 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Kedisiplinan');
    XLSX.writeFile(wb, `Laporan_Kedisiplinan_${today}.xlsx`);
    notify(
      'success',
      'Laporan Kedisiplinan Diekspor',
      `${lateLogs.length} data keterlambatan berhasil diekspor ke Excel.`
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#FCE9E3] border border-[#F6DDD4] text-[#4A2525] rounded-[26px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_10px_24px_rgba(236,136,109,0.12)]">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#F9AF98] to-[#EC876C] text-white flex items-center justify-center shrink-0 shadow-[0_8px_16px_rgba(236,135,108,0.3)]">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#332735]">Kedisiplinan &amp; Keterlambatan Siswa</h2>
            <p className="text-xs text-[#6B545A] mt-0.5">
              Dihitung otomatis terhadap batas jam masuk pukul{' '}
              <span className="font-mono font-bold text-[#332735]">{settings.entryTime} WIB</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={lateLogs.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#F3967C] to-[#E4785D] hover:opacity-95 rounded-xl disabled:opacity-50 whitespace-nowrap self-start lg:self-auto shadow-[0_6px_14px_rgba(228,120,93,0.28)] transition-opacity"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Ekspor Kedisiplinan
        </button>
      </div>

      {/* Sanction Tiers Legend */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="bg-white border border-[#F0EAE4] rounded-[20px] p-4 shadow-[0_8px_28px_rgba(30,41,59,0.05)] space-y-1">
          <p className="font-mono font-bold text-slate-900">1 – 10 menit</p>
          <p className="text-slate-600">Teguran Lisan &amp; Pembinaan Ringan</p>
        </div>
        <div className="bg-white border border-[#F0EAE4] rounded-[20px] p-4 shadow-[0_8px_28px_rgba(30,41,59,0.05)] space-y-1">
          <p className="font-mono font-bold text-amber-600">11 – 20 menit</p>
          <p className="text-slate-600">Pencatatan Buku Disiplin &amp; Tugas Literasi</p>
        </div>
        <div className="bg-white border border-[#F0EAE4] rounded-[20px] p-4 shadow-[0_8px_28px_rgba(30,41,59,0.05)] space-y-1">
          <p className="font-mono font-bold text-orange-600">21 – 45 menit</p>
          <p className="text-slate-600">Pembinaan Guru Piket &amp; Panggilan Wali Kelas</p>
        </div>
        <div className="bg-white border border-[#F0EAE4] rounded-[20px] p-4 shadow-[0_8px_28px_rgba(30,41,59,0.05)] space-y-1">
          <p className="font-mono font-bold text-rose-600">&gt; 45 menit</p>
          <p className="text-slate-600">Pembinaan BK &amp; Surat Pemberitahuan Orang Tua</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#F0EAE4] rounded-[22px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari siswa atau kategori sanksi..."
              className="w-full pl-10 pr-3 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white transition-colors"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
          >
            <option value="ALL">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                Kelas {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F5F0EB] rounded-full self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setScope('today')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
              scope === 'today' ? 'bg-[#8B78E6] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => setScope('month')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
              scope === 'month' ? 'bg-[#8B78E6] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bulan Ini
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
              scope === 'all' ? 'bg-[#8B78E6] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua
          </button>
        </div>
      </div>

      {/* Discipline Table */}
      <div className="bg-white border border-[#F0EAE4] rounded-[22px] overflow-hidden shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FBF8F5] border-b border-[#F0EAE4] text-xs text-slate-600">
              <tr>
                <th className="py-3.5 px-4 text-left font-semibold w-12">No</th>
                <th className="py-3.5 px-4 text-left font-semibold">NIS</th>
                <th className="py-3.5 px-4 text-left font-semibold">Nama Siswa</th>
                <th className="py-3.5 px-4 text-left font-semibold">Kelas</th>
                <th className="py-3.5 px-4 text-left font-semibold">Tanggal &amp; Jam Scan</th>
                <th className="py-3.5 px-4 text-right font-semibold">Keterlambatan</th>
                <th className="py-3.5 px-4 text-left font-semibold">Kategori Sanksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lateLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    Tidak ada catatan keterlambatan siswa pada rentang waktu yang dipilih.
                  </td>
                </tr>
              ) : (
                lateLogs.map((log, idx) => (
                  <tr key={log.id} className="hover:bg-[#FBF8F5] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-slate-900 tabular-nums">
                      {log.nis}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{log.studentName}</td>
                    <td className="py-3 px-4 text-slate-700">{log.className}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                      {log.date} · {log.scanTime}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-rose-600 tabular-nums">
                      {log.lateMinutes} menit
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-800">
                      {log.sanctionCategory}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
