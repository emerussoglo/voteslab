import React from 'react';

export interface CountryMeta {
  dialCode: string;
  currencyLabel: string;
  phonePlaceholder: string;
}

const COUNTRY_META: Record<string, CountryMeta> = {
  CI: { dialCode: '+225', currencyLabel: 'XOF (FCFA)', phonePlaceholder: '07 00 00 00 00' },
  SN: { dialCode: '+221', currencyLabel: 'XOF (FCFA)', phonePlaceholder: '77 000 00 00' },
  BJ: { dialCode: '+229', currencyLabel: 'XOF (FCFA)', phonePlaceholder: '01 97 00 00 00' },
  TG: { dialCode: '+228', currencyLabel: 'XOF (FCFA)', phonePlaceholder: '90 00 00 00' },
  CM: { dialCode: '+237', currencyLabel: 'XAF (FCFA)', phonePlaceholder: '6 70 00 00 00' },
  BF: { dialCode: '+226', currencyLabel: 'XOF (FCFA)', phonePlaceholder: '70 00 00 00' },
  ML: { dialCode: '+223', currencyLabel: 'XOF (FCFA)', phonePlaceholder: '70 00 00 00' },
  GN: { dialCode: '+224', currencyLabel: 'GNF', phonePlaceholder: '620 00 00 00' },
  NG: { dialCode: '+234', currencyLabel: 'NGN', phonePlaceholder: '803 000 0000' },
  GH: { dialCode: '+233', currencyLabel: 'GHS', phonePlaceholder: '24 000 0000' },
};

export function getCountryMeta(code: string): CountryMeta {
  return (
    COUNTRY_META[code.toUpperCase()] || {
      dialCode: '+225',
      currencyLabel: 'XOF (FCFA)',
      phonePlaceholder: '00 00 00 00',
    }
  );
}

export const CountryFlag: React.FC<{ code: string; size?: number }> = ({ code, size = 20 }) => {
  const c = code.toUpperCase();
  const h = Math.round(size * 0.72);

  const renderSvgContent = () => {
    switch (c) {
      case 'CI':
        return (
          <>
            <rect width="10" height="22" x="0" y="0" fill="#F77F00" />
            <rect width="10" height="22" x="10" y="0" fill="#FFFFFF" />
            <rect width="10" height="22" x="20" y="0" fill="#009E60" />
          </>
        );
      case 'SN':
        return (
          <>
            <rect width="10" height="22" x="0" y="0" fill="#00853F" />
            <rect width="10" height="22" x="10" y="0" fill="#FDEF42" />
            <rect width="10" height="22" x="20" y="0" fill="#E31B23" />
            <polygon points="15,6.8 16.05,9.7 19.1,9.7 16.65,11.5 17.55,14.4 15,12.65 12.45,14.4 13.35,11.5 10.9,9.7 13.95,9.7" fill="#00853F" />
          </>
        );
      case 'BJ':
        return (
          <>
            <rect width="11" height="22" x="0" y="0" fill="#008751" />
            <rect width="19" height="11" x="11" y="0" fill="#FCD116" />
            <rect width="19" height="11" x="11" y="11" fill="#E8112D" />
          </>
        );
      case 'TG':
        return (
          <>
            <rect width="30" height="22" x="0" y="0" fill="#006A4E" />
            <rect width="30" height="4.4" x="0" y="4.4" fill="#FFCE00" />
            <rect width="30" height="4.4" x="0" y="13.2" fill="#FFCE00" />
            <rect width="13" height="13.2" x="0" y="0" fill="#D21034" />
            <polygon points="6.5,2.9 7.4,5.4 10,5.4 7.9,6.9 8.7,9.4 6.5,7.9 4.3,9.4 5.1,6.9 3,5.4 5.6,5.4" fill="#FFFFFF" />
          </>
        );
      case 'CM':
        return (
          <>
            <rect width="10" height="22" x="0" y="0" fill="#007A5E" />
            <rect width="10" height="22" x="10" y="0" fill="#CE1126" />
            <rect width="10" height="22" x="20" y="0" fill="#FCD116" />
            <polygon points="15,7.2 15.9,9.8 18.6,9.8 16.4,11.4 17.2,14 15,12.4 12.8,14 13.6,11.4 11.4,9.8 14.1,9.8" fill="#FCD116" />
          </>
        );
      case 'BF':
        return (
          <>
            <rect width="30" height="11" x="0" y="0" fill="#EF2B2D" />
            <rect width="30" height="11" x="0" y="11" fill="#009E49" />
            <polygon points="15,6.8 15.95,9.5 18.8,9.5 16.5,11.2 17.35,13.9 15,12.25 12.65,13.9 13.5,11.2 11.2,9.5 14.05,9.5" fill="#FCD116" />
          </>
        );
      case 'ML':
        return (
          <>
            <rect width="10" height="22" x="0" y="0" fill="#14B53A" />
            <rect width="10" height="22" x="10" y="0" fill="#FCD116" />
            <rect width="10" height="22" x="20" y="0" fill="#CE1126" />
          </>
        );
      case 'GN':
        return (
          <>
            <rect width="10" height="22" x="0" y="0" fill="#CE1126" />
            <rect width="10" height="22" x="10" y="0" fill="#FCD116" />
            <rect width="10" height="22" x="20" y="0" fill="#009460" />
          </>
        );
      case 'NG':
        return (
          <>
            <rect width="10" height="22" x="0" y="0" fill="#008751" />
            <rect width="10" height="22" x="10" y="0" fill="#FFFFFF" />
            <rect width="10" height="22" x="20" y="0" fill="#008751" />
          </>
        );
      case 'GH':
        return (
          <>
            <rect width="30" height="7.34" x="0" y="0" fill="#CF0921" />
            <rect width="30" height="7.34" x="0" y="7.33" fill="#FCD20F" />
            <rect width="30" height="7.34" x="0" y="14.66" fill="#006B3F" />
            <polygon points="15,7.9 15.8,10.1 18.1,10.1 16.25,11.45 16.95,13.7 15,12.3 13.05,13.7 13.75,11.45 11.9,10.1 14.2,10.1" fill="#000000" />
          </>
        );
      default:
        return (
          <>
            <rect width="30" height="22" x="0" y="0" fill="#8A4CF3" />
            <circle cx="15" cy="11" r="5" fill="#FFFFFF" opacity="0.85" />
          </>
        );
    }
  };

  return (
    <svg
      width={size}
      height={h}
      viewBox="0 0 30 22"
      aria-hidden="true"
      style={{
        borderRadius: 4,
        flexShrink: 0,
        boxShadow: '0 0 0 1px rgba(10, 12, 16, 0.1)',
        display: 'block',
      }}
    >
      {renderSvgContent()}
    </svg>
  );
};
