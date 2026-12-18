let pilotKey = '';
export async function api<T>(area: 'auth' | 'uam' | 'site', route: string, body?: unknown): Promise<T> {
  const send = () => fetch(`/api/${area}/${route}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(pilotKey ? {'X-NQT-Pilot':pilotKey} : {}) }, redirect: 'error',
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
  });
  let response = await send();
  if (response.status === 403 && (await response.clone().json().catch(()=>null))?.error === 'pilot_code_required') {
    pilotKey = window.prompt('Restricted pilot. Use fictional recipient data only. Enter team pilot code:')?.trim() ?? '';
    if (pilotKey) response = await send();
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error ?? 'service_unavailable');
  return result as T;
}

const messages: Record<string, string> = {
  pilot_code_required: 'Check the pilot code and reload.',
  pilot_restricted: 'Existing staff and Quran operations only.',
  sign_in_failed: 'Sign-in failed. Check your credentials and verify your email before trying again.',
  preview_sign_in_failed: 'Use an account created during this preview session. If the server restarted, request access again.',
  preview_password_reset_unavailable: 'Password recovery is unavailable in the local signup preview.',
  sign_in_required: 'Please sign in to continue.',
  step_up_required: 'Verify your phone again to continue with administrative actions.',
  invalid_code: 'The code is incorrect or expired. Check it or request a new code.',
  email_code_unavailable: 'Email codes are unavailable. Contact an administrator for help.',
  invalid_invitation: 'The invitation is invalid, expired, or tied to a different email.',
  invalid_transition: 'The account cannot move to that state. Refresh and check its verification status.',
  forbidden: 'Your role or scope does not allow this action.',
  try_again_later: 'Too many attempts. Wait before trying again.',
  invalid_input: 'Check the information you entered and try again.',
  last_super_admin: 'Another active Super Admin is required before changing this account.',
  auth_request_failed: 'The identity service could not complete the request. Check your details or request a new link.',
};

export function message(error: unknown) {
  return error instanceof Error && messages[error.message] || 'The service could not complete the request. Please try again.';
}
