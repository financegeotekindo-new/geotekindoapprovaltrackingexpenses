import React from 'react';
import { useLanguage } from '../utils/i18n';
import {
  GATE_LOGO_BASE64,
  GEOHARBOUR_POLOS_LOGO_BASE64,
  GEOHARBOUR_WARNA_LOGO_BASE64,
  GEOTEKINDO_POLOS_LOGO_BASE64,
  GEOTEKINDO_WARNA_LOGO_BASE64
} from '../constants/logoData';

/**
 * Official Brand Logos for GATE (Geotekindo Approval & Tracking for Expenses)
 * All logos use direct Base64 Data URIs generated from the user's authentic PNG files in /public:
 * 1. GateLogoIcon / GateLogoFull: The official application logo (gate_premium.png).
 * 2. GeotekindoPolosLogo: Official PT. Geotekindo monochrome white logo (geotekindopolos.png).
 * 3. GeoharbourPolosLogo: Official Geoharbour Group monochrome white logo (geoharbourpolos.png).
 * 4. GeotekindoColorLogo & GeoharbourColorLogo: Full-color corporate logos.
 * Zero SVGs or text reconstructions.
 */

interface LogoProps {
  className?: string;
  size?: number;
}

// ==========================================
// 1. GATE APP LOGO (Application Logo)
// ==========================================
export const GateLogoIcon: React.FC<LogoProps> = ({ className = 'w-9 h-9', size }) => {
  const { t } = useLanguage(); // v3.16.0 P1 — alt text i18n
  const style = size ? { width: size, height: size } : undefined;
  return (
    <img
      src={GATE_LOGO_BASE64}
      alt={t.brandAltGateApp}
      className={`${className} object-contain rounded-lg`}
      style={style}
    />
  );
};

export const GateLogoFull: React.FC<{
  className?: string;
  theme?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
}> = ({ className = '', size = 'md' }) => {
  const { t } = useLanguage(); // v3.16.0 P1 — alt text i18n
  const heights = {
    sm: 'h-8',
    md: 'h-10',
    lg: 'h-14'
  };

  return (
    <div className={`flex items-center ${className}`}>
      <img
        src={GATE_LOGO_BASE64}
        alt={t.brandAltGate}
        className={`${heights[size]} w-auto object-contain block`}
      />
    </div>
  );
};

// ==========================================
// 2. GEOTEKINDO POLOS (Monochrome White Logo)
// ==========================================
export const GeotekindoPolosLogo: React.FC<{ className?: string; height?: number }> = ({
  className = 'h-8 sm:h-9',
  height
}) => {
  const { t } = useLanguage(); // v3.16.0 P1 — alt text i18n
  return (
    <div className={`flex items-center gap-2.5 ${className}`} style={height ? { height } : undefined}>
      <img
        src={GEOTEKINDO_POLOS_LOGO_BASE64}
        alt={t.brandAltGeotekindoPolos}
        className="h-full w-auto object-contain drop-shadow-sm select-none"
      />
    </div>
  );
};

// ==========================================
// 3. GEOHARBOUR POLOS (Monochrome White Logo)
// ==========================================
export const GeoharbourPolosLogo: React.FC<{ className?: string; height?: number }> = ({
  className = 'h-8 sm:h-9',
  height
}) => {
  const { t } = useLanguage(); // v3.16.0 P1 — alt text i18n
  return (
    <div className={`flex items-center gap-2.5 ${className}`} style={height ? { height } : undefined}>
      <img
        src={GEOHARBOUR_POLOS_LOGO_BASE64}
        alt={t.brandAltGeoharbourPolos}
        className="h-full w-auto object-contain drop-shadow-sm select-none"
      />
    </div>
  );
};

// ==========================================
// 4. CORPORATE FULL COLOR VERSIONS
// ==========================================
export const GeotekindoColorLogo: React.FC<{ className?: string; height?: number }> = ({
  className = 'h-8 sm:h-9',
  height
}) => {
  const { t } = useLanguage(); // v3.16.0 P1 — alt text i18n
  return (
    <div className={`flex items-center gap-2 ${className}`} style={height ? { height } : undefined}>
      <img
        src={GEOTEKINDO_WARNA_LOGO_BASE64}
        alt={t.brandAltGeotekindoColor}
        className="h-full w-auto object-contain select-none"
      />
    </div>
  );
};

export const GeoharbourColorLogo: React.FC<{ className?: string; height?: number }> = ({
  className = 'h-8 sm:h-9',
  height
}) => {
  const { t } = useLanguage(); // v3.16.0 P1 — alt text i18n
  return (
    <div className={`flex items-center gap-2 ${className}`} style={height ? { height } : undefined}>
      <img
        src={GEOHARBOUR_WARNA_LOGO_BASE64}
        alt={t.brandAltGeoharbourColor}
        className="h-full w-auto object-contain select-none"
      />
    </div>
  );
};
