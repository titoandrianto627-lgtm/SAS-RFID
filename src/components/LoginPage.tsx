import React, { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import pirateMascotCutout from '../assets/images/pirate_mascot_cutout.png';
import { DEFAULT_APP_LOGO } from './SchoolCrest.tsx';
import { speakHumanVoice } from '../utils/voiceNotification.ts';

interface LoginPageProps {
  onGoogleLogin: () => Promise<void>;
}

const GoogleGlyph: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
);

const MenuPaletteBrushstrokes: React.FC = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 1280 720"
    preserveAspectRatio="none"
    className="absolute inset-0 w-full h-full pointer-events-none select-none z-0"
  >
    <defs>
      <linearGradient id="brushGradIndigo" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#9376F8" />
        <stop offset="55%" stopColor="#7C80F7" />
        <stop offset="100%" stopColor="#6164E3" />
      </linearGradient>
      <linearGradient id="brushGradPeriwinkle" x1="100%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#B8BEFF" />
        <stop offset="60%" stopColor="#877CF7" />
        <stop offset="100%" stopColor="#686DF0" />
      </linearGradient>
      <linearGradient id="brushGradPink" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FFA3BE" />
        <stop offset="100%" stopColor="#FF7596" />
      </linearGradient>
    </defs>
    {/* Top-left dynamic brush sweep */}
    <path
      d="M-30,-20 L270,-20 L215,30 L248,20 L130,118 L152,110 L-20,255 L-30,220 Z"
      fill="url(#brushGradIndigo)"
      opacity="0.95"
    />
    <path
      d="M-20,165 L195,-15 L220,-15 L-20,205 Z"
      fill="url(#brushGradPink)"
      opacity="0.45"
    />
    {/* Top-right diagonal accent stroke */}
    <path
      d="M1040,-20 L1310,-20 L1310,230 L1215,148 L1238,142 L1135,55 L1158,50 Z"
      fill="url(#brushGradPeriwinkle)"
      opacity="0.92"
    />
    {/* Bottom-right vibrant brush sweep */}
    <path
      d="M840,740 L1310,360 L1310,740 Z"
      fill="url(#brushGradIndigo)"
      opacity="0.92"
    />
    <path
      d="M735,740 L1310,295 L1310,335 L790,740 Z"
      fill="url(#brushGradPink)"
      opacity="0.48"
    />
    {/* Bottom-left subtle warm stroke */}
    <path
      d="M-20,565 L230,740 L-20,740 Z"
      fill="url(#brushGradPeriwinkle)"
      opacity="0.88"
    />
  </svg>
);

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
    <div className="min-h-screen w-full bg-gradient-to-br from-[#BEC3FC] via-[#B3B8FA] to-[#A4AAFA] flex items-center justify-center p-3 sm:p-4 lg:p-6 overflow-x-hidden">
      {/* Desktop / Landscape 16:9 Stage */}
      <div className="hidden min-[600px]:block relative w-full max-w-[min(1240px,calc((100vh-2.5rem)*16/9))] aspect-[16/9] rounded-[28px] lg:rounded-[34px] overflow-hidden shadow-[0_28px_72px_rgba(67,65,158,0.28),0_6px_20px_rgba(30,25,82,0.10)] bg-[#FAF6F1] border-[3px] border-white/75">
        {/* Corner Brushstrokes Matched to App Menu Palette */}
        <MenuPaletteBrushstrokes />

        {/* Soft Periwinkle-Lavender Sun Halo behind Logo & Mascot */}
        <div
          aria-hidden="true"
          className="absolute left-[4%] top-[10%] w-[40%] aspect-square rounded-full bg-gradient-to-br from-[#A69BFF] via-[#7C80F7] to-[#6164E3] opacity-90 shadow-[0_0_60px_rgba(97,100,227,0.32)] z-[1]"
        />
        <div
          aria-hidden="true"
          className="absolute left-[2%] top-[62%] w-[18%] h-[11%] rounded-full bg-[#FAF6F1]/85 blur-[1px] z-[2]"
        />
        <div
          aria-hidden="true"
          className="absolute left-[31%] top-[24%] w-[15%] h-[9%] rounded-full bg-[#FFE8F0]/80 blur-[1px] z-[2]"
        />

        {/* Quiet Top-Left School Wordmark */}
        <div className="hidden lg:flex items-center gap-2 absolute top-5 left-6 z-30 pointer-events-none">
          <span className="text-sm font-extrabold tracking-tight text-white drop-shadow-[0_1px_4px_rgba(44,42,126,0.45)]">
            SAS-RFID<span className="text-[#FF8EAE]">.</span>
          </span>
          <span className="text-xs font-semibold text-white/95 drop-shadow-[0_1px_4px_rgba(44,42,126,0.4)]">
            · SMAN 1 Majalaya
          </span>
        </div>

        {/* SAS-RFID Logo Positioned BEHIND the Mascot */}
        <div className="absolute left-[11%] top-[7%] w-[36%] z-10 pointer-events-none select-none flex items-center justify-center">
          <div className="w-full rounded-3xl p-2 bg-radial from-white/80 via-white/35 to-transparent">
            <img
              src={DEFAULT_APP_LOGO}
              alt="Logo SAS-RFID Sistem Absensi Siswa RFID"
              referrerPolicy="no-referrer"
              className="w-full h-auto object-contain drop-shadow-[0_10px_24px_rgba(44,42,126,0.22)] opacity-95"
            />
          </div>
        </div>

        {/* Straw-Hat Pirate Mascot Cutout IN FRONT of the Logo */}
        <img
          src={pirateMascotCutout}
          alt="Maskot bajak laut bertopi jerami membawa kartu RFID"
          referrerPolicy="no-referrer"
          className="absolute left-[0.5%] bottom-0 h-[73%] w-auto max-w-[44%] object-contain object-bottom z-20 pointer-events-none select-none drop-shadow-[0_14px_24px_rgba(44,42,126,0.22)]"
        />

        {/* Floating Right Rounded Login Card */}
        <div
          className="absolute left-[49.5%] right-[5.5%] top-[12.2%] bottom-[12.2%] z-30 rounded-[26px] lg:rounded-[34px] bg-[#FDFBF8]/95 backdrop-blur-xs border border-white/90 shadow-[0_22px_54px_rgba(97,100,227,0.22),0_4px_14px_rgba(30,25,82,0.08)] flex flex-col justify-center overflow-y-auto"
          style={{
            backgroundImage:
              'radial-gradient(circle at 92% 10%, rgba(164, 170, 250, 0.24), transparent 46%), radial-gradient(circle at 8% 92%, rgba(255, 194, 214, 0.24), transparent 45%)',
          }}
        >
          <div className="w-full max-w-[360px] mx-auto px-5 md:px-7 lg:px-8 py-4 md:py-6 flex flex-col items-center text-center gap-3 md:gap-4 lg:gap-5">
            {/* Top Indigo-Lavender Emblem */}
            <div className="w-11 h-11 md:w-12 md:h-12 lg:w-14 lg:h-14 rounded-2xl bg-gradient-to-br from-[#9376F8] via-[#7C80F7] to-[#6164E3] text-white flex items-center justify-center shadow-[0_10px_24px_rgba(97,100,227,0.34),inset_0_2px_4px_rgba(255,255,255,0.4)] shrink-0">
              <ShieldCheck className="w-6 h-6 lg:w-7 lg:h-7" strokeWidth={2.2} />
            </div>

            {/* Heading & Subtitle */}
            <div className="space-y-1">
              <h1 className="text-2xl md:text-[1.75rem] lg:text-[2.15rem] font-extrabold text-[#1E1952] tracking-tight leading-tight">
                Selamat Datang
              </h1>
              <p className="text-xs lg:text-sm font-medium text-[#6B668E]">
                Portal Presensi RFID · SMAN 1 Majalaya
              </p>
            </div>

            {formError && (
              <div
                role="alert"
                className="w-full max-h-24 overflow-y-auto p-2.5 lg:p-3 rounded-2xl bg-[#FFF0F3] border border-[#FEC6D4] text-[11px] lg:text-xs text-[#B4234E] font-medium text-left leading-relaxed"
              >
                {formError}
              </div>
            )}

            {/* Primary Indigo-Violet Pill Google Sign-In CTA */}
            <div className="w-full space-y-3 lg:space-y-4">
              <button
                type="button"
                onClick={handleGoogleClick}
                disabled={googleSubmitting}
                aria-label="Masuk dengan Akun Google"
                title="Masuk dengan Akun Google"
                className="group w-full inline-flex items-center justify-between gap-2.5 px-3 py-2.5 lg:py-3 rounded-full bg-gradient-to-r from-[#9376F8] via-[#7C80F7] to-[#6164E3] hover:from-[#877CF7] hover:via-[#6D71ED] hover:to-[#5556DF] active:scale-[0.99] text-white font-bold text-sm lg:text-[15px] shadow-[0_12px_28px_rgba(97,100,227,0.36),inset_0_1px_2px_rgba(255,255,255,0.38)] transition-all disabled:opacity-65 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="w-7 h-7 lg:w-8 lg:h-8 rounded-full bg-white flex items-center justify-center shadow-xs shrink-0">
                  <GoogleGlyph />
                </span>
                <span className="flex-1 text-center">
                  {googleSubmitting ? 'Menghubungkan...' : 'Masuk dengan Google'}
                </span>
                <ArrowRight className="w-4 h-4 lg:w-5 lg:h-5 mr-1 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </button>

              <div className="flex items-center gap-3">
                <span className="flex-1 h-px bg-[#E3DEF5]" />
                <span className="text-[11px] font-medium text-[#7D7998] whitespace-nowrap">
                  Akses Terdaftar
                </span>
                <span className="flex-1 h-px bg-[#E3DEF5]" />
              </div>

              <p className="text-[11px] lg:text-xs text-[#6B668E] leading-relaxed">
                Hanya email Google resmi yang terdaftar oleh Admin yang dapat masuk.
              </p>
            </div>

            {/* Quiet Unboxed School Metadata */}
            <div className="w-full pt-2.5 lg:pt-3 border-t border-[#ECE7F6] space-y-0.5 text-[10px] lg:text-[11px] text-[#7D7998]">
              <p className="font-semibold text-[#2E2866]">
                NPSN 69915810 · Negeri / Terakreditasi B
              </p>
              <p>
                Kepsek: Dr. Ratih Komala, M.Pd. · TA 2026/2027
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Compact Mobile Fallback (< 600px) */}
      <div className="min-[600px]:hidden w-full max-w-[420px] rounded-[28px] overflow-hidden bg-[#FDFBF8] border-2 border-white/80 shadow-[0_20px_50px_rgba(67,65,158,0.24)]">
        <div className="relative h-64 w-full bg-gradient-to-br from-[#F1E8FF] via-[#FAF6F1] to-[#FFE3EA] overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute -left-6 top-2 w-56 h-56 rounded-full bg-gradient-to-br from-[#A69BFF] via-[#7C80F7] to-[#6164E3] opacity-90"
          />
          <img
            src={DEFAULT_APP_LOGO}
            alt="Logo SAS-RFID Sistem Absensi Siswa RFID"
            referrerPolicy="no-referrer"
            className="absolute right-2 top-3 w-[68%] h-auto object-contain z-10 opacity-95 drop-shadow-[0_6px_14px_rgba(44,42,126,0.2)] pointer-events-none select-none"
          />
          <img
            src={pirateMascotCutout}
            alt="Maskot bajak laut bertopi jerami membawa kartu RFID"
            referrerPolicy="no-referrer"
            className="absolute left-0 bottom-0 h-[84%] w-auto object-contain object-bottom z-20 pointer-events-none select-none drop-shadow-[0_10px_18px_rgba(44,42,126,0.22)]"
          />
          <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#FDFBF8] to-transparent z-20 pointer-events-none" />
        </div>

        <div className="px-6 pt-2 pb-7 flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#9376F8] via-[#7C80F7] to-[#6164E3] text-white flex items-center justify-center shadow-[0_10px_24px_rgba(97,100,227,0.34),inset_0_2px_4px_rgba(255,255,255,0.4)] -mt-7 relative z-30">
            <ShieldCheck className="w-6 h-6" strokeWidth={2.2} />
          </div>

          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold text-[#1E1952] tracking-tight">
              Selamat Datang
            </h1>
            <p className="text-xs font-medium text-[#6B668E]">
              Portal Presensi RFID · SMAN 1 Majalaya
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="w-full p-3 rounded-2xl bg-[#FFF0F3] border border-[#FEC6D4] text-xs text-[#B4234E] font-medium text-left leading-relaxed"
            >
              {formError}
            </div>
          )}

          <div className="w-full space-y-3.5">
            <button
              type="button"
              onClick={handleGoogleClick}
              disabled={googleSubmitting}
              aria-label="Masuk dengan Akun Google"
              title="Masuk dengan Akun Google"
              className="group w-full inline-flex items-center justify-between gap-2.5 px-3 py-3 rounded-full bg-gradient-to-r from-[#9376F8] via-[#7C80F7] to-[#6164E3] hover:from-[#877CF7] hover:via-[#6D71ED] hover:to-[#5556DF] active:scale-[0.99] text-white font-bold text-sm shadow-[0_12px_28px_rgba(97,100,227,0.36),inset_0_1px_2px_rgba(255,255,255,0.38)] transition-all disabled:opacity-65 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-xs shrink-0">
                <GoogleGlyph />
              </span>
              <span className="flex-1 text-center">
                {googleSubmitting ? 'Menghubungkan...' : 'Masuk dengan Google'}
              </span>
              <ArrowRight className="w-4 h-4 mr-1 shrink-0" />
            </button>

            <div className="flex items-center gap-3">
              <span className="flex-1 h-px bg-[#E3DEF5]" />
              <span className="text-[11px] font-medium text-[#7D7998] whitespace-nowrap">
                Akses Terdaftar
              </span>
              <span className="flex-1 h-px bg-[#E3DEF5]" />
            </div>

            <p className="text-xs text-[#6B668E] leading-relaxed">
              Hanya email Google resmi yang terdaftar oleh Admin yang dapat masuk.
            </p>
          </div>

          <div className="w-full pt-3 border-t border-[#ECE7F6] space-y-0.5 text-[11px] text-[#7D7998]">
            <p className="font-semibold text-[#2E2866]">
              NPSN 69915810 · Negeri / Terakreditasi B
            </p>
            <p>
              Kepsek: Dr. Ratih Komala, M.Pd. · TA 2026/2027
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
