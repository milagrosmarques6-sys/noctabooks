import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Feather,
  Gift,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { generateReferralCode, INITIAL_PLATFORM_CONFIG } from '../data/seedData';
import type { PlatformConfig, UserAccount } from '../types';
import { hashPasswordForEmail, verifyPasswordForEmail } from '../utils/authCrypto';
import {
  COLLECTIONS,
  emailToDocId,
  fetchUserByEmail,
  updateDocInFirestore,
} from '../utils/firestoreSync';
import { sendVerificationCodeViaFormSubmitIframe } from '../utils/formSubmitNotifier';
import { RichLegalText } from '../utils/richText';
import { getSuspendedRecordLocal, markSuspendedLocal } from '../utils/storage';

interface AuthGateModalProps {
  suspendedInfo: { reason: string; law: string } | null;
  platformConfig?: PlatformConfig;
  creatorEmail?: string;
  usersDirectory?: UserAccount[];
  onAuthenticated: (user: UserAccount, referralCodeUsed?: string) => void;
  onClose?: () => void;
  canDismiss?: boolean;
}

type AuthMode = 'register' | 'login' | 'recover';
type RegisterStep = 'details' | 'verify';
type RecoverStep = 'email' | 'verify' | 'reset';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isGmailAddress(email: string): boolean {
  return /^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(email.trim());
}

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  suspendedInfo,
  platformConfig = INITIAL_PLATFORM_CONFIG,
  creatorEmail = 'noctabooks160@gmail.com',
  usersDirectory = [],
  onAuthenticated,
  onClose,
  canDismiss = false,
}) => {
  const [mode, setMode] = useState<AuthMode>('register');
  const [legalFirstName, setLegalFirstName] = useState('');
  const [legalLastName, setLegalLastName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // 2-step Gmail verification for Registration
  const [registerStep, setRegisterStep] = useState<RegisterStep>('details');
  const [registerCode, setRegisterCode] = useState('');

  // 3-step Gmail verification for Password Recovery
  const [recoverStep, setRecoverStep] = useState<RecoverStep>('email');
  const [recoverCode, setRecoverCode] = useState('');
  const [recoverToken, setRecoverToken] = useState('');
  const [recoverTargetUser, setRecoverTargetUser] = useState<UserAccount | null>(null);

  // Shared FormSubmit hidden-form delivery + internal on-screen backup code
  const [cooldownSec, setCooldownSec] = useState(0);
  const [backupCode, setBackupCode] = useState('');
  const [copiedBackupCode, setCopiedBackupCode] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);

  const [referralInput, setReferralInput] = useState(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('ref') || '').trim().toUpperCase();
  });
  const [acceptedLaws, setAcceptedLaws] = useState(false);
  const [acceptedCopyright, setAcceptedCopyright] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldownSec]);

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

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setRegisterStep('details');
    setRegisterCode('');
    setRecoverStep('email');
    setRecoverCode('');
    setRecoverToken('');
    setRecoverTargetUser(null);
    setBackupCode('');
    setCopiedBackupCode(false);
    setCooldownSec(0);
  };

  const resolveAccountLookup = async (cleanEmail: string): Promise<UserAccount | null> => {
    try {
      const cloud = await fetchUserByEmail(cleanEmail);
      if (cloud) return cloud;
    } catch {
      // Fall back to synchronized directory when offline
    }
    return usersDirectory.find((u) => u.email.trim().toLowerCase() === cleanEmail) ?? null;
  };

  const requestVerificationCode = async (
    targetEmail: string,
    purpose: 'register' | 'recover',
    nickname?: string,
  ): Promise<boolean> => {
    setSendingCode(true);
    try {
      const res = await fetch('/api/auth/send-verification-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail,
          purpose,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        cooldownSec?: number;
        message?: string;
        error?: string;
      };

      if (typeof data.cooldownSec === 'number' && data.cooldownSec > 0) {
        setCooldownSec(data.cooldownSec);
      }

      if (!res.ok || !data.ok || !data.code) {
        setError(
          data.error ||
            'No pudimos generar el código único en este momento. Intentá nuevamente.',
        );
        return false;
      }

      setBackupCode(data.code);
      setCopiedBackupCode(false);

      // Envío directo sin fetch mediante formulario HTML oculto hacia iframe invisible en FormSubmit
      const formDelivery = await sendVerificationCodeViaFormSubmitIframe({
        toEmail: targetEmail,
        code: data.code,
        purpose,
        nickname,
      });

      setSuccessMsg(
        formDelivery.ok
          ? data.message ||
              `Enviamos el código de 6 dígitos a ${targetEmail} y lo mostramos abajo como respaldo interno.`
          : `Tu código de 6 dígitos ya está disponible abajo en el aviso interno de respaldo (vence en 10 minutos).`,
      );
      return true;
    } catch {
      setError('No se pudo conectar con el servidor para generar el código de verificación.');
      return false;
    } finally {
      setSendingCode(false);
    }
  };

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

  const enrichExistingAccount = (
    base: UserAccount,
    cleanEmail: string,
    overrideName?: string,
    overridePasswordHash?: string,
    overrideLegalFirstName?: string,
    overrideLegalLastName?: string,
  ): UserAccount => {
    const isCreatorMatch = isAuthorizedCreatorEmail(cleanEmail);
    return {
      ...base,
      name: overrideName?.trim() || base.name,
      legalFirstName: overrideLegalFirstName?.trim() || base.legalFirstName,
      legalLastName: overrideLegalLastName?.trim() || base.legalLastName,
      email: cleanEmail,
      gmailVerified: true,
      passwordHash: overridePasswordHash || base.passwordHash,
      acceptedLaws: true,
      acceptedCopyrightDeclaration: true,
      isCreator: isCreatorMatch,
      isFounder: isCreatorMatch || base.isFounder,
      hasPlus: isCreatorMatch || base.hasPlus,
      hasAdminDelegation: isCreatorMatch || Boolean(base.hasAdminDelegation),
      role: isCreatorMatch
        ? 'Creador/a de Noctabooks'
        : base.role === 'Creador/a de Noctabooks'
          ? 'Lector/a y Escritor/a'
          : base.role || 'Lector/a y Escritor/a',
    };
  };

  const handleResendCode = async (purpose: 'register' | 'recover') => {
    if (sendingCode || cooldownSec > 0) return;
    setError(null);
    setSuccessMsg(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!isGmailAddress(cleanEmail)) {
      setError('Ingresá una dirección de Gmail válida (@gmail.com).');
      return;
    }
    const nickname = purpose === 'recover' ? recoverTargetUser?.name : name.trim();
    await requestVerificationCode(cleanEmail, purpose, nickname);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const cleanEmail = email.trim().toLowerCase();

    if (!platformConfig.publicRegistrationEnabled && !isAuthorizedCreatorEmail(cleanEmail)) {
      setError(platformConfig.maintenanceMessage);
      return;
    }

    const localSuspended = getSuspendedRecordLocal(cleanEmail);
    if (localSuspended) {
      setError(`Cuenta bloqueada permanentemente: ${localSuspended.reason}`);
      return;
    }

    // --- MODE: RECOVER PASSWORD VIA 6-DIGIT GMAIL CODE ---
    if (mode === 'recover') {
      if (!isGmailAddress(cleanEmail)) {
        setError('Ingresá el correo de Gmail (@gmail.com) con el que te registraste.');
        return;
      }

      if (recoverStep === 'email') {
        setLoading(true);
        try {
          const existing = await resolveAccountLookup(cleanEmail);
          if (!existing) {
            setError('No encontramos ninguna cuenta registrada con ese correo de Gmail.');
            return;
          }
          if (existing.suspended) {
            markSuspendedLocal(
              cleanEmail,
              'Cuenta suspendida por incumplimiento de las Leyes de Noctabooks.',
              'Leyes de Noctabooks',
            );
            setError('Esta cuenta fue cerrada permanentemente por infringir las Leyes de Noctabooks.');
            return;
          }
          setRecoverTargetUser(existing);
          const sent = await requestVerificationCode(cleanEmail, 'recover', existing.name);
          if (sent) {
            setRecoverCode('');
            setRecoverStep('verify');
          }
        } finally {
          setLoading(false);
        }
        return;
      }

      if (recoverStep === 'verify') {
        const cleanCode = recoverCode.replace(/\D/g, '');
        if (cleanCode.length !== 6) {
          setError('Ingresá el código numérico de 6 dígitos enviado a tu Gmail.');
          return;
        }
        setLoading(true);
        try {
          const res = await fetch('/api/auth/verify-email-code', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: cleanEmail,
              purpose: 'recover',
              code: cleanCode,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            verificationToken?: string;
            message?: string;
            error?: string;
          };
          if (!res.ok || !data.ok || !data.verificationToken) {
            setError(data.error || 'El código de 6 dígitos es incorrecto o venció.');
            return;
          }
          setRecoverToken(data.verificationToken);
          setPassword('');
          setConfirmPassword('');
          setBackupCode('');
          setSuccessMsg('Gmail verificado ✓ Ahora podés crear tu nueva contraseña.');
          setRecoverStep('reset');
        } catch {
          setError('No se pudo validar el código con el servidor.');
        } finally {
          setLoading(false);
        }
        return;
      }

      // recoverStep === 'reset'
      if (password.length < 8) {
        setError('La nueva contraseña debe tener al menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas nuevas no coinciden.');
        return;
      }

      setLoading(true);
      try {
        const res = await fetch('/api/auth/recover-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            passwordLength: password.length,
            verificationToken: recoverToken,
            verificationCode: recoverCode.replace(/\D/g, ''),
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setError(data.error || 'No se pudo validar la recuperación de cuenta.');
          return;
        }

        const existing = recoverTargetUser ?? (await resolveAccountLookup(cleanEmail));
        if (!existing) {
          setError('No encontramos los datos de tu cuenta. Volvé a intentarlo.');
          return;
        }

        const nextHash = await hashPasswordForEmail(cleanEmail, password);
        updateDocInFirestore(COLLECTIONS.USERS, emailToDocId(cleanEmail), {
          passwordHash: nextHash,
          gmailVerified: true,
        }).catch(() => {});

        const recoveredUser = enrichExistingAccount(existing, cleanEmail, undefined, nextHash);
        setSuccessMsg('Contraseña actualizada correctamente. Ingresando a Noctabooks...');
        onAuthenticated(recoveredUser);
      } catch {
        setError('Error de conexión al guardar tu nueva contraseña.');
      } finally {
        setLoading(false);
      }
      return;
    }

    // --- MODE: LOGIN ---
    if (mode === 'login') {
      if (!isValidEmail(cleanEmail)) {
        setError('Ingresá un correo electrónico válido.');
        return;
      }
      if (password.length < 8) {
        setError('Ingresá tu contraseña (mínimo 8 caracteres).');
        return;
      }

      setLoading(true);
      try {
        const existing = await resolveAccountLookup(cleanEmail);
        if (!existing) {
          setError('No existe una cuenta registrada con ese correo. Usá la pestaña «Crear cuenta».');
          return;
        }
        if (existing.suspended) {
          markSuspendedLocal(
            cleanEmail,
            'Cuenta suspendida por incumplimiento de las Leyes de Noctabooks.',
            'Leyes de Noctabooks',
          );
          setError('Esta cuenta fue cerrada permanentemente por infringir las Leyes de Noctabooks.');
          return;
        }

        if (!existing.passwordHash) {
          setError(
            'Tu cuenta aún no tiene contraseña configurada. Tocá «¿Olvidaste tu contraseña?» abajo para definir tu clave segura.',
          );
          return;
        }

        const valid = await verifyPasswordForEmail(cleanEmail, password, existing.passwordHash);
        if (!valid) {
          setError('Contraseña incorrecta. Verificala o usá «¿Olvidaste tu contraseña?».');
          return;
        }

        onAuthenticated(enrichExistingAccount(existing, cleanEmail));
      } finally {
        setLoading(false);
      }
      return;
    }

    // --- MODE: REGISTER ---
    const cleanFirstName = legalFirstName.trim();
    const cleanLastName = legalLastName.trim();
    const cleanName = name.trim();

    if (cleanFirstName.length < 2 || cleanLastName.length < 2) {
      setError('Ingresá tu nombre y apellido reales (son 100 % privados, solo se mostrará tu apodo).');
      return;
    }
    if (cleanName.length < 2) {
      setError('Elegí un nombre de pluma / apodo público de al menos 2 caracteres.');
      return;
    }
    if (!isGmailAddress(cleanEmail)) {
      setError('Ingresá una dirección de Gmail válida (@gmail.com) para recibir tu código único de confirmación.');
      return;
    }
    if (!dob) {
      setError('Ingresá tu fecha de nacimiento (+18).');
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

    if (password.length < 8) {
      setError('Creá una contraseña segura de al menos 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('La confirmación de contraseña no coincide.');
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

    // Step 1: Validate account availability and send 6-digit code to user's Gmail
    if (registerStep === 'details') {
      setLoading(true);
      try {
        const cloudProfile = await resolveAccountLookup(cleanEmail);
        if (cloudProfile?.suspended) {
          markSuspendedLocal(
            cleanEmail,
            'Cuenta suspendida por incumplimiento de las Leyes de Noctabooks.',
            'Leyes de Noctabooks',
          );
          setError('Esta cuenta fue cerrada permanentemente por infringir las Leyes de Noctabooks.');
          return;
        }

        if (cloudProfile?.passwordHash) {
          const matchesExisting = await verifyPasswordForEmail(
            cleanEmail,
            password,
            cloudProfile.passwordHash,
          );
          if (!matchesExisting) {
            setError(
              'Este Gmail ya tiene una cuenta registrada. Cambiá a la pestaña «Iniciar sesión» o usá «¿Olvidaste tu contraseña?».',
            );
            return;
          }
        }

        const sent = await requestVerificationCode(cleanEmail, 'register', cleanName);
        if (sent) {
          setRegisterCode('');
          setRegisterStep('verify');
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    // Step 2: Verify exact 6-digit code on server and activate account
    const cleanRegisterCode = registerCode.replace(/\D/g, '');
    if (cleanRegisterCode.length !== 6) {
      setError('Ingresá el código numérico de 6 dígitos que enviamos a tu Gmail.');
      return;
    }

    setLoading(true);
    try {
      const cloudProfile = await resolveAccountLookup(cleanEmail);
      if (cloudProfile?.suspended) {
        markSuspendedLocal(
          cleanEmail,
          'Cuenta suspendida por incumplimiento de las Leyes de Noctabooks.',
          'Leyes de Noctabooks',
        );
        setError('Esta cuenta fue cerrada permanentemente por infringir las Leyes de Noctabooks.');
        return;
      }

      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          legalFirstName: cleanFirstName,
          legalLastName: cleanLastName,
          email: cleanEmail,
          dob,
          passwordLength: password.length,
          verificationCode: cleanRegisterCode,
          acceptedLaws,
          acceptedCopyright,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        suspended?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (data.suspended) {
          markSuspendedLocal(cleanEmail, data.error || 'Infracción grave', 'Leyes de Noctabooks');
        }
        setError(data.error || 'No se pudo verificar el código ni activar tu cuenta.');
        return;
      }

      const passwordHash =
        cloudProfile?.passwordHash || (await hashPasswordForEmail(cleanEmail, password));
      const cleanReferral = referralInput.trim().toUpperCase() || undefined;
      const isCreatorMatch = isAuthorizedCreatorEmail(cleanEmail);

      const resolvedAccount: UserAccount = cloudProfile
        ? enrichExistingAccount(
            cloudProfile,
            cleanEmail,
            cleanName,
            passwordHash,
            cleanFirstName,
            cleanLastName,
          )
        : {
            id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: cleanName,
            legalFirstName: cleanFirstName,
            legalLastName: cleanLastName,
            email: cleanEmail,
            gmailVerified: true,
            dob,
            passwordHash,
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
    } catch {
      setError('No se pudo conectar con el servidor para confirmar tu código.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyBackupCode = async () => {
    if (!backupCode) return;
    try {
      await navigator.clipboard.writeText(backupCode);
      setCopiedBackupCode(true);
      window.setTimeout(() => setCopiedBackupCode(false), 2000);
    } catch {
      setCopiedBackupCode(false);
    }
  };

  const renderBackupCodeNotice = (onUseCode: (code: string) => void) => {
    if (!backupCode) return null;
    return (
      <div className="rounded-xl border border-[#D4AF37]/50 bg-[#1B0D12] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
            <Bell className="w-4 h-4 shrink-0" />
            <span>Notificación interna · Aviso de respaldo en pantalla</span>
          </div>
          <span className="text-[10px] uppercase tracking-wider text-[#C9BFAF]">
            Vence en 10 min
          </span>
        </div>

        <p className="text-xs text-[#E3D8CA] leading-relaxed">
          Enviamos este código a tu Gmail mediante formulario directo. Si tu correo demora en recibirlo o es tu primera activación en FormSubmit, usá este código de respaldo:
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5">
          <span className="font-mono-tabular text-lg font-bold tracking-[0.28em] text-[#D4AF37]">
            {backupCode}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUseCode(backupCode)}
              className="rounded-md bg-[#D4AF37] px-3 py-1.5 text-[11px] font-semibold text-[#0B090A] hover:bg-[#E0BE4C] min-h-[34px]"
            >
              Autocompletar
            </button>
            <button
              type="button"
              onClick={handleCopyBackupCode}
              className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/40 bg-[#5C1624]/50 px-2.5 py-1.5 text-[11px] font-medium text-[#D4AF37] hover:bg-[#5C1624] min-h-[34px]"
            >
              {copiedBackupCode ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B090A]/90 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-2xl border border-[#D4AF37]/30 bg-[#140F11] p-6 sm:p-8 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-4 mb-5">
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

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#3B161E] bg-[#0B090A] p-1 mb-5">
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-semibold transition-colors min-h-[44px] ${
              mode === 'register'
                ? 'bg-[#5C1624] text-[#D4AF37] border border-[#D4AF37]/40'
                : 'text-[#C9BFAF] hover:text-[#F5EFE6]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Crear cuenta</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-semibold transition-colors min-h-[44px] ${
              mode === 'login'
                ? 'bg-[#5C1624] text-[#D4AF37] border border-[#D4AF37]/40'
                : 'text-[#C9BFAF] hover:text-[#F5EFE6]'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Iniciar sesión</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode('recover')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-semibold transition-colors min-h-[44px] ${
              mode === 'recover'
                ? 'bg-[#5C1624] text-[#D4AF37] border border-[#D4AF37]/40'
                : 'text-[#C9BFAF] hover:text-[#F5EFE6]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Recuperar clave</span>
          </button>
        </div>

        {mode === 'register' && registerStep === 'details' && (
          <div className="grid grid-cols-2 gap-3 mb-5">
            <div className="rounded-xl border border-[#5C1624] bg-[#0B090A] p-3.5 flex items-center gap-3">
              <BookOpen className="w-5 h-5 text-[#D4AF37] shrink-0" />
              <span className="text-xs text-[#C9BFAF]">Lectura sin conexión y biblioteca privada</span>
            </div>
            <div className="rounded-xl border border-[#5C1624] bg-[#0B090A] p-3.5 flex items-center gap-3">
              <Feather className="w-5 h-5 text-[#D4AF37] shrink-0" />
              <span className="text-xs text-[#C9BFAF]">Suite de escritura y estudio 100 % gratis</span>
            </div>
          </div>
        )}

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
          {/* REGISTER STEP 1: DETAILS */}
          {mode === 'register' && registerStep === 'details' && (
            <>
              <div className="rounded-xl border border-[#D4AF37]/30 bg-[#1B0D12] px-3.5 py-2.5 flex items-start gap-2.5 text-[11px] text-[#E3D8CA]">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#D4AF37]">Privacidad garantizada:</strong> tu verdadero nombre, apellido y Gmail son 100 % privados y nunca se muestran al público. Los demás únicamente verán tu <strong className="text-[#F5EFE6]">apodo / nombre de pluma</strong>.
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#C9BFAF] mb-1.5">
                    Nombre real (100 % privado)
                  </label>
                  <input
                    type="text"
                    value={legalFirstName}
                    onChange={(e) => setLegalFirstName(e.target.value)}
                    placeholder="Ej. Sofía"
                    className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#C9BFAF] mb-1.5">
                    Apellido real (100 % privado)
                  </label>
                  <input
                    type="text"
                    value={legalLastName}
                    onChange={(e) => setLegalLastName(e.target.value)}
                    placeholder="Ej. Gómez"
                    className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#C9BFAF] mb-1.5">
                    Nombre de pluma / Apodo público
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Lady Obsidiana"
                    className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#C9BFAF] mb-1.5">
                    Correo de Gmail (recibirás código de 6 dígitos)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tunombre@gmail.com"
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

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#C9BFAF] mb-1.5">
                    Contraseña segura (mín. 8 caracteres)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      minLength={8}
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] pl-3.5 pr-11 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#C9BFAF] hover:text-[#D4AF37]"
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#C9BFAF] mb-1.5">
                    Confirmar contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repetí tu contraseña"
                      minLength={8}
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] pl-3.5 pr-11 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#C9BFAF] hover:text-[#D4AF37]"
                      aria-label={showConfirmPassword ? 'Ocultar confirmación' : 'Ver confirmación'}
                      title={showConfirmPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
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
            </>
          )}

          {/* REGISTER STEP 2: 6-DIGIT GMAIL CODE CONFIRMATION */}
          {mode === 'register' && registerStep === 'verify' && (
            <div className="rounded-xl border border-[#D4AF37]/40 bg-[#0B090A] p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#5C1624]">
                  <Mail className="w-5 h-5 text-[#D4AF37]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#F5EFE6]">
                    Confirmá tu Gmail para activar tu cuenta
                  </h3>
                  <p className="text-xs text-[#C9BFAF] mt-1 leading-relaxed">
                    Enviamos un código único de 6 dígitos a{' '}
                    <span className="text-[#D4AF37] font-medium">{email.trim().toLowerCase()}</span>.
                    Vence en 10 minutos.
                  </p>
                </div>
              </div>

              {renderBackupCodeNotice((code) => setRegisterCode(code))}

              <div>
                <label className="block text-xs text-[#C9BFAF] mb-1.5">
                  Código único de 6 dígitos
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={registerCode}
                  onChange={(e) => setRegisterCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl border border-[#D4AF37]/45 bg-[#140F11] px-4 py-3 text-center text-2xl font-mono-tabular font-semibold tracking-[0.45em] text-[#F5EFE6] placeholder-[#4B3D38] focus:border-[#D4AF37] focus:outline-none"
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleResendCode('register')}
                  disabled={sendingCode || cooldownSec > 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#5C1624]/60 px-3.5 py-2 text-xs font-medium text-[#D4AF37] hover:bg-[#5C1624] disabled:opacity-50 min-h-[40px]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sendingCode ? 'animate-spin' : ''}`} />
                  <span>
                    {sendingCode
                      ? 'Enviando...'
                      : cooldownSec > 0
                        ? `Reenviar código (${cooldownSec}s)`
                        : 'Reenviar código'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRegisterStep('details');
                    setBackupCode('');
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B161E] px-3 py-2 text-xs text-[#C9BFAF] hover:border-[#D4AF37] hover:text-[#F5EFE6] min-h-[40px]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Editar datos</span>
                </button>
              </div>
            </div>
          )}

          {/* LOGIN MODE */}
          {mode === 'login' && (
            <>
              <div>
                <label className="block text-xs text-[#C9BFAF] mb-1.5">
                  Correo electrónico registrado (100 % privado)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tunombre@gmail.com"
                  className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs text-[#C9BFAF] mb-1.5">
                  Contraseña segura (mín. 8 caracteres)
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    minLength={8}
                    autoComplete="current-password"
                    className="w-full rounded-lg border border-[#3B161E] bg-[#0B090A] pl-3.5 pr-11 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#C9BFAF] hover:text-[#D4AF37]"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#9C8D80]">
                  Tu nombre real, correo y clave se mantienen 100 % privados.
                </span>
                <button
                  type="button"
                  onClick={() => switchMode('recover')}
                  className="text-[#D4AF37] hover:underline font-medium"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            </>
          )}

          {/* RECOVER MODE STEP 1: ENTER GMAIL */}
          {mode === 'recover' && recoverStep === 'email' && (
            <div className="rounded-xl border border-[#D4AF37]/35 bg-[#0B090A] p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#5C1624]">
                  <KeyRound className="w-5 h-5 text-[#D4AF37]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#F5EFE6]">
                    Recuperar acceso con código único por Gmail
                  </h3>
                  <p className="text-xs text-[#C9BFAF] mt-1 leading-relaxed">
                    Escribí el Gmail con el que te registraste en Noctabooks. Te enviaremos un código numérico único de 6 dígitos para habilitar el cambio de contraseña.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#C9BFAF] mb-1.5">
                  Gmail registrado
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tunombre@gmail.com"
                  className="w-full rounded-lg border border-[#3B161E] bg-[#140F11] px-3.5 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                  required
                />
              </div>
            </div>
          )}

          {/* RECOVER MODE STEP 2: ENTER 6-DIGIT CODE */}
          {mode === 'recover' && recoverStep === 'verify' && (
            <div className="rounded-xl border border-[#D4AF37]/40 bg-[#0B090A] p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#5C1624]">
                  <Mail className="w-5 h-5 text-[#D4AF37]" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#F5EFE6]">
                    Ingresá el código recibido en tu Gmail
                  </h3>
                  <p className="text-xs text-[#C9BFAF] mt-1 leading-relaxed">
                    Enviamos un código único de 6 dígitos a{' '}
                    <span className="text-[#D4AF37] font-medium">{email.trim().toLowerCase()}</span>.
                    Vence en 10 minutos.
                  </p>
                </div>
              </div>

              {renderBackupCodeNotice((code) => setRecoverCode(code))}

              <div>
                <label className="block text-xs text-[#C9BFAF] mb-1.5">
                  Código único de 6 dígitos
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={recoverCode}
                  onChange={(e) => setRecoverCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl border border-[#D4AF37]/45 bg-[#140F11] px-4 py-3 text-center text-2xl font-mono-tabular font-semibold tracking-[0.45em] text-[#F5EFE6] placeholder-[#4B3D38] focus:border-[#D4AF37] focus:outline-none"
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleResendCode('recover')}
                  disabled={sendingCode || cooldownSec > 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/40 bg-[#5C1624]/60 px-3.5 py-2 text-xs font-medium text-[#D4AF37] hover:bg-[#5C1624] disabled:opacity-50 min-h-[40px]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sendingCode ? 'animate-spin' : ''}`} />
                  <span>
                    {sendingCode
                      ? 'Enviando...'
                      : cooldownSec > 0
                        ? `Reenviar código (${cooldownSec}s)`
                        : 'Reenviar código'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRecoverStep('email');
                    setRecoverCode('');
                    setBackupCode('');
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B161E] px-3 py-2 text-xs text-[#C9BFAF] hover:border-[#D4AF37] hover:text-[#F5EFE6] min-h-[40px]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Cambiar Gmail</span>
                </button>
              </div>
            </div>
          )}

          {/* RECOVER MODE STEP 3: CREATE NEW PASSWORD */}
          {mode === 'recover' && recoverStep === 'reset' && (
            <div className="rounded-xl border border-[#D4AF37]/40 bg-[#0B090A] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3.5 py-2.5 text-xs text-emerald-200">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Gmail verificado: <strong>{email.trim().toLowerCase()}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRecoverStep('email');
                    setRecoverToken('');
                    setRecoverCode('');
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className="text-[11px] text-[#C9BFAF] hover:text-[#D4AF37] underline"
                >
                  Cambiar cuenta
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#C9BFAF] mb-1.5">
                    Nueva contraseña (mín. 8 caracteres)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      minLength={8}
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-[#3B161E] bg-[#140F11] pl-3.5 pr-11 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#C9BFAF] hover:text-[#D4AF37]"
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#C9BFAF] mb-1.5">
                    Confirmar nueva contraseña
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repetí tu nueva clave"
                      minLength={8}
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-[#3B161E] bg-[#140F11] pl-3.5 pr-11 py-2.5 text-sm text-[#F5EFE6] placeholder-[#6E625B] focus:border-[#D4AF37] focus:outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#C9BFAF] hover:text-[#D4AF37]"
                      aria-label={showConfirmPassword ? 'Ocultar confirmación' : 'Ver confirmación'}
                      title={showConfirmPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-2.5 text-xs text-red-200 leading-relaxed">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-200 leading-relaxed">
              {successMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || sendingCode || isMaintenanceBlocked}
            className="w-full rounded-lg bg-[#D4AF37] py-3 text-sm font-semibold text-[#0B090A] hover:bg-[#E0BE4C] transition-colors disabled:opacity-50 min-h-[44px]"
          >
            {loading || sendingCode
              ? 'Procesando verificación...'
              : isMaintenanceBlocked
                ? 'Registro público pausado (Modo Mantenimiento)'
                : mode === 'login'
                  ? 'Iniciar sesión en Noctabooks'
                  : mode === 'recover'
                    ? recoverStep === 'email'
                      ? 'Enviar código único a mi Gmail'
                      : recoverStep === 'verify'
                        ? 'Verificar código de 6 dígitos'
                        : 'Guardar nueva contraseña e ingresar'
                    : registerStep === 'details'
                      ? 'Enviar código único de 6 dígitos a mi Gmail'
                      : 'Confirmar código y activar cuenta'}
          </button>

          {mode === 'register' && registerStep === 'details' && (
            <p className="text-center text-xs text-[#C9BFAF]">
              ¿Ya tenés cuenta?{' '}
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="text-[#D4AF37] hover:underline font-semibold"
              >
                Iniciá sesión acá
              </button>{' '}
              ·{' '}
              <button
                type="button"
                onClick={() => switchMode('recover')}
                className="text-[#C9BFAF] hover:text-[#D4AF37] underline"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </p>
          )}
        </form>
        <p className="mt-4 text-[11px] leading-relaxed text-[#9C8D80] text-center">
          © 2026 Noctabooks. Todos los derechos reservados sobre el diseño, marca y estructura de la plataforma. Cada obra publicada pertenece exclusivamente a su autor/a registrado/a.
        </p>
      </div>
    </div>
  );
};
