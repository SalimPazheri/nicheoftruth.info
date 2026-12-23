import { InstallCard } from './InstallCard.tsx';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { appConfig, districts } from '../../../integrations/niche-of-truth/config.ts';
import { email as emailSchema, registrationSchema, type Role, type State } from '../../../packages/uam-contracts/index.ts';
import { api, message } from './client.ts';
import { stopAlerts } from './alerts.tsx';
import { Dashboard, type DashboardView } from './dashboard.tsx';
import { LocaleContext, locales, useLocale, type Locale } from './locale.ts';
import './style.css';
import { QuranScreen } from './quran.tsx';

type Status = { name?: string; email?: string; registered: boolean; emailVerified: boolean; emailBound: boolean; mobileVerified: boolean; state?: State; role?: Role; active: boolean; permissions: string[]; stepUp: boolean; otpRequired?: boolean; signupPreview?: boolean };
type SignedOutPreview = { authenticated: false; signupPreview?: boolean; otpRequired?: boolean };
type Mode = 'sign-in' | 'sign-up' | 'forgot-password' | 'reset-password';

const params = new URLSearchParams(location.search);
const resetToken = params.get('token');
const invitationFromLink = new URLSearchParams(location.hash.slice(1)).get('invite');
if (resetToken || invitationFromLink) {
  params.delete('token');
  history.replaceState(null, '', `${location.pathname}${params.size ? `?${params}` : ''}`);
}

function AccessApp({ setLocale }: { setLocale: (locale: Locale) => void }) {
  const { locale, t } = useLocale();
  const [status, setStatus] = useState<Status | null>();
  const [isSignupPreview, setIsSignupPreview] = useState(false);
  const [otpRequired, setOtpRequired] = useState(true);
  const [mode, setMode] = useState<Mode>(resetToken ? 'reset-password' : invitationFromLink ? 'sign-up' : 'sign-in');
  const authMode = isSignupPreview && (mode === 'forgot-password' || mode === 'reset-password') ? 'sign-in' : mode;
  const staffPilot = location.hostname === 'freequran.nicheoftruth.info';
  const [publicHome, setPublicHome] = useState(!resetToken && !invitationFromLink);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  useEffect(() => { setShowPassword(false); }, [authMode]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [challenge, setChallenge] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [sameWhatsApp, setSameWhatsApp] = useState(true);
  const [view, setView] = useState<DashboardView>('home');

  async function refresh() {
    try {
      const result = await api<Status | SignedOutPreview>('uam', 'status');
      setIsSignupPreview(result.signupPreview === true);
      setOtpRequired(result.otpRequired !== false);
      if (staffPilot && !('authenticated' in result)) setNotice('');
      setStatus('authenticated' in result ? null : result);
    }
    catch (fault) {
      if (fault instanceof Error && fault.message === 'sign_in_required') { setOtpRequired(true); setStatus(null); }
      else throw fault;
    }
  }
  useEffect(() => {
    async function initialize() {
      if (invitationFromLink) {
        try { await api('uam', 'invitation-session', { token: invitationFromLink }); }
        catch (fault) { setError(message(fault)); }
      }
      await refresh();
    }
    void initialize().catch(fault => { setStatus(null); setError(message(fault)); });
  }, []);

  async function run(work: () => Promise<void>) {
    setError(''); setNotice(''); setBusy(true);
    try { await work(); } catch (fault) { setError(message(fault)); } finally { setBusy(false); }
  }
  function handle(work: (data: FormData, form: HTMLFormElement) => Promise<void>) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      void run(() => work(data, form));
    };
  }
  async function credentials(data: FormData) {
    const email = data.get('email')?.toString().trim();
    const password = data.get('password');
    if (authMode !== 'reset-password' && !emailSchema.safeParse(email).success) { setError('Enter a valid email address.'); return; }
    if (authMode === 'reset-password' && password !== data.get('confirm')) {
      setError('The passwords must match.'); return;
    }
    if (authMode === 'sign-up') {
      const result = await api<{ signupPreview?: boolean }>('auth', authMode, { email, password, name: data.get('name') });
      setNotice(result.signupPreview ? 'Local test account created. Sign in to continue.' : (staffPilot ? 'Account created. Sign in to verify your email and request team access.' : otpRequired ? 'Account created. Verify your email with a link or code before continuing.' : 'Account created. Sign in to complete your access request.'));
      setMode('sign-in');
      if (staffPilot) await refresh();
    } else if (authMode === 'forgot-password') {
      await api('auth', authMode, { email });
      setNotice('If this address has an account, a reset link will arrive shortly.');
    } else if (authMode === 'reset-password') {
      await api('auth', authMode, { token: resetToken, newPassword: password });
      setMode('sign-in'); setNotice('Your password has been reset. Sign in with your new password.');
      await refresh();
    } else {
      await api('auth', authMode, { email, password });
      await refresh();
    }
  }

  const emailCodeForm = <form className="fields" onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const send = submitter?.getAttribute('value') === 'send-code';
    const address = form.elements.namedItem('email');
    if (!(address instanceof HTMLInputElement) || !address.reportValidity()) return;
    const data = new FormData(form);
    const email = address.value.trim();
    if (!emailSchema.safeParse(email).success) { setError('Enter a valid email address.'); return; }
    void run(async () => {
      if (send) {
        await api('auth', 'send-email-code', { email });
        setNotice('If this address is eligible, check your inbox for a verification code.');
      } else {
        await api('auth', 'verify-email-code', { email, otp: data.get('otp') });
        await refresh();
        setNotice('Email verified. Sign in if prompted.');
      }
    });
  }}>
    <label>{t('Email address')}<input name="email" defaultValue={status?.email} readOnly={!!status?.email} type="email" autoComplete="email" required /></label>
    <button className="subtle" type="submit" value="send-code" formNoValidate disabled={busy}>{t('Send email code')}</button>
    <label>{t('Verification code')}<input name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4,10}" required /></label>
    <button type="submit" disabled={busy}>{t('Verify code')}</button>
  </form>;

  const brand = <div className="nqt-brand"><img className="nqt-brand-logo" src="/nqt-brand-logo.png" alt=""/><div className="nqt-brand-copy"><span className="nqt-brand-name">Niche of Truth</span><span className="nqt-brand-tagline">{t("Guide to Salvation")}</span></div></div>;
  const accountActions = <div className="header-actions">
    <label className="nqt-language"><span aria-hidden="true">🌐</span><select aria-label={t('Language')} value={locale} onChange={event => setLocale(event.target.value as Locale)}>
      {locales.map(code => <option key={code} value={code}>{languageNames[code]}</option>)}
    </select></label>{status && <button className="subtle" disabled={busy} onClick={() => void run(async () => {
    localStorage.removeItem('nqt-owner'); sessionStorage.removeItem('nqt-open-ref'); await stopAlerts().catch(()=>{}); await api('auth', 'sign-out', {}); setView('home'); setChallenge(undefined); setStatus(null); setMode('sign-in'); setPublicHome(true);
  })}>{t("Sign out")}</button>}</div>;
  let dashboard = false;
  let content: ReactNode;
  const privileged = status?.role === 'ADMIN' || status?.role === 'SUPER_ADMIN';
  const canViewSite = privileged || status?.permissions.some(permission => ['feedback.read','guides.read','guides.manage'].includes(permission));
  if (status === undefined) content = <p role="status">{t("Checking your session…")}</p>;
  else if (!status && publicHome && !isSignupPreview && authMode === 'sign-in') {
    content = <><QuranScreen view="quran-register" publicIntake/><div className="actions nqt-public-actions"><button className="subtle" onClick={()=>{setPublicHome(false);setError('');}}>{t('Sign in')}</button>{<div className="nqt-public-signup"><span>{t("Don't have an account?")}</span> <button type="button" className="subtle nqt-signup-link" onClick={()=>{setPublicHome(false);setMode('sign-up');setError('');}}>{t("Sign up here")}</button></div>}</div></>;
  } else if (!status || authMode === 'reset-password') {
    const title: Record<Mode, string> = { 'sign-in': 'Sign in', 'sign-up': 'Sign up / Request access', 'forgot-password': 'Forgot password', 'reset-password': 'Choose a new password' };
    content = <>
      <h1>{t(title[authMode])}</h1>
      {isSignupPreview && <p>{t('This preview uses temporary test accounts. Password recovery requires the full app.')}</p>}
      <form className="fields" onSubmit={handle(credentials)} key={authMode}>
        {authMode === 'sign-up' && <label>{t("Full name")}<input name="name" autoComplete="name" maxLength={160} required /></label>}
        {authMode !== 'reset-password' && <label>{t("Email address")}<input name="email" type="email" autoComplete="email" required /></label>}
        {authMode !== 'forgot-password' && <label>{t("Password")}<span className="nqt-password"><input name="password" type={showPassword ? "text" : "password"} minLength={authMode === 'sign-in' ? 1 : authMode === 'sign-up' ? 8 : 12} maxLength={128} autoComplete={authMode === 'sign-in' ? 'current-password' : 'new-password'} required /><button type="button" className="subtle" aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{t(showPassword ? "Hide" : "Show")}</button></span>{authMode === 'reset-password' && <small>{t("At least 12 characters. A memorable passphrase works well.")}</small>}</label>}
        {authMode === 'reset-password' && <label>{t("Confirm password")}<input name="confirm" type="password" autoComplete="new-password" required /></label>}
        <button disabled={busy} type="submit">{t(authMode === 'forgot-password' ? 'Send reset link' : title[authMode])}</button>
      </form>
      <div className="actions">
        {authMode !== 'sign-in' && <button className="subtle" onClick={() => { setMode('sign-in'); setError(''); }}>{t("Back to sign in")}</button>}
        {staffPilot && authMode === 'sign-in' && <>
          <div className="nqt-auth-access">{t("Don't have an account?")} <button type="button" className="subtle nqt-signup-link" onClick={()=>{setError('');setNotice('');setMode('sign-up')}}>{t("Request access")}</button></div>
          <button className="subtle" onClick={()=>{setError('');setNotice('');setMode('forgot-password')}}>{t("Forgot password?")}</button>
        </>}
        {staffPilot && authMode === 'sign-in' && <button className="subtle" onClick={()=>{setPublicHome(true);setError('');}}>{t("Back to homepage")}</button>}
        {!staffPilot && authMode === 'sign-in' && <>{!isSignupPreview&&<button className="subtle" onClick={()=>{setPublicHome(true);setError('');}}>{t("Request a free Quran")}</button>}<button className="subtle" onClick={() => setMode('sign-up')}>{t("Sign up / Request access")}</button>{!isSignupPreview && <button className="subtle" onClick={() => setMode('forgot-password')}>{t("Forgot password")}</button>}</>}
      </div>
      {authMode === 'sign-in' && !isSignupPreview && (staffPilot || otpRequired) && <details><summary>{t("Resend verification email")}</summary><form className="fields" onSubmit={handle(async data => {
        await api('auth', 'resend-email', { email: data.get('email') }); setNotice('If this address is eligible, a verification email will arrive shortly.');
      })}><label>{t("Email address")}<input name="email" type="email" autoComplete="email" required /></label><button disabled={busy}>{t("Send verification email")}</button></form></details>}
      {authMode === 'sign-in' && !isSignupPreview && (staffPilot || otpRequired) && <details><summary>{t('Verify with an email code')}</summary>{emailCodeForm}</details>}
    </>;
  } else if (!status.signupPreview && (((staffPilot || otpRequired) && !status.emailVerified) || (status.registered && !status.emailBound))) {
    content = <><h1>{t("Verify your email address")}</h1><p>{t("Your verified email must match your access request. Check your inbox or contact an administrator if your address has changed.")}</p>
      {!status.emailVerified && <>{emailCodeForm}
      {staffPilot && <button className="subtle" disabled={busy} onClick={()=>void run(async()=>{
        await api('auth','resend-email',{email:status.email});
        setNotice('Check your inbox for a verification link.');
      })}>{t("Send verification link")}</button>}</>}
      <button className="subtle" onClick={() => void run(refresh)} disabled={busy}>{t("Check status")}</button></>;
  } else if (!status.registered) {
    content = <><h1>{t("Join us")}</h1><form className="fields grid nqt-join" onSubmit={handle(async (data, form) => {
      const fields: Record<string, string | number> = {};
      for (const [name, field] of Object.entries(appConfig.fields)) {
        const value = String(data.get(name) ?? '').trim();
        if (value) fields[name] = field.type === 'number' ? Number(value) : value;
      }
      fields.mobile = `${data.get('dialCode') ?? ''}${String(data.get('mobile') ?? '').replace(/[\s()-]/g, '')}`;
      if (sameWhatsApp) fields.whatsapp = fields.mobile;
      const request = registrationSchema(appConfig).omit({requestedRole:true}).safeParse({ fields,
        noticeVersion: appConfig.noticeVersion, locale, consent: data.get('consent') === 'on' });
      if (!request.success) {
        const errors: Record<string, string> = {};
        for (const issue of request.error.issues) {
          const [group, field] = issue.path;
          if (group !== 'fields' || typeof field !== 'string' || !Object.hasOwn(appConfig.fields, field)) continue;
          const kind = appConfig.fields[field].type;
          errors[field] = fields[field] === undefined ? 'This field is required.'
            : kind === 'tel' ? 'Start with + and the country code, followed by the phone number.'
            : kind === 'number' ? 'Enter a valid whole number.' : 'Check the length and format of this field.';
        }
        setFieldErrors(errors);
        const first = Object.keys(errors)[0];
        if (!first) throw new Error('invalid_input');
        const field = form.elements.namedItem(first);
        if (field instanceof HTMLElement) field.focus();
        return;
      }
      setFieldErrors({});
      await api('uam', 'register', request.data); await refresh();
    })}>
      <label className="wide">{t('Full name')}<input name="fullName" defaultValue={status.name ?? ''} autoComplete="name" required maxLength={160}/>{fieldErrors.fullName && <small className="error">{t(fieldErrors.fullName)}</small>}</label>
      {status.email && <p className="wide nqt-identity">{status.email}</p>}
      <label className="wide">{t('Mobile number')}<span className="nqt-phone"><select name="dialCode" aria-label={t("Country code")} defaultValue="+91">{['+91','+971','+973','+966','+968','+974','+965','+1','+44','+'].map(code => <option key={code} value={code}>{code === '+' ? t('Other +') : code}</option>)}</select><input name="mobile" type="tel" autoComplete="tel-national" required placeholder={t("Mobile number")}/></span>{fieldErrors.mobile && <small className="error">{t(fieldErrors.mobile)}</small>}</label>
      <label className="check wide"><input type="checkbox" checked={sameWhatsApp} onChange={e => setSameWhatsApp(e.target.checked)}/>{t('Same number for WhatsApp')}</label>
      {!sameWhatsApp && <label className="wide">{t('WhatsApp number')}<input name="whatsapp" type="tel" placeholder="+91…" required/>{fieldErrors.whatsapp && <small className="error">{t(fieldErrors.whatsapp)}</small>}</label>}
      <label>{t('Location')}<input name="location" required maxLength={160} placeholder={t("Town / Village")}/></label>
      <label>{t('District')}<select name="district" required defaultValue=""><option value="" disabled>{t('Select district')}</option>{districts.map(d => <option key={d} value={d}>{t(d)}</option>)}</select></label>

      <fieldset className="wide"><legend>{t("Privacy notice")}</legend><details><summary>{t("Privacy notice")}</summary><p>{t(appConfig.notice)}</p></details><label className="check"><input type="checkbox" name="consent" required /> {t("I consent to use of these details for this access request.")}</label></fieldset>
      <button className="wide" disabled={busy}>{t("Submit access request")}</button>
    </form></>;
  } else if (otpRequired && ((!status.signupPreview && status.state === 'PENDING' && !status.mobileVerified) || (status.active && privileged && !status.stepUp))) {
    const purpose = status.active ? 'stepup' : 'mobile';
    content = <>
      <h1>{t(purpose === 'mobile' ? 'Verify your mobile number' : 'Verify administrative access')}</h1>
      <p>{t("We’ll send a one-time code to your registered mobile number.")}</p>
      <button className="subtle" disabled={busy} onClick={() => void run(async () => {
        const result = await api<{ challenge: string }>('uam', 'send-code', { purpose });
        setChallenge(result.challenge); setNotice('Verification code sent.');
      })}>{t(challenge ? 'Send a new code' : 'Send verification code')}</button>
      {challenge && <form className="fields" onSubmit={handle(async data => {
        await api('uam', 'check-code', { purpose, challenge, code: data.get('code') }); setChallenge(undefined); await refresh();
      })}><label>{t("Verification code")}<input name="code" inputMode="numeric" autoComplete="one-time-code" required /></label><button disabled={busy}>{t("Verify code")}</button></form>}
    </>;
  } else if (!status.active) {
    const state = status.state === 'PENDING' ? 'Pending approval' : status.state === 'REJECTED' ? 'Request declined' : status.state === 'SUSPENDED' ? 'Account suspended' : 'Account deactivated';
    content = <><h1>{t(state)}</h1><p>{t(status.signupPreview ? 'Local signup test complete. This test account has no application access.' : status.state === 'PENDING' ? (otpRequired ? 'Your email and mobile are verified. A reviewer will decide your access request.' : 'Your access request is pending administrator approval.') : 'Contact an administrator for help with your access.')}</p><button disabled={busy} onClick={() => void run(refresh)}>{t("Check status")}</button></>;
  } else {
    dashboard = true;
    content = <Dashboard brand={brand} accountActions={accountActions} role={status.role} permissions={status.permissions} privileged={privileged} canViewSite={!!canViewSite} view={view} setView={setView} busy={busy} refresh={() => void run(refresh)} />;
  }

  return <>{!dashboard && <header className={status?.active ? 'nqt-brand-header' : 'nqt-brand-header nqt-brand-public'}>{brand}<img className="nqt-header-book" src="/nqt-quran.png" alt=""/>{accountActions}</header>}<main className={status?.active ? 'panel large' : 'panel'}>
        {status !== undefined && <InstallCard/>}
        {error && <p className="error" role="alert">{t(error)}</p>}{notice && <p role="status">{t(notice)}</p>}{content}
  </main></>;
}

const languageNames: Record<Locale, string> = { en: 'English', hi: 'हिन्दी', ml: 'മലയാളം', ar: 'العربية' };

function App() {
  const [locale, setLocale] = useState<Locale>(() => {
    const requested = params.get('lang');
    let saved: string | null = null;
    try { saved = localStorage.getItem('uam.locale'); } catch { /* Locale selection still works in memory. */ }
    return locales.find(code => code === requested) ?? locales.find(code => code === saved) ?? 'en';
  });
  useEffect(() => {
    document.documentElement.lang = locale;
    const url = new URL(window.location.href);
    if (url.searchParams.has('lang') && url.searchParams.get('lang') !== locale) {
      url.searchParams.set('lang', locale);
      history.replaceState(history.state, '', url);
    }
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    try { localStorage.setItem('uam.locale', locale); } catch { /* Storage can be disabled. */ }
  }, [locale]);
  useEffect(() => {
    function syncLanguage(event: StorageEvent) {
      if (event.key !== 'uam.locale') return;
      const next = locales.find(code => code === event.newValue);
      if (next) setLocale(next);
    }
    window.addEventListener('storage', syncLanguage);
    return () => window.removeEventListener('storage', syncLanguage);
  }, []);
  return <LocaleContext.Provider value={locale}><AccessApp setLocale={setLocale} /></LocaleContext.Provider>;
}

createRoot(document.getElementById('root')!).render(<App />);
if ('serviceWorker' in navigator) window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}); });
