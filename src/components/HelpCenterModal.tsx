import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  HelpCircle,
  Inbox,
  LifeBuoy,
  Lock,
  MessageSquarePlus,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  HelpInboxCategory,
  HelpInboxMessage,
  PlatformConfig,
  UserAccount,
} from '../types';
import { RichLegalText } from '../utils/richText';

interface HelpCenterModalProps {
  open: boolean;
  user: UserAccount;
  isAuthenticated: boolean;
  platformConfig: PlatformConfig;
  userMessages: HelpInboxMessage[];
  onClose: () => void;
  onRequireAuth: () => void;
  onSendHelpMessage: (payload: {
    category: HelpInboxCategory;
    subject: string;
    message: string;
  }) => Promise<void> | void;
}

const FAQ_ITEMS = [
  {
    q: '¿Cómo funciona mi privacidad y quién ve mi nombre real o correo?',
    a: 'Tu nombre y apellido reales, tu correo de Gmail y tu contraseña se mantienen 100 % privados. Nunca aparecen en tu perfil público, obras, reseñas ni comentarios: los demás lectores y escritores solo ven tu apodo o seudónimo.',
  },
  {
    q: '¿Qué incluye el Premio Mensual de Noctabooks?',
    a: 'La obra ganadora de cada género recibe el sello dorado «Ganadora del Mes», ubicación destacada en Inicio durante el mes siguiente, 1 mes gratis de Noctabooks Plus y 3 días completos de promoción y difusión destacada en nuestras redes sociales oficiales.',
  },
  {
    q: '¿Cuáles son las normas estrictas para los comentarios?',
    a: 'Queda estrictamente prohibido hablar de sexo explícito o contenido sexual gráfico en comentarios, así como discriminación, racismo, homofobia, insultos, acoso, odio, spam, spoilers malintencionados e infracciones graves (zoofilia, incesto, abuso infantil). Cada mensaje cuenta con filtro automático y botón de «Denunciar comentario».',
  },
  {
    q: '¿Qué pasa con los libros, PDFs y tarjetas que guardo en Mi Biblioteca?',
    a: 'Tu biblioteca, archivos PDF/EPUB/DOCX/TXT importados, notas privadas y tarjetas de citas son completamente privados: solo vos podés verlos y descargarlos cuando quieras.',
  },
  {
    q: '¿Cómo creo y comparto tarjetas visuales de citas?',
    a: 'Dentro de cualquier capítulo en el Lector, seleccioná un párrafo o diálogo y tocá «Crear Tarjeta / Cita». Podés personalizar colores, tipografías, plantillas por género, formato y guardarla en «Mis Tarjetas».',
  },
  {
    q: '¿Cómo recupero mi contraseña si la olvidé?',
    a: 'En la ventana de «Iniciar sesión / Crear cuenta», tocá «¿Olvidaste tu contraseña?» o la pestaña «Recuperar clave», ingresá tu correo y tu fecha de nacimiento (+18) para definir una nueva contraseña segura.',
  },
];

const CATEGORY_OPTIONS: Array<{
  id: HelpInboxCategory;
  label: string;
  desc: string;
}> = [
  { id: 'mensaje', label: 'Mensaje directo', desc: 'Consulta o mensaje para la Creadora' },
  { id: 'funcion', label: 'Función o temática nueva', desc: 'Pedí una función, género o temática nueva' },
  { id: 'error', label: 'Reporte de fallo', desc: 'Contanos si algo falló o no cargó bien' },
  { id: 'colaboracion', label: 'Propuesta', desc: 'Alianza editorial, evento o difusión' },
];

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({
  open,
  user,
  isAuthenticated,
  platformConfig,
  userMessages,
  onClose,
  onRequireAuth,
  onSendHelpMessage,
}) => {
  const [tab, setTab] = useState<'faq' | 'buzon'>('faq');
  const [faqSearch, setFaqSearch] = useState('');
  const [category, setCategory] = useState<HelpInboxCategory>('mensaje');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) =>
        item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q),
    );
  }, [faqSearch]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSentSuccess(false);

    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }

    if (subject.trim().length < 3) {
      setFormError('Escribí un asunto breve de al menos 3 caracteres.');
      return;
    }

    if (message.trim().length < 10) {
      setFormError('Contanos un poco más de detalle (mínimo 10 caracteres).');
      return;
    }

    setSending(true);
    try {
      await onSendHelpMessage({
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubject('');
      setMessage('');
      setSentSuccess(true);
    } catch {
      setFormError('No se pudo enviar el mensaje. Intentá nuevamente.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-[#D4AF37]/40 bg-[#0B090A] shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#5C1624] bg-[#140F11]">
          <div>
            <div className="flex items-center gap-2 text-[#D4AF37] text-xs uppercase tracking-widest mb-1">
              <LifeBuoy className="w-4 h-4" />
              <span>Soporte Oficial · Pedidos y Propuestas</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EFE6]">
              Centro de Ayuda
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#C9BFAF] hover:text-[#F5EFE6]"
            aria-label="Cerrar Centro de Ayuda"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-6 py-3 border-b border-[#3B161E] bg-[#100B0D]">
          <button
            type="button"
            onClick={() => setTab('faq')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'faq'
                ? 'bg-[#D4AF37] text-[#0B090A]'
                : 'border border-[#3B161E] bg-[#140F11] text-[#C9BFAF] hover:border-[#D4AF37]/40'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Preguntas Frecuentes y Normas</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('buzon')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'buzon'
                ? 'bg-[#D4AF37] text-[#0B090A]'
                : 'border border-[#3B161E] bg-[#140F11] text-[#C9BFAF] hover:border-[#D4AF37]/40'
            }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>Pedidos y Propuestas ({userMessages.length})</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'faq' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#5C1624] bg-[#140F11] p-4">
                <div>
                  <p className="text-xs font-semibold text-[#F5EFE6]">
                    ¿Querés pedir una función o temática nueva, reportar un fallo o enviar una propuesta?
                  </p>
                  <p className="text-[11px] text-[#C9BFAF] mt-0.5">
                    Cada pedido, propuesta o mensaje llega directo al Panel de la Creadora con notificación instantánea.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('buzon')}
                  className="flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C]"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Ir a Pedidos y Propuestas</span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={faqSearch}
                  onChange={(e) => setFaqSearch(e.target.value)}
                  placeholder="Buscar en preguntas frecuentes..."
                  className="w-full rounded-xl border border-[#3B161E] bg-[#140F11] pl-10 pr-4 py-2.5 text-xs text-[#F5EFE6] placeholder-[#7B6D64] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div className="space-y-3">
                {filteredFaqs.map((item) => (
                  <article
                    key={item.q}
                    className="rounded-xl border border-[#3B161E] bg-[#140F11] p-4 space-y-1.5"
                  >
                    <h3 className="text-sm font-semibold text-[#D4AF37]">{item.q}</h3>
                    <p className="text-xs leading-relaxed text-[#E3D8CA]">{item.a}</p>
                  </article>
                ))}
                {filteredFaqs.length === 0 && (
                  <p className="text-xs text-[#9C8D80] text-center py-4">
                    No encontramos preguntas con ese término. Podés escribirnos directo en el Buzón.
                  </p>
                )}
              </div>

              <section className="rounded-2xl border border-[#5C1624] bg-[#1C0B10] p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#D4AF37] text-xs font-semibold uppercase tracking-wider">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{platformConfig.lawsTitle}</span>
                </div>
                <RichLegalText text={platformConfig.lawsText} />
              </section>
            </>
          ) : (
            <div className="space-y-6">
              {!isAuthenticated ? (
                <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#140F11] p-6 text-center space-y-3">
                  <Lock className="w-7 h-7 text-[#D4AF37] mx-auto" />
                  <h3 className="font-display text-2xl font-semibold text-[#F5EFE6]">
                    Iniciá sesión para escribir al Buzón
                  </h3>
                  <p className="text-xs text-[#C9BFAF] max-w-md mx-auto leading-relaxed">
                    Para mantener tu privacidad y poder enviarte la respuesta directa a tu campanita, necesitamos que estés autenticado/a con tu cuenta +18.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C]"
                  >
                    Iniciar sesión / Crear cuenta
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  className="rounded-2xl border border-[#5C1624] bg-[#140F11] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-[#F5EFE6]">
                        Pedidos, Propuestas y Mensajes para la Creadora
                      </h3>
                      <p className="text-xs text-[#C9BFAF]">
                        Enviando como <strong className="text-[#D4AF37]">{user.name}</strong> (tu correo se mantiene protegido)
                      </p>
                    </div>
                    <Sparkles className="w-5 h-5 text-[#D4AF37]" />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CATEGORY_OPTIONS.map((opt) => {
                      const active = category === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCategory(opt.id)}
                          className={`rounded-xl border p-2.5 text-left transition-colors ${
                            active
                              ? 'border-[#D4AF37] bg-[#5C1624]/60 text-[#F5EFE6]'
                              : 'border-[#3B161E] bg-[#0B090A] text-[#C9BFAF] hover:border-[#D4AF37]/40'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#D4AF37]">{opt.label}</p>
                          <p className="text-[10px] text-[#C9BFAF] mt-0.5 leading-snug">
                            {opt.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-xs text-[#C9BFAF] mb-1.5">
                      Asunto
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => {
                        setSubject(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Ej. Pedido de nueva categoría o propuesta de lectura conjunta"
                      className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5 text-xs text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-[#C9BFAF] mb-1.5">
                      Tu mensaje, pedido o propuesta
                    </label>
                    <textarea
                      rows={4}
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Contanos con detalle tu idea, consulta, error encontrado o propuesta..."
                      className="w-full rounded-xl border border-[#3B161E] bg-[#0B090A] p-3 text-xs leading-relaxed text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                      required
                    />
                  </div>

                  {formError && (
                    <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                      {formError}
                    </div>
                  )}

                  {sentSuccess && (
                    <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        ¡Mensaje enviado! Llegó directamente al Panel de la Creadora con una notificación instantánea.
                      </span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sending}
                      className="flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C] disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sending ? 'Enviando...' : 'Enviar pedido o propuesta'}</span>
                    </button>
                  </div>
                </form>
              )}

              {isAuthenticated && (
                <section className="space-y-3">
                  <h4 className="text-xs uppercase tracking-wider text-[#D4AF37] font-semibold">
                    Tus mensajes enviados y respuestas ({userMessages.length})
                  </h4>

                  {userMessages.length === 0 ? (
                    <p className="text-xs text-[#9C8D80]">
                      Todavía no enviaste mensajes desde este buzón.
                    </p>
                  ) : (
                    userMessages.map((msg) => (
                      <article
                        key={msg.id}
                        className="rounded-xl border border-[#3B161E] bg-[#140F11] p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#F5EFE6]">{msg.subject}</span>
                          <span
                            className={`text-[11px] font-semibold ${
                              msg.status === 'Respondido'
                                ? 'text-emerald-300'
                                : 'text-[#D4AF37]'
                            }`}
                          >
                            {msg.status} · {msg.createdAt}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-[#C9BFAF]">{msg.message}</p>

                        {msg.creatorReply && (
                          <div className="rounded-lg border border-[#D4AF37]/40 bg-[#1B0D12] p-3 space-y-1">
                            <p className="text-[11px] font-semibold text-[#D4AF37]">
                              Respuesta de la Creadora ({msg.repliedAt || 'Reciente'}):
                            </p>
                            <p className="text-xs leading-relaxed text-[#F5EFE6]">
                              {msg.creatorReply}
                            </p>
                          </div>
                        )}
                      </article>
                    ))
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
