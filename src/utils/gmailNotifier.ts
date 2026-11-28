import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseAppletConfig from '../../firebase-applet-config.json';

export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.send'] as const;

const oauthApp =
  getApps().find((a) => a.name === 'gmail-oauth') ??
  initializeApp(firebaseAppletConfig, 'gmail-oauth');

const oauthAuth = getAuth(oauthApp);

// Keep the Google OAuth access token strictly in memory (never localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let cachedConnectedEmail: string | null = null;
let isSigningIn = false;

export interface GmailSessionState {
  connected: boolean;
  email: string | null;
}

export function getGmailSessionState(): GmailSessionState {
  return {
    connected: Boolean(cachedAccessToken),
    email: cachedConnectedEmail,
  };
}

export function initGmailAuthListener(
  onChange: (state: GmailSessionState) => void,
): () => void {
  return onAuthStateChanged(oauthAuth, (firebaseUser) => {
    if (firebaseUser && cachedAccessToken) {
      cachedConnectedEmail = firebaseUser.email ?? cachedConnectedEmail;
      onChange({ connected: true, email: cachedConnectedEmail });
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      cachedConnectedEmail = firebaseUser?.email ?? null;
      onChange({ connected: false, email: null });
    }
  });
}

export async function connectCreatorGmail(
  loginHint?: string,
): Promise<{ email: string; accessToken: string }> {
  const provider = new GoogleAuthProvider();
  for (const scope of GMAIL_SCOPES) {
    provider.addScope(scope);
  }
  const params: Record<string, string> = { prompt: 'select_account' };
  if (loginHint && loginHint.includes('@')) {
    params.login_hint = loginHint.trim().toLowerCase();
  }
  provider.setCustomParameters(params);

  isSigningIn = true;
  try {
    const result = await signInWithPopup(oauthAuth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se recibió autorización de Gmail para enviar correos.');
    }
    cachedAccessToken = credential.accessToken;
    cachedConnectedEmail = result.user.email ?? loginHint ?? null;
    return {
      email: cachedConnectedEmail || '',
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function disconnectCreatorGmail(): Promise<void> {
  cachedAccessToken = null;
  cachedConnectedEmail = null;
  await signOut(oauthAuth).catch(() => {});
}

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function toBase64UrlUtf8(str: string): string {
  return toBase64Utf8(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeMimeHeader(value: string): string {
  return `=?UTF-8?B?${toBase64Utf8(value)}?=`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendCreatorNotificationViaGmail(params: {
  toEmail: string;
  title: string;
  detail: string;
  categoryLabel?: string;
  timeLabel?: string;
}): Promise<{ ok: boolean; expired?: boolean; error?: string }> {
  if (!cachedAccessToken) {
    return {
      ok: false,
      expired: true,
      error: 'Conectá tu Gmail de creadora para enviar notificaciones por correo.',
    };
  }

  const recipient = (cachedConnectedEmail || params.toEmail || '').trim().toLowerCase();
  if (!recipient || !recipient.includes('@')) {
    return { ok: false, error: 'Correo de destino no válido.' };
  }

  const safeTitle = params.title.trim() || 'Nueva notificación de Noctabooks';
  const safeDetail = params.detail.trim() || '';
  const safeCat = params.categoryLabel || 'Aviso de Noctabooks';
  const safeTime = params.timeLabel || new Date().toLocaleString('es-AR');

  const htmlBody = `
    <div style="background:#0B090A;color:#F5EFE6;padding:24px;font-family:Georgia,serif;border:1px solid #5C1624;border-radius:12px;max-width:600px;">
      <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#D4AF37;margin-bottom:8px;">
        Noctabooks · ${escapeHtml(safeCat)}
      </div>
      <h2 style="margin:0 0 12px 0;color:#F5EFE6;font-size:20px;">${escapeHtml(safeTitle)}</h2>
      <p style="margin:0 0 16px 0;color:#E3D8CA;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;">
        ${escapeHtml(safeDetail)}
      </p>
      <div style="border-top:1px solid #3B161E;padding-top:12px;font-family:Arial,sans-serif;font-size:11px;color:#9C8D80;">
        Registrado: ${escapeHtml(safeTime)} · Panel Exclusivo de Creadora Noctabooks
      </div>
    </div>
  `.trim();

  const mimeLines = [
    `To: ${recipient}`,
    `Subject: ${encodeMimeHeader(`[Noctabooks] ${safeTitle}`)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    toBase64Utf8(htmlBody),
  ];

  const raw = toBase64UrlUtf8(mimeLines.join('\r\n'));

  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cachedAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    });

    if (res.status === 401 || res.status === 403) {
      cachedAccessToken = null;
      return {
        ok: false,
        expired: true,
        error: 'La sesión de Gmail venció o requiere permiso de envío. Volvé a conectar tu Gmail.',
      };
    }

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return {
        ok: false,
        error: `Gmail respondió con error (${res.status}). ${errBody.slice(0, 120)}`,
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'No se pudo conectar con Gmail.',
    };
  }
}
