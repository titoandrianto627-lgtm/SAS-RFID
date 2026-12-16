import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, RefreshCw, ShieldCheck, User } from 'lucide-react';
import { DEFAULT_APP_LOGO } from './SchoolCrest.tsx';
import { speakHumanVoice } from '../utils/voiceNotification.ts';
import type { AuthSession } from '../types.ts';

interface LoginPageProps {
  onLocalLoginSuccess: (user: AuthSession) => void;
  onGoogleLogin: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLocalLoginSuccess,
  onGoogleLogin,
  notify,
}) => {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [captchaCode, setCaptchaCode] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaSvg, setCaptchaSvg] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadCaptcha = useCallback(async () => {
    setLoadingCaptcha(true);
    try {
      const res = await fetch('/api/auth/captcha', { credentials: 'include' });
      if (!res.ok) throw new Error('Gagal memuat kode verifikasi');
      const data = (await res.json()) as { token: string; svgDataUrl: string };
      setCaptchaToken(data.token);
      setCaptchaSvg(data.svgDataUrl);
      setCaptchaCode('');
    } catch {
      setFormError('Tidak dapat terhubung ke server untuk memuat kode verifikasi.');
    } finally {
      setLoadingCaptcha(false);
    }
  }, []);

  useEffect(() => {
    loadCaptcha();
  }, [loadCaptcha]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!username.trim() || !password || !captchaCode.trim()) {
      const msg = 'Harap isi username, password, dan kode verifikasi.';
      setFormError(msg);
      speakHumanVoice(msg);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          username: username.trim(),
          password,
          captchaCode: captchaCode.trim(),
          captchaToken,
        }),
      });
      const data = (await res.json()) as { user?: AuthSession; error?: string };
      if (!res.ok || !data.user) {
        const errMsg = data.error || 'Login gagal. Periksa kembali data Anda.';
        setFormError(errMsg);
        speakHumanVoice(errMsg);
        await loadCaptcha();
        return;
      }
      notify('success', 'Berhasil Masuk', `Selamat datang, ${data.user.displayName}.`);
      onLocalLoginSuccess(data.user);
    } catch {
      const errMsg = 'Terjadi kesalahan jaringan saat menghubungi server.';
      setFormError(errMsg);
      speakHumanVoice(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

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
            {/* Subtle decorative chart accent echoing reference */}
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

            {/* Central Cheerful Illustration Logo */}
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

          {/* Right Clean Login Form */}
          <div className="md:col-span-6 py-4 px-2 sm:px-6 flex flex-col justify-center space-y-5">
            <div className="text-center space-y-1">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Login</h1>
              <p className="text-xs text-slate-500">
                Portal Presensi Siswa Berbasis RFID &amp; Kamera
              </p>
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="login-username" className="block text-xs font-semibold text-slate-700">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin atau operator"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/60 focus:border-amber-500 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/60 focus:border-amber-500 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="login-captcha" className="block text-xs font-semibold text-slate-700">
                  Kode Verifikasi Unik
                </label>
                <div className="flex items-center gap-2">
                  <div className="h-[44px] w-[150px] shrink-0 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 flex items-center justify-center">
                    {captchaSvg ? (
                      <img
                        src={captchaSvg}
                        alt="Kode verifikasi huruf dan angka"
                        className="h-full w-full object-contain select-none"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">Memuat...</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={loadCaptcha}
                    disabled={loadingCaptcha}
                    className="h-[44px] px-3 border border-slate-200 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shrink-0"
                    title="Muat ulang kode verifikasi"
                    aria-label="Muat ulang kode verifikasi"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingCaptcha ? 'animate-spin' : ''}`} />
                  </button>
                  <input
                    id="login-captcha"
                    type="text"
                    maxLength={6}
                    value={captchaCode}
                    onChange={(e) => setCaptchaCode(e.target.value.toUpperCase())}
                    placeholder="Kode"
                    className="w-full h-[44px] px-3 text-sm font-mono uppercase tracking-widest border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/60 focus:border-amber-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-xl shadow-sm transition-colors disabled:opacity-60 mt-1"
              >
                {submitting ? 'Memverifikasi...' : 'Log In'}
              </button>
            </form>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-xs text-slate-400">Atau Lanjutkan Dengan</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={googleSubmitting}
                aria-label="Masuk dengan Akun Google"
                title="Masuk dengan Akun Google"
                className="inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 shadow-xs text-xs font-semibold text-slate-700 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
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
              <p className="text-[11px] text-slate-500 text-center">
                Hanya email Google resmi yang terdaftar di sistem yang dapat masuk.
              </p>
            </div>

            <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 text-center space-y-0.5">
              <p className="inline-flex items-center gap-1 font-medium text-slate-700">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-800" />
                <span>Akses Awal:</span>
              </p>
              <p>
                Admin: <span className="font-mono text-slate-700">admin</span> /{' '}
                <span className="font-mono text-slate-700">admin123</span> · Operator:{' '}
                <span className="font-mono text-slate-700">operator</span> /{' '}
                <span className="font-mono text-slate-700">operator123</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
