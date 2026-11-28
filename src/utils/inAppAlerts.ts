import type { AppNotification } from '../types';

export const IN_APP_ALERTS_STORAGE_KEY = 'noctabooks_in_app_alerts_enabled';
export const IN_APP_ALERTS_CHANGED_EVENT = 'noctabooks:in-app-alerts-changed';
export const IN_APP_VISUAL_ALERT_EVENT = 'noctabooks:visual-alert';

export interface InAppVisualAlertPayload {
  id: string;
  title: string;
  detail: string;
  type?: AppNotification['type'];
  playSound?: boolean;
}

export function getInAppAlertsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(IN_APP_ALERTS_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setInAppAlertsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(IN_APP_ALERTS_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage restriction
  }
  window.dispatchEvent(
    new CustomEvent<{ enabled: boolean }>(IN_APP_ALERTS_CHANGED_EVENT, {
      detail: { enabled },
    }),
  );
}

let sharedAlertAudioCtx: AudioContext | null = null;

export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAlertAudioCtx) {
      sharedAlertAudioCtx = new AudioCtx();
    }
    const ctx = sharedAlertAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 587.33, start: 0, duration: 0.16, peak: 0.08 }, // D5
      { freq: 880.0, start: 0.11, duration: 0.28, peak: 0.09 }, // A5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }
  } catch {
    // Ignore audio context block when browser prevents autoplay before gesture
  }
}

export function triggerInAppVisualAlert(payload: {
  title: string;
  detail: string;
  type?: AppNotification['type'];
  playSound?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  if (payload.playSound !== false) {
    playNotificationChime();
  }
  window.dispatchEvent(
    new CustomEvent<InAppVisualAlertPayload>(IN_APP_VISUAL_ALERT_EVENT, {
      detail: {
        id: `alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: payload.title,
        detail: payload.detail,
        type: payload.type,
        playSound: payload.playSound,
      },
    }),
  );
}
