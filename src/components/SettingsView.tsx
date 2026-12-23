import React, { useEffect, useState } from 'react';
import { CalendarPlus, MailCheck, Save, Settings, ShieldCheck, Trash2, Upload, UserPlus } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal.tsx';
import { SchoolCrest } from './SchoolCrest.tsx';
import type {
  AuthMode,
  Holiday,
  LocalAccount,
  RegisteredEmail,
  SchoolSettings,
  UserRole,
} from '../types.ts';

interface SettingsViewProps {
  settings: SchoolSettings;
  holidays: Holiday[];
  accounts: LocalAccount[];
  registeredEmails?: RegisteredEmail[];
  bootstrappedAdminEmail?: string;
  authMode: AuthMode;
  onSaveSettings: (next: SchoolSettings) => Promise<void>;
  onAddHoliday: (input: {
    title: string;
    startDate: string;
    endDate: string;
    description?: string;
  }) => Promise<void>;
  onDeleteHoliday: (id: string) => Promise<void>;
  onAddAccount?: (input: {
    username: string;
    displayName: string;
    password: string;
    role: UserRole;
  }) => Promise<void>;
  onDeleteAccount?: (id: string) => Promise<void>;
  onAddRegisteredEmail?: (input: {
    email: string;
    displayName: string;
    role: UserRole;
  }) => Promise<void>;
  onToggleRegisteredEmail?: (id: string, active: boolean) => Promise<void>;
  onDeleteRegisteredEmail?: (id: string) => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

async function resizeImageToDataUrl(file: File, maxLen = 1950): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const dims = [80, 68, 56, 48, 40];
        const qualities = [0.76, 0.62, 0.48, 0.35];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }

        let smallest = '';
        for (const maxDim of dims) {
          const scale = Math.min(maxDim / img.width, maxDim / img.height, 1);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          canvas.width = w;
          canvas.height = h;
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          for (const q of qualities) {
            const webp = canvas.toDataURL('image/webp', q);
            if (!smallest || webp.length < smallest.length) {
              smallest = webp;
            }
            if (webp.length <= maxLen) {
              resolve(webp);
              return;
            }
          }
        }
        resolve(smallest);
      };
      img.onerror = () => reject(new Error('Gagal membaca gambar.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal memuat file.'));
    reader.readAsDataURL(file);
  });
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  holidays,
  accounts,
  registeredEmails = [],
  bootstrappedAdminEmail = 'titoandrianto627@gmail.com',
  authMode,
  onSaveSettings,
  onAddHoliday,
  onDeleteHoliday,
  onAddAccount,
  onDeleteAccount,
  onAddRegisteredEmail,
  onToggleRegisteredEmail,
  onDeleteRegisteredEmail,
  notify,
}) => {
  const [form, setForm] = useState<SchoolSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const [holTitle, setHolTitle] = useState('');
  const [holStart, setHolStart] = useState('');
  const [holEnd, setHolEnd] = useState('');
  const [holDesc, setHolDesc] = useState('');
  const [addingHoliday, setAddingHoliday] = useState(false);
  const [deleteHolidayTarget, setDeleteHolidayTarget] = useState<Holiday | null>(null);

  const [accUser, setAccUser] = useState('');
  const [accName, setAccName] = useState('');
  const [accPass, setAccPass] = useState('');
  const [accRole, setAccRole] = useState<UserRole>('operator');

  const [regEmail, setRegEmail] = useState('');
  const [regName, setRegName] = useState('');
  const [regRole, setRegRole] = useState<UserRole>('admin');
  const [addingRegEmail, setAddingRegEmail] = useState(false);
  const [deleteEmailTarget, setDeleteEmailTarget] = useState<RegisteredEmail | null>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.entryTime)) {
      notify('error', 'Format Jam Masuk Salah', 'Gunakan format 24 jam HH:mm, misalnya 07:00.');
      return;
    }
    setSavingSettings(true);
    try {
      await onSaveSettings(form);
      notify('success', 'Pengaturan Disimpan', 'Profil sekolah dan batas jam masuk diperbarui.');
    } catch (err) {
      notify('error', 'Gagal Menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'schoolLogoUrl' | 'adminPhotoUrl'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 1950);
      if (!dataUrl || dataUrl.length > 1950) {
        notify('error', 'Ukuran File Terlalu Besar', 'Gunakan gambar yang lebih sederhana.');
        return;
      }
      setForm((prev) => ({ ...prev, [field]: dataUrl }));
      notify('info', 'Gambar Dimuat', 'Klik "Simpan Pengaturan" untuk menerapkan perubahan.');
    } catch (err) {
      notify('error', 'Gagal Memuat Gambar', err instanceof Error ? err.message : 'Format tidak didukung.');
    }
  };

  const handleCreateHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holTitle.trim() || !holStart || !holEnd) {
      notify('error', 'Data Libur Belum Lengkap', 'Isi nama libur, tanggal mulai, dan tanggal selesai.');
      return;
    }
    if (holEnd < holStart) {
      notify('error', 'Rentang Tanggal Tidak Valid', 'Tanggal selesai tidak boleh sebelum tanggal mulai.');
      return;
    }
    setAddingHoliday(true);
    try {
      await onAddHoliday({
        title: holTitle.trim(),
        startDate: holStart,
        endDate: holEnd,
        description: holDesc.trim(),
      });
      setHolTitle('');
      setHolStart('');
      setHolEnd('');
      setHolDesc('');
      notify('success', 'Hari Libur Ditambahkan', 'Kalender libur dan penguncian scanner diperbarui.');
    } catch (err) {
      notify('error', 'Gagal Menambah Libur', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setAddingHoliday(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddAccount) return;
    try {
      await onAddAccount({
        username: accUser.trim(),
        displayName: accName.trim(),
        password: accPass,
        role: accRole,
      });
      setAccUser('');
      setAccName('');
      setAccPass('');
      notify('success', 'Akun Ditambahkan', `Akun ${accUser} (${accRole}) siap digunakan.`);
    } catch (err) {
      notify('error', 'Gagal Membuat Akun', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  };

  const handleCreateRegisteredEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddRegisteredEmail) return;
    const cleanEmail = regEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      notify('error', 'Format Email Salah', 'Masukkan alamat email Google yang valid.');
      return;
    }
    setAddingRegEmail(true);
    try {
      await onAddRegisteredEmail({
        email: cleanEmail,
        displayName: regName.trim() || cleanEmail.split('@')[0] || 'Admin',
        role: regRole,
      });
      setRegEmail('');
      setRegName('');
      notify(
        'success',
        'Email Terdaftar Ditambahkan',
        `${cleanEmail} kini diizinkan masuk sebagai ${regRole === 'admin' ? 'Admin' : 'Operator'}.`
      );
    } catch (err) {
      notify(
        'error',
        'Gagal Mendaftarkan Email',
        err instanceof Error ? err.message : 'Terjadi kesalahan.'
      );
    } finally {
      setAddingRegEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#EFEAF9] border border-[#E2DAF5] text-[#2D243C] rounded-[26px] p-5 sm:p-6 flex items-center gap-4 shadow-[0_10px_24px_rgba(145,122,224,0.1)]">
        <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#B4A0F2] to-[#8F76DE] text-white flex items-center justify-center shrink-0 shadow-[0_8px_16px_rgba(143,118,222,0.3)]">
          <Settings className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#2D243C]">Pengaturan Sistem &amp; Kalender Sekolah</h2>
          <p className="text-xs text-[#6B5E8C] mt-0.5">
            Konfigurasi profil sekolah, batas jam masuk, identitas admin, serta rentang hari libur nasional/sekolah
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* School Profile & Admin Identity */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-white border border-[#F0EAE4] rounded-[22px] p-5 sm:p-6 space-y-5 shadow-[0_8px_28px_rgba(30,41,59,0.05)]"
        >
          <h3 className="text-base font-bold text-slate-900 border-b border-[#F0EAE4] pb-3">
            Profil Sekolah &amp; Jadwal Masuk
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-medium text-slate-700">Nama Satuan Pendidikan</label>
              <input
                type="text"
                required
                value={form.schoolName}
                onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">NPSN</label>
              <input
                type="text"
                required
                value={form.npsn}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Status / Akreditasi</label>
              <input
                type="text"
                required
                value={form.statusAccreditation}
                onChange={(e) => setForm({ ...form, statusAccreditation: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-medium text-slate-700">Kepala Sekolah</label>
              <input
                type="text"
                required
                value={form.principalName}
                onChange={(e) => setForm({ ...form, principalName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Tahun Pelajaran</label>
              <input
                type="text"
                required
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Semester Aktif</label>
              <select
                value={form.semester}
                onChange={(e) =>
                  setForm({ ...form, semester: e.target.value === 'Genap' ? 'Genap' : 'Ganjil' })
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Batas Jam Masuk (WIB)</label>
              <input
                type="time"
                required
                value={form.entryTime}
                onChange={(e) => setForm({ ...form, entryTime: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Nama Admin Penanggung Jawab</label>
              <input
                type="text"
                required
                value={form.adminName}
                onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              />
            </div>
          </div>

          {/* Logo & Admin Photo Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#F0EAE4]">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">Logo Sekolah</label>
              <div className="flex items-center gap-3">
                <SchoolCrest logoUrl={form.schoolLogoUrl} size={48} />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-[#F5F0EB] hover:bg-slate-200/70 rounded-xl cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  Unggah Logo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, 'schoolLogoUrl')}
                    className="hidden"
                  />
                </label>
                {form.schoolLogoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, schoolLogoUrl: '' })}
                    className="text-xs font-medium text-rose-600 hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">Foto Admin</label>
              <div className="flex items-center gap-3">
                <img
                  src={
                    form.adminPhotoUrl ||
                    '/src/assets/images/admin_avatar_ratih_1797377510215.jpg'
                  }
                  alt={form.adminName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border-2 border-[#EFEAF9] shadow-xs"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-[#F5F0EB] hover:bg-[#EBE3DC] rounded-xl cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  Ubah Foto
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, 'adminPhotoUrl')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] hover:from-[#7F6ADF] hover:to-[#6952C9] rounded-xl disabled:opacity-60 shadow-[0_6px_14px_rgba(119,98,212,0.28)] transition-all"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
          </div>
        </form>

        {/* Holiday Calendar & Accounts */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-[#F0EAE4] rounded-[22px] p-6 space-y-4 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
            <div className="border-b border-[#F0EAE4] pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Kalender Libur Sekolah (Rentang Tanggal)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pada Sabtu, Minggu, dan tanggal libur di bawah ini, sistem absensi &amp; scanner otomatis terkunci.
              </p>
            </div>

            <form onSubmit={handleCreateHoliday} className="space-y-3">
              <input
                type="text"
                required
                value={holTitle}
                onChange={(e) => setHolTitle(e.target.value)}
                placeholder="Nama hari libur (misal: Libur Semester Ganjil)"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600">Dari Tanggal</label>
                  <input
                    type="date"
                    required
                    value={holStart}
                    onChange={(e) => setHolStart(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600">Sampai Tanggal</label>
                  <input
                    type="date"
                    required
                    value={holEnd}
                    onChange={(e) => setHolEnd(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                  />
                </div>
              </div>
              <input
                type="text"
                value={holDesc}
                onChange={(e) => setHolDesc(e.target.value)}
                placeholder="Keterangan singkat (opsional)"
                className="w-full px-3.5 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
              />
              <button
                type="submit"
                disabled={addingHoliday}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#F2917D] to-[#DE6E58] hover:opacity-95 rounded-xl disabled:opacity-60 shadow-[0_6px_14px_rgba(222,110,88,0.28)] transition-opacity"
              >
                <CalendarPlus className="w-4 h-4" />
                {addingHoliday ? 'Menambahkan...' : 'Tambahkan Rentang Libur'}
              </button>
            </form>

            <div className="divide-y divide-[#F4EFEA] max-h-[240px] overflow-y-auto pt-2">
              {holidays.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Belum ada hari libur khusus yang ditambahkan.
                </p>
              ) : (
                holidays.map((h) => (
                  <div key={h.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{h.title}</p>
                      <p className="text-xs font-mono text-rose-600">
                        {h.startDate} s.d. {h.endDate}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteHolidayTarget(h)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      aria-label={`Hapus ${h.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Registered Google Emails Allowlist (when using Firebase Google auth) */}
          {authMode === 'firebase' && onAddRegisteredEmail && (
            <div className="bg-white border border-[#F0EAE4] rounded-[22px] p-6 space-y-4 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
              <div className="border-b border-[#F0EAE4] pb-3 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#EFEAF9] text-[#6E56CF] flex items-center justify-center shrink-0">
                  <MailCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Daftar Email Login Google Resmi
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hanya alamat email yang terdaftar di bawah ini yang dapat masuk ke sistem via Google.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#F5F3FF] border border-[#E5DFFB] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-[#2D243C] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#6366E5] shrink-0" />
                    Admin Utama Sistem
                  </p>
                  <p className="font-mono text-[#5B527A] truncate mt-0.5">{bootstrappedAdminEmail}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white text-[#5556DF] text-[10px] font-bold border border-[#E2DAF5] shrink-0">
                  Permanen
                </span>
              </div>

              <form onSubmit={handleCreateRegisteredEmail} className="grid grid-cols-2 gap-2.5">
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="Email Google resmi"
                  className="col-span-2 px-3 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                />
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Nama / Jabatan"
                  className="px-3 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                />
                <select
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value === 'operator' ? 'operator' : 'admin')}
                  className="px-3 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                >
                  <option value="admin">Admin (Penuh)</option>
                  <option value="operator">Operator (Pantau)</option>
                </select>
                <button
                  type="submit"
                  disabled={addingRegEmail}
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#6E56CF] bg-[#EFEAF9] border border-[#E2DAF5] hover:bg-[#E5DCF8] rounded-xl transition-colors disabled:opacity-60"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {addingRegEmail ? 'Mendaftarkan...' : 'Daftarkan Email Akses'}
                </button>
              </form>

              <div className="divide-y divide-[#F4EFEA] max-h-[240px] overflow-y-auto">
                {registeredEmails.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    Belum ada email tambahan selain Admin Utama.
                  </p>
                ) : (
                  registeredEmails.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{item.displayName}</p>
                        <p className="font-mono text-slate-500 truncate">{item.email}</p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              item.role === 'admin'
                                ? 'bg-[#EFEAF9] text-[#5556DF]'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {item.role === 'admin' ? 'Admin' : 'Operator'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              item.active
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {item.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onToggleRegisteredEmail && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await onToggleRegisteredEmail(item.id, !item.active);
                                notify(
                                  'success',
                                  item.active ? 'Email Dinonaktifkan' : 'Email Diaktifkan',
                                  `${item.email} ${item.active ? 'tidak dapat' : 'kembali dapat'} masuk.`
                                );
                              } catch (err) {
                                notify(
                                  'error',
                                  'Gagal Mengubah Status',
                                  err instanceof Error ? err.message : 'Terjadi kesalahan.'
                                );
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#F5F0EB] hover:bg-slate-200 text-slate-700 transition-colors"
                          >
                            {item.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        )}
                        {onDeleteRegisteredEmail && (
                          <button
                            type="button"
                            onClick={() => setDeleteEmailTarget(item)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            aria-label={`Hapus akses email ${item.email}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Local Account Management (when using local authMode) */}
          {authMode === 'local' && onAddAccount && (
            <div className="bg-white border border-[#F0EAE4] rounded-[22px] p-6 space-y-4 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
              <div className="border-b border-[#F0EAE4] pb-3">
                <h3 className="text-base font-bold text-slate-900">Manajemen Akun Akses</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola akun Admin (akses penuh) dan Operator (Dashboard, Live Report &amp; Scanner RFID)
                </p>
              </div>

              <form onSubmit={handleCreateAccount} className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={accUser}
                  onChange={(e) => setAccUser(e.target.value)}
                  placeholder="Username"
                  className="px-3 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                />
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Nama Tampilan"
                  className="px-3 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                />
                <input
                  type="password"
                  required
                  value={accPass}
                  onChange={(e) => setAccPass(e.target.value)}
                  placeholder="Password (min 6)"
                  className="px-3 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                />
                <select
                  value={accRole}
                  onChange={(e) => setAccRole(e.target.value === 'admin' ? 'admin' : 'operator')}
                  className="px-3 py-2 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                >
                  <option value="operator">Operator</option>
                  <option value="admin">Admin</option>
                </select>
                <button
                  type="submit"
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#6E56CF] bg-[#EFEAF9] border border-[#E2DAF5] hover:bg-[#E5DCF8] rounded-xl transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Tambah Akun Baru
                </button>
              </form>

              <div className="divide-y divide-[#F4EFEA]">
                {accounts.map((acc) => (
                  <div key={acc.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{acc.displayName}</p>
                      <p className="font-mono text-slate-500">
                        {acc.username} · {acc.role === 'admin' ? 'Admin' : 'Operator'}
                      </p>
                    </div>
                    {onDeleteAccount && acc.username !== 'admin' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await onDeleteAccount(acc.id);
                            notify('success', 'Akun Dihapus', `Akun ${acc.displayName} berhasil dihapus.`);
                          } catch (err) {
                            notify(
                              'error',
                              'Gagal Menghapus Akun',
                              err instanceof Error ? err.message : 'Terjadi kesalahan.'
                            );
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                        aria-label={`Hapus akun ${acc.username}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteHolidayTarget)}
        destructive
        title="Hapus Hari Libur"
        description={`Hapus jadwal libur "${deleteHolidayTarget?.title}" (${deleteHolidayTarget?.startDate} s.d. ${deleteHolidayTarget?.endDate})?`}
        confirmLabel="Hapus Libur"
        onCancel={() => setDeleteHolidayTarget(null)}
        onConfirm={async () => {
          if (!deleteHolidayTarget) return;
          await onDeleteHoliday(deleteHolidayTarget.id);
          notify('success', 'Hari Libur Dihapus');
          setDeleteHolidayTarget(null);
        }}
      />

      <ConfirmModal
        open={Boolean(deleteEmailTarget)}
        destructive
        title="Hapus Email Terdaftar"
        description={`Cabut izin masuk Google untuk "${deleteEmailTarget?.email}" (${deleteEmailTarget?.displayName})?`}
        confirmLabel="Hapus Email"
        onCancel={() => setDeleteEmailTarget(null)}
        onConfirm={async () => {
          if (!deleteEmailTarget || !onDeleteRegisteredEmail) return;
          await onDeleteRegisteredEmail(deleteEmailTarget.id);
          notify('success', 'Email Dihapus', `Akses masuk ${deleteEmailTarget.email} telah dicabut.`);
          setDeleteEmailTarget(null);
        }}
      />
    </div>
  );
};
