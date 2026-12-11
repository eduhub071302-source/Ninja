import React from 'react';
import { WeaponId } from '../game/types';

export const WeaponSvgIcon: React.FC<{ weaponId: WeaponId; className?: string }> = ({
  weaponId,
  className = 'w-6 h-6',
}) => {
  switch (weaponId) {
    case 'knuckles':
      return (
        <svg viewBox="0 0 32 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 13C4 9.5 6.5 7 10 7H22C25.5 7 28 9.5 28 13C28 15.8 26 18 23 18H9C6 18 4 15.8 4 13Z"
            fill="#0b0d12"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <circle cx="9.5" cy="12.5" r="2.2" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="16" cy="12.5" r="2.2" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="22.5" cy="12.5" r="2.2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M9.5 5V7M16 4.5V7M22.5 5V7" stroke="#dc2626" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'nunchaku':
      return (
        <svg viewBox="0 0 34 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M5 19L12 7"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M29 19L22 7"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M12.5 7C14.8 4.2 19.2 4.2 21.5 7"
            stroke="#dc2626"
            strokeWidth="1.8"
            strokeDasharray="2.5 2"
            strokeLinecap="round"
          />
          <path d="M7.5 14.8L9.5 11.4M26.5 14.8L24.5 11.4" stroke="#dc2626" strokeWidth="1.2" />
        </svg>
      );
    case 'knives':
      return (
        <svg viewBox="0 0 32 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M6 19L12 13M11 14L25 4L21 12L13 16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M26 19L20 13M21 14L7 4L11 12L19 16"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M14 14L18 14" stroke="#dc2626" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'kunai_blade':
      return (
        <svg viewBox="0 0 36 24" fill="none" className={className} aria-hidden="true">
          {/* Viper Sai three-prong silhouette */}
          <path
            d="M4 12H31"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M11 12C11 7 14 5.5 19 6.5M11 12C11 17 14 18.5 19 17.5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path d="M15 12H30" stroke="#dc2626" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="4.5" cy="12" r="2" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'katana':
      return (
        <svg viewBox="0 0 36 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M3 18L10 15.5M10 15.5C18 13 26 9.5 33 5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path d="M12 14.8C19 12.6 25.5 9.8 31 6.4" stroke="#dc2626" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M9.5 12L11.5 19" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'odachi':
      return (
        <svg viewBox="0 0 38 24" fill="none" className={className} aria-hidden="true">
          {/* Longer, heavier curved crimson odachi greatsword */}
          <path
            d="M2 19L11 16.2M11 16.2C20 13.5 29 9.2 36 3.5L34.5 7.5C28 12.2 20 15.5 11.5 17.6"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M13 15.6C21 13 28.5 9.4 35 4.8" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M9.5 12L12.5 20.5" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'shuriken':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 2L14.8 9.2L22 12L14.8 14.8L12 22L9.2 14.8L2 12L9.2 9.2L12 2Z"
            fill="#0b0d12"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.2" fill="#dc2626" />
        </svg>
      );
    case 'kunai_bomb':
      return (
        <svg viewBox="0 0 32 24" fill="none" className={className} aria-hidden="true">
          {/* Kunai strapped with explosive paper talisman */}
          <path
            d="M5 17L12 12L26 5L19 15L12 14"
            fill="#0b0d12"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="4.5" cy="17.5" r="2.2" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="16.5" cy="12" r="3.4" fill="#f97316" fillOpacity="0.9" stroke="#fef08a" strokeWidth="1.1" />
        </svg>
      );
    case 'gun':
      return (
        <svg viewBox="0 0 34 24" fill="none" className={className} aria-hidden="true">
          <path
            d="M4 7H29V11.5H13.5L11 19H6L8 11.5H4V7Z"
            fill="#0b0d12"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M22 7V11.5" stroke="#dc2626" strokeWidth="1.8" />
          <path d="M13 11.5V14.5H16" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );
    case 'shotgun':
      return (
        <svg viewBox="0 0 38 24" fill="none" className={className} aria-hidden="true">
          {/* Heavy scattergun with pump forend & flared stock */}
          <path
            d="M3 16.5L10 12H35V8.5H11L3 13V16.5Z"
            fill="#0b0d12"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="17" y="12" width="10" height="3.2" rx="0.8" fill="#dc2626" />
          <path d="M12.5 12V15.5H15.5" stroke="currentColor" strokeWidth="1.4" />
          <path d="M35 9.2H37M35 11.3H37" stroke="#f87171" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
  }
};

export const TitleEmblemSvg: React.FC = () => (
  <svg
    viewBox="0 0 420 118"
    className="w-[270px] sm:w-[375px] h-auto select-none"
    role="img"
    aria-label="KAGE Shadow Blade"
  >
    {/* Crimson Moon Slash Behind Kanji/Title */}
    <circle cx="56" cy="54" r="34" fill="#991b1b" fillOpacity="0.88" />
    <path
      d="M14 78C48 56 84 44 128 38"
      stroke="#060709"
      strokeWidth="6"
      strokeLinecap="round"
    />
    <path
      d="M14 78C50 56 86 44 128 38"
      stroke="#f8fafc"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
    {/* Katana Blade Underline */}
    <path
      d="M28 96H348L392 86"
      stroke="#e5e7eb"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path d="M84 96H342" stroke="#dc2626" strokeWidth="1.2" />
    <rect x="76" y="90" width="4" height="12" rx="1" fill="#e5e7eb" />
    {/* Wordmark */}
    <text
      x="104"
      y="68"
      fill="#f8fafc"
      fontFamily="'Cinzel', Georgia, serif"
      fontWeight="700"
      fontSize="54"
      letterSpacing="10"
    >
      KAGE
    </text>
    <text
      x="108"
      y="113"
      fill="#cbd5e1"
      fontFamily="'Plus Jakarta Sans', sans-serif"
      fontWeight="600"
      fontSize="12"
      letterSpacing="6.5"
    >
      SHADOW BLADE
    </text>
  </svg>
);
