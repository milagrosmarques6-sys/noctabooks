// Client-side Web Push API integration backed by /sw-push.js for Noctabooks
import type { AppNotification } from '../types';

export const PENDING_SW_PUSH_KEY = 'pending_sw_push_notifications';
const PUSH_SW_URL = '/sw-push.js';
const PUSH_SW_SCOPE = '/sw-push-scope/';

export interface SwPushNotificationRecord extends AppNotification {
  targetEmail?: string;
  critical?: boolean;
  createdAt?: string;
}

export interface PushDeviceInfo {
  deviceId: string;
  deviceLabel: string;
  providerHost: string;
  updatedAt: string;
  isCurrent: boolean;
}

export function getClientDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Navegador Web';
  const ua = navigator.userAgent.toLowerCase();
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('firefox/')
      ? 'Firefox'
      : ua.includes('chrome/') && !ua.includes('edg/')
        ? 'Chrome'
        : ua.includes('safari/') && !ua.includes('chrome/')
          ? 'Safari'
          : 'Navegador Web';
  const osName = ua.includes('iphone')
    ? 'iPhone'
    : ua.includes('ipad')
      ? 'iPad'
      : ua.includes('android')
        ? 'Android'
        : ua.includes('windows')
          ? 'Windows'
          : ua.includes('mac os') || ua.includes('macintosh')
            ? 'macOS'
            : ua.includes('linux')
              ? 'Linux'
              : 'Dispositivo';
  return `${browser} · ${osName}`;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export type PushSubscribeReason =
  | 'success'
  | 'iframe_or_incognito'
  | 'blocked_browser'
  | 'unsupported'
  | 'server_error';

export const IFRAME_OR_INCOGNITO_PUSH_MESSAGE =
  'Para activar las notificaciones en tu dispositivo, abrí Noctabooks desde el enlace público en Chrome/Safari (fuera de modo incógnito).';

export function isInsidePreviewIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function detectLikelyIncognito(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    if ('storage' in navigator && typeof navigator.storage.estimate === 'function') {
      const estimate = await navigator.storage.estimate();
      // Chrome/Edge Incognito caps temporary storage quota aggressively (< 400 MB)
      if (typeof estimate.quota === 'number' && estimate.quota > 0 && estimate.quota < 400 * 1024 * 1024) {
        return true;
      }
    }
  } catch {
    // Ignore storage estimate failure
  }
  return false;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

async function waitForActiveWorker(reg: ServiceWorkerRegistration): Promise<ServiceWorkerRegistration> {
  if (reg.active) return reg;
  const worker = reg.installing || reg.waiting;
  if (!worker) return reg;

  await new Promise<void>((resolve) => {
    const timeout = window.setTimeout(resolve, 4000);
    const onStateChange = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        window.clearTimeout(timeout);
        worker.removeEventListener('statechange', onStateChange);
        resolve();
      }
    };
    worker.addEventListener('statechange', onStateChange);
  });
  return reg;
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const existingRegs = await navigator.serviceWorker.getRegistrations();
    const existingPushReg = existingRegs.find((r) => {
      const scriptUrl = r.active?.scriptURL || r.installing?.scriptURL || r.waiting?.scriptURL || '';
      return scriptUrl.endsWith('/sw-push.js') || r.scope.endsWith(PUSH_SW_SCOPE);
    });
    if (existingPushReg) {
      return await waitForActiveWorker(existingPushReg);
    }

    const reg = await navigator.serviceWorker.register(PUSH_SW_URL, {
      scope: PUSH_SW_SCOPE,
      type: 'classic',
    });
    return await waitForActiveWorker(reg);
  } catch {
    try {
      return await navigator.serviceWorker.ready;
    } catch {
      return null;
    }
  }
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (!isWebPushSupported()) return null;
  try {
    const pushReg = await registerPushServiceWorker();
    if (pushReg) {
      const sub = await pushReg.pushManager.getSubscription();
      if (sub) return sub;
    }
    const allRegs = await navigator.serviceWorker.getRegistrations();
    for (const r of allRegs) {
      const sub = await r.pushManager.getSubscription();
      if (sub) return sub;
    }
    return null;
  } catch {
    return null;
  }
}

export async function syncPushSubscriptionEmail(userEmail?: string): Promise<void> {
  const cleanEmail = (userEmail || '').trim().toLowerCase();
  if (!cleanEmail || !isWebPushSupported() || Notification.permission !== 'granted') return;
  try {
    const sub = await getActivePushSubscription();
    if (!sub) return;
    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        userEmail: cleanEmail,
        deviceLabel: getClientDeviceLabel(),
      }),
    });
  } catch {
    // Non-blocking sync
  }
}

export async function subscribeToWebPush(userEmail?: string): Promise<{
  ok: boolean;
  message: string;
  subscribed: boolean;
  reason?: PushSubscribeReason;
}> {
  const inIframe = isInsidePreviewIframe();
  const likelyIncognito = await detectLikelyIncognito();

  if (typeof window === 'undefined' || !('Notification' in window)) {
    if (inIframe || likelyIncognito) {
      return {
        ok: false,
        subscribed: false,
        reason: 'iframe_or_incognito',
        message: IFRAME_OR_INCOGNITO_PUSH_MESSAGE,
      };
    }
    return {
      ok: false,
      subscribed: false,
      reason: 'unsupported',
      message: 'Tu navegador no admite notificaciones web nativas. Podés usar las alertas sonoras y visuales dentro de la app.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  const wasDefault = permission === 'default';
  let autoDeniedQuickly = false;
  let requestThrew = false;

  if (permission === 'default') {
    const startedAt = Date.now();
    try {
      const result = await Notification.requestPermission();
      permission = result;
      if (result !== 'granted' && Date.now() - startedAt < 140) {
        // Browsers in incognito/private mode or sandboxed iframes auto-reject without UI prompt
        autoDeniedQuickly = true;
      }
    } catch {
      requestThrew = true;
      permission = Notification.permission;
    }
  }

  if (permission !== 'granted') {
    if (inIframe || likelyIncognito || autoDeniedQuickly || requestThrew) {
      return {
        ok: false,
        subscribed: false,
        reason: 'iframe_or_incognito',
        message: IFRAME_OR_INCOGNITO_PUSH_MESSAGE,
      };
    }

    return {
      ok: false,
      subscribed: false,
      reason: 'blocked_browser',
      message: wasDefault
        ? 'No se otorgó permiso para notificaciones. Si lo bloqueaste sin querer, podés habilitarlo desde el ícono junto a la dirección web.'
        : 'Las notificaciones están bloqueadas en Chrome/navegador. Seguí los 3 pasos simples o activá las alertas dentro de la app.',
    };
  }

  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    if (inIframe || likelyIncognito) {
      return {
        ok: false,
        subscribed: false,
        reason: 'iframe_or_incognito',
        message: IFRAME_OR_INCOGNITO_PUSH_MESSAGE,
      };
    }
    return {
      ok: true,
      subscribed: true,
      reason: 'success',
      message: 'Avisos locales activados en este navegador.',
    };
  }

  try {
    const keyRes = await fetch('/api/push/vapid-public-key');
    const keyData = (await keyRes.json()) as { publicKey?: string };
    if (!keyRes.ok || !keyData.publicKey) {
      return {
        ok: false,
        subscribed: false,
        reason: 'server_error',
        message: 'No se pudo obtener la clave pública del servidor Push.',
      };
    }

    const reg = await registerPushServiceWorker();
    if (!reg) {
      return {
        ok: false,
        subscribed: false,
        reason: inIframe || likelyIncognito ? 'iframe_or_incognito' : 'server_error',
        message:
          inIframe || likelyIncognito
            ? IFRAME_OR_INCOGNITO_PUSH_MESSAGE
            : 'No se pudo inicializar el servicio sw-push.js en este navegador.',
      };
    }

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey) as BufferSource,
      });
    }

    const subRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        userEmail: (userEmail || '').trim().toLowerCase(),
        deviceLabel: getClientDeviceLabel(),
      }),
    });

    if (!subRes.ok) {
      return {
        ok: false,
        subscribed: false,
        reason: 'server_error',
        message: 'No se pudo registrar la suscripción Push en el servidor.',
      };
    }

    return {
      ok: true,
      subscribed: true,
      reason: 'success',
      message: 'Web Push activo con sw-push.js. Recibirás avisos críticos incluso con la app cerrada.',
    };
  } catch {
    if (inIframe || likelyIncognito) {
      return {
        ok: false,
        subscribed: false,
        reason: 'iframe_or_incognito',
        message: IFRAME_OR_INCOGNITO_PUSH_MESSAGE,
      };
    }
    return {
      ok: false,
      subscribed: false,
      reason: 'iframe_or_incognito',
      message: IFRAME_OR_INCOGNITO_PUSH_MESSAGE,
    };
  }
}

export async function unsubscribeFromWebPush(): Promise<{ ok: boolean; message: string }> {
  try {
    const existing = await getActivePushSubscription();
    if (existing) {
      const endpoint = existing.endpoint;
      await existing.unsubscribe();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
    return { ok: true, message: 'Notificaciones Push desactivadas en este dispositivo.' };
  } catch {
    return { ok: false, message: 'No se pudo desactivar la suscripción Push.' };
  }
}

export async function sendTestWebPush(userEmail?: string): Promise<{
  ok: boolean;
  message: string;
}> {
  try {
    const sub = await getActivePushSubscription();
    if (!sub) {
      return {
        ok: false,
        message: 'Activá primero el permiso Push en este dispositivo.',
      };
    }
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userEmail: (userEmail || '').trim().toLowerCase(),
        endpoint: sub.endpoint,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; sentCount?: number; error?: string };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        message: data.error || 'No se pudo entregar el aviso de prueba a este dispositivo.',
      };
    }
    return {
      ok: true,
      message: 'Aviso de prueba enviado a través de sw-push.js.',
    };
  } catch {
    return { ok: false, message: 'Sin conexión para enviar la prueba Push.' };
  }
}

export async function dispatchWebPushAlert(params: {
  title: string;
  body: string;
  targetAudience: 'creator' | 'all' | 'user';
  targetEmail?: string;
  actorEmail?: string;
  type?: AppNotification['type'];
  critical?: boolean;
  notificationId?: string;
  tag?: string;
}): Promise<{ ok: boolean; sentCount?: number; error?: string }> {
  try {
    const res = await fetch('/api/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as { ok?: boolean; sentCount?: number; error?: string };
    if (!res.ok) {
      return { ok: false, error: data.error || 'Error enviando notificación Push.' };
    }
    return { ok: true, sentCount: data.sentCount ?? 0 };
  } catch {
    return { ok: false, error: 'Sin conexión para enviar Push.' };
  }
}

export async function fetchSubscribedPushDevices(userEmail?: string): Promise<{
  ok: boolean;
  devices: PushDeviceInfo[];
  error?: string;
}> {
  const cleanEmail = (userEmail || '').trim().toLowerCase();
  if (!cleanEmail) {
    return { ok: false, devices: [], error: 'Iniciá sesión para consultar tus dispositivos.' };
  }
  try {
    const activeSub = await getActivePushSubscription();
    const res = await fetch('/api/push/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userEmail: cleanEmail,
        currentEndpoint: activeSub?.endpoint || '',
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      devices?: PushDeviceInfo[];
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        devices: [],
        error: data.error || 'No se pudieron cargar los dispositivos suscritos.',
      };
    }
    return { ok: true, devices: data.devices ?? [] };
  } catch {
    return { ok: false, devices: [], error: 'Sin conexión para consultar dispositivos.' };
  }
}

export async function removeSubscribedPushDevice(
  userEmail: string,
  deviceId: string,
  isCurrentDevice: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const cleanEmail = userEmail.trim().toLowerCase();
  if (!cleanEmail || !deviceId) {
    return { ok: false, error: 'Datos inválidos para eliminar el dispositivo.' };
  }
  try {
    if (isCurrentDevice) {
      const existing = await getActivePushSubscription();
      if (existing) {
        await existing.unsubscribe().catch(() => {});
      }
    }
    const res = await fetch('/api/push/devices/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userEmail: cleanEmail, deviceId }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'No se pudo eliminar el dispositivo.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sin conexión para eliminar el dispositivo.' };
  }
}
