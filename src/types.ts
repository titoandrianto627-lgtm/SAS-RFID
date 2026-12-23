export type UserRole = 'admin' | 'operator';

export type AuthMode = 'local' | 'firebase';

export interface AuthSession {
  id: string;
  username: string;
  email?: string;
  displayName: string;
  role: UserRole;
  photoUrl?: string;
  authMode: AuthMode;
}

export interface LocalAccount {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export interface RegisteredEmail {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolSettings {
  schoolName: string;
  npsn: string;
  statusAccreditation: string;
  principalName: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  entryTime: string; // HH:mm
  adminName: string;
  adminPhotoUrl: string;
  schoolLogoUrl: string;
  updatedAt: string;
}

export interface Holiday {
  id: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  description?: string;
  createdBy: string;
  createdAt: string;
}

export interface Student {
  id: string;
  nis: string;
  name: string;
  className: string;
  rfidCode: string;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'tepat_waktu' | 'terlambat';
export type ScanSource = 'rfid' | 'camera' | 'manual_rfid';

export interface AttendanceLog {
  id: string;
  studentId: string;
  nis: string;
  studentName: string;
  className: string;
  rfidCode: string;
  date: string; // YYYY-MM-DD
  scanTime: string; // HH:mm:ss
  timestampMs: number;
  status: AttendanceStatus;
  lateMinutes: number;
  sanctionCategory: string;
  source: ScanSource;
  recordedBy: string;
  createdAt: string;
}

export type WaliStatus = 'S' | 'I' | 'A' | 'H';

export interface WaliRekap {
  id: string; // `${date}_${studentId}`
  studentId: string;
  nis: string;
  studentName: string;
  className: string;
  date: string; // YYYY-MM-DD
  status: WaliStatus;
  note?: string;
  updatedBy: string;
  updatedAt: string;
}

export type MainRekapCode = 'H' | 'S' | 'I' | 'TA' | 'LIBUR' | '-';

export interface AppDataState {
  settings: SchoolSettings;
  holidays: Holiday[];
  students: Student[];
  attendanceLogs: AttendanceLog[];
  waliRekap: WaliRekap[];
  accounts?: LocalAccount[];
}

export type MenuKey =
  | 'dashboard'
  | 'scanner'
  | 'absen_manual'
  | 'live_report'
  | 'kedisiplinan'
  | 'students'
  | 'rekap_bulanan'
  | 'rekap_wali'
  | 'pengaturan'
  | 'panduan';
