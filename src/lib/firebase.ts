import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { UserProfile } from '../types.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

// Set explicit persistence with graceful fallback for iframe/restricted browsers
setPersistence(auth, browserLocalPersistence).catch(() => {
  setPersistence(auth, browserSessionPersistence).catch(() => {});
});

// Keep session access token strictly in JS memory (HttpOnly cookie handles refresh persistence)
let inMemorySessionToken: string | null = null;

export function setSessionToken(token: string | null) {
  inMemorySessionToken = token;
}

export function getSessionToken(): string | null {
  return inMemorySessionToken;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Try signing in instead.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method. Please sign in with email & password first.';
    case 'auth/weak-password':
      return 'Please choose a stronger password (at least 8 characters with letters and numbers).';
    case 'auth/user-disabled':
      return 'This account is temporarily unavailable. Please contact support.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In yet. Please add it under Firebase Console > Authentication > Authorized domains.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in window was closed before finishing.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Please allow pop-ups or sign in with email and password.';
    case 'auth/network-request-failed':
      return 'Network connection error. Please check your internet connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'This sign-in provider is not enabled in the Firebase console. Please use email and password instead.';
    default:
      return err instanceof Error ? err.message : 'Unable to complete sign-in. Please try again.';
  }
}

// 1. Real Backend Email/Password Registration
export async function registerAccount(payload: {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  countryCode: string;
  acceptTerms: boolean;
}): Promise<{
  user: UserProfile;
  emailVerificationSent: boolean;
  emailDeliveryConfigured: boolean;
}> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'vintora-web',
    },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data['error'] || 'Could not create your account.'));
  }
  if (typeof data['sessionToken'] === 'string') {
    setSessionToken(data['sessionToken']);
  }
  return {
    user: data['user'] as UserProfile,
    emailVerificationSent: Boolean(data['emailVerificationSent']),
    emailDeliveryConfigured: Boolean(data['emailDeliveryConfigured']),
  };
}

// 2. Real Backend Email/Password Login
export async function loginWithPassword(
  email: string,
  password: string,
): Promise<UserProfile> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'vintora-web',
    },
    body: JSON.stringify({ email, password }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data['error'] || 'Incorrect email or password.'));
  }
  if (typeof data['sessionToken'] === 'string') {
    setSessionToken(data['sessionToken']);
  }
  return data['user'] as UserProfile;
}

// 3. Real Google OAuth Sign-In + Backend Session Bridge
export async function signInWithGoogle(countryCode = 'US'): Promise<UserProfile> {
  const cred = await signInWithPopup(auth, googleAuthProvider);
  const idToken = await cred.user.getIdToken(true);
  const res = await fetch('/api/auth/google-session', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      'X-Requested-With': 'vintora-web',
    },
    body: JSON.stringify({ countryCode }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data['error'] || 'Could not complete Google sign-in.'));
  }
  if (typeof data['sessionToken'] === 'string') {
    setSessionToken(data['sessionToken']);
  }
  return data['user'] as UserProfile;
}

// 4. Restore active backend session (via HttpOnly cookie, in-memory token, or Firebase Google user)
export async function fetchActiveSession(): Promise<UserProfile | null> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'vintora-web',
  };
  if (inMemorySessionToken) {
    headers['Authorization'] = `Bearer ${inMemorySessionToken}`;
  } else if (auth.currentUser) {
    try {
      const fbToken = await auth.currentUser.getIdToken();
      headers['Authorization'] = `Bearer ${fbToken}`;
    } catch {
      // Fall through to cookie check
    }
  }
  try {
    const res = await fetch('/api/auth/session', {
      credentials: 'include',
      headers,
    });
    if (!res.ok) return null;
    const data = await parseJsonSafe(res);
    if (data['authenticated'] && data['user']) {
      return data['user'] as UserProfile;
    }
    return null;
  } catch {
    return null;
  }
}

// 5. Forgot Password
export async function resetPassword(email: string): Promise<{
  message: string;
  emailDeliveryConfigured: boolean;
}> {
  const res = await fetch('/api/auth/forgot-password', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'vintora-web',
    },
    body: JSON.stringify({ email: email.trim() }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data['error'] || 'Could not process password reset request.'));
  }
  return {
    message: String(data['message'] || 'If an account exists, reset instructions have been sent.'),
    emailDeliveryConfigured: Boolean(data['emailDeliveryConfigured']),
  };
}

// 6. Complete Password Reset with single-use token
export async function completePasswordReset(
  token: string,
  password: string,
  confirmPassword: string,
): Promise<string> {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'vintora-web',
    },
    body: JSON.stringify({ token, password, confirmPassword }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data['error'] || 'Could not reset password.'));
  }
  setSessionToken(null);
  return String(data['message'] || 'Password updated. Please sign in with your new password.');
}

// 7. Verify Email with single-use token
export async function verifyEmailWithToken(token: string): Promise<string> {
  const res = await fetch('/api/auth/verify-email', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'vintora-web',
    },
    body: JSON.stringify({ token }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data['error'] || 'Invalid or expired verification link.'));
  }
  return String(data['message'] || 'Your email address has been verified.');
}

// 8. Resend Verification Email
export async function resendVerificationEmail(): Promise<string> {
  const res = await authFetch('/api/auth/send-verification', { method: 'POST' });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(String(data['error'] || 'Unable to send verification email.'));
  }
  return String(data['message'] || 'Verification email sent.');
}

// 9. Logout (revoke backend DB session + clear cookie + clear memory + sign out Firebase)
export async function logOut(): Promise<void> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'vintora-web',
  };
  if (inMemorySessionToken) {
    headers['Authorization'] = `Bearer ${inMemorySessionToken}`;
  }
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers,
    });
  } catch {
    // Continue clearing client state even on network hiccup
  }
  setSessionToken(null);
  try {
    if (auth.currentUser) {
      await signOut(auth);
    }
  } catch {
    // ignore
  }
}

// 10. Authenticated Fetch Helper (supports DB session token, HttpOnly cookie, and Firebase Google token with 1x refresh retry)
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'vintora-web');
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (inMemorySessionToken) {
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  } else if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res = await fetch(input, { ...init, credentials: 'include', headers });

  // Retry once with a refreshed Firebase ID token if a Google session token expired
  if (res.status === 401 && !inMemorySessionToken && auth.currentUser) {
    try {
      const freshToken = await auth.currentUser.getIdToken(true);
      headers.set('Authorization', `Bearer ${freshToken}`);
      res = await fetch(input, { ...init, credentials: 'include', headers });
    } catch {
      // Return original 401 response
    }
  }
  return res;
}
