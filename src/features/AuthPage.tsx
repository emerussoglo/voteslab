import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import { CountryFlag, getCountryMeta } from '../components/CountryFlag';
import { Icon } from '../components/Icons';
import { Reveal } from '../components/UiHelpers';
import { PegtopLoader } from '../components/PegtopLoader';
import { useSessionContext } from '../components/SessionContext';
import type { AppConfig } from '../components/PublicLayout';
import { PAYMENT_COUNTRIES } from '../lib/paymentCountries';

interface AuthMeResponse {
  user: { id: string; email: string; name: string; platform_role: string } | null;
  needsAdminBootstrap: boolean;
}

export const AuthPage: React.FC<{
  config: AppConfig;
  navigate: (path: string) => void;
  onAuthed: () => void;
  initialMode?: 'login' | 'register';
}> = ({ config, navigate, onAuthed, initialMode = 'login' }) => {
  const { setDashboardHref } = useSessionContext();
  const [mode, setMode] = useState<'login' | 'register' | 'bootstrap'>(initialMode);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [country, setCountry] = useState('BJ');
  const [currency, setCurrency] = useState('XOF');
  const [phone, setPhone] = useState('');
  const [scannerInvite, setScannerInvite] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetStep, setResetStep] = useState<'none' | 'request' | 'verify' | 'password' | 'success'>('none');
  const [resetCode, setResetCode] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmation, setShowResetConfirmation] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetNotice, setResetNotice] = useState('');
  const [registrationStep, setRegistrationStep] = useState<1 | 2>(1);
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const countryWrapRef = useRef<HTMLDivElement>(null);
  const resetCodeRefs = useRef<Array<HTMLInputElement | null>>([]);

  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('invitation') !== 'scanner') return;
    const invitedEmail = params.get('email') || '';
    setScannerInvite(true);
    setMode('register');
    setRegistrationStep(1);
    setEmail(invitedEmail);
  }, []);

  useEffect(() => {
    const matched = config.countries.find((c) => c.code === country);
    if (matched) {
      setCurrency(matched.currency);
    }
  }, [config.countries, country]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setTimeout(() => setResetCooldown((remaining) => Math.max(0, remaining - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resetCooldown]);

  useEffect(() => {
    if (resetStep !== 'success') return;
    const timer = window.setTimeout(() => {
      setResetStep('none');
      setResetNotice('');
      navigate('/connexion');
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [resetStep, navigate]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('expired') === '1') {
      setError('Votre session a expiré, reconnectez-vous.');
    }
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (countryWrapRef.current && !countryWrapRef.current.contains(e.target as Node)) {
        setCountryMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCountryMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<AuthMeResponse>('/api/auth/me')
      .then((res) => {
        if (!active) return;
        if (res.user) {
          onAuthed();
          const dashboardHref = res.user.platform_role === 'super_admin'
            ? '/admin'
            : res.user.platform_role === 'user'
              ? '/dashboard/scanner'
              : '/dashboard';
          setDashboardHref(dashboardHref);
          navigate(dashboardHref);
          return;
        }
        setNeedsBootstrap(res.needsAdminBootstrap);
        if (res.needsAdminBootstrap) setMode('bootstrap');
      })
      .catch(() => {
        if (active) setError('Impossible de vérifier la session auprès du serveur. Vous pouvez réessayer de vous connecter.');
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [navigate, onAuthed, setDashboardHref]);

  const selectedCountry =
    config.countries.find((c) => c.code === country) ||
    config.countries[0] || {
      code: 'BJ',
      name: 'Bénin',
      currency: 'XOF',
      operators: [],
    };
  const countryMeta = getCountryMeta(selectedCountry.code);
  const paymentCountry = PAYMENT_COUNTRIES.find((item) => item.code === selectedCountry.code);
  const dialCode = paymentCountry?.dial || countryMeta.dialCode;
  const filteredCountries = config.countries.filter((item) =>
    item.name.toLowerCase().includes(countrySearch.trim().toLowerCase()),
  );

  const handleSelectCountry = (code: string) => {
    setCountry(code);
    const found = config.countries.find((c) => c.code === code);
    if (found) setCurrency(found.currency);
    setCountryMenuOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'bootstrap') {
        await apiFetch('/api/auth/bootstrap-admin', {
          method: 'POST',
          body: JSON.stringify({ email, password, name }),
        });
        onAuthed();
        setDashboardHref('/admin');
        navigate('/admin');
      } else if (mode === 'register') {
        if (registrationStep === 1) {
          if (!name.trim() || (!scannerInvite && !orgName.trim()) || !country || phone.replace(/\D/g, '').length < 6) {
            setError(scannerInvite
              ? 'Renseignez votre nom, votre pays et un numéro de téléphone valide.'
              : 'Renseignez votre nom, votre organisation, votre pays et un numéro de téléphone valide.');
            return;
          }
          setRegistrationStep(2);
          return;
        }
        if (password !== confirmPassword) {
          setError('La confirmation du mot de passe ne correspond pas.');
          return;
        }
        if (passwordStrength < 2) {
          setError('Choisissez un mot de passe plus robuste (au moins 8 caractères, avec lettres et chiffres).');
          return;
        }
        const response = await apiFetch<{ role?: string }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            name,
            organizationName: scannerInvite ? '' : orgName,
            country,
            currency,
            phone: phone.trim(),
          }),
        });
        onAuthed();
        const destination = response.role === 'user' ? '/dashboard/scanner' : '/dashboard';
        setDashboardHref(destination);
        navigate(destination);
      } else {
        const res = await apiFetch<{ role: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthed();
        const destination = res.role === 'super_admin'
          ? '/admin'
          : res.role === 'user'
            ? '/dashboard/scanner'
            : '/dashboard';
        setDashboardHref(destination);
        navigate(destination);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setResetNotice('');
    setLoading(true);
    try {
      if (resetStep === 'request') {
        await apiFetch('/api/auth/password-reset/request', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setResetStep('verify');
        setResetCooldown(60);
        setResetNotice('Si un compte correspond à cette adresse, un code a été envoyé. Il est valable 10 minutes.');
        return;
      }
      if (resetStep === 'verify') {
        if (!/^\d{6}$/.test(resetCode)) {
          setError('Saisissez les 6 chiffres du code reçu.');
          return;
        }
        await apiFetch('/api/auth/password-reset/check', {
          method: 'POST',
          body: JSON.stringify({ email, code: resetCode }),
        });
        setResetStep('password');
        setResetNotice('');
        return;
      }
      if (resetPassword.length < 8 || !/[A-Za-z]/.test(resetPassword) || !/\d/.test(resetPassword) || !/[^A-Za-z0-9]/.test(resetPassword)) {
        setError('Utilisez au moins 8 caractères avec lettres, chiffres et un caractère spécial.');
        return;
      }
      if (resetPassword !== confirmResetPassword) {
        setError('La confirmation du mot de passe ne correspond pas.');
        return;
      }
      await apiFetch('/api/auth/password-reset/verify', {
        method: 'POST',
        body: JSON.stringify({ email, code: resetCode, newPassword: resetPassword }),
      });
      setResetStep('success');
      setResetNotice('Votre mot de passe a été modifié. Redirection vers la connexion…');
    } catch (resetError) {
      setError((resetError as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: 'login' | 'register' | 'bootstrap') => {
    if (next === 'login' || next === 'register') {
      navigate(next === 'login' ? '/connexion' : '/inscription');
    }
    setMode(next);
    setResetStep('none');
    setResetNotice('');
    setRegistrationStep(1);
    setError('');
  };

  const passwordStrength = [
    password.length >= 8,
    /[A-Za-z]/.test(password) && /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;

  return (
    <section className="vl-auth-page">
      <div className="vl-auth-curve-left" aria-hidden="true" />
      <div className="vl-auth-curve-bottom" aria-hidden="true" />

      <Reveal>
      <div className="vl-auth-card">
        <div style={{ textAlign: 'center', marginBottom: 26 }}>
          <img
            className="vl-auth-logo"
            src="/img/loginvoteslab.jpeg"
            alt="VotesLab"
            style={{ width: 88, height: 88, objectFit: 'cover', borderRadius: '50%', marginBottom: 14 }}
          />

          <h1 style={{ fontSize: '2rem', marginBottom: 8 }}>
            {resetStep !== 'none'
              ? 'Mot de passe oublié'
              : mode === 'bootstrap'
              ? `Admin ${config.siteName}`
              : mode === 'register'
                ? 'Commencer'
                : 'Connexion'}
          </h1>

          <p className="text-soft" style={{ fontSize: '0.96rem' }}>
            {resetStep === 'request'
              ? 'Saisissez votre adresse e-mail pour recevoir un code à 6 chiffres.'
              : resetStep === 'verify'
                ? 'Saisissez le code reçu pour continuer.'
                : resetStep === 'password'
                  ? 'Choisissez un nouveau mot de passe sécurisé.'
                  : resetStep === 'success'
                    ? 'Votre mot de passe est à jour.'
                : mode === 'bootstrap'
              ? 'Activez le compte super administrateur de la plateforme.'
              : mode === 'register'
                ? scannerInvite
                  ? 'Créez votre compte pour accéder à l’espace de scan de votre événement.'
                  : 'Créez votre compte organisateur pour lancer vos votes en ligne, votre billetterie numérique ou votre collecte de dons-cagnottes.'
                : 'Bienvenue ! Veuillez saisir vos informations.'}
          </p>
        </div>

        {checkingSession && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
            <PegtopLoader label="Vérification de la session…" scale={0.28} />
          </div>
        )}

        {error && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 14,
              backgroundColor: 'var(--danger-tint)',
              color: 'var(--danger)',
              marginBottom: 16,
              fontSize: '0.88rem',
              textAlign: 'center',
              fontWeight: 600,
            }}
          >
            {error}
          </div>
        )}

        {resetNotice && (
          <div
            role="status"
            style={{
              padding: '10px 14px',
              borderRadius: 14,
              backgroundColor: 'var(--ok-tint)',
              color: 'var(--ok)',
              marginBottom: 16,
              fontSize: '0.88rem',
              textAlign: 'center',
              fontWeight: 600,
            }}
          >
            {resetNotice}
          </div>
        )}

        {resetStep !== 'none' ? (
          <>
          <div aria-label="Étapes de réinitialisation" style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginBottom: 18 }}>
            {['E-mail', 'Code', 'Mot de passe', 'Terminé'].map((label, index) => {
              const activeStep = resetStep === 'request' ? 0 : resetStep === 'verify' ? 1 : resetStep === 'password' ? 2 : 3;
              return (
                <div key={label} style={{ flex: 1, textAlign: 'center', fontSize: '0.7rem', color: index <= activeStep ? 'var(--accent)' : 'var(--text-soft)', fontWeight: index === activeStep ? 800 : 600 }}>
                  <span style={{ display: 'block', height: 4, marginBottom: 6, borderRadius: 99, background: index <= activeStep ? 'var(--accent)' : 'var(--line)' }} />
                  {label}
                </div>
              );
            })}
          </div>
          {resetStep === 'success' ? (
            <div role="status" className="vl-card" style={{ padding: 24, textAlign: 'center' }}>
              <p>{resetNotice}</p>
              <PegtopLoader label="Redirection vers la connexion…" scale={0.28} />
            </div>
          ) : loading && resetStep === 'verify' ? (
            <div style={{ minHeight: 200, display: 'grid', placeItems: 'center' }}>
              <PegtopLoader label="Vérification du code…" />
            </div>
          ) : (
          <form noValidate onSubmit={handlePasswordReset} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="vl-field">
              <label className="vl-label" htmlFor="vl-reset-email">Courriel</label>
              <input
                id="vl-reset-email"
                type="email"
                required
                className="vl-input"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            {resetStep === 'verify' && (
              <div className="vl-field">
                <span className="vl-label">Code à 6 chiffres</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8 }}>
                  {Array.from({ length: 6 }, (_, index) => (
                    <input
                      key={index}
                      ref={(element) => { resetCodeRefs.current[index] = element; }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      aria-label={`Chiffre ${index + 1} du code`}
                      maxLength={1}
                      className="vl-input"
                      style={{ textAlign: 'center', fontSize: '1.2rem', fontWeight: 800, padding: '12px 4px' }}
                      value={resetCode[index] || ''}
                      onChange={(event) => {
                        const digits = event.target.value.replace(/\D/g, '');
                        if (!digits) {
                          setResetCode((current) => `${current.slice(0, index)}${current.slice(index + 1)}`);
                          return;
                        }
                        const inserted = digits.slice(-6);
                        if (inserted.length > 1) {
                          setResetCode(inserted);
                          resetCodeRefs.current[Math.min(inserted.length, 5)]?.focus();
                          return;
                        }
                        setResetCode((current) => `${current.slice(0, index)}${digits}${current.slice(index + 1)}`.slice(0, 6));
                        if (index < 5) resetCodeRefs.current[index + 1]?.focus();
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Backspace' && !resetCode[index] && index > 0) resetCodeRefs.current[index - 1]?.focus();
                      }}
                      onPaste={(event) => {
                        const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                        if (!pasted) return;
                        event.preventDefault();
                        setResetCode(pasted);
                        resetCodeRefs.current[Math.min(pasted.length, 5)]?.focus();
                      }}
                    />
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 8 }}>
                  <span className="text-soft" style={{ fontSize: '0.8rem' }}>
                    {resetCooldown ? `Vous pourrez renvoyer le code dans ${resetCooldown} s` : 'Vous n’avez pas reçu le code ?'}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={resetCooldown > 0 || loading}
                    onClick={async () => {
                      setError('');
                      setLoading(true);
                      try {
                        await apiFetch('/api/auth/password-reset/request', { method: 'POST', body: JSON.stringify({ email }) });
                        setResetCode('');
                        setResetCooldown(60);
                        setResetNotice('Si un compte correspond à cette adresse, un code a été envoyé.');
                      } catch (resendError) {
                        setError((resendError as Error).message);
                      } finally {
                        setLoading(false);
                      }
                    }}
                  >
                    Renvoyer
                  </button>
                </div>
              </div>
            )}
            {resetStep === 'password' && (
              <>
                <div className="vl-field">
                  <label className="vl-label" htmlFor="vl-reset-password">Nouveau mot de passe</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="vl-reset-password"
                      type={showResetPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      className="vl-input"
                      value={resetPassword}
                      onChange={(event) => setResetPassword(event.target.value)}
                    />
                    <button type="button" className="vl-password-toggle" aria-label={showResetPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} onClick={() => setShowResetPassword((shown) => !shown)}>
                      <Icon name={showResetPassword ? 'eyeOff' : 'eye'} size={18} />
                    </button>
                  </div>
                </div>
                <div className="vl-field">
                  <label className="vl-label" htmlFor="vl-reset-confirm">Confirmer le nouveau mot de passe</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="vl-reset-confirm"
                      type={showResetConfirmation ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      className="vl-input"
                      value={confirmResetPassword}
                      onChange={(event) => setConfirmResetPassword(event.target.value)}
                    />
                    <button type="button" className="vl-password-toggle" aria-label={showResetConfirmation ? 'Masquer la confirmation' : 'Afficher la confirmation'} onClick={() => setShowResetConfirmation((shown) => !shown)}>
                      <Icon name={showResetConfirmation ? 'eyeOff' : 'eye'} size={18} />
                    </button>
                  </div>
                </div>
              </>
            )}
            {resetStep === 'password' && (
              <p className="text-soft" style={{ fontSize: '0.8rem' }}>
                Choisissez au moins 8 caractères avec des lettres, des chiffres et un caractère spécial.
              </p>
            )}
            <button type="submit" className="btn btn-dark" style={{ marginTop: 8, width: '100%' }} disabled={loading}>
              {loading ? 'Traitement…' : resetStep === 'request' ? 'Envoyer le code' : resetStep === 'verify' ? 'Vérifier le code' : 'Modifier le mot de passe'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setResetStep(resetStep === 'password' ? 'verify' : resetStep === 'verify' ? 'request' : 'none');
                setResetNotice('');
                setError('');
              }}
            >
              {resetStep === 'password' ? 'Retour au code' : resetStep === 'verify' ? 'Retour à l’e-mail' : 'Retour à la connexion'}
            </button>
          </form>
          )}
          </>
        ) : (
        <form noValidate onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {mode === 'register' && (
            <div className="vl-registration-steps" aria-label={`Étape ${registrationStep} sur 2`}>
              <span className={registrationStep === 1 ? 'is-active' : ''}>1 · Informations</span>
              <span className={registrationStep === 2 ? 'is-active' : ''}>2 · Accès au compte</span>
            </div>
          )}
          {(mode === 'bootstrap' || (mode === 'register' && registrationStep === 1)) && (
            <div className="vl-field">
              <label className="vl-label">Nom complet</label>
              <input
                type="text"
                required
                className="vl-input"
                placeholder="Entrez votre nom"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}

          {mode === 'register' && registrationStep === 1 && (
            <>
              {!scannerInvite && (
                <div className="vl-field">
                  <label className="vl-label">Nom de l’organisation</label>
                  <input
                    type="text"
                    required
                    className="vl-input"
                    placeholder="Nom de votre structure"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                  />
                </div>
              )}

              <div className="vl-field" ref={countryWrapRef}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label className="vl-label">Pays</label>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--accent)' }}>
                    Devise : {currency === 'XOF' || currency === 'XAF' ? `${currency} (FCFA)` : currency}
                  </span>
                </div>
                <div className="vl-country-wrap">
                  <button
                    type="button"
                    className={`vl-country-trigger ${countryMenuOpen ? 'is-open' : ''}`}
                    aria-haspopup="listbox"
                    aria-expanded={countryMenuOpen}
                    onClick={() => setCountryMenuOpen((open) => !open)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <CountryFlag code={selectedCountry.code} size={22} />
                      <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selectedCountry.name}</span>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      <span className="vl-country-currency-pill">{currency}</span>
                      <Icon name="chevronDown" size={16} />
                    </span>
                  </button>
                  {countryMenuOpen && (
                    <div className="vl-country-menu" role="listbox" aria-label="Sélectionner un pays">
                      <input
                        type="search"
                        className="vl-input"
                        placeholder="Rechercher un pays"
                        value={countrySearch}
                        onChange={(e) => setCountrySearch(e.target.value)}
                        style={{ margin: 8, width: 'calc(100% - 16px)' }}
                      />
                      {filteredCountries.map((item) => {
                        const meta = getCountryMeta(item.code);
                        const itemPaymentCountry = PAYMENT_COUNTRIES.find((countryItem) => countryItem.code === item.code);
                        const selected = item.code === country;
                        return (
                          <button
                            key={item.code}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            className={`vl-country-option ${selected ? 'is-selected' : ''}`}
                            onClick={() => handleSelectCountry(item.code)}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                              <CountryFlag code={item.code} size={20} /><span>{item.name}</span>
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <span className="tabular-nums" style={{ fontSize: '0.78rem', color: 'var(--text-soft)', fontWeight: 600 }}>{itemPaymentCountry?.dial || meta.dialCode}</span>
                              <span className="vl-country-currency-pill">{item.currency}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="vl-field">
                <label className="vl-label">Téléphone</label>
                <div className="vl-phone-wrap">
                  <span className="vl-phone-prefix" title={`${selectedCountry.name} (${dialCode})`}>
                    <CountryFlag code={selectedCountry.code} size={18} />
                    <span className="tabular-nums">{dialCode}</span>
                  </span>
                  <input
                    type="tel"
                    required
                    className="vl-phone-input tabular-nums"
                    placeholder={countryMeta.phonePlaceholder}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          {(mode !== 'register' || registrationStep === 2) && (
            <>
              <div className="vl-field">
                <label className="vl-label">Courriel</label>
                <input
                  type="email"
                  required
                  className="vl-input"
                  placeholder="nom@exemple.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="vl-field">
                <label className="vl-label">Mot de passe</label>
                <div className="vl-password-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'register' ? 8 : undefined}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    className="vl-input"
                    style={{ paddingRight: 48 }}
                    placeholder="Votre mot de passe"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="vl-password-toggle"
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    onClick={() => setShowPassword((visible) => !visible)}
                  >
                    <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                  </button>
                </div>
                {mode === 'register' && (
                  <div className="vl-password-strength" aria-live="polite">
                    <span>Robustesse : {passwordStrength === 0 ? 'à améliorer' : passwordStrength === 1 ? 'faible' : passwordStrength === 2 ? 'moyenne' : 'forte'}</span>
                    <span className="vl-password-strength-track"><i style={{ width: `${passwordStrength * 33.333}%` }} /></span>
                  </div>
                )}
              </div>

              {mode === 'register' && (
                <div className="vl-field">
                  <label className="vl-label" htmlFor="vl-confirm-password">Confirmer le mot de passe</label>
                  <input
                    id="vl-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    required
                    className="vl-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              )}
              {mode === 'register' && (
                <button type="button" className="btn btn-secondary" onClick={() => { setRegistrationStep(1); setError(''); }}>
                  Retour
                </button>
              )}
            </>
          )}

          <button
            type="submit"
            className="btn btn-dark"
            style={{ marginTop: 8, width: '100%' }}
            disabled={loading}
          >
            {loading && <span className="btn-spinner" />}
            {mode === 'bootstrap'
              ? 'Activer'
              : mode === 'register'
                ? registrationStep === 1 ? 'Suivant' : 'Créer mon compte'
                : 'Connexion'}
          </button>
        </form>
        )}

        <div style={{ textAlign: 'center', marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.9rem' }}>
          {mode === 'register' && (
            <p className="text-soft" style={{ fontSize: '0.82rem', lineHeight: 1.5 }}>
              En vous inscrivant, vous acceptez nos{' '}
              <a
                href="/conditions"
                style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'underline' }}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/conditions');
                }}
              >
                conditions d&apos;utilisation
              </a>{' '}
              et notre{' '}
              <a
                href="/confidentialite"
                style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'underline' }}
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/confidentialite');
                }}
              >
                politique de confidentialité
              </a>
              .
            </p>
          )}

          {mode === 'login' && resetStep === 'none' ? (
            <p className="text-soft">
              Vous n&apos;avez pas encore de compte ?{' '}
              <button
                type="button"
                onClick={() => switchMode('register')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--accent)',
                  fontWeight: 700,
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                Inscrivez-vous
              </button>
            </p>
          ) : mode !== 'login' && resetStep === 'none' ? (
            <p className="text-soft">
              Vous avez déjà un compte ?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--accent)',
                  fontWeight: 700,
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                Se connecter
              </button>
            </p>
          ) : null}

          {mode === 'login' && resetStep === 'none' && (
            <button
              type="button"
              onClick={() => {
                setResetStep('request');
                setResetNotice('');
                setError('');
              }}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--accent)',
                fontWeight: 700,
                textDecoration: 'underline',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              Mot de passe oublié ?
            </button>
          )}

          {needsBootstrap && mode !== 'bootstrap' && (
            <button
              type="button"
              onClick={() => switchMode('bootstrap')}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-soft)',
                fontSize: '0.82rem',
                textDecoration: 'underline',
                cursor: 'pointer',
              }}
            >
              Activer le premier compte Super Admin
            </button>
          )}
        </div>
      </div>
      </Reveal>
    </section>
  );
};
