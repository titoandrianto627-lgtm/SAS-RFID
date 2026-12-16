import React from 'react';
import { BookOpen, Cpu, Database, HardDrive, ShieldCheck } from 'lucide-react';

export const GuideView: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="bg-[#EFEAF9] border border-[#E2DAF5] text-[#2D243C] rounded-[26px] p-5 sm:p-6 flex items-center gap-4 shadow-[0_10px_24px_rgba(145,122,224,0.1)]">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-b from-[#B4A0F2] to-[#8F76DE] text-white flex items-center justify-center shrink-0 shadow-[0_8px_16px_rgba(143,118,222,0.3)]">
          <BookOpen className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-[#2D243C]">
            Panduan Teknis, Perangkat Keras &amp; Penggunaan Aplikasi
          </h2>
          <p className="text-xs text-[#6B5E8C] mt-0.5">
            Dokumentasi operasional sistem presensi RFID SMAN 1 Majalaya Kab. Karawang
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Hardware Requirements */}
        <section className="bg-white border border-[#F0EAE4] rounded-[22px] p-6 space-y-3 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
          <div className="flex items-center gap-2.5 text-slate-900 font-bold text-base">
            <div className="w-9 h-9 rounded-xl bg-[#EFEAF9] text-[#8B78E6] flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <h3>1. Kebutuhan Perangkat Keras</h3>
          </div>
          <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5 leading-relaxed">
            <li>
              <strong>PC / Laptop Operasional:</strong> Windows 10/11, macOS, atau Linux dengan browser modern (Chrome, Edge, atau Firefox terbaru) dan koneksi internet/LAN stabil.
            </li>
            <li>
              <strong>RFID Reader Eksternal USB:</strong> Pembaca kartu RFID tipe <strong>USB HID Keyboard Wedge</strong> (frekuensi 125 kHz EM4100/TK4100 atau 13.56 MHz Mifare S50).
            </li>
            <li>
              <strong>Kamera Perangkat (Alternatif):</strong> Webcam bawaan laptop atau webcam USB eksternal beresolusi minimal 720p untuk pemindaian QR Code kartu siswa.
            </li>
            <li>
              <strong>Kartu Pelajar RFID / QR:</strong> Kartu PVC 125 kHz / Mifare atau kartu pelajar cetak dengan kode QR dari menu <em>Database Siswa</em>.
            </li>
          </ul>
        </section>

        {/* RFID Compatibility */}
        <section className="bg-white border border-[#F0EAE4] rounded-[22px] p-6 space-y-3 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
          <div className="flex items-center gap-2.5 text-slate-900 font-bold text-base">
            <div className="w-9 h-9 rounded-xl bg-[#EFEAF9] text-[#8B78E6] flex items-center justify-center shrink-0">
              <Cpu className="w-4 h-4" />
            </div>
            <h3>2. Kompatibilitas RFID Reader</h3>
          </div>
          <ul className="space-y-2 text-sm text-slate-700 list-disc pl-5 leading-relaxed">
            <li>
              <strong>Plug-and-Play (Tanpa Driver):</strong> Gunakan RFID Reader dengan mode <em>USB HID Keyboard Emulation</em> yang otomatis mengetikkan UID kartu diikuti tombol <code className="font-mono text-xs bg-[#F5F0EB] px-1.5 py-0.5 rounded">Enter</code>.
            </li>
            <li>
              <strong>Registrasi Kartu Fisik:</strong> Buka menu <em>Database Siswa</em> &rarr; Tambah/Edit Siswa, letakkan kursor pada kolom <em>Kode RFID</em>, lalu tempelkan kartu ke reader untuk menyimpan UID fisik kartu siswa.
            </li>
            <li>
              <strong>Pencegahan Absensi Ganda:</strong> Sistem menolak pemindaian kedua pada hari yang sama untuk siswa yang sudah tercatat hadir.
            </li>
          </ul>
        </section>

        {/* Database Structure */}
        <section className="bg-white border border-[#F0EAE4] rounded-[22px] p-6 space-y-3 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
          <div className="flex items-center gap-2.5 text-slate-900 font-bold text-base">
            <div className="w-9 h-9 rounded-xl bg-[#EFEAF9] text-[#8B78E6] flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <h3>3. Struktur Database &amp; Sinkronisasi</h3>
          </div>
          <div className="text-sm text-slate-700 space-y-2 leading-relaxed">
            <p>
              Aplikasi mendukung penyimpanan lokal server terenkripsi maupun sinkronisasi real-time Cloud Firestore:
            </p>
            <ul className="space-y-1.5 list-disc pl-5 text-xs font-mono text-slate-700">
              <li>
                <strong>students:</strong> nis, name, className, rfidCode, createdAt, updatedAt
              </li>
              <li>
                <strong>attendanceLogs:</strong> id (YYYY-MM-DD_studentId), studentId, scanTime, status, lateMinutes, sanctionCategory, source
              </li>
              <li>
                <strong>waliRekap:</strong> id (YYYY-MM-DD_studentId), studentId, date, status (S/I/A/H), note
              </li>
              <li>
                <strong>settings &amp; holidays:</strong> profil sekolah, jam masuk, rentang tanggal libur
              </li>
            </ul>
          </div>
        </section>

        {/* Daily Workflow */}
        <section className="bg-white border border-[#F0EAE4] rounded-[22px] p-6 space-y-3 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
          <div className="flex items-center gap-2.5 text-slate-900 font-bold text-base">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-[#F8577F] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h3>4. Alur Penggunaan &amp; Hak Akses</h3>
          </div>
          <ol className="space-y-2 text-sm text-slate-700 list-decimal pl-5 leading-relaxed">
            <li>
              <strong>Login Keamanan:</strong> Masuk sebagai <strong>Admin</strong> (<code className="font-mono text-xs bg-[#F5F0EB] px-1.5 py-0.5 rounded">admin</code> / <code className="font-mono text-xs bg-[#F5F0EB] px-1.5 py-0.5 rounded">admin123</code>) untuk kontrol penuh, atau <strong>Operator</strong> (<code className="font-mono text-xs bg-[#F5F0EB] px-1.5 py-0.5 rounded">operator</code> / <code className="font-mono text-xs bg-[#F5F0EB] px-1.5 py-0.5 rounded">operator123</code>) untuk memantau Dashboard &amp; Live Report, atau gunakan <strong>Akun Google</strong>.
            </li>
            <li>
              <strong>Siapkan Data Siswa:</strong> Unduh template Excel pada menu <em>Database Siswa</em>, isi NIS, Nama, dan Kelas, lalu impor massal.
            </li>
            <li>
              <strong>Operasional Pagi:</strong> Buka menu <em>Scanner RFID &amp; Kamera</em>. Keterlambatan dihitung otomatis terhadap batas jam masuk pada <em>Pengaturan</em>.
            </li>
            <li>
              <strong>Rekap Wali Kelas:</strong> Input S/I/A langsung memperbarui Rekap Bulanan; status H manual tanpa scan RFID tetap bertanda TA di Rekap Utama.
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
};
