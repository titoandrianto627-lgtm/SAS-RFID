import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { DEFAULT_APP_LOGO } from './SchoolCrest.tsx';
import { speakHumanVoice } from '../utils/voiceNotification.ts';

interface LoginPageProps {
  onGoogleLogin: () => Promise<void>;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onGoogleLogin }) => {
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleGoogleClick = async () => {
    setFormError(null);
    setGoogleSubmitting(true);
    try {
      await onGoogleLogin();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login Google dibatalkan atau gagal.';
      setFormError(msg);
      speakHumanVoice(msg);
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-100/80 via-blue-50 to-amber-50/70 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-[940px] bg-white rounded-3xl shadow-xl shadow-blue-950/10 border border-white p-4 sm:p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
          {/* Left Soft Pastel Illustrated Card */}
          <div className="md:col-span-6 bg-gradient-to-b from-sky-50 via-blue-50/85 to-amber-50/60 rounded-2xl p-6 sm:p-7 flex flex-col justify-between relative overflow-hidden">
            {/* Subtle decorative chart accent */}
            <div
              aria-hidden="true"
              className="hidden sm:flex flex-col gap-1.5 absolute top-6 right-6 bg-white/80 border border-blue-100 rounded-lg p-2.5 shadow-2xs rotate-6 pointer-events-none"
            >
              <div className="flex items-end gap-1 h-7">
                <span className="w-1.5 h-3 bg-blue-200 rounded-xs" />
                <span className="w-1.5 h-6 bg-blue-400 rounded-xs" />
                <span className="w-1.5 h-4 bg-blue-300 rounded-xs" />
                <span className="w-1.5 h-7 bg-amber-400 rounded-xs" />
              </div>
              <span className="w-10 h-1 bg-slate-200 rounded-full" />
            </div>

            {/* Brand Wordmark */}
            <div className="relative z-10 space-y-0.5">
              <p className="text-base font-bold tracking-tight text-blue-950">
                SAS-RFID<span className="text-amber-500">.</span>
              </p>
              <p className="text-xs font-medium text-slate-600">
                SMAN 1 Majalaya Kab. Karawang
              </p>
            </div>

            {/* Central Illustration Logo */}
            <div className="relative z-10 my-5 flex items-center justify-center">
              <img
                src={DEFAULT_APP_LOGO}
                alt="SAS-RFID Sistem Absensi Siswa RFID SMAN 1 Majalaya"
                referrerPolicy="no-referrer"
                className="w-full max-w-[340px] h-auto object-contain drop-shadow-sm"
              />
            </div>

            {/* School Profile Metadata */}
            <div className="relative z-10 pt-3 border-t border-blue-200/60 space-y-1 text-xs text-slate-600">
              <p className="font-semibold text-slate-800">
                NPSN 69915810 · Negeri / Terakreditasi B
              </p>
              <p>
                Kepsek: Dr. Ratih Komala, M.Pd. · TA 2026/2027
              </p>
            </div>
          </div>

          {/* Right Google-Only Login Panel */}
          <div className="md:col-span-6 py-8 px-4 sm:px-8 flex flex-col justify-center items-center text-center space-y-6">
            <div className="space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 text-blue-900 flex items-center justify-center mx-auto shadow-2xs">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Login</h1>
              <p className="text-xs sm:text-sm text-slate-500 max-w-xs mx-auto">
                Portal Presensi Siswa Berbasis RFID &amp; Kamera
              </p>
            </div>

            {formError && (
              <div
                role="alert"
                className="w-full p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium text-left"
              >
                {formError}
              </div>
            )}

            <div className="w-full max-w-xs space-y-4">
              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={googleSubmitting}
                aria-label="Masuk dengan Akun Google"
                title="Masuk dengan Akun Google"
                className="w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-blue-300 shadow-sm text-sm font-semibold text-slate-800 transition-all disabled:opacity-60"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{googleSubmitting ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
              </button>

              <p className="text-xs text-slate-500 leading-relaxed">
                Hanya email Google resmi yang terdaftar oleh Admin yang dapat masuk ke sistem.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
