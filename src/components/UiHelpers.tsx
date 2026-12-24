import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Icon, type IconName } from './Icons';

export const Reveal: React.FC<{ children: React.ReactNode; delay?: number; style?: React.CSSProperties }> = ({
  children,
  delay = 0,
  style,
}) => { 
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -36px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`reveal ${visible ? 'is-visible' : ''}`}
      style={{ transitionDelay: `${delay}ms`, ...style }}
    >
      {children}
    </div>
  );
};

export const AnimatedCounter: React.FC<{ target: number; suffix?: string; animate?: boolean }> = ({
  target,
  suffix = '',
  animate = true,
}) => {
  const [value, setValue] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let started = false;
    let rafId = 0;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !started) {
          started = true;
          const start = performance.now();
          const duration = 1100;
          const step = (now: number) => {
            const progress = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            setValue(Math.round(target * eased));
            if (progress < 1) {
              rafId = requestAnimationFrame(step);
            }
          };
          rafId = requestAnimationFrame(step);
          obs.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => {
      obs.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target, animate]);

  return (
    <span ref={ref} className="tabular-nums">
      {new Intl.NumberFormat('fr-FR').format(animate ? value : target)}
      {suffix}
    </span>
  );
};

export const BackgroundFloatingIcons: React.FC<{ variant: 'dark' | 'light' }> = ({ variant }) => {
  const icons: { name: IconName; top: string; left: string; size: number; delay: string }[] = [
    { name: 'trophy', top: '12%', left: '6%', size: 84, delay: '0s' },
    { name: 'vote', top: '24%', left: '84%', size: 96, delay: '1.5s' },
    { name: 'ticket', top: '62%', left: '10%', size: 78, delay: '3s' },
    { name: 'mic', top: '68%', left: '80%', size: 88, delay: '2s' },
    { name: 'star', top: '14%', left: '52%', size: 64, delay: '4s' },
    { name: 'qr', top: '45%', left: '46%', size: 72, delay: '2.5s' },
  ];
  return (
    <div className="bg-float-layer" aria-hidden="true">
      {icons.map((ic, idx) => (
        <div
          key={idx}
          className={`bg-float-icon ${variant === 'dark' ? 'is-dark' : 'is-light'}`}
          style={{ top: ic.top, left: ic.left, animationDelay: ic.delay }}
        >
          <Icon name={ic.name} size={ic.size} />
        </div>
      ))}
    </div>
  );
};

export const CandidateAvatar: React.FC<{
  photo: string;
  name: string;
  size?: number;
  borderRadius?: string;
}> = ({ photo, name, size = 120, borderRadius = '18px' }) => {
  const [imgError, setImgError] = useState(false);

  if (photo && !photo.startsWith('svg:') && !imgError) {
    return (
      <img
        src={photo}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'top center',
          borderRadius,
        }}
      />
    );
  }

  const initials =
    photo?.startsWith('svg:') && photo !== 'svg:HIDDEN'
      ? photo.replace('svg:', '')
      : name
          .split(' ')
          .map((p) => p[0] || '')
          .join('')
          .slice(0, 2)
          .toUpperCase();

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        minHeight: size,
        borderRadius,
        backgroundColor: 'var(--ink-soft)',
        color: 'var(--paper)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        fontFamily: 'var(--font-display)',
        fontWeight: 800,
        fontSize: size > 120 ? '2.2rem' : '1.25rem',
        letterSpacing: '-0.02em',
      }}
    >
      <span>{photo === 'svg:HIDDEN' ? '—' : initials}</span>
    </div>
  );
};

export const QrCanvas: React.FC<{ value: string; size?: number }> = ({ value, size = 160 }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvasRef.current || !value) return;
    QRCode.toCanvas(canvasRef.current, value, {
      width: size,
      margin: 1,
      color: { dark: '#0A0C10', light: '#FFFFFF' },
    }).catch(() => {});
  }, [value, size]);

  return <canvas ref={canvasRef} style={{ borderRadius: 12, border: '1px solid var(--line)' }} />;
};

export const OrgAvatar: React.FC<{
  logo?: string;
  name: string;
  size?: number;
}> = ({ logo, name, size = 34 }) => {
  const [imgError, setImgError] = useState(false);
  const cleanLogo = (logo || '').trim();
  const isImageUrl =
    cleanLogo &&
    !cleanLogo.startsWith('svg:') &&
    (cleanLogo.startsWith('http') || cleanLogo.startsWith('/') || cleanLogo.startsWith('data:'));

  if (isImageUrl && !imgError) {
    return (
      <img
        src={cleanLogo}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          flexShrink: 0,
          border: '1px solid var(--line)',
          backgroundColor: 'var(--mist)',
        }}
      />
    );
  }

  const initials = (name || 'OR')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        backgroundColor: 'var(--ink)',
        color: '#FFFFFF',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'var(--font-display)',
        fontWeight: 800,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        letterSpacing: '-0.02em',
        flexShrink: 0,
        border: '1px solid rgba(10, 12, 16, 0.12)',
      }}
    >
      {initials || 'OR'}
    </span>
  );
};

