import React from 'react';

export const ShieldLogo: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const dim = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={`${dim} shrink-0`}
      aria-hidden="true"
    >
      <path
        d="M32 5L54 13.5V31C54 45.2 44.6 56.2 32 60C19.4 56.2 10 45.2 10 31V13.5L32 5Z"
        fill="#1B3022"
        stroke="#D4AF37"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M32 11L48.5 17.5V30.5C48.5 41.8 41.2 50.8 32 54.4C22.8 50.8 15.5 41.8 15.5 30.5V17.5L32 11Z"
        fill="#2E5339"
      />
      <path
        d="M20 30L32 38.5L44 30"
        stroke="#D4AF37"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M32 17.5L34.2 23.2H40.2L35.4 26.7L37.2 32.4L32 28.9L26.8 32.4L28.6 26.7L23.8 23.2H29.8L32 17.5Z"
        fill="#D4AF37"
      />
    </svg>
  );
};
