// Small line icons matching the app: laptop = this device, cloud = online, document = the logo.
import React from "react";

export const LaptopIcon: React.FC<{ size: number; color: string }> = ({ size, color }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="4" y="5" width="16" height="11" rx="1.5" />
    <path d="M2 19h20" />
  </svg>
);

export const CloudIcon: React.FC<{ size: number; color: string }> = ({ size, color }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.2 4.5 4.5 0 0 0 7 18Z" />
  </svg>
);

/** The app's document mark (see video/styleframes). */
export const LogoMark: React.FC<{ size: number; ink: string; accent: string }> = ({
  size,
  ink,
  accent,
}) => (
  <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true">
    <rect x="3" y="2" width="20" height="22" rx="2" fill="none" stroke={ink} strokeWidth="2" />
    <rect x="7" y="8" width="12" height="3.5" fill={accent} />
    <rect x="7" y="14" width="8" height="2" fill={ink} opacity=".5" />
    <rect x="7" y="18" width="10" height="2" fill={ink} opacity=".5" />
  </svg>
);
