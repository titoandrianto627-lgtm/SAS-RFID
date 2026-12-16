import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Calendar, FileSpreadsheet, Search } from 'lucide-react';
import {
  checkSchoolDayStatus,
  getDaysInMonth,
  getJakartaDateString,
  resolveMainRekapCell,
} from '../utils/attendance.ts';
import type { AttendanceLog, Holiday, Student, WaliRekap } from '../types.ts';

interface MonthlyRekapViewProps {
  students: Student[];
  attendanceLogs: AttendanceLog[];
  waliRekap: WaliRekap[];
  holidays: Holiday[];
  notify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const MonthlyRekapView: React.FC<MonthlyRekapViewProps> = ({
  students,
  attendanceLogs,
  waliRekap,
  holidays,
  notify,
}) => {
  const today = getJakartaDateString();
  const [initYear, initMonth] = today.split('-').map(Number);

  const [selectedYear, setSelectedYear] = useState(initYear || 2026);
  const [selectedMonth0, setSelectedMonth0] = useState((initMonth || 12) - 1);
  const [classFilter, setClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const days = useMemo(
    () => getDaysInMonth(selectedYear, selectedMonth0),
    [selectedYear, selectedMonth0]
  );

  const classes = useMemo(() => {
    const set = new Set(students.map((s) => s.className));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const logLookup = useMemo(() => {
    const map = new Map<string, AttendanceLog>();
    attendanceLogs.forEach((l) => map.set(`${l.date}_${l.studentId}`, l));
    return map;
  }, [attendanceLogs]);

  const waliLookup = useMemo(() => {
    const map = new Map<string, WaliRekap>();
    waliRekap.forEach((w) => map.set(`${w.date}_${w.studentId}`, w));
    return map;
  }, [waliRekap]);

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

  const dayHeaders = useMemo(
    () =>
      days.map((dateStr) => {
        const status = checkSchoolDayStatus(dateStr, holidays);
        return {
          dateStr,
          dayNum: Number(dateStr.slice(8, 10)),
          isRed: status.isLocked,
          reason: status.reason,
        };
      }),
    [days, holidays]
  );

  const sheetRows = useMemo(() => {
    return filteredStudents.map((student) => {
      let countH = 0;
      let countS = 0;
      let countI = 0;
      let countTA = 0;

      const cells = dayHeaders.map((dh) => {
        const key = `${dh.dateStr}_${student.id}`;
        const cell = resolveMainRekapCell(
          dh.dateStr,
          today,
          student,
          logLookup.get(key),
          waliLookup.get(key),
          holidays
        );
        if (cell.code === 'H') countH++;
        else if (cell.code === 'S') countS++;
        else if (cell.code === 'I') countI++;
        else if (cell.code === 'TA') countTA++;
        return cell;
      });

      return {
        student,
        cells,
        countH,
        countS,
        countI,
        countTA,
      };
    });
  }, [filteredStudents, dayHeaders, today, logLookup, waliLookup, holidays]);

  const handleExportExcel = () => {
    const exportRows = sheetRows.map((row, idx) => {
      const record: Record<string, string | number> = {
        No: idx + 1,
        NIS: row.student.nis,
        Nama: row.student.name,
        Kelas: row.student.className,
      };
      dayHeaders.forEach((dh, i) => {
        const c = row.cells[i];
        record[String(dh.dayNum)] = c.code === 'LIBUR' ? 'L' : c.code;
      });
      record.H = row.countH;
      record.S = row.countS;
      record.I = row.countI;
      record.TA = row.countTA;
      record.Total_Kehadiran = row.countH;
      return record;
    });

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `${MONTH_NAMES[selectedMonth0]}_${selectedYear}`);
    XLSX.writeFile(wb, `Rekap_Kehadiran_${MONTH_NAMES[selectedMonth0]}_${selectedYear}.xlsx`);
    notify(
      'success',
      'Rekap Bulanan Diekspor',
      `Rekap kehadiran bulan ${MONTH_NAMES[selectedMonth0]} ${selectedYear} berhasil diekspor ke Excel.`
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-[#EFEAF9] border border-[#E2DAF5] text-[#2D243C] rounded-[26px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_10px_24px_rgba(145,122,224,0.1)]">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#B4A0F2] to-[#8F76DE] text-white flex items-center justify-center shrink-0 shadow-[0_8px_16px_rgba(143,118,222,0.3)]">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#2D243C]">
              Rekap Kehadiran Bulanan — {MONTH_NAMES[selectedMonth0]} {selectedYear}
            </h2>
            <p className="text-xs text-[#6B5E8C] mt-0.5">
              Sistem lima hari sekolah · Kolom merah menandakan Sabtu, Minggu, dan tanggal libur sekolah
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportExcel}
          disabled={sheetRows.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] hover:from-[#7F6ADF] hover:to-[#6952C9] rounded-xl disabled:opacity-50 whitespace-nowrap self-start lg:self-auto shadow-[0_6px_14px_rgba(119,98,212,0.28)] transition-all"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Ekspor Spreadsheet (.xlsx)
        </button>
      </div>

      {/* Controls & Legend */}
      <div className="bg-white border border-[#F0EAE4] rounded-[22px] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedMonth0}
            onChange={(e) => setSelectedMonth0(Number(e.target.value))}
            className="px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-3.5 py-2.5 text-sm font-mono bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
          >
            {[2025, 2026, 2027, 2028].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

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

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari NIS / nama..."
              className="pl-10 pr-3 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl w-52 focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
          <span>
            <strong className="font-mono text-emerald-700">H</strong> = Hadir (Scan RFID)
          </span>
          <span>
            <strong className="font-mono text-sky-700">S</strong> = Sakit
          </span>
          <span>
            <strong className="font-mono text-amber-700">I</strong> = Izin
          </span>
          <span>
            <strong className="font-mono text-rose-700">TA</strong> = Tidak Absen
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 bg-rose-100 border border-rose-300 inline-block rounded-xs" />
            Sabtu / Minggu / Libur
          </span>
        </div>
      </div>

      {/* Monthly Spreadsheet Matrix */}
      <div className="bg-white border border-[#F0EAE4] rounded-[22px] overflow-hidden shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#FBF8F5] border-b border-slate-200 text-slate-700">
                <th className="py-3 px-2.5 text-left font-semibold border-r border-slate-200 sticky left-0 bg-[#FBF8F5] z-10 w-10">
                  No
                </th>
                <th className="py-3 px-2.5 text-left font-semibold border-r border-slate-200 sticky left-10 bg-[#FBF8F5] z-10 min-w-[92px]">
                  NIS
                </th>
                <th className="py-3 px-3 text-left font-semibold border-r border-slate-200 sticky left-[132px] bg-[#FBF8F5] z-10 min-w-[180px]">
                  Nama Siswa
                </th>
                <th className="py-3 px-2.5 text-left font-semibold border-r border-slate-200 min-w-[82px]">
                  Kelas
                </th>
                {dayHeaders.map((dh) => (
                  <th
                    key={dh.dateStr}
                    title={dh.reason || dh.dateStr}
                    className={`py-2.5 px-1 text-center font-mono font-semibold border-r border-slate-200 min-w-[30px] ${
                      dh.isRed ? 'bg-rose-100 text-rose-800' : 'text-slate-700'
                    }`}
                  >
                    {dh.dayNum}
                  </th>
                ))}
                <th className="py-3 px-2 text-center font-semibold bg-emerald-50 text-emerald-800 border-r border-slate-200">
                  H
                </th>
                <th className="py-3 px-2 text-center font-semibold bg-sky-50 text-sky-800 border-r border-slate-200">
                  S
                </th>
                <th className="py-3 px-2 text-center font-semibold bg-amber-50 text-amber-800 border-r border-slate-200">
                  I
                </th>
                <th className="py-3 px-2 text-center font-semibold bg-rose-50 text-rose-800 border-r border-slate-200">
                  TA
                </th>
                <th className="py-3 px-2.5 text-center font-semibold bg-[#EFEAF9] text-[#8B78E6] whitespace-nowrap">
                  Total Hadir
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sheetRows.length === 0 ? (
                <tr>
                  <td colSpan={dayHeaders.length + 9} className="py-12 text-center text-sm text-slate-500">
                    Tidak ada data siswa untuk ditampilkan.
                  </td>
                </tr>
              ) : (
                sheetRows.map((row, idx) => (
                  <tr key={row.student.id} className="hover:bg-[#FBF8F5]">
                    <td className="py-2 px-2.5 font-mono text-slate-500 border-r border-[#F0EAE4] sticky left-0 bg-white">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-2.5 font-mono text-slate-800 border-r border-[#F0EAE4] sticky left-10 bg-white">
                      {row.student.nis}
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-900 border-r border-[#F0EAE4] sticky left-[132px] bg-white truncate max-w-[200px]">
                      {row.student.name}
                    </td>
                    <td className="py-2 px-2.5 text-slate-700 border-r border-[#F0EAE4] whitespace-nowrap">
                      {row.student.className}
                    </td>
                    {row.cells.map((cell, cIdx) => {
                      const dh = dayHeaders[cIdx];
                      if (dh.isRed || cell.code === 'LIBUR') {
                        return (
                          <td
                            key={dh.dateStr}
                            title={dh.reason || 'Libur'}
                            className="py-1.5 px-1 text-center font-mono bg-rose-50 text-rose-400 border-r border-rose-100"
                          >
                            •
                          </td>
                        );
                      }

                      let cellStyle = 'text-slate-400';
                      if (cell.code === 'H') {
                        cellStyle = cell.isLate
                          ? 'text-amber-700 font-bold bg-amber-50/50'
                          : 'text-emerald-700 font-bold bg-emerald-50/40';
                      } else if (cell.code === 'S') {
                        cellStyle = 'text-sky-700 font-bold bg-sky-50/50';
                      } else if (cell.code === 'I') {
                        cellStyle = 'text-amber-700 font-bold bg-amber-50/50';
                      } else if (cell.code === 'TA') {
                        cellStyle = 'text-rose-700 font-semibold bg-rose-50/40';
                      }

                      const tooltip =
                        cell.code === 'H'
                          ? `Scan pukul ${cell.scanTime}${
                              cell.isLate ? ` (Terlambat ${cell.lateMinutes} menit)` : ' (Tepat Waktu)'
                            }`
                          : cell.waliOverrideNote || cell.code;

                      return (
                        <td
                          key={dh.dateStr}
                          title={tooltip}
                          className={`py-1.5 px-1 text-center font-mono border-r border-[#F0EAE4] ${cellStyle}`}
                        >
                          {cell.code}
                        </td>
                      );
                    })}
                    <td className="py-2 px-2 text-center font-mono font-bold text-emerald-700 bg-emerald-50/40 border-r border-[#F0EAE4] tabular-nums">
                      {row.countH}
                    </td>
                    <td className="py-2 px-2 text-center font-mono font-bold text-sky-700 bg-sky-50/40 border-r border-[#F0EAE4] tabular-nums">
                      {row.countS}
                    </td>
                    <td className="py-2 px-2 text-center font-mono font-bold text-amber-700 bg-amber-50/40 border-r border-[#F0EAE4] tabular-nums">
                      {row.countI}
                    </td>
                    <td className="py-2 px-2 text-center font-mono font-bold text-rose-700 bg-rose-50/40 border-r border-[#F0EAE4] tabular-nums">
                      {row.countTA}
                    </td>
                    <td className="py-2 px-2.5 text-center font-mono font-bold text-[#8B78E6] bg-[#EFEAF9]/60 tabular-nums">
                      {row.countH}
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
