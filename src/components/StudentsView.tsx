import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import {
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  QrCode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmModal } from './ConfirmModal.tsx';
import { SchoolCrest } from './SchoolCrest.tsx';
import { generateRfidCode } from '../utils/attendance.ts';
import type { SchoolSettings, Student } from '../types.ts';

interface StudentsViewProps {
  students: Student[];
  settings: SchoolSettings;
  onAddStudent: (input: { nis: string; name: string; className: string; rfidCode?: string }) => Promise<void>;
  onUpdateStudent: (
    id: string,
    input: { nis: string; name: string; className: string; rfidCode: string }
  ) => Promise<void>;
  onDeleteStudent: (id: string) => Promise<void>;
  onDeleteSelectedStudents: (ids: string[]) => Promise<void>;
  onImportStudents: (
    rows: Array<{ nis: string; name: string; className: string; rfidCode?: string }>
  ) => Promise<{ added: number; skipped: number; errors: string[] }>;
  onClearAllStudents: () => Promise<void>;
  notify: (
    type: 'success' | 'error' | 'info',
    title: string,
    description?: string,
    speechText?: string
  ) => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  students,
  settings,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onDeleteSelectedStudents,
  onImportStudents,
  onClearAllStudents,
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [nis, setNis] = useState('');
  const [name, setName] = useState('');
  const [className, setClassName] = useState('');
  const [rfidCode, setRfidCode] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [cardStudent, setCardStudent] = useState<Student | null>(null);
  const [cardQrUrl, setCardQrUrl] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  const classes = useMemo(() => {
    const set = new Set(students.map((s) => s.className));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.rfidCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.className.localeCompare(b.className) || a.name.localeCompare(b.name));
  }, [students, search, classFilter]);

  useEffect(() => {
    const validIds = new Set(students.map((s) => s.id));
    setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [students]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedStudentsList = useMemo(
    () => students.filter((s) => selectedSet.has(s.id)),
    [students, selectedSet]
  );

  const visibleSelectedCount = useMemo(
    () => filteredStudents.filter((s) => selectedSet.has(s.id)).length,
    [filteredStudents, selectedSet]
  );

  const allVisibleSelected =
    filteredStudents.length > 0 && visibleSelectedCount === filteredStudents.length;
  const someVisibleSelected =
    visibleSelectedCount > 0 && visibleSelectedCount < filteredStudents.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredStudents.map((s) => s.id);
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  useEffect(() => {
    if (!cardStudent) {
      setCardQrUrl('');
      return;
    }
    QRCode.toDataURL(cardStudent.rfidCode, {
      width: 220,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => setCardQrUrl(url))
      .catch(() => setCardQrUrl(''));
  }, [cardStudent]);

  const openAddModal = () => {
    setEditingStudent(null);
    setNis('');
    setName('');
    setClassName('');
    setRfidCode('');
    setModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingStudent(student);
    setNis(student.nis);
    setName(student.name);
    setClassName(student.className);
    setRfidCode(student.rfidCode);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNis = nis.trim();
    const cleanName = name.trim();
    const cleanClass = className.trim().toUpperCase();
    const cleanRfid = (rfidCode.trim() || generateRfidCode(cleanNis)).toUpperCase();

    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(cleanNis)) {
      notify('error', 'NIS Tidak Valid', 'NIS harus 3–30 karakter huruf/angka tanpa spasi.');
      return;
    }
    if (cleanName.length < 2) {
      notify('error', 'Nama Tidak Valid', 'Nama lengkap siswa minimal 2 karakter.');
      return;
    }
    if (cleanClass.length < 2) {
      notify('error', 'Kelas Tidak Valid', 'Masukkan nama kelas (misal X-A atau XII-IPA-1).');
      return;
    }

    setSaving(true);
    try {
      if (editingStudent) {
        await onUpdateStudent(editingStudent.id, {
          nis: cleanNis,
          name: cleanName,
          className: cleanClass,
          rfidCode: cleanRfid,
        });
        notify('success', 'Data Siswa Diperbarui', `${cleanName} (${cleanNis}) berhasil disimpan.`);
      } else {
        await onAddStudent({
          nis: cleanNis,
          name: cleanName,
          className: cleanClass,
          rfidCode: cleanRfid,
        });
        notify(
          'success',
          'Siswa Ditambahkan',
          `${cleanName} (${cleanRfid}) siap dipindai.`,
          `Siswa baru ${cleanName}, kelas ${cleanClass}, berhasil ditambahkan.`
        );
      }
      setModalOpen(false);
    } catch (err) {
      notify('error', 'Gagal Menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      { NIS: '2026101', Nama: 'Ahmad Fauzi', Kelas: 'X-A', Kode_RFID: '' },
      { NIS: '2026102', Nama: 'Nabila Azzahra', Kelas: 'XI-B', Kode_RFID: 'RFID-SMAN1M-2026102' },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [{ wch: 15 }, { wch: 28 }, { wch: 14 }, { wch: 26 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');
    XLSX.writeFile(wb, 'Template_Database_Siswa_SMAN1_Majalaya.xlsx');
    notify('info', 'Template Diunduh', 'Isi kolom NIS, Nama, dan Kelas lalu unggah kembali.');
  };

  const handleExportStudents = () => {
    const rows = filteredStudents.map((s, idx) => ({
      No: idx + 1,
      NIS: s.nis,
      Nama: s.name,
      Kelas: s.className,
      Kode_RFID: s.rfidCode,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 6 }, { wch: 16 }, { wch: 30 }, { wch: 14 }, { wch: 28 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Database_Siswa');
    XLSX.writeFile(wb, 'Database_Siswa_SMAN1_Majalaya.xlsx');
    notify(
      'success',
      'Database Siswa Diekspor',
      `${filteredStudents.length} data siswa berhasil diekspor ke Excel.`
    );
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        notify('error', 'File Kosong', 'Workbook Excel tidak memiliki sheet.');
        return;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet]);
      const parsed = rawRows
        .map((row) => {
          const nisVal = row.NIS ?? row.nis ?? row.Nis ?? '';
          const nameVal = row.Nama ?? row.NAMA ?? row.name ?? row.Name ?? '';
          const classVal = row.Kelas ?? row.KELAS ?? row.className ?? row.Class ?? '';
          const rfidVal = row.Kode_RFID ?? row.RFID ?? row.rfidCode ?? '';
          return {
            nis: String(nisVal).trim(),
            name: String(nameVal).trim(),
            className: String(classVal).trim().toUpperCase(),
            rfidCode: String(rfidVal).trim() || undefined,
          };
        })
        .filter((r) => r.nis && r.name && r.className);

      if (parsed.length === 0) {
        notify(
          'error',
          'Format Kolom Tidak Cocok',
          'Pastikan file memiliki header kolom NIS, Nama, dan Kelas.'
        );
        return;
      }

      const result = await onImportStudents(parsed);
      notify(
        'success',
        'Impor Excel Selesai',
        `${result.added} siswa ditambahkan, ${result.skipped} dilewati (duplikat/tidak valid).`
      );
    } catch (err) {
      notify(
        'error',
        'Gagal Mengimpor Excel',
        err instanceof Error ? err.message : 'Pastikan file berformat .xlsx/.xls/.csv yang valid.'
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-[#EFEAF9] border border-[#E2DAF5] text-[#2D243C] rounded-[26px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_10px_24px_rgba(145,122,224,0.1)]">
        <div>
          <h2 className="text-lg font-bold text-[#2D243C]">Database Siswa &amp; Identitas RFID</h2>
          <p className="text-xs text-[#6B5E8C] mt-0.5">
            Total {students.length} siswa · Setiap NIS otomatis memperoleh kode RFID &amp; QR unik
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5E4CB8] bg-white hover:bg-[#FAF8FF] border border-[#E2DAF5] rounded-xl transition-colors whitespace-nowrap shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh Template Excel
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleExcelImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5E4CB8] bg-white hover:bg-[#FAF8FF] border border-[#E2DAF5] rounded-xl transition-colors whitespace-nowrap shadow-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            Impor Excel Massal
          </button>

          <button
            type="button"
            onClick={handleExportStudents}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5E4CB8] bg-white hover:bg-[#FAF8FF] border border-[#E2DAF5] rounded-xl transition-colors whitespace-nowrap shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Ekspor Excel
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] hover:from-[#7F6ADF] hover:to-[#6952C9] rounded-xl transition-all whitespace-nowrap shadow-[0_6px_14px_rgba(119,98,212,0.28)]"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Siswa
          </button>
        </div>
      </div>

      {/* Filters & Danger Zone */}
      <div className="bg-white border border-[#F0EAE4] rounded-[22px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIS, atau kode RFID..."
              className="w-full pl-10 pr-3 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white transition-colors"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
          >
            <option value="ALL">Semua Kelas ({students.length})</option>
            {classes.map((cls) => (
              <option key={cls} value={cls}>
                Kelas {cls}
              </option>
            ))}
          </select>
        </div>

        {students.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {selectedIds.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="px-3 py-2 text-xs font-medium text-slate-600 bg-[#F5F0EB] hover:bg-slate-200/70 rounded-xl transition-colors whitespace-nowrap"
                >
                  Batal Pilih ({selectedIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBulkDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors whitespace-nowrap shadow-sm shadow-rose-600/20"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus Terpilih ({selectedIds.length})
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setClearAllOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Seluruh Database
            </button>
          </div>
        )}
      </div>

      {/* Students Table */}
      <div className="bg-white border border-[#F0EAE4] rounded-[22px] overflow-hidden shadow-[0_8px_28px_rgba(30,41,59,0.05)]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FBF8F5] border-b border-[#F0EAE4] text-xs text-slate-600">
              <tr>
                <th className="py-3.5 pl-4 pr-2 text-left w-10">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allVisibleSelected}
                    disabled={filteredStudents.length === 0}
                    onChange={toggleSelectAllVisible}
                    aria-label="Pilih semua siswa yang tampil"
                    className="w-4 h-4 rounded border-slate-300 text-[#8B78E6] focus:ring-[#8B78E6] cursor-pointer disabled:opacity-40"
                  />
                </th>
                <th className="py-3.5 px-3 text-left font-semibold w-12">No</th>
                <th className="py-3.5 px-4 text-left font-semibold">NIS</th>
                <th className="py-3.5 px-4 text-left font-semibold">Nama Lengkap Siswa</th>
                <th className="py-3.5 px-4 text-left font-semibold">Kelas</th>
                <th className="py-3.5 px-4 text-left font-semibold">Kode RFID / Barcode Unik</th>
                <th className="py-3.5 px-4 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    {students.length === 0
                      ? 'Database siswa masih kosong. Tambahkan siswa secara manual atau impor melalui file Excel.'
                      : 'Tidak ada siswa yang sesuai dengan kata kunci pencarian atau filter kelas.'}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student, idx) => {
                  const isSelected = selectedSet.has(student.id);
                  return (
                    <tr
                      key={student.id}
                      className={
                        isSelected
                          ? 'bg-[#EFEAF9]/80 hover:bg-[#EFEAF9]'
                          : 'hover:bg-[#FBF8F5] transition-colors'
                      }
                    >
                      <td className="py-3 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(student.id)}
                          aria-label={`Pilih ${student.name}`}
                          className="w-4 h-4 rounded border-slate-300 text-[#8B78E6] focus:ring-[#8B78E6] cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-900 font-medium tabular-nums">
                        {student.nis}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{student.name}</td>
                      <td className="py-3 px-4 text-slate-700">{student.className}</td>
                      <td className="py-3 px-4 font-mono text-xs text-[#8B78E6] font-medium">
                        {student.rfidCode}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCardStudent(student)}
                            className="p-1.5 text-slate-500 hover:text-[#8B78E6] hover:bg-[#EFEAF9] rounded-lg transition-colors"
                            title="Lihat Kartu RFID & QR Code"
                            aria-label={`Kartu RFID ${student.name}`}
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(student)}
                            className="p-1.5 text-slate-500 hover:text-[#8B78E6] hover:bg-[#EFEAF9] rounded-lg transition-colors"
                            title="Edit siswa"
                            aria-label={`Edit ${student.name}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(student)}
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Hapus siswa"
                            aria-label={`Hapus ${student.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Add/Edit Student Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#F0EAE4] rounded-[24px] shadow-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-[#F5F0EB] rounded-xl transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">NIS (Nomor Induk Siswa)</label>
                <input
                  type="text"
                  required
                  value={nis}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNis(val);
                    if (!editingStudent) {
                      setRfidCode(val.trim() ? generateRfidCode(val.trim()) : '');
                    }
                  }}
                  placeholder="Contoh: 2026020"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama sesuai dapodik"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Kelas</label>
                <input
                  type="text"
                  required
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="Contoh: X-A, XI-B, XII-IPA-1"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  Kode RFID / Barcode Unik (Otomatis atau Tap Kartu Fisik)
                </label>
                <input
                  type="text"
                  value={rfidCode}
                  onChange={(e) => setRfidCode(e.target.value.toUpperCase())}
                  placeholder="Otomatis dari NIS atau tempel kartu RFID"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                />
                <p className="text-[11px] text-slate-500">
                  Anda dapat menempelkan kartu RFID fisik ke reader saat kursor di kolom ini untuk mendaftarkan UID kartu.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-medium text-slate-700 bg-[#F5F0EB] hover:bg-slate-200/70 rounded-xl transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2.5 text-xs font-semibold text-white bg-[#8B78E6] hover:bg-[#7762D4] rounded-xl disabled:opacity-60 shadow-sm shadow-[#8B78E6]/20 transition-colors"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Student RFID & QR Card Modal */}
      {cardStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-[#F0EAE4] rounded-[24px] shadow-2xl max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Kartu Pelajar RFID &amp; QR</h3>
              <button
                type="button"
                onClick={() => setCardStudent(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-[#F5F0EB] rounded-xl"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-sm">
              <div className="bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] text-white px-4 py-3 flex items-center gap-3">
                <SchoolCrest logoUrl={settings.schoolLogoUrl} size={36} />
                <div className="min-w-0">
                  <p className="text-[11px] text-amber-300 font-medium">KARTU PRESENSI SISWA</p>
                  <p className="text-xs font-bold truncate">{settings.schoolName}</p>
                </div>
              </div>
              <div className="p-4 flex items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div>
                    <p className="text-[10px] text-slate-500">Nama Siswa</p>
                    <p className="text-sm font-bold text-slate-900 truncate">{cardStudent.name}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">NIS · Kelas</p>
                    <p className="text-xs font-mono font-semibold text-slate-800">
                      {cardStudent.nis} · {cardStudent.className}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">ID RFID / Barcode</p>
                    <p className="text-[11px] font-mono text-[#8B78E6] break-all">
                      {cardStudent.rfidCode}
                    </p>
                  </div>
                </div>
                {cardQrUrl && (
                  <img
                    src={cardQrUrl}
                    alt={`QR ${cardStudent.rfidCode}`}
                    className="w-24 h-24 shrink-0 border border-slate-200 rounded-xl p-1 bg-white"
                  />
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(cardStudent.rfidCode);
                  notify(
                    'info',
                    'Kode Disalin',
                    `Kode ${cardStudent.rfidCode} disalin ke clipboard.`,
                    `Kode kartu untuk ${cardStudent.name} berhasil disalin.`
                  );
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-[#F5F0EB] hover:bg-slate-200/70 rounded-xl"
              >
                Salin Kode RFID
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#8B78E6] hover:bg-[#7762D4] rounded-xl shadow-sm shadow-[#8B78E6]/20"
              >
                Cetak Kartu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Single Student Confirm */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        destructive
        title="Hapus Data Siswa"
        description={`Apakah Anda yakin ingin menghapus siswa ${deleteTarget?.name} (NIS: ${deleteTarget?.nis}) dari database?`}
        confirmLabel="Hapus Siswa"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await onDeleteStudent(deleteTarget.id);
          notify('success', 'Siswa Dihapus', `${deleteTarget.name} berhasil dihapus.`);
          setDeleteTarget(null);
        }}
      />

      {/* Bulk Delete Selected Students Confirm */}
      <ConfirmModal
        open={bulkDeleteOpen}
        destructive
        title={`Hapus ${selectedIds.length} Siswa Terpilih`}
        description={`Apakah Anda yakin ingin menghapus ${selectedIds.length} siswa terpilih (${selectedStudentsList
          .slice(0, 4)
          .map((s) => s.name)
          .join(', ')}${selectedStudentsList.length > 4 ? `, dan ${selectedStudentsList.length - 4} lainnya` : ''}) dari database?`}
        confirmLabel={`Hapus ${selectedIds.length} Siswa`}
        onCancel={() => setBulkDeleteOpen(false)}
        onConfirm={async () => {
          const count = selectedIds.length;
          await onDeleteSelectedStudents(selectedIds);
          setSelectedIds([]);
          notify('success', 'Siswa Terpilih Dihapus', `${count} data siswa berhasil dihapus.`);
          setBulkDeleteOpen(false);
        }}
      />

      {/* Clear All Database Confirm */}
      <ConfirmModal
        open={clearAllOpen}
        destructive
        title="Hapus Seluruh Database Siswa"
        description="Tindakan ini akan menghapus seluruh data siswa beserta seluruh riwayat absensi dan rekap wali kelas secara permanen. Pastikan Anda telah mengekspor cadangan Excel."
        requiredPhrase="HAPUS SEMUA"
        confirmLabel="Hapus Seluruh Database"
        onCancel={() => setClearAllOpen(false)}
        onConfirm={async () => {
          await onClearAllStudents();
          setSelectedIds([]);
          notify('success', 'Database Dikosongkan', 'Seluruh data siswa dan riwayat absensi telah dihapus.');
          setClearAllOpen(false);
        }}
      />
    </div>
  );
};
