import type { AttendanceLog, Holiday, MainRekapCode, Student, WaliRekap } from '../types.ts';

export function getJakartaDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getJakartaTimeString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '07';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const second = parts.find((p) => p.type === 'second')?.value ?? '00';
  return `${hour}:${minute}:${second}`;
}

export function parseDateYmd(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function getDayOfWeek(dateStr: string): number {
  return parseDateYmd(dateStr).getUTCDay(); // 0 = Minggu, 6 = Sabtu
}

export function isWeekendDate(dateStr: string): boolean {
  const day = getDayOfWeek(dateStr);
  return day === 0 || day === 6;
}

export function getHolidayForDate(dateStr: string, holidays: Holiday[]): Holiday | undefined {
  const target = dateStr.trim();
  return holidays.find((h) => {
    const start = (h.startDate || '').trim();
    const end = (h.endDate || start).trim();
    if (!start) return false;
    const minDate = start <= end ? start : end;
    const maxDate = start <= end ? end : start;
    return target >= minDate && target <= maxDate;
  });
}

export function getNextActiveSchoolDate(fromDateStr: string, holidays: Holiday[]): string {
  const base = parseDateYmd(fromDateStr);
  for (let offset = 1; offset <= 366; offset++) {
    const candidate = new Date(base.getTime() + offset * 86400000);
    const ymd = getJakartaDateString(candidate);
    if (!checkSchoolDayStatus(ymd, holidays).isLocked) {
      return ymd;
    }
  }
  return fromDateStr;
}

export function checkSchoolDayStatus(
  dateStr: string,
  holidays: Holiday[]
): { isLocked: boolean; reason: string | null; type: 'weekday' | 'weekend' | 'holiday' } {
  const day = getDayOfWeek(dateStr);
  if (day === 6) {
    return {
      isLocked: true,
      reason: 'Hari Sabtu (Sistem Lima Hari Sekolah — Tidak Ada KBM)',
      type: 'weekend',
    };
  }
  if (day === 0) {
    return {
      isLocked: true,
      reason: 'Hari Minggu (Akhir Pekan — Sekolah Libur)',
      type: 'weekend',
    };
  }
  const holiday = getHolidayForDate(dateStr, holidays);
  if (holiday) {
    return {
      isLocked: true,
      reason: `Hari Libur Sekolah: ${holiday.title}`,
      type: 'holiday',
    };
  }
  return { isLocked: false, reason: null, type: 'weekday' };
}

export function computePunctuality(
  scanTime: string,
  entryTime: string
): {
  status: 'tepat_waktu' | 'terlambat';
  lateMinutes: number;
  sanctionCategory: string;
} {
  const [entryH, entryM] = entryTime.split(':').map((n) => Number(n) || 0);
  const [scanH, scanM, scanS] = scanTime.split(':').map((n) => Number(n) || 0);

  const entrySeconds = entryH * 3600 + entryM * 60;
  const scanSeconds = scanH * 3600 + scanM * 60 + scanS;

  if (scanSeconds <= entrySeconds) {
    return {
      status: 'tepat_waktu',
      lateMinutes: 0,
      sanctionCategory: 'Tidak Ada (Tepat Waktu)',
    };
  }

  const diffSeconds = scanSeconds - entrySeconds;
  const lateMinutes = Math.max(1, Math.ceil(diffSeconds / 60));

  let sanctionCategory = 'Teguran Lisan & Pembinaan Ringan';
  if (lateMinutes > 45) {
    sanctionCategory = 'Pembinaan BK & Surat Pemberitahuan Orang Tua';
  } else if (lateMinutes > 20) {
    sanctionCategory = 'Pembinaan Guru Piket & Panggilan Wali Kelas';
  } else if (lateMinutes > 10) {
    sanctionCategory = 'Pencatatan Buku Disiplin & Tugas Literasi';
  }

  return {
    status: 'terlambat',
    lateMinutes,
    sanctionCategory,
  };
}

export function generateRfidCode(nis: string): string {
  const cleanNis = nis.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase();
  return `RFID-SMAN1M-${cleanNis}`;
}

export function getDaysInMonth(year: number, monthIndex0: number): string[] {
  const totalDays = new Date(year, monthIndex0 + 1, 0).getDate();
  const result: string[] = [];
  const mm = String(monthIndex0 + 1).padStart(2, '0');
  for (let d = 1; d <= totalDays; d++) {
    result.push(`${year}-${mm}-${String(d).padStart(2, '0')}`);
  }
  return result;
}

export interface MainRekapCell {
  code: MainRekapCode;
  isLate?: boolean;
  lateMinutes?: number;
  scanTime?: string;
  waliOverrideNote?: string;
}

export function resolveMainRekapCell(
  dateStr: string,
  todayStr: string,
  _student: Student,
  attendanceLog: AttendanceLog | undefined,
  waliEntry: WaliRekap | undefined,
  holidays: Holiday[]
): MainRekapCell {
  const dayCheck = checkSchoolDayStatus(dateStr, holidays);
  if (dayCheck.isLocked) {
    return { code: 'LIBUR' };
  }

  if (attendanceLog) {
    return {
      code: 'H',
      isLate: attendanceLog.status === 'terlambat',
      lateMinutes: attendanceLog.lateMinutes,
      scanTime: attendanceLog.scanTime,
    };
  }

  if (dateStr > todayStr) {
    return { code: '-' };
  }

  if (waliEntry) {
    if (waliEntry.status === 'S') {
      return { code: 'S', waliOverrideNote: waliEntry.note };
    }
    if (waliEntry.status === 'I') {
      return { code: 'I', waliOverrideNote: waliEntry.note };
    }
    if (waliEntry.status === 'A') {
      return { code: 'TA', waliOverrideNote: waliEntry.note };
    }
    // IMPORTANT BUSINESS RULE:
    // Manual "H" by Wali Kelas MUST NOT change TA in main rekap if student did not scan RFID!
    if (waliEntry.status === 'H') {
      return {
        code: 'TA',
        waliOverrideNote: 'Hadir manual wali kelas tanpa scan RFID (tetap TA di rekap utama)',
      };
    }
  }

  return { code: 'TA' };
}

export function formatIndonesianDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const dow = getDayOfWeek(dateStr);
  return `${days[dow]}, ${d} ${months[(m || 1) - 1]} ${y}`;
}
