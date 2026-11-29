import React from 'react';

export const TractorIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 28,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    className={`inline-block shrink-0 ${className}`}
    aria-label="拖拉机图标"
  >
    {/* Exhaust pipe */}
    <rect x="20" y="6" width="2.4" height="7" rx="0.8" fill="#333333" />
    <ellipse cx="21.2" cy="5" rx="2.2" ry="1.2" fill="#cccccc" opacity="0.85" />
    {/* Cab */}
    <rect x="7" y="8" width="9.5" height="9" rx="1.2" fill="#e53935" stroke="#111111" strokeWidth="1.2" />
    <rect x="8.6" y="9.6" width="6.2" height="4.8" rx="0.6" fill="#bde4ff" stroke="#111111" strokeWidth="0.9" />
    {/* Engine hood */}
    <path
      d="M16 12 H25.5 C26.6 12 27.2 12.8 27.2 14 V19.5 H16 V12 Z"
      fill="#d32f2f"
      stroke="#111111"
      strokeWidth="1.2"
    />
    {/* Chassis bar */}
    <rect x="6" y="18" width="21" height="3" fill="#263238" />
    {/* Rear big wheel */}
    <circle cx="10.5" cy="22" r="6" fill="#212121" stroke="#000000" strokeWidth="1.2" />
    <circle cx="10.5" cy="22" r="3" fill="#ffd54f" stroke="#8d6e00" strokeWidth="0.9" />
    <circle cx="10.5" cy="22" r="1.1" fill="#333333" />
    {/* Front small wheel */}
    <circle cx="24" cy="23.5" r="4" fill="#212121" stroke="#000000" strokeWidth="1.2" />
    <circle cx="24" cy="23.5" r="1.8" fill="#ffd54f" stroke="#8d6e00" strokeWidth="0.8" />
  </svg>
);
