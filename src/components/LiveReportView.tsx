import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { FileSpreadsheet, Radio, Search } from 'lucide-react';
import { getJakartaDateString } from '../utils/attendance.ts';
import type { AttendanceLog, Student } from '../types.ts';

interface LiveReportViewProps {
  attendanceLogs: AttendanceLog[];
  students: Student[];
  notify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const LiveReportView: React.FC<LiveReportViewProps> = ({
  attendanceLogs,
  students,
  notify,
}) => {
  const today = getJakartaDateString();
  const [dateFilter, setDateFilter] = useState<string>(today);
  const [showAllDates, setShowAllDates] = useState(false);
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'tepat_waktu' | 'terlambat'>('ALL');
  const [search, setSearch] = useState('');

  const classes = useMemo(() => {
    const set = new Set(students.map((s) => s.className));
    attendanceLogs.forEach((l) => set.add(l.className));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students, attendanceLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...attendanceLogs]
      .sort((a, b) => b.timestampMs - a.timestampMs)
      .filter((log) => {
        if (!showAllDates && dateFilter && log.date !== dateFilter) return false;
        if (classFilter !== 'ALL' && log.className !== classFilter) return false;
        if (statusFilter !== 'ALL' && log.status !== statusFilter) return false;
        if (!q) return true;
        return (
          log.studentName.toLowerCase().includes(q) ||
          log.nis.toLowerCase().includes(q) ||
          log.className.toLowerCase().includes(q)
        );
      });
  }, [attendanceLogs, showAllDates, dateFilter, classFilter, statusFilter, search]);

  const handleExport = () => {
    const rows = filteredLogs.map((l, idx) => ({
      No: idx + 1,
      NIS: l.nis,
      Nama: l.studentName,
      Kelas: l.className,
      Tanggal: l.date,
      Waktu_Absensi: l.scanTime,
      Status: l.status === 'tepat_waktu' ? 'Tepat Waktu' : `Terlambat (${l.lateMinutes} menit)`,
      Metode: l.source === 'camera' ? 'Kamera' : 'RFID',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 6 },
      { wch: 15 },
      { wch: 28 },
      { wch: 12 },
      { wch: 14 },
      { wch: 14 },
      { wch: 22 },
      { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Live_Report');
    XLSX.writeFile(wb, `Live_Report_Absensi_${showAllDates ? 'Semua' : dateFilter}.xlsx`);
    notify(
      'success',
      'Live Report Diekspor',
      `${filteredLogs.length} data presensi berhasil diekspor ke Excel.`
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#EFEAF9] border border-[#E2DAF5] text-[#2D243C] rounded-[26px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_10px_24px_rgba(145,122,224,0.1)]">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#B4A0F2] to-[#8F76DE] text-white flex items-center justify-center shrink-0 shadow-[0_8px_16px_rgba(143,118,222,0.3)]">
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#2D243C]">Live Report Presensi Siswa</h2>
            <p className="text-xs text-[#6B5E8C] mt-0.5">
              Menampilkan pemindaian secara real-time · Data terbaru otomatis berada di urutan teratas
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={filteredLogs.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] hover:from-[#7F6ADF] hover:to-[#6952C9] rounded-xl transition-all disabled:opacity-50 whitespace-nowrap self-start lg:self-auto shadow-[0_6px_14px_rgba(119,98,212,0.28)]"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Ekspor Excel ({filteredLogs.length})
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#F0EAE4] rounded-[24px] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center shadow-[0_10px_28px_rgba(92,76,120,0.05)]">
        <div className="lg:col-span-4 relative">
          <Search className="w-4 h-4 text-[#8E82A1] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari NIS atau nama siswa..."
            className="w-full pl-10 pr-3 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white transition-colors"
          />
        </div>

        <div className="lg:col-span-3 flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            disabled={showAllDates}
            onChange={(e) => setDateFilter(e.target.value)}
            className="flex-1 px-3 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white disabled:opacity-50"
          />
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap cursor-pointer">
            <input
              type="checkbox"
              checked={showAllDates}
              onChange={(e) => setShowAllDates(e.target.checked)}
              className="rounded border-slate-300 text-[#8B78E6] focus:ring-[#8B78E6]"
            />
            Semua
          </label>
        </div>

        <div className="lg:col-span-2">
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full px-3 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
          >
            <option value="ALL">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3 flex items-center gap-1 p-1 bg-[#F5F0EB] rounded-full">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
              statusFilter === 'ALL'
                ? 'bg-[#8B78E6] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('tepat_waktu')}
            className={`flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
              statusFilter === 'tepat_waktu'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tepat Waktu
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('terlambat')}
            className={`flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap ${
              statusFilter === 'terlambat'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Terlambat
          </button>
        </div>
      </div>

      {/* Live Report Table */}
      <div className="bg-white border border-[#F0EAE4] rounded-[24px] overflow-hidden shadow-[0_10px_28px_rgba(92,76,120,0.05)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FBF8F5] border-b border-[#F0EAE4] text-xs text-[#6E6380]">
              <tr>
                <th className="py-3.5 px-4 text-left font-semibold w-12">No</th>
                <th className="py-3.5 px-4 text-left font-semibold">NIS</th>
                <th className="py-3.5 px-4 text-left font-semibold">Nama Siswa</th>
                <th className="py-3.5 px-4 text-left font-semibold">Kelas</th>
                <th className="py-3.5 px-4 text-left font-semibold">Waktu Absensi</th>
                <th className="py-3.5 px-4 text-left font-semibold">Metode</th>
                <th className="py-3.5 px-4 text-left font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4EFEA]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-[#8E82A1]">
                    Belum ada catatan absensi pada filter tanggal/kelas yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log, idx) => (
                  <tr key={log.id} className="hover:bg-[#FBF8F5] transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-slate-900 tabular-nums">
                      {log.nis}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{log.studentName}</td>
                    <td className="py-3 px-4 text-slate-700">{log.className}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-800 tabular-nums">
                      {log.date} · <span className="font-semibold">{log.scanTime} WIB</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {log.source === 'camera' ? 'Kamera QR' : 'RFID Reader'}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      {log.status === 'tepat_waktu' ? (
                        <span className="text-emerald-700">Tepat Waktu</span>
                      ) : (
                        <span className="text-amber-700">
                          Terlambat ({log.lateMinutes} menit)
                        </span>
                      )}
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
