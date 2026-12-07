import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { appConfig } from '../../../integrations/niche-of-truth/config.ts';
import { email as emailSchema, registrationSchema, type Role, type State } from '../../../packages/uam-contracts/index.ts';
import { api, message } from './client.ts';
import { Admin } from './admin.tsx';
import { LocaleContext, locales, useLocale, type Locale } from './locale.ts';
import './style.css';

type Status = { registered: boolean; emailVerified: boolean; emailBound: boolean; mobileVerified: boolean; state?: State; role?: Role; active: boolean; permissions: string[]; stepUp: boolean; signupPreview?: boolean };
type SignedOutPreview = { authenticated: false; signupPreview: true };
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
  const [mode, setMode] = useState<Mode>(resetToken ? 'reset-password' : invitationFromLink ? 'sign-up' : 'sign-in');
  const authMode = isSignupPreview && (mode === 'forgot-password' || mode === 'reset-password') ? 'sign-in' : mode;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [challenge, setChallenge] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [view, setView] = useState(params.get('view') === 'site' ? 'site' : 'people');

  async function refresh() {
    try {
      const result = await api<Status | SignedOutPreview>('uam', 'status');
      setIsSignupPreview(result.signupPreview === true);
      setStatus('authenticated' in result ? null : result);
    }
    catch (fault) {
      if (fault instanceof Error && fault.message === 'sign_in_required') setStatus(null);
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
    if ((authMode === 'sign-up' || authMode === 'reset-password') && password !== data.get('confirm')) {
      setError('The passwords must match.'); return;
    }
    if (authMode === 'sign-up') {
      const result = await api<{ signupPreview?: boolean }>('auth', authMode, { email, password, name: data.get('name') });
      setNotice(result.signupPreview ? 'Local test account created. Sign in to continue.' : 'Account created. Verify your email with a link or code before continuing.');
      setMode('sign-in');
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
    <label>{t('Email address')}<input name="email" type="email" autoComplete="email" required /></label>
    <button className="subtle" type="submit" value="send-code" formNoValidate disabled={busy}>{t('Send email code')}</button>
    <label>{t('Verification code')}<input name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4,10}" required /></label>
    <button type="submit" disabled={busy}>{t('Verify code')}</button>
  </form>;

  let content: ReactNode;
  const privileged = status?.role === 'ADMIN' || status?.role === 'SUPER_ADMIN';
  const canViewSite = privileged || status?.permissions.some(permission => ['feedback.read','guides.read','guides.manage'].includes(permission));
  if (status === undefined) content = <p role="status">{t("Checking your session…")}</p>;
  else if (!status || authMode === 'reset-password') {
    const title: Record<Mode, string> = { 'sign-in': 'Sign in', 'sign-up': 'Request access', 'forgot-password': 'Forgot password', 'reset-password': 'Choose a new password' };
    content = <>
      <h1>{t(title[authMode])}</h1>
      {isSignupPreview && <p>{t('This preview uses temporary test accounts. Password recovery requires the full app.')}</p>}
      <form className="fields" onSubmit={handle(credentials)} key={authMode}>
        {authMode === 'sign-up' && <label>{t("Full name")}<input name="name" autoComplete="name" maxLength={160} required /></label>}
        {authMode !== 'reset-password' && <label>{t("Email address")}<input name="email" type="email" autoComplete="email" required /></label>}
        {authMode !== 'forgot-password' && <label>{t("Password")}<input name="password" type="password" minLength={authMode === 'sign-in' ? 1 : 12} maxLength={128} autoComplete={authMode === 'sign-in' ? 'current-password' : 'new-password'} required /></label>}
        {(authMode === 'sign-up' || authMode === 'reset-password') && <label>{t("Confirm password")}<input name="confirm" type="password" autoComplete="new-password" required /></label>}
        <button disabled={busy} type="submit">{t(authMode === 'forgot-password' ? 'Send reset link' : title[authMode])}</button>
      </form>
      <div className="actions">
        {authMode !== 'sign-in' && <button className="subtle" onClick={() => { setMode('sign-in'); setError(''); }}>{t("Back to sign in")}</button>}
        {authMode === 'sign-in' && <><button className="subtle" onClick={() => setMode('sign-up')}>{t("Request access")}</button>{!isSignupPreview && <button className="subtle" onClick={() => setMode('forgot-password')}>{t("Forgot password")}</button>}</>}
      </div>
      {authMode === 'sign-in' && !isSignupPreview && <details><summary>{t("Resend verification email")}</summary><form className="fields" onSubmit={handle(async data => {
        await api('auth', 'resend-email', { email: data.get('email') }); setNotice('If this address is eligible, a verification email will arrive shortly.');
      })}><label>{t("Email address")}<input name="email" type="email" autoComplete="email" required /></label><button disabled={busy}>{t("Send verification email")}</button></form></details>}
      {authMode === 'sign-in' && !isSignupPreview && <details><summary>{t('Verify with an email code')}</summary>{emailCodeForm}</details>}
    </>;
  } else if (!status.signupPreview && (!status.emailVerified || (status.registered && !status.emailBound))) {
    content = <><h1>{t("Verify your email address")}</h1><p>{t("Your verified email must match your access request. Check your inbox or contact an administrator if your address has changed.")}</p>
      {!status.emailVerified && emailCodeForm}
      <button className="subtle" onClick={() => void run(refresh)} disabled={busy}>{t("Check status")}</button></>;
  } else if (!status.registered) {
    content = <><h1>{t("Complete your access request")}</h1><form className="fields grid" onSubmit={handle(async (data, form) => {
      const fields: Record<string, string | number> = {};
      for (const [name, field] of Object.entries(appConfig.fields)) {
        const value = String(data.get(name) ?? '').trim();
        if (value) fields[name] = field.type === 'number' ? Number(value) : value;
      }
      const request = registrationSchema(appConfig).safeParse({ fields, requestedRole: data.get('requestedRole'),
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
      {Object.entries(appConfig.fields).map(([name, field]) => {
        const error = fieldErrors[name];
        const hint = field.type === 'tel' ? `${name}-hint` : undefined;
        const props = { name, required: field.required, 'aria-invalid': !!error,
          'aria-describedby': error ? `${name}-error` : hint };
        return <label key={name}>{t(field.label)}{field.type === 'textarea'
          ? <textarea {...props} rows={3} /> : <input {...props} type={field.type} />}
          {error ? <small id={`${name}-error`} role="alert" className="error">{t(error)}</small>
            : hint && <small id={hint}>{t('Start with + and the country code, followed by the phone number.')}</small>}
        </label>;
      })}
      <label>{t("Requested role")}<select name="requestedRole">{appConfig.requestableRoles.map(role => <option key={role} value={role}>{t(role)}</option>)}</select></label>
      <fieldset className="wide"><legend>{t("Privacy notice")}</legend><p>{t(appConfig.notice)}</p><label className="check"><input type="checkbox" name="consent" required /> {t("I consent to use of these details for this access request.")}</label></fieldset>
      <button disabled={busy}>{t("Submit access request")}</button>
    </form></>;
  } else if ((!status.signupPreview && status.state === 'PENDING' && !status.mobileVerified) || (status.active && privileged && !status.stepUp)) {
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
    content = <><h1>{t(state)}</h1><p>{t(status.signupPreview ? 'Local signup test complete. This test account has no application access.' : status.state === 'PENDING' ? 'Your email and mobile are verified. A reviewer will decide your access request.' : 'Contact an administrator for help with your access.')}</p><button disabled={busy} onClick={() => void run(refresh)}>{t("Check status")}</button></>;
  } else {
    content = <>
      <h1>{t(privileged ? 'Administration' : 'Access approved')}</h1>
      {privileged && canViewSite && <nav aria-label={t("Administration")} className="actions">
        <button className="subtle" aria-pressed={view === 'people'} onClick={() => setView('people')}>{t("People and permissions")}</button>
        <button className="subtle" aria-pressed={view === 'site'} onClick={() => setView('site')}>{t("Feedback and guides")}</button>
        <button className="subtle" disabled={busy} onClick={() => void run(refresh)}>{t("Check session")}</button>
      </nav>}
      {(privileged || canViewSite) && <Admin key={view} view={!privileged ? 'site' : view} role={status.role} permissions={status.permissions} />}
    </>;
  }

  return <><header><span>{appConfig.name}</span><div className="header-actions">
    <label>{t('Language')}<select value={locale} onChange={event => setLocale(event.target.value as Locale)}>
      {locales.map(code => <option key={code} value={code}>{languageNames[code]}</option>)}
    </select></label>{status && <button className="subtle" disabled={busy} onClick={() => void run(async () => {
    await api('auth', 'sign-out', {}); setChallenge(undefined); setStatus(null); setMode('sign-in');
  })}>{t("Sign out")}</button>}</div></header><main className={status?.active ? 'panel large' : 'panel'}>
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
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    try { localStorage.setItem('uam.locale', locale); } catch { /* Storage can be disabled. */ }
  }, [locale]);
  return <LocaleContext.Provider value={locale}><AccessApp setLocale={setLocale} /></LocaleContext.Provider>;
}

createRoot(document.getElementById('root')!).render(<App />);
