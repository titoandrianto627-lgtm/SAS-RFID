import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowUpDown,
  Download,
  FileText,
  Search,
  X,
} from 'lucide-react';
import {
  checkSchoolDayStatus,
  getDayOfWeek,
  getDaysInMonth,
  getJakartaDateString,
} from '../utils/attendance.ts';
import type {
  AttendanceLog,
  Holiday,
  MenuKey,
  SchoolSettings,
  Student,
  WaliRekap,
  WaliStatus,
} from '../types.ts';

interface WaliRekapViewProps {
  students: Student[];
  attendanceLogs: AttendanceLog[];
  waliRekap: WaliRekap[];
  holidays: Holiday[];
  settings?: SchoolSettings;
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

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

type SortMode = 'name_asc' | 'name_desc' | 'class_asc';
type CellDisplayCode = 'H' | 'DT' | 'S' | 'I' | 'A' | 'TA' | 'OFF';

interface CellValue {
  code: CellDisplayCode;
  source: 'off' | 'wali' | 'scanner' | 'empty';
  waliEntry?: WaliRekap;
  attendanceLog?: AttendanceLog;
  reason?: string;
}

interface PopoverState {
  student: Student;
  dateStr: string;
  currentWali?: WaliRekap;
  top: number;
  left: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveWaliMatrixCell(
  dateStr: string,
  attendanceLog: AttendanceLog | undefined,
  waliEntry: WaliRekap | undefined,
  holidays: Holiday[]
): CellValue {
  const dayCheck = checkSchoolDayStatus(dateStr, holidays);
  if (dayCheck.isLocked) {
    return {
      code: 'OFF',
      source: 'off',
      reason: dayCheck.reason || 'Hari Libur',
    };
  }

  // Manual entry in Wali Kelas / Absen Manual takes direct visibility in this matrix
  if (waliEntry) {
    return {
      code: waliEntry.status,
      source: 'wali',
      waliEntry,
      attendanceLog,
    };
  }

  if (attendanceLog) {
    return {
      code: attendanceLog.status === 'terlambat' ? 'DT' : 'H',
      source: 'scanner',
      attendanceLog,
    };
  }

  return {
    code: 'TA',
    source: 'empty',
  };
}

function getCellColorClass(code: CellDisplayCode): string {
  switch (code) {
    case 'H':
      return 'text-emerald-600 font-bold';
    case 'DT':
      return 'text-amber-600 font-bold';
    case 'S':
      return 'text-violet-600 font-bold';
    case 'I':
      return 'text-blue-600 font-bold';
    case 'A':
      return 'text-rose-600 font-bold';
    case 'OFF':
      return 'text-rose-400 font-bold';
    default:
      return 'text-slate-600 font-medium';
  }
}

export const WaliRekapView: React.FC<WaliRekapViewProps> = ({
  students,
  attendanceLogs,
  waliRekap,
  holidays,
  settings,
  onSaveWaliRekap,
  onNavigate,
  notify,
}) => {
  const today = getJakartaDateString();
  const [initYear, initMonth] = today.split('-').map(Number);

  const [selectedYear, setSelectedYear] = useState(initYear || 2026);
  const [selectedMonth0, setSelectedMonth0] = useState((initMonth || 12) - 1);
  const [classFilter, setClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('name_asc');
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!popover) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopover(null);
      }
    };
    const handleScroll = () => setPopover(null);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [popover]);

  const yearOptions = useMemo(() => {
    const base = initYear || 2026;
    return [base - 2, base - 1, base, base + 1, base + 2];
  }, [initYear]);

  const days = useMemo(
    () => getDaysInMonth(selectedYear, selectedMonth0),
    [selectedYear, selectedMonth0]
  );

  const dayHeaders = useMemo(
    () =>
      days.map((dateStr) => {
        const dayCheck = checkSchoolDayStatus(dateStr, holidays);
        const dow = getDayOfWeek(dateStr);
        return {
          dateStr,
          dayNum: Number(dateStr.slice(8, 10)),
          shortDay: SHORT_DAYS[dow],
          isOff: dayCheck.isLocked,
          reason: dayCheck.reason,
        };
      }),
    [days, holidays]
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
    const list = students.filter((s) => {
      if (classFilter !== 'ALL' && s.className !== classFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortMode === 'name_desc') return b.name.localeCompare(a.name);
      if (sortMode === 'class_asc') {
        return a.className.localeCompare(b.className) || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [students, classFilter, search, sortMode]);

  const matrixRows = useMemo(() => {
    return filteredStudents.map((student) => {
      const counts = { H: 0, DT: 0, S: 0, I: 0, A: 0, TA: 0 };
      const cells = dayHeaders.map((dh) => {
        const key = `${dh.dateStr}_${student.id}`;
        const cell = resolveWaliMatrixCell(
          dh.dateStr,
          logLookup.get(key),
          waliLookup.get(key),
          holidays
        );
        if (cell.code === 'H') counts.H++;
        else if (cell.code === 'DT') counts.DT++;
        else if (cell.code === 'S') counts.S++;
        else if (cell.code === 'I') counts.I++;
        else if (cell.code === 'A') counts.A++;
        else if (cell.code === 'TA') counts.TA++;
        return cell;
      });
      return { student, cells, counts };
    });
  }, [filteredStudents, dayHeaders, logLookup, waliLookup, holidays]);

  const cycleSortMode = () => {
    setSortMode((prev) =>
      prev === 'name_asc' ? 'name_desc' : prev === 'name_desc' ? 'class_asc' : 'name_asc'
    );
  };

  const sortLabel =
    sortMode === 'name_asc'
      ? 'Nama A–Z'
      : sortMode === 'name_desc'
      ? 'Nama Z–A'
      : 'Per Kelas';

  const handleCellClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    student: Student,
    dateStr: string,
    cell: CellValue
  ) => {
    if (cell.source === 'off') return;
    if (cell.source === 'scanner' && cell.attendanceLog) {
      notify(
        'info',
        cell.code === 'DT' ? 'Terlambat (Scan RFID)' : 'Hadir (Scan RFID)',
        `${student.name} melakukan scan pada ${dateStr} pukul ${cell.attendanceLog.scanTime}.`
      );
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const popWidth = 228;
    const popHeight = cell.waliEntry ? 210 : 178;
    let left = rect.left + rect.width / 2 - popWidth / 2;
    let top = rect.bottom + 6;
    if (left + popWidth > window.innerWidth - 12) {
      left = window.innerWidth - popWidth - 12;
    }
    if (left < 12) left = 12;
    if (top + popHeight > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popHeight - 6);
    }

    setPopover({
      student,
      dateStr,
      currentWali: cell.waliEntry,
      top,
      left,
    });
  };

  const handlePickStatus = async (status: WaliStatus | '') => {
    if (!popover) return;
    const { student, dateStr, currentWali } = popover;
    const key = `${dateStr}_${student.id}`;
    setSavingKey(key);
    setPopover(null);
    try {
      await onSaveWaliRekap(student, dateStr, status, currentWali?.note ?? '');
      const labels: Record<WaliStatus | '', string> = {
        H: 'Hadir (tanpa scan)',
        S: 'Sakit',
        I: 'Izin',
        A: 'Alpa',
        '': 'TA (Belum Diisi)',
      };
      notify(
        status === 'H' ? 'info' : 'success',
        'Rekap Wali Kelas Diperbarui',
        `${student.name} (${dateStr}) diubah menjadi ${labels[status]}.`,
        `Status ${student.name} diubah menjadi ${labels[status]}.`
      );
    } catch (err) {
      notify(
        'error',
        'Gagal Menyimpan',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan data.'
      );
    } finally {
      setSavingKey(null);
    }
  };

  const monthLabel = MONTH_NAMES[selectedMonth0] || 'Desember';
  const schoolName = settings?.schoolName || 'SMAN 1 MAJALAYA KAB. KARAWANG';
  const principalName = settings?.principalName || 'Dr. Ratih Komala, M.Pd.';
  const npsn = settings?.npsn || '69915810';
  const academicYear = settings?.academicYear || '2026/2027';

  const handleDownloadExcel = () => {
    const aoa: (string | number)[][] = [
      [schoolName],
      [`REKAP KEHADIRAN WALI KELAS - ${monthLabel.toUpperCase()} ${selectedYear}`],
      [
        `NPSN: ${npsn} | Tahun Ajaran: ${academicYear} | Kelas: ${
          classFilter === 'ALL' ? 'Semua Kelas' : classFilter
        }`,
      ],
      [],
      [
        'No',
        'NIS',
        'Nama Siswa',
        'Kelas',
        ...dayHeaders.map((dh) => `${dh.shortDay} ${dh.dayNum}`),
        'H',
        'DT',
        'S',
        'I',
        'A',
        'TA',
      ],
    ];

    matrixRows.forEach((row, idx) => {
      aoa.push([
        idx + 1,
        row.student.nis,
        row.student.name,
        row.student.className,
        ...row.cells.map((c) => (c.code === 'OFF' ? '·' : c.code)),
        row.counts.H,
        row.counts.DT,
        row.counts.S,
        row.counts.I,
        row.counts.A,
        row.counts.TA,
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 15 },
      { wch: 28 },
      { wch: 10 },
      ...dayHeaders.map(() => ({ wch: 7 })),
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Wali Kelas');
    XLSX.writeFile(wb, `Rekap_Wali_Kelas_${monthLabel}_${selectedYear}.xlsx`);
    notify('success', 'Excel Berhasil Diunduh', `Rekap_Wali_Kelas_${monthLabel}_${selectedYear}.xlsx`);
  };

  const handleDownloadWord = () => {
    const dayTopCells = dayHeaders
      .map(
        (dh) =>
          `<th style="border:1px solid #cbd5e1;padding:3px 2px;font-size:8px;${
            dh.isOff ? 'background:#ffe4e6;color:#e11d48;' : 'background:#f8fafc;color:#475569;'
          }">${escapeHtml(dh.shortDay)}</th>`
      )
      .join('');

    const dayNumCells = dayHeaders
      .map(
        (dh) =>
          `<th style="border:1px solid #cbd5e1;padding:3px 2px;font-size:9px;font-weight:bold;${
            dh.isOff ? 'background:#ffe4e6;color:#e11d48;' : 'background:#f8fafc;color:#0f172a;'
          }">${dh.dayNum}</th>`
      )
      .join('');

    const colorHex = (code: CellDisplayCode) => {
      switch (code) {
        case 'H':
          return '#059669';
        case 'DT':
          return '#d97706';
        case 'S':
          return '#7c3aed';
        case 'I':
          return '#2563eb';
        case 'A':
          return '#e11d48';
        case 'OFF':
          return '#f43f5e';
        default:
          return '#475569';
      }
    };

    const bodyRows = matrixRows
      .map((row, idx) => {
        const dayTds = row.cells
          .map((c, ci) => {
            const isOff = dayHeaders[ci].isOff;
            return `<td style="border:1px solid #cbd5e1;padding:3px 2px;text-align:center;font-size:8px;font-weight:${
              c.code === 'TA' ? 'normal' : 'bold'
            };color:${colorHex(c.code)};${isOff ? 'background:#fff1f2;' : ''}">${
              c.code === 'OFF' ? '&middot;' : escapeHtml(c.code)
            }</td>`;
          })
          .join('');
        return `<tr>
          <td style="border:1px solid #cbd5e1;padding:3px 4px;text-align:center;font-size:9px;">${idx + 1}</td>
          <td style="border:1px solid #cbd5e1;padding:3px 5px;font-size:9px;white-space:nowrap;">${escapeHtml(row.student.nis)}</td>
          <td style="border:1px solid #cbd5e1;padding:3px 6px;font-size:9px;font-weight:bold;white-space:nowrap;">${escapeHtml(row.student.name)}</td>
          <td style="border:1px solid #cbd5e1;padding:3px 5px;text-align:center;font-size:9px;white-space:nowrap;">${escapeHtml(row.student.className)}</td>
          ${dayTds}
          <td style="border:1px solid #cbd5e1;padding:3px 3px;text-align:center;font-size:9px;font-weight:bold;color:#059669;">${row.counts.H}</td>
          <td style="border:1px solid #cbd5e1;padding:3px 3px;text-align:center;font-size:9px;font-weight:bold;color:#d97706;">${row.counts.DT}</td>
          <td style="border:1px solid #cbd5e1;padding:3px 3px;text-align:center;font-size:9px;font-weight:bold;color:#7c3aed;">${row.counts.S}</td>
          <td style="border:1px solid #cbd5e1;padding:3px 3px;text-align:center;font-size:9px;font-weight:bold;color:#2563eb;">${row.counts.I}</td>
          <td style="border:1px solid #cbd5e1;padding:3px 3px;text-align:center;font-size:9px;font-weight:bold;color:#e11d48;">${row.counts.A}</td>
          <td style="border:1px solid #cbd5e1;padding:3px 3px;text-align:center;font-size:9px;color:#475569;">${row.counts.TA}</td>
        </tr>`;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="id">
<head>
<meta charset="utf-8" />
<title>Rekap Kehadiran Wali Kelas - ${escapeHtml(monthLabel)} ${selectedYear}</title>
<style>
  @page { size: A4 landscape; margin: 1cm; }
  body { font-family: Arial, sans-serif; color: #0f172a; }
  table { border-collapse: collapse; width: 100%; }
</style>
</head>
<body>
  <h2 style="margin:0;font-size:14px;">${escapeHtml(schoolName)}</h2>
  <h3 style="margin:2px 0 6px;font-size:12px;">REKAP KEHADIRAN WALI KELAS — ${escapeHtml(monthLabel.toUpperCase())} ${selectedYear}</h3>
  <p style="margin:0 0 10px;font-size:10px;color:#475569;">
    NPSN: ${escapeHtml(npsn)} &nbsp;|&nbsp; Tahun Ajaran: ${escapeHtml(academicYear)} &nbsp;|&nbsp; Kelas: ${escapeHtml(
      classFilter === 'ALL' ? 'Semua Kelas' : classFilter
    )}
  </p>
  <p style="margin:0 0 8px;font-size:9px;">
    Keterangan: <b style="color:#059669;">H</b> Hadir &nbsp;&nbsp;
    <b style="color:#d97706;">DT</b> Terlambat &nbsp;&nbsp;
    <b style="color:#7c3aed;">S</b> Sakit &nbsp;&nbsp;
    <b style="color:#2563eb;">I</b> Izin &nbsp;&nbsp;
    <b style="color:#e11d48;">A</b> Alpa &nbsp;&nbsp;
    <b style="color:#475569;">TA</b> Belum Diisi
  </p>
  <table>
    <thead>
      <tr>
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:4px;font-size:9px;background:#f8fafc;">No</th>
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:4px;font-size:9px;background:#f8fafc;">NIS</th>
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:4px;font-size:9px;background:#f8fafc;text-align:left;">Nama Siswa</th>
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:4px;font-size:9px;background:#f8fafc;">Kelas</th>
        ${dayTopCells}
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:3px;font-size:8px;background:#ecfdf5;color:#059669;">H</th>
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:3px;font-size:8px;background:#fffbeb;color:#d97706;">DT</th>
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:3px;font-size:8px;background:#f5f3ff;color:#7c3aed;">S</th>
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:3px;font-size:8px;background:#eff6ff;color:#2563eb;">I</th>
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:3px;font-size:8px;background:#fff1f2;color:#e11d48;">A</th>
        <th rowspan="2" style="border:1px solid #cbd5e1;padding:3px;font-size:8px;background:#f8fafc;color:#475569;">TA</th>
      </tr>
      <tr>${dayNumCells}</tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div style="margin-top:24px;text-align:right;font-size:10px;">
    <p style="margin:0;">Mengetahui,</p>
    <p style="margin:2px 0 42px;">Kepala Sekolah</p>
    <p style="margin:0;font-weight:bold;text-decoration:underline;">${escapeHtml(principalName)}</p>
  </div>
</body>
</html>`;

    const blob = new Blob(['\ufeff', html], {
      type: 'application/msword;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Rekap_Wali_Kelas_${monthLabel}_${selectedYear}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('success', 'Word Berhasil Diunduh', `Rekap_Wali_Kelas_${monthLabel}_${selectedYear}.doc`);
  };

  return (
    <div className="space-y-4">
      {/* Header Controls Row (Matching Screenshot Layout) */}
      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E1952] tracking-tight">
            Rekap Kehadiran Wali Kelas
          </h2>
          <p className="text-xs sm:text-sm text-[#6B668E] leading-relaxed">
            Rekap administrasi terpisah dari scanner · Klik sel{' '}
            <strong className="text-[#1E1952]">TA</strong> untuk mengubah ke{' '}
            <strong className="text-[#1E1952]">S, I, A, atau H</strong> (hadir tanpa scan)
            {onNavigate && (
              <>
                {' · '}
                <button
                  type="button"
                  onClick={() => onNavigate('absen_manual')}
                  className="font-semibold text-[#5556DF] hover:underline cursor-pointer"
                >
                  Isi lewat Absen Manual
                </button>
              </>
            )}
          </p>
        </div>

        {/* Right Controls: Month, Year, Download Excel, Download Word */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <select
            value={selectedMonth0}
            onChange={(e) => setSelectedMonth0(Number(e.target.value))}
            aria-label="Pilih bulan"
            className="px-3.5 py-2 text-sm font-medium bg-white border border-[#DCD6EE] rounded-xl text-[#1E1952] shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#7C80F7] cursor-pointer"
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
            aria-label="Pilih tahun"
            className="px-3.5 py-2 text-sm font-medium bg-white border border-[#DCD6EE] rounded-xl text-[#1E1952] font-mono shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#7C80F7] cursor-pointer"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleDownloadExcel}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#1E1952] hover:bg-[#2E286B] rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Unduh Excel</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadWord}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] hover:opacity-95 rounded-xl shadow-xs transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>Unduh Word</span>
          </button>
        </div>
      </div>

      {/* Main Matrix Card */}
      <div className="bg-white border border-[#ECE7F4] rounded-[24px] overflow-hidden shadow-[0_10px_30px_rgba(30,25,82,0.06)]">
        {/* Filter & Legend Toolbar */}
        <div className="p-4 sm:p-5 border-b border-[#F1EDF7] flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-[#8D8AA8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama siswa atau NIS..."
                className="w-full pl-10 pr-3 py-2 text-xs sm:text-sm bg-white border border-[#DCD6EE] rounded-xl text-[#1E1952] placeholder:text-[#9693B0] focus:outline-none focus:ring-2 focus:ring-[#7C80F7]"
              />
            </div>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter kelas"
              className="px-3.5 py-2 text-xs sm:text-sm font-medium bg-white border border-[#DCD6EE] rounded-xl text-[#1E1952] focus:outline-none focus:ring-2 focus:ring-[#7C80F7] cursor-pointer"
            >
              <option value="ALL">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  Kelas {c}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={cycleSortMode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium bg-white border border-[#DCD6EE] hover:bg-[#F7F5FC] rounded-xl text-[#1E1952] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#6B668E]" />
              <span>{sortLabel}</span>
            </button>
          </div>

          {/* Unboxed Inline Legend */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[#4C476B] whitespace-nowrap">
            <span>
              <strong className="text-emerald-600">H</strong> Hadir
            </span>
            <span>
              <strong className="text-amber-600">DT</strong> Terlambat
            </span>
            <span>
              <strong className="text-violet-600">S</strong> Sakit
            </span>
            <span>
              <strong className="text-blue-600">I</strong> Izin
            </span>
            <span>
              <strong className="text-rose-600">A</strong> Alpa
            </span>
            <span>
              <strong className="text-slate-600">TA</strong> Belum Diisi
            </span>
          </div>
        </div>

        {/* Monthly Matrix Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#FAF8FC] text-[#6B668E]">
                <th
                  rowSpan={2}
                  className="md:sticky md:left-0 z-20 bg-[#FAF8FC] border-b border-r border-[#EAE5F4] px-2.5 py-2 text-center font-semibold text-xs w-12 min-w-[48px]"
                >
                  No
                </th>
                <th
                  rowSpan={2}
                  className="md:sticky md:left-[48px] z-20 bg-[#FAF8FC] border-b border-r border-[#EAE5F4] px-3 py-2 text-left font-semibold text-xs w-[118px] min-w-[118px] max-w-[118px]"
                >
                  NIS
                </th>
                <th
                  rowSpan={2}
                  className="md:sticky md:left-[166px] z-20 bg-[#FAF8FC] border-b border-r border-[#EAE5F4] px-3.5 py-2 text-left font-semibold text-xs w-[210px] min-w-[210px] max-w-[210px]"
                >
                  Nama Siswa
                </th>
                <th
                  rowSpan={2}
                  className="md:sticky md:left-[376px] z-20 bg-[#FAF8FC] border-b border-r border-[#DDD6EE] px-2.5 py-2 text-center font-semibold text-xs w-[76px] min-w-[76px] max-w-[76px]"
                >
                  Kelas
                </th>
                {dayHeaders.map((dh) => (
                  <th
                    key={`wd-${dh.dateStr}`}
                    title={dh.reason || undefined}
                    className={`border-b border-r border-[#EFEBF6] px-1 pt-2 pb-1 text-center text-[11px] font-medium min-w-[38px] ${
                      dh.isOff ? 'bg-[#FFF1F2] text-rose-500' : 'bg-[#FAF8FC] text-[#6B668E]'
                    }`}
                  >
                    {dh.shortDay}
                  </th>
                ))}
                <th
                  rowSpan={2}
                  className="border-b border-r border-[#EFEBF6] px-2 py-2 text-center text-xs font-bold bg-emerald-50/70 text-emerald-700 min-w-[36px]"
                >
                  H
                </th>
                <th
                  rowSpan={2}
                  className="border-b border-r border-[#EFEBF6] px-2 py-2 text-center text-xs font-bold bg-amber-50/70 text-amber-700 min-w-[36px]"
                >
                  DT
                </th>
                <th
                  rowSpan={2}
                  className="border-b border-r border-[#EFEBF6] px-2 py-2 text-center text-xs font-bold bg-violet-50/70 text-violet-700 min-w-[36px]"
                >
                  S
                </th>
                <th
                  rowSpan={2}
                  className="border-b border-r border-[#EFEBF6] px-2 py-2 text-center text-xs font-bold bg-blue-50/70 text-blue-700 min-w-[36px]"
                >
                  I
                </th>
                <th
                  rowSpan={2}
                  className="border-b border-r border-[#EFEBF6] px-2 py-2 text-center text-xs font-bold bg-rose-50/70 text-rose-700 min-w-[36px]"
                >
                  A
                </th>
                <th
                  rowSpan={2}
                  className="border-b border-[#EFEBF6] px-2 py-2 text-center text-xs font-bold bg-slate-100/80 text-slate-600 min-w-[36px]"
                >
                  TA
                </th>
              </tr>
              <tr className="bg-[#FAF8FC]">
                {dayHeaders.map((dh) => (
                  <th
                    key={`num-${dh.dateStr}`}
                    title={dh.reason || undefined}
                    className={`border-b border-r border-[#EAE5F4] px-1 pt-0.5 pb-2 text-center text-xs font-bold font-mono tabular-nums ${
                      dh.isOff ? 'bg-[#FFF1F2] text-rose-500' : 'bg-[#FAF8FC] text-[#1E1952]'
                    }`}
                  >
                    {dh.dayNum}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EDF7]">
              {matrixRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={dayHeaders.length + 10}
                    className="py-14 text-center text-sm text-[#6B668E]"
                  >
                    Tidak ada data siswa yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                matrixRows.map((row, idx) => (
                  <tr key={row.student.id} className="group hover:bg-[#FAF8FE] transition-colors">
                    <td className="md:sticky md:left-0 z-10 bg-white group-hover:bg-[#FAF8FE] border-r border-[#EFEBF6] px-2.5 py-2.5 text-center font-mono text-xs text-[#7D7998] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="md:sticky md:left-[48px] z-10 bg-white group-hover:bg-[#FAF8FE] border-r border-[#EFEBF6] px-3 py-2.5 font-mono text-xs text-[#393460] tabular-nums whitespace-nowrap">
                      {row.student.nis}
                    </td>
                    <td className="md:sticky md:left-[166px] z-10 bg-white group-hover:bg-[#FAF8FE] border-r border-[#EFEBF6] px-3.5 py-2.5 font-semibold text-xs sm:text-[13px] text-[#1E1952] truncate max-w-[210px]">
                      {row.student.name}
                    </td>
                    <td className="md:sticky md:left-[376px] z-10 bg-white group-hover:bg-[#FAF8FE] border-r border-[#DDD6EE] px-2.5 py-2.5 text-center text-xs font-medium text-[#5E5880] whitespace-nowrap">
                      {row.student.className}
                    </td>

                    {row.cells.map((cell, ci) => {
                      const dh = dayHeaders[ci];
                      const cellKey = `${dh.dateStr}_${row.student.id}`;
                      const isSaving = savingKey === cellKey;
                      const isSelected =
                        popover?.student.id === row.student.id &&
                        popover?.dateStr === dh.dateStr;

                      if (dh.isOff) {
                        return (
                          <td
                            key={cellKey}
                            title={dh.reason || 'Libur'}
                            className="bg-[#FFF1F2] border-r border-[#FBE3E6] px-1 py-2.5 text-center text-xs text-rose-400 font-bold select-none"
                          >
                            ·
                          </td>
                        );
                      }

                      const tooltip =
                        cell.source === 'scanner' && cell.attendanceLog
                          ? `Scan RFID pukul ${cell.attendanceLog.scanTime}`
                          : cell.source === 'wali' && cell.waliEntry
                          ? `Input manual: ${cell.code}${
                              cell.waliEntry.note ? ` · ${cell.waliEntry.note}` : ''
                            } (klik untuk ubah)`
                          : 'Klik untuk ubah ke H, S, I, atau A';

                      return (
                        <td
                          key={cellKey}
                          className={`border-r border-[#F2EEF7] p-0 text-center ${
                            isSelected ? 'bg-[#EFEAF9]' : ''
                          }`}
                        >
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={(e) => handleCellClick(e, row.student, dh.dateStr, cell)}
                            title={tooltip}
                            className={`w-full h-9 text-[11px] font-mono transition-colors cursor-pointer disabled:opacity-50 ${getCellColorClass(
                              cell.code
                            )} ${
                              cell.source === 'scanner'
                                ? 'hover:bg-slate-50'
                                : 'hover:bg-[#EFEAF9]'
                            }`}
                          >
                            {isSaving ? '…' : cell.code}
                          </button>
                        </td>
                      );
                    })}

                    <td className="border-r border-[#F2EEF7] px-2 py-2.5 text-center text-xs font-mono font-bold text-emerald-700 bg-emerald-50/35 tabular-nums">
                      {row.counts.H}
                    </td>
                    <td className="border-r border-[#F2EEF7] px-2 py-2.5 text-center text-xs font-mono font-bold text-amber-700 bg-amber-50/35 tabular-nums">
                      {row.counts.DT}
                    </td>
                    <td className="border-r border-[#F2EEF7] px-2 py-2.5 text-center text-xs font-mono font-bold text-violet-700 bg-violet-50/35 tabular-nums">
                      {row.counts.S}
                    </td>
                    <td className="border-r border-[#F2EEF7] px-2 py-2.5 text-center text-xs font-mono font-bold text-blue-700 bg-blue-50/35 tabular-nums">
                      {row.counts.I}
                    </td>
                    <td className="border-r border-[#F2EEF7] px-2 py-2.5 text-center text-xs font-mono font-bold text-rose-700 bg-rose-50/35 tabular-nums">
                      {row.counts.A}
                    </td>
                    <td className="px-2 py-2.5 text-center text-xs font-mono font-semibold text-slate-600 bg-slate-50/70 tabular-nums">
                      {row.counts.TA}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Anchored Quick Status Popover */}
      {popover && (
        <div
          ref={popoverRef}
          style={{ top: popover.top, left: popover.left }}
          className="fixed z-50 w-[228px] bg-white rounded-2xl border border-[#DDD6EE] shadow-[0_18px_40px_rgba(30,25,82,0.18)] p-3 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1E1952] truncate">
                {popover.student.name}
              </p>
              <p className="text-[11px] text-[#7D7998] font-mono">{popover.dateStr}</p>
            </div>
            <button
              type="button"
              onClick={() => setPopover(null)}
              aria-label="Tutup"
              className="p-0.5 text-[#8D8AA8] hover:text-[#1E1952] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { code: 'H', label: 'Hadir', cls: 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200' },
                { code: 'S', label: 'Sakit', cls: 'text-violet-700 bg-violet-50 hover:bg-violet-100 border-violet-200' },
                { code: 'I', label: 'Izin', cls: 'text-blue-700 bg-blue-50 hover:bg-blue-100 border-blue-200' },
                { code: 'A', label: 'Alpa', cls: 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200' },
              ] as Array<{ code: WaliStatus; label: string; cls: string }>
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => handlePickStatus(opt.code)}
                className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${opt.cls}`}
              >
                <span className="font-mono">{opt.code}</span>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          {popover.currentWali && (
            <button
              type="button"
              onClick={() => handlePickStatus('')}
              className="w-full py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Reset ke TA (Belum Diisi)
            </button>
          )}
        </div>
      )}
    </div>
  );
};
