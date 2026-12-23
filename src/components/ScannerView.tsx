import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Lock,
  Volume2,
  VolumeX,
  AlertCircle,
} from 'lucide-react';
import {
  checkSchoolDayStatus,
  formatIndonesianDate,
  getJakartaDateString,
  getJakartaTimeString,
  getNextActiveSchoolDate,
} from '../utils/attendance.ts';
import type {
  AttendanceLog,
  Holiday,
  ScanSource,
  SchoolSettings,
  Student,
} from '../types.ts';

interface ScannerViewProps {
  settings: SchoolSettings;
  holidays: Holiday[];
  students: Student[];
  attendanceLogs: AttendanceLog[];
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onScan: (code: string, source: ScanSource) => Promise<AttendanceLog>;
  notify: (
    type: 'success' | 'error' | 'info',
    title: string,
    description?: string,
    speechText?: string,
    speechDelayMs?: number
  ) => void;
}

function playBeep(success: boolean) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = success ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(success ? 880 : 240, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.14 : 0.28));
  } catch {
    // Ignore audio context restriction
  }
}

export const ScannerView: React.FC<ScannerViewProps> = ({
  settings,
  holidays,
  students,
  attendanceLogs,
  voiceEnabled,
  onToggleVoice,
  onScan,
  notify,
}) => {
  const [mode, setMode] = useState<'rfid' | 'camera'>('rfid');
  const [rfidInput, setRfidInput] = useState('');
  const [processing, setProcessing] = useState(false);
  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    message: string;
    log?: AttendanceLog;
  } | null>(null);
  const [selectedTestStudentId, setSelectedTestStudentId] = useState('');

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastCameraCodeRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  const rfidInputRef = useRef<HTMLInputElement | null>(null);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const today = getJakartaDateString(now);
  const clockStr = getJakartaTimeString(now);
  const dayStatus = checkSchoolDayStatus(today, holidays);
  const nextSchoolDate = useMemo(
    () => (dayStatus.isLocked ? getNextActiveSchoolDate(today, holidays) : null),
    [dayStatus.isLocked, today, holidays]
  );
  const upcomingHolidays = useMemo(() => {
    return [...holidays]
      .filter((h) => (h.endDate || h.startDate) >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 5);
  }, [holidays, today]);

  const todayLogs = useMemo(
    () => attendanceLogs.filter((l) => l.date === today),
    [attendanceLogs, today]
  );

  useEffect(() => {
    if (mode === 'rfid' && !dayStatus.isLocked) {
      rfidInputRef.current?.focus();
    }
  }, [mode, dayStatus.isLocked]);

  // Stop camera if locked or switching back to RFID or unmounting
  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        scannerRef.current.clear();
        scannerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if ((mode !== 'camera' || dayStatus.isLocked) && scannerRef.current) {
      const current = scannerRef.current;
      scannerRef.current = null;
      current
        .stop()
        .catch(() => {})
        .finally(() => {
          try {
            current.clear();
          } catch {
            // ignore clear errors
          }
          setCameraActive(false);
        });
    }
  }, [mode, dayStatus.isLocked]);

  const executeScan = async (code: string, source: ScanSource) => {
    if (dayStatus.isLocked) {
      const msg = `Sistem absensi dikunci: ${dayStatus.reason}.`;
      setLastResult({ ok: false, message: msg });
      if (voiceEnabled) playBeep(false);
      notify('error', 'Scanner Terkunci', msg, `Scanner terkunci. ${dayStatus.reason}.`, 220);
      return;
    }
    const clean = code.trim();
    if (!clean || processing) return;

    setProcessing(true);
    try {
      const log = await onScan(clean, source);
      const statusText =
        log.status === 'tepat_waktu' ? 'Tepat Waktu' : `Terlambat ${log.lateMinutes} menit`;
      const spokenMsg =
        log.status === 'tepat_waktu'
          ? `Presensi berhasil. ${log.studentName}, kelas ${log.className}, tepat waktu.`
          : `Perhatian. ${log.studentName}, kelas ${log.className}, tercatat terlambat ${log.lateMinutes} menit.`;
      setLastResult({
        ok: true,
        message: `${log.studentName} (${log.className}) tercatat ${statusText}.`,
        log,
      });
      if (voiceEnabled) playBeep(true);
      notify('success', 'Presensi Tercatat', `${log.studentName} · ${log.scanTime} WIB`, spokenMsg, 170);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mencatat presensi.';
      setLastResult({ ok: false, message: msg });
      if (voiceEnabled) playBeep(false);
      notify('error', 'Pemindaian Ditolak', msg, `Pemindaian ditolak. ${msg}`, 240);
    } finally {
      setProcessing(false);
      setRfidInput('');
      if (mode === 'rfid') {
        setTimeout(() => rfidInputRef.current?.focus(), 50);
      }
    }
  };

  const handleRfidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeScan(rfidInput, 'rfid');
  };

  const startCameraScanner = async () => {
    if (dayStatus.isLocked) return;
    setCameraError(null);
    try {
      const html5Qr = new Html5Qrcode('qr-reader-container');
      scannerRef.current = html5Qr;
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          const t = Date.now();
          if (
            lastCameraCodeRef.current.code === decodedText &&
            t - lastCameraCodeRef.current.time < 3000
          ) {
            return;
          }
          lastCameraCodeRef.current = { code: decodedText, time: t };
          void executeScan(decodedText, 'camera');
        },
        () => {
          // Ignore per-frame decode misses
        }
      );
      setCameraActive(true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Kamera tidak dapat diakses. Pastikan izin kamera telah diaktifkan di browser.';
      setCameraError(msg);
      setCameraActive(false);
    }
  };

  const stopCameraScanner = async () => {
    if (!scannerRef.current) return;
    try {
      await scannerRef.current.stop();
      scannerRef.current.clear();
    } catch {
      // ignore
    } finally {
      scannerRef.current = null;
      setCameraActive(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch */}
      <div className="bg-[#EFEAF9] border border-[#E2DAF5] text-[#2D243C] rounded-[26px] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-[0_10px_24px_rgba(145,122,224,0.1)]">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#B4A0F2] to-[#8F76DE] text-white flex items-center justify-center shrink-0 shadow-[0_8px_16px_rgba(143,118,222,0.3)]">
            {mode === 'rfid' ? <CreditCard className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#2D243C]">Terminal Pemindai Presensi</h2>
            <p className="text-xs text-[#6B5E8C] mt-0.5">
              {formatIndonesianDate(today)} · Pukul <span className="font-mono font-bold text-[#2D243C]">{clockStr} WIB</span> · Batas Masuk{' '}
              <span className="font-mono font-bold text-[#2D243C]">{settings.entryTime} WIB</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-white/80 border border-[#E2DAF5] rounded-full">
            <button
              type="button"
              disabled={dayStatus.isLocked}
              onClick={() => setMode('rfid')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                mode === 'rfid' && !dayStatus.isLocked
                  ? 'bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] text-white shadow-xs'
                  : 'text-[#6B5E8C] hover:text-[#2D243C]'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" />
              RFID Reader (PC/USB)
            </button>
            <button
              type="button"
              disabled={dayStatus.isLocked}
              onClick={() => setMode('camera')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
                mode === 'camera' && !dayStatus.isLocked
                  ? 'bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] text-white shadow-xs'
                  : 'text-[#6B5E8C] hover:text-[#2D243C]'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Kamera Perangkat
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleVoice}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#5E4CB8] bg-white hover:bg-[#FAF8FF] border border-[#E2DAF5] rounded-xl whitespace-nowrap transition-colors shadow-xs"
          >
            {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {voiceEnabled ? 'Suara Aktif' : 'Suara Nonaktif'}
          </button>
        </div>
      </div>

      {/* Holiday / Weekend Lock Screen */}
      {dayStatus.isLocked ? (
        <div className="bg-[#FCE9E3] border border-[#F5D0C5] text-[#2D243C] rounded-[26px] p-7 sm:p-9 text-center space-y-4 shadow-[0_10px_28px_rgba(232,123,101,0.12)]">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-[#F8A592] to-[#E67761] text-white flex items-center justify-center mx-auto shadow-[0_8px_18px_rgba(230,119,97,0.3)]">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg sm:text-xl font-bold text-[#2D243C]">
              Pemindaian Presensi Dikunci Otomatis
            </h3>
            <p className="text-sm text-[#7A5B53] max-w-xl mx-auto leading-relaxed">
              <strong>{dayStatus.reason}.</strong> Seluruh pemindaian kartu RFID maupun kamera QR dinonaktifkan secara otomatis untuk hari ini.
            </p>
            {nextSchoolDate && (
              <p className="text-xs font-semibold text-[#5E4CB8] pt-1">
                Pemindaian dibuka kembali pada: {formatIndonesianDate(nextSchoolDate)}
              </p>
            )}
          </div>

          {upcomingHolidays.length > 0 && (
            <div className="max-w-lg mx-auto mt-2 bg-white/80 border border-[#F3CBC0] rounded-2xl p-4 text-left space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#7A4437]">
                <CalendarDays className="w-4 h-4 text-[#E67761]" />
                <span>Jadwal Hari Libur yang Mengunci Scanner</span>
              </div>
              <div className="divide-y divide-[#F6DDD6]">
                {upcomingHolidays.map((h) => {
                  const isTodayHoliday =
                    today >= (h.startDate <= h.endDate ? h.startDate : h.endDate) &&
                    today <= (h.startDate <= h.endDate ? h.endDate : h.startDate);
                  return (
                    <div key={h.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <span className={`font-semibold ${isTodayHoliday ? 'text-rose-700' : 'text-[#2D243C]'}`}>
                        {h.title}
                      </span>
                      <span className="font-mono text-[11px] text-[#7A5B53] shrink-0">
                        {h.startDate === h.endDate ? h.startDate : `${h.startDate} – ${h.endDate}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Scanner Input Area */}
          <div className="md:col-span-7 bg-white border border-[#F0EAE4] rounded-[24px] p-5 sm:p-6 space-y-5 shadow-[0_10px_28px_rgba(92,76,120,0.05)]">
            {mode === 'rfid' ? (
              <>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#2D243C]">
                    Pemindaian Kartu RFID Reader USB
                  </h3>
                  <p className="text-xs text-[#7E7391]">
                    Pastikan kursor berada pada kotak input di bawah, lalu tempelkan kartu RFID siswa pada reader eksternal (reader akan mengirim UID + Enter secara otomatis).
                  </p>
                </div>

                <form onSubmit={handleRfidSubmit} className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      ref={rfidInputRef}
                      type="text"
                      value={rfidInput}
                      onChange={(e) => setRfidInput(e.target.value)}
                      placeholder="Tempelkan kartu RFID atau masukkan NIS/Kode RFID..."
                      autoFocus
                      className="flex-1 px-4 py-3 text-base font-mono bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white transition-colors"
                    />
                    <button
                      type="submit"
                      disabled={processing || !rfidInput.trim()}
                      className="px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] hover:from-[#7F6ADF] hover:to-[#6952C9] rounded-xl transition-all disabled:opacity-50 whitespace-nowrap shadow-[0_6px_14px_rgba(119,98,212,0.28)]"
                    >
                      {processing ? 'Memproses...' : 'Catat Presensi'}
                    </button>
                  </div>
                </form>

                {/* Quick Test Helper for Students Without Physical Card */}
                {students.length > 0 && (
                  <div className="pt-4 border-t border-[#F0EAE4] space-y-2">
                    <p className="text-xs font-medium text-[#7E7391]">
                      Uji Pemindaian Cepat (untuk pengujian tanpa kartu fisik):
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={selectedTestStudentId}
                        onChange={(e) => setSelectedTestStudentId(e.target.value)}
                        className="flex-1 px-3.5 py-2.5 text-xs bg-[#F5F0EB] border border-transparent rounded-xl focus:outline-none focus:ring-2 focus:ring-[#8B78E6] focus:bg-white"
                      >
                        <option value="">-- Pilih Siswa untuk Simulasi Tap Kartu --</option>
                        {students.map((s) => (
                          <option key={s.id} value={s.rfidCode}>
                            {s.nis} — {s.name} ({s.className}) [{s.rfidCode}]
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!selectedTestStudentId || processing}
                        onClick={() => executeScan(selectedTestStudentId, 'manual_rfid')}
                        className="px-4 py-2.5 text-xs font-semibold text-[#6E56CF] bg-[#EFEAF9] border border-[#E2DAF5] hover:bg-[#E5DCF8] rounded-xl disabled:opacity-50 whitespace-nowrap transition-colors"
                      >
                        Simulasikan Tap Kartu
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#2D243C]">
                      Pemindaian QR / Barcode Kamera Perangkat
                    </h3>
                    <p className="text-xs text-[#7E7391]">
                      Arahkan QR Code kartu pelajar siswa ke kamera laptop atau webcam.
                    </p>
                  </div>
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={startCameraScanner}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[#8E7AE6] to-[#7762D4] hover:from-[#7F6ADF] hover:to-[#6952C9] rounded-xl whitespace-nowrap shadow-[0_6px_14px_rgba(119,98,212,0.28)]"
                    >
                      <Camera className="w-4 h-4" />
                      Aktifkan Kamera
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopCameraScanner}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl whitespace-nowrap"
                    >
                      <CameraOff className="w-4 h-4" />
                      Matikan Kamera
                    </button>
                  )}
                </div>

                {cameraError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                    {cameraError}
                  </div>
                )}

                <div
                  id="qr-reader-container"
                  className="w-full min-h-[280px] bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center text-xs text-slate-400"
                >
                  {!cameraActive && 'Klik "Aktifkan Kamera" untuk mulai memindai QR Code kartu siswa.'}
                </div>
              </div>
            )}

            {/* Scan Result Feedback */}
            {lastResult && (
              <div
                className={`p-4 rounded-2xl border flex items-start gap-3 ${
                  lastResult.ok
                    ? 'bg-[#E7F3EA] border-[#CCE6D3] text-[#1E4D2B]'
                    : 'bg-[#FCE9E3] border-[#F5D0C5] text-[#8E2F20]'
                }`}
              >
                {lastResult.ok ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 text-sm">
                  <p className="font-semibold">{lastResult.ok ? 'Presensi Berhasil' : 'Presensi Ditolak'}</p>
                  <p className="text-xs leading-relaxed">{lastResult.message}</p>
                  {lastResult.log && lastResult.log.status === 'terlambat' && (
                    <p className="text-xs font-medium text-amber-800">
                      Sanksi: {lastResult.log.sanctionCategory}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Live Today Scan Queue */}
          <div className="md:col-span-5 bg-white border border-[#F0EAE4] rounded-[24px] p-5 sm:p-6 space-y-4 shadow-[0_10px_28px_rgba(92,76,120,0.05)]">
            <div className="flex items-center justify-between border-b border-[#F0EAE4] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#2D243C]">Antrean Masuk Hari Ini</h3>
                <p className="text-xs text-[#8E82A1]">Data terbaru di paling atas (maksimal 1x scan/hari)</p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#EFEAF9] text-xs font-mono font-bold text-[#6E56CF] tabular-nums">
                {todayLogs.length} siswa
              </span>
            </div>

            {todayLogs.length === 0 ? (
              <p className="py-12 text-center text-sm text-[#8E82A1]">
                Belum ada siswa yang melakukan scan hari ini.
              </p>
            ) : (
              <div className="divide-y divide-[#F4EFEA] max-h-[420px] overflow-y-auto pr-1">
                {todayLogs.slice(0, 15).map((log) => (
                  <div key={log.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#2D243C] truncate">{log.studentName}</p>
                      <p className="text-xs text-[#8E82A1] font-mono">
                        {log.nis} · {log.className} · {log.source === 'camera' ? 'Kamera' : 'RFID'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono font-semibold text-[#2D243C] tabular-nums">
                        {log.scanTime}
                      </p>
                      <p
                        className={`text-[11px] font-medium ${
                          log.status === 'tepat_waktu' ? 'text-emerald-700' : 'text-amber-600'
                        }`}
                      >
                        {log.status === 'tepat_waktu'
                          ? 'Tepat Waktu'
                          : `Terlambat ${log.lateMinutes} mnt`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
