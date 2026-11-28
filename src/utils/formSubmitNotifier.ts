export interface FormSubmitNotificationParams {
  toEmail: string;
  title: string;
  detail: string;
  categoryLabel?: string;
  timeLabel?: string;
  senderName?: string;
  replyToEmail?: string;
}

export interface FormSubmitVerificationCodeParams {
  toEmail: string;
  code: string;
  purpose: 'register' | 'recover';
  nickname?: string;
}

export interface FormSubmitResult {
  ok: boolean;
  needsActivation?: boolean;
  error?: string;
}

let formSubmitFrameCounter = 0;

function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Envía datos reales a https://formsubmit.co/<destinatario> usando un <form> HTML oculto
 * con target apuntando a un <iframe> invisible, evitando bloqueos CORS de fetch en el navegador.
 */
export function submitHiddenFormToFormSubmit(
  toEmail: string,
  fields: Record<string, string>,
): Promise<FormSubmitResult> {
  const cleanRecipient = (toEmail || '').trim().toLowerCase();
  if (!isValidEmailAddress(cleanRecipient)) {
    return Promise.resolve({ ok: false, error: 'Ingresá un Gmail de destino válido.' });
  }

  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve({
      ok: false,
      error: 'El envío mediante formulario oculto requiere un navegador activo.',
    });
  }

  return new Promise<FormSubmitResult>((resolve) => {
    const frameName = `noctabooks_fs_iframe_${Date.now()}_${++formSubmitFrameCounter}`;

    const iframe = document.createElement('iframe');
    iframe.name = frameName;
    iframe.title = 'FormSubmit Hidden Relay';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.width = '0';
    iframe.height = '0';
    iframe.className = 'hidden';

    const form = document.createElement('form');
    form.method = 'POST';
    form.action = `https://formsubmit.co/${encodeURIComponent(cleanRecipient)}`;
    form.target = frameName;
    form.acceptCharset = 'UTF-8';
    form.className = 'hidden';

    const normalizedFields: Record<string, string> = {
      _template: 'table',
      _captcha: 'false',
      ...fields,
    };

    for (const [key, value] of Object.entries(normalizedFields)) {
      if (value === undefined || value === null) continue;
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = key;
      input.value = String(value);
      form.appendChild(input);
    }

    let settled = false;
    let cleanupTimer: number | undefined;
    let fallbackTimer: number | undefined;

    const cleanup = () => {
      if (cleanupTimer !== undefined) {
        window.clearTimeout(cleanupTimer);
      }
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
      form.remove();
      iframe.remove();
    };

    const finish = (result: FormSubmitResult) => {
      if (settled) return;
      settled = true;
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
      // Esperar brevemente antes de desmontar para permitir que cualquier redirección en el iframe concluya
      cleanupTimer = window.setTimeout(cleanup, 4000);
      resolve(result);
    };

    iframe.addEventListener(
      'load',
      () => {
        finish({ ok: true });
      },
      { once: true },
    );

    iframe.addEventListener(
      'error',
      () => {
        finish({
          ok: false,
          error: 'No se pudo completar el envío en el iframe oculto hacia FormSubmit.',
        });
      },
      { once: true },
    );

    fallbackTimer = window.setTimeout(() => {
      finish({ ok: true });
    }, 3200);

    try {
      document.body.appendChild(iframe);
      document.body.appendChild(form);
      HTMLFormElement.prototype.submit.call(form);
    } catch (err) {
      cleanup();
      resolve({
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Error al enviar el formulario oculto hacia FormSubmit.',
      });
    }
  });
}

export async function sendCreatorNotificationViaFormSubmit(
  params: FormSubmitNotificationParams,
): Promise<FormSubmitResult> {
  const cleanRecipient = (params.toEmail || '').trim().toLowerCase();
  if (!isValidEmailAddress(cleanRecipient)) {
    return { ok: false, error: 'Ingresá un Gmail de destino válido.' };
  }

  const safeTitle = params.title.trim() || 'Nueva notificación de Noctabooks';
  const safeDetail = params.detail.trim() || '';
  const safeCat = (params.categoryLabel || 'Aviso de Noctabooks').trim();
  const safeTime = (params.timeLabel || new Date().toLocaleString('es-AR')).trim();
  const safeSender = (params.senderName || 'Noctabooks Plataforma').trim();
  const safeReplyTo =
    params.replyToEmail && params.replyToEmail.includes('@')
      ? params.replyToEmail.trim().toLowerCase()
      : cleanRecipient;

  return submitHiddenFormToFormSubmit(cleanRecipient, {
    name: safeSender,
    email: safeReplyTo,
    _subject: `[Noctabooks] ${safeTitle}`,
    categoria: safeCat,
    titulo: safeTitle,
    detalle: safeDetail,
    fecha: safeTime,
    message: `${safeCat}: ${safeTitle}\n\n${safeDetail}\n\nFecha: ${safeTime}`,
  });
}

export async function sendVerificationCodeViaFormSubmitIframe(
  params: FormSubmitVerificationCodeParams,
): Promise<FormSubmitResult> {
  const cleanRecipient = (params.toEmail || '').trim().toLowerCase();
  if (!isValidEmailAddress(cleanRecipient)) {
    return { ok: false, error: 'Ingresá un correo de Gmail válido (@gmail.com).' };
  }

  const subject =
    params.purpose === 'recover'
      ? 'Tu código de recuperación de Noctabooks'
      : 'Tu código de verificación de Noctabooks';
  const message =
    params.purpose === 'recover'
      ? 'Ingresá este código único de 6 dígitos para crear una nueva contraseña en Noctabooks. Vence en 10 minutos.'
      : 'Ingresá este código único de 6 dígitos para confirmar tu correo y activar tu cuenta en Noctabooks. Vence en 10 minutos.';

  return submitHiddenFormToFormSubmit(cleanRecipient, {
    name: params.nickname?.trim() || 'Lector/a Nocturno/a',
    email: cleanRecipient,
    _subject: subject,
    Codigo: params.code,
    Mensaje: message,
    Validez: '10 minutos',
  });
}
