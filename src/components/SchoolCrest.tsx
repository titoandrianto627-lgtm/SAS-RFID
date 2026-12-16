import React from 'react';

export const DEFAULT_APP_LOGO = '/assets/aistudio/Logo_Absensi_Siswa_RFID_Ceria_d344b0a4.png';

interface SchoolCrestProps {
  logoUrl?: string;
  size?: number;
  className?: string;
}

export const SchoolCrest: React.FC<SchoolCrestProps> = ({
  logoUrl,
  size = 48,
  className = '',
}) => {
  const customLogo = logoUrl && logoUrl.trim().length > 0 ? logoUrl.trim() : null;
  const src = customLogo || DEFAULT_APP_LOGO;
  const width = customLogo ? size : Math.round(size * 1.45);

  return (
    <img
      src={src}
      alt="Logo SAS-RFID SMAN 1 Majalaya Kab. Karawang"
      width={width}
      height={size}
      referrerPolicy="no-referrer"
      className={`rounded-lg object-contain bg-white p-1 border border-slate-200 ${className}`}
      style={{ width, height: size }}
    />
  );
};
