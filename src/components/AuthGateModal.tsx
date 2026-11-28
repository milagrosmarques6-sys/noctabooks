import React, { useState } from 'react';
import { Ban, BookOpen, Feather, Gift, Lock, ShieldAlert } from 'lucide-react';
import { generateReferralCode, INITIAL_PLATFORM_CONFIG } from '../data/seedData';
import type { PlatformConfig, UserAccount } from '../types';
import { fetchUserByEmail } from '../utils/firestoreSync';
import { RichLegalText } from '../utils/richText';
import { getSuspendedRecordLocal, markSuspendedLocal } from '../utils/storage';

interface AuthGateModalProps {
  suspendedInfo: { reason: string; law: string } | null;
  platformConfig?: PlatformConfig;
  creatorEmail?: string;
  onAuthenticated: (user: UserAccount, referralCodeUsed?: string) => void;
  onClose?: () => void;
  canDismiss?: boolean;
}

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  suspendedInfo,
  platformConfig = INITIAL_PLATFORM_CONFIG,
  creatorEmail = 'evelincazanda@gmail.com',
  onAuthenticated,
  onClose,
  canDismiss = false,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [referralInput, setReferralInput] = useState(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('ref') || '').trim().toUpperCase();
  });
  const [acceptedLaws, setAcceptedLaws] = useState(false);
  const [acceptedCopyright, setAcceptedCopyright] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isAuthorizedCreatorEmail = (candidate: string) => {
    const clean = candidate.trim().toLowerCase();
    if (!clean) return false;
    return (
      clean === creatorEmail.trim().toLowerCase() ||
      clean === 'evelincazanda@gmail.com' ||
      clean === 'milagrosmarques6@gmail.com' ||
      clean === 'noctabooks160@gmail.com'
    );
  };

  const isMaintenanceBlocked =
    !platformConfig.publicRegistrationEnabled && !isAuthorizedCreatorEmail(email);

  if (suspendedInfo) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B090A]/95 backdrop-blur-md p-4">
        <div className="w-full max-w-lg rounded-2xl border border-[#8E2438] bg-[#160B0E] p-8 shadow-2xl text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#5C1624]">
            <Ban className="w-7 h-7 text-[#D4AF37]" />
          </div>
          <h2 className="font-display text-3xl font-semibold text-[#F5EFE6] mb-2">
            Cuenta Cerrada Permanentemente
          </h2>
          <p className="text-sm text-[#D4AF37] font-medium mb-4">
            {suspendedInfo.law}
          </p>
          <p className="text-sm leading-relaxed text-[#C9BFAF] mb-6">
            {suspendedInfo.reason}
          </p>
          <div className="rounded-xl border border-[#5C1624] bg-[#0B090A] p-4 text-xs text-[#A89A8E]">
            El acceso a Noctabooks ha quedado bloqueado de forma definitiva por incumplimiento de las Leyes de Tolerancia Cero.
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    if (!platformConfig.publicRegistrationEnabled && !isAuthorizedCreatorEmail(cleanEmail)) {
      setError(platformConfig.maintenanceMessage);
      return;
    }

    const localSuspended = getSuspendedRecordLocal(cleanEmail);
    if (localSuspended) {
      setError(`Cuenta bloqueada permanentemente: ${localSuspended.reason}`);
      return;
    }

    if (cleanName.length < 2 || !cleanEmail.includes('@') || !dob) {
      setError('Completá tu seudónimo, un correo válido y tu fecha de nacimiento.');
      return;
    }

    const birth = new Date(dob);
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
    if (Number.isNaN(age) || age < 18) {
      setError('Debés ser mayor de 18 años para registrarte en Noctabooks.');
      return;
    }

    if (!acceptedLaws) {
      setError('Debés aceptar las Leyes de Noctabooks antes de ingresar.');
      return;
    }

    if (!acceptedCopyright) {
      setError('Debés declarar que tus textos son originales y no infringen derechos de autor (copyright).');
      return;
    }

    setLoading(true);
    try {
      // Check cloud suspension / existing profile in Firestore
      let cloudProfile: UserAccount | null = null;
      try {
        cloudProfile = await fetchUserByEmail(cleanEmail);
        if (cloudProfile?.suspended) {
          markSuspendedLocal(
            cleanEmail,
            'Cuenta suspendida por incumplimiento de las Leyes de Noctabooks.',
            'Leyes de Noctabooks',
          );
          setError('Esta cuenta fue cerrada permanentemente por infringir las Leyes de Noctabooks.');
          setLoading(false);
          return;
        }
      } catch {
        // Non-blocking fallback if Firestore check fails temporarily
      }

      // Optional backend registration check when local Express server is available
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: cleanName, email: cleanEmail, dob, acceptedLaws, acceptedCopyright }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = (await res.json()) as { suspended?: boolean; error?: string };
          if (!res.ok) {
            if (data.suspended) {
              markSuspendedLocal(cleanEmail, data.error || 'Infracción grave', 'Leyes de Noctabooks');
            }
            setError(data.error || 'No se pudo completar el registro.');
            setLoading(false);
            return;
          }
        }
      } catch {
        // Static Vercel deployment or offline PWA proceeds via Firestore directly
      }

      const cleanReferral = referralInput.trim().toUpperCase() || undefined;
      const isCreatorMatch = isAuthorizedCreatorEmail(cleanEmail);

      const resolvedAccount: UserAccount = cloudProfile
        ? {
            ...cloudProfile,
            name: cleanName || cloudProfile.name,
            email: cleanEmail,
            dob,
            acceptedLaws: true,
            acceptedCopyrightDeclaration: true,
            isCreator: isCreatorMatch,
            isFounder: isCreatorMatch || cloudProfile.isFounder,
            hasPlus: isCreatorMatch || cloudProfile.hasPlus,
            hasAdminDelegation: isCreatorMatch || Boolean(cloudProfile.hasAdminDelegation),
            role: isCreatorMatch
              ? 'Creador/a de Noctabooks'
              : cloudProfile.role === 'Creador/a de Noctabooks'
                ? 'Lector/a y Escritor/a'
                : cloudProfile.role || 'Lector/a y Escritor/a',
          }
        : {
            id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            email: cleanEmail,
            dob,
            acceptedLaws: true,
            acceptedCopyrightDeclaration: true,
            isCreator: isCreatorMatch,
            isFounder: isCreatorMatch,
            hasPlus: isCreatorMatch,
            hasAdminDelegation: isCreatorMatch,
            bio: isCreatorMatch
              ? 'Creador/a y Administrador/a de Noctabooks. Curador/a del catálogo nocturno y responsable de la comunidad literaria.'
              : 'Lector/a nocturno/a y escritor/a en Noctabooks. Amante del misterio, el terciopelo y los manuscritos sin tregua.',
            role: isCreatorMatch ? 'Creador/a de Noctabooks' : 'Lector/a y Escritor/a',
            createdAt: new Date().toISOString(),
            themePreference: 'obsidiana',
            notificationPreferences: {
              newChapters: true,
              commentsOnOwnWorks: true,
              systemAlerts: true,
            },
            referralCode: generateReferralCode(cleanName),
            referredByCode: cleanReferral,
            referredEmails: [],
          };

      onAuthenticated(resolvedAccount, cleanReferral);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B090A]/90 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-2xl border border-[#D4AF37]/30 bg-[#140F11] p-6 sm:p-8 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs tracking-widest uppercase text-[#D4AF37] mb-1">
              Acceso Obligatorio +18 · Lectores y Escritores
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F5EFE6]">
              Te damos la bienvenida a Noctabooks
            </h2>
          </div>
          {canDismiss && onClose && (
            <button
              onClick={onClose}
              className="rounded-lg border border-[#3B161E] px-3 py-1.5 text-xs text-[#C9BFAF] hover:border-[#D4AF37] hover:text-[#F5EFE6]"
            >
              Cerrar
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="rounded-xl border border-[#5C1624] bg-[#0B090A] p-3.5 flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <span className="text-xs text-[#C9BFAF]">Lectura sin conexión y biblioteca privada</span>
          </div>
          <div className="rounded-xl border border-[#5C1624] bg-[#0B090A] p-3.5 flex items-center gap-3">
            <Feather className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <span className="text-xs text-[#C9BFAF]">Suite de escritura y estudio 100 % gratis</span>
          </div>
        </div>

        {!platformConfig.publicRegistrationEnabled && (
          <div className="mb-5 rounded-xl border border-[#D4AF37]/50 bg-[#5C1624]/45 p-4 flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                Modo Mantenimiento · Registro Público Pausado
              </p>
              <p className="text-xs text-[#E3D8CA] mt-1 leading-relaxed">
                {platformConfig.maintenanceMessage}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#C9BFAF] mb-1.5">
                Nombre de pluma o Seudónimo
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Sofia Montenegro"
                className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-[#C9BFAF] mb-1.5">
                Correo electrónico (100 % privado)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#C9BFAF] mb-1.5">
                Fecha de nacimiento (Acceso exclusivo +18)
              </label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5 text-sm text-[#F5EFE6] focus:border-[#D4AF37] focus:outline-none font-mono-tabular"
                required
              />
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs text-[#C9BFAF] mb-1.5">
                <Gift className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Código de invitación (opcional)</span>
              </label>
              <input
                type="text"
                value={referralInput}
                onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
                placeholder="Ej. NOCTA-ANA82"
                className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none font-mono-tabular uppercase"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#5C1624] bg-[#1C0B10] p-4 space-y-3">
            <div className="flex items-center gap-2 text-[#D4AF37] text-xs font-semibold uppercase tracking-wider">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{platformConfig.lawsTitle}</span>
            </div>
            <RichLegalText text={platformConfig.lawsText} />
            <label className="flex items-start gap-3 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={acceptedLaws}
                onChange={(e) => setAcceptedLaws(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#D4AF37] bg-[#0B090A] accent-[#D4AF37]"
              />
              <span className="text-xs text-[#F5EFE6]">
                {platformConfig.lawsConfirmationLabel}
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer select-none pt-1 border-t border-[#3B161E]">
              <input
                type="checkbox"
                checked={acceptedCopyright}
                onChange={(e) => setAcceptedCopyright(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#D4AF37] bg-[#0B090A] accent-[#D4AF37]"
              />
              <span className="text-xs text-[#F5EFE6]">
                Declaro que todo texto que publique o suba será de mi autoría original y no infringe derechos de autor (copyright) de terceros ni incluye libros pirateados o copiados sin permiso.
              </span>
            </label>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || isMaintenanceBlocked}
            className="w-full rounded-lg bg-[#D4AF37] py-3 text-sm font-semibold text-[#0B090A] hover:bg-[#E0BE4C] transition-colors disabled:opacity-50 min-h-[44px]"
          >
            {loading
              ? 'Verificando cuenta...'
              : isMaintenanceBlocked
                ? 'Registro público pausado (Modo Mantenimiento)'
                : 'Ingresar a Noctabooks'}
          </button>
        </form>
        <p className="mt-4 text-[11px] leading-relaxed text-[#9C8D80] text-center">
          © 2026 Noctabooks. Todos los derechos reservados sobre el diseño, marca y estructura de la plataforma. Cada obra publicada pertenece exclusivamente a su autor/a registrado/a.
        </p>
      </div>
    </div>
  );
};
