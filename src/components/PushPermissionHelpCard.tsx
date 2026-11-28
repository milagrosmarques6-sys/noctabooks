import React, { useEffect, useState } from 'react';
import {
  BellRing,
  Check,
  Copy,
  ExternalLink,
  Lock,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  IFRAME_OR_INCOGNITO_PUSH_MESSAGE,
  type PushSubscribeReason,
} from '../utils/pushNotifications';
import {
  getInAppAlertsEnabled,
  IN_APP_ALERTS_CHANGED_EVENT,
  setInAppAlertsEnabled,
  triggerInAppVisualAlert,
} from '../utils/inAppAlerts';

interface PushPermissionHelpCardProps {
  reason: PushSubscribeReason | null;
  statusMessage?: string | null;
  onRetryPush?: () => void;
}

export const PushPermissionHelpCard: React.FC<PushPermissionHelpCardProps> = ({
  reason,
  statusMessage,
  onRetryPush,
}) => {
  const [inAppActive, setInAppActive] = useState<boolean>(() => getInAppAlertsEnabled());
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const sync = () => setInAppActive(getInAppAlertsEnabled());
    window.addEventListener(IN_APP_ALERTS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(IN_APP_ALERTS_CHANGED_EVENT, sync);
  }, []);

  if (!reason || reason === 'success') {
    return null;
  }

  const publicUrl =
    typeof window !== 'undefined' ? window.location.href : 'https://noctabooks.app';

  const handleCopyPublicUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback ignored if clipboard unavailable
    }
  };

  const handleActivateInAppAlerts = () => {
    setInAppAlertsEnabled(true);
    setInAppActive(true);
    triggerInAppVisualAlert({
      title: 'Alertas sonoras y visuales activadas',
      detail: 'Mientras tanto recibirás avisos con sonido suave y tarjeta emergente dentro de Noctabooks.',
      type: 'goal',
      playSound: true,
    });
  };

  const handleDisableInAppAlerts = () => {
    setInAppAlertsEnabled(false);
    setInAppActive(false);
  };

  const handleTestInAppAlert = () => {
    triggerInAppVisualAlert({
      title: 'Prueba de alerta Noctabooks',
      detail: 'Así se verán y sonarán tus avisos de nuevos capítulos, respuestas y mensajes.',
      type: 'goal',
      playSound: true,
    });
  };

  return (
    <div className="rounded-xl border border-[#D4AF37]/35 bg-[#12090D] p-3.5 space-y-3">
      {reason === 'iframe_or_incognito' ? (
        <div className="space-y-2.5">
          <div className="flex items-start gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#5C1624] text-[#D4AF37]">
              <ExternalLink className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-semibold text-[#F5EFE6]">
                Vista previa o modo incógnito detectado
              </p>
              <p className="text-[11px] leading-relaxed text-[#E3D8CA]">
                {IFRAME_OR_INCOGNITO_PUSH_MESSAGE}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-[11px] font-semibold text-[#0B090A] hover:bg-[#E0BE4C]"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Abrir enlace público</span>
            </a>
            <button
              type="button"
              onClick={handleCopyPublicUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B161E] bg-[#0B090A] px-2.5 py-1.5 text-[11px] font-medium text-[#C9BFAF] hover:border-[#D4AF37]/50 hover:text-[#F5EFE6]"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-300">Enlace copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-[#D4AF37]" />
                  <span>Copiar enlace</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : reason === 'blocked_browser' ? (
        <div className="space-y-2.5">
          <div className="flex items-start gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-amber-400/40 bg-[#5C1624] text-[#D4AF37]">
              <Lock className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F5EFE6]">
                Cómo habilitar las notificaciones en Chrome (3 pasos)
              </p>
              <p className="text-[11px] text-[#C9BFAF]">
                {statusMessage ||
                  'El permiso fue bloqueado en el navegador. Desbloquealo así:'}
              </p>
            </div>
          </div>

          <ol className="space-y-2 rounded-lg border border-[#2B141A] bg-[#0B090A] p-2.5 text-[11px] text-[#E3D8CA]">
            <li className="flex items-start gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#5C1624] border border-[#D4AF37]/50 text-[10px] font-bold text-[#D4AF37]">
                1
              </span>
              <span className="pt-0.5 leading-snug">
                Tocá el ícono de{' '}
                <strong className="text-[#F5EFE6] inline-flex items-center gap-1">
                  <SlidersHorizontal className="w-3 h-3 text-[#D4AF37] inline" /> ajustes / candado
                </strong>{' '}
                junto a la dirección web (barra superior).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#5C1624] border border-[#D4AF37]/50 text-[10px] font-bold text-[#D4AF37]">
                2
              </span>
              <span className="pt-0.5 leading-snug">
                Ingresá en <strong className="text-[#F5EFE6]">Permisos</strong> →{' '}
                <strong className="text-[#F5EFE6]">Notificaciones</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#5C1624] border border-[#D4AF37]/50 text-[10px] font-bold text-[#D4AF37]">
                3
              </span>
              <span className="pt-0.5 leading-snug">
                Seleccioná <strong className="text-[#D4AF37]">Permitir</strong> y tocá{' '}
                {onRetryPush ? (
                  <button
                    type="button"
                    onClick={onRetryPush}
                    className="underline font-semibold text-[#D4AF37] hover:text-[#E8CF7B]"
                  >
                    reintentar Activar Push
                  </button>
                ) : (
                  <strong className="text-[#D4AF37]">Activar Push</strong>
                )}
                .
              </span>
            </li>
          </ol>
        </div>
      ) : (
        <p className="text-[11px] text-amber-300 leading-relaxed">
          {statusMessage ||
            'No se pudo activar Push nativo en este navegador en este momento.'}
        </p>
      )}

      {/* Fallback: In-app visual & sound alerts */}
      <div className="pt-2.5 border-t border-[#251116] flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Volume2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span className="text-[11px] font-medium text-[#F5EFE6]">
              Alertas sonoras y visuales dentro de la app (mientras tanto)
            </span>
          </div>
          {inAppActive && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/40 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 shrink-0">
              <Check className="w-2.5 h-2.5" />
              Activas
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!inAppActive ? (
            <button
              type="button"
              onClick={handleActivateInAppAlerts}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#5C1624] px-3 py-1.5 text-[11px] font-semibold text-[#F5EFE6] hover:bg-[#731D2E] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Activar alertas sonoras y visuales en la app</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleTestInAppAlert}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#0B090A] px-2.5 py-1.5 text-[11px] font-medium text-[#D4AF37] hover:bg-[#5C1624]/40"
              >
                <BellRing className="w-3 h-3" />
                <span>Probar alerta visual y sonido</span>
              </button>
              <button
                type="button"
                onClick={handleDisableInAppAlerts}
                className="inline-flex items-center gap-1 rounded-lg border border-[#3B161E] bg-[#0B090A] px-2.5 py-1.5 text-[11px] text-[#A89A8E] hover:text-[#F5EFE6]"
              >
                <VolumeX className="w-3 h-3" />
                <span>Pausar</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
