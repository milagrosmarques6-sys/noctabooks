export interface CommentModerationResult {
  allowed: boolean;
  severity: 'none' | 'coexistence' | 'zero_tolerance';
  violatedLaw: string;
  reason: string;
}

export const COMMENT_MODERATION_REMINDER =
  'Norma estricta de comentarios: comentá con respeto. Queda prohibido hablar de sexo explícito o contenido sexual gráfico, así como discriminación, racismo, homofobia, insultos, acoso, odio, spam, spoilers malintencionados e infracciones graves (zoofilia, incesto, abuso infantil).';

function normalizeForModeration(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');
}

const ZERO_TOLERANCE_RULES: Array<{ regex: RegExp; law: string }> = [
  {
    regex: /\b(zoofilia|bestialidad|sexo\s+con\s+animales|zoofil[oa]s?)\b/i,
    law: 'Prohibición absoluta de zoofilia',
  },
  {
    regex: /\b(pedofilia|pedofil[oa]s?|pornografia\s+infantil|abuso\s+sexual\s+infantil|explotacion\s+sexual\s+infantil|csam)\b/i,
    law: 'Protección absoluta contra el abuso y explotación infantil',
  },
  {
    regex: /\b(incesto|sexo\s+con\s+mi\s+(hija|hijo|hermana|hermano|madre|padre)|relacion\s+incestuosa)\b/i,
    law: 'Prohibición absoluta de incesto',
  },
];

const EXPLICIT_SEX_RULES: Array<{ regex: RegExp; reason: string }> = [
  {
    regex:
      /\b(sexo\s+explicito|contenido\s+sexual\s+grafico|porno(grafia)?|xxx|nudes?|pack\s+hot|onlyfans)\b/i,
    reason:
      'Queda estrictamente prohibido publicar contenido sexual explícito, gráfico o pornográfico en los comentarios.',
  },
  {
    regex:
      /\b(sexo\s+oral|sexo\s+anal|penetracion|penetraciones|eyaculacion|eyacular|masturbacion|masturbar(se|me)?|mamada|chupada|chuparmela|chuparsela|felacion|cunnilingus)\b/i,
    reason:
      'No se permite hablar de actos sexuales explícitos o contenido sexual gráfico en comentarios, reseñas o chats.',
  },
  {
    regex:
      /\b(pene|vagina|clitoris|verga|pija|chota|poronga|concha\s+(de|tu|su)|tetas|pezones\s+duros|culo\s+(rico|abierto)|follar(me|te|se)?|follada|cogerme|cogerse|meteme\s+la|metemela)\b/i,
    reason:
      'Tu comentario incluye lenguaje o referencias sexuales explícitas prohibidas por las normas de convivencia de Noctabooks.',
  },
];

const DISCRIMINATION_HATE_INSULT_RULES: Array<{ regex: RegExp; reason: string }> = [
  {
    regex:
      /\b(matate|suicidate|ojala\s+te\s+mueras|te\s+voy\s+a\s+matar|muerete|muere\s+basura)\b/i,
    reason:
      'Tu comentario contiene amenazas o incitación al daño, lo cual está estrictamente prohibido en Noctabooks.',
  },
  {
    regex:
      /\b(maricon(es|a|azos?)?|marica|trolo|puto\s+de\s+mierda|torta\s+de\s+mierda|lesbiana\s+de\s+mierda|travesti\s+de\s+mierda|enfermos\s+homosexuales|homofobia|sidoso)\b/i,
    reason:
      'Queda estrictamente prohibida cualquier expresión de homofobia, transfobia o discriminación por orientación o identidad.',
  },
  {
    regex:
      /\b(negro\s+de\s+mierda|negra\s+de\s+mierda|indio\s+de\s+mierda|sudaca|mono\s+de\s+mierda|villero\s+de\s+mierda|raza\s+inferior|supremacia\s+blanca|nazi|neonazi|judios\s+de\s+mierda)\b/i,
    reason:
      'Queda estrictamente prohibido el racismo, la xenofobia o cualquier discurso discriminatorio en Noctabooks.',
  },
  {
    regex:
      /\b(put[ao]s?|pelotud[ao]s?|forr[ao]s?|tarad[ao]s?|imbecil(es)?|idiotas?|estupid[ao]s?|retrasad[ao]s?|mogolic[ao]s?|mongolic[ao]s?|maldit[ao]\s+basura|das\s+asco|mierda\s+humana|hija\s+de\s+puta|hijo\s+de\s+puta|la\s+concha\s+de\s+tu\s+madre)\b/i,
    reason:
      'No se permiten insultos, agresiones verbales ni acoso en los comentarios. Mantené una crítica respetuosa.',
  },
];

const SPAM_RULES: Array<{ regex: RegExp; reason: string }> = [
  {
    regex: /(https?:\/\/[^\s]+|bit\.ly\/|tinyurl\.com\/|t\.me\/|wa\.me\/)/i,
    reason:
      'Por seguridad contra spam y enlaces maliciosos, no se permiten URLs externas en los comentarios.',
  },
  {
    regex:
      /\b(gana\s+dinero\s+facil|casino\s+online|apuestas\s+gratis|cripto\s+gratis|seguime\s+y\s+te\s+sigo|spam\s+masivo)\b/i,
    reason: 'Tu comentario fue bloqueado por el filtro automático anti-spam.',
  },
];

const UNMARKED_SPOILER_PATTERNS: RegExp[] = [
  /\b(al\s+final\s+(muere|se\s+muere|era\s+el\s+asesino|era\s+la\s+asesina)|el\s+asesino\s+es|la\s+asesina\s+es|el\s+traidor\s+es|spoiler\s*:)\b/i,
];

export function moderateCommentText(
  rawText: string,
  options?: { isMarkedSpoiler?: boolean },
): CommentModerationResult {
  const text = (rawText || '').trim();
  if (!text) {
    return {
      allowed: false,
      severity: 'coexistence',
      violatedLaw: 'Comentario vacío',
      reason: 'Escribí un mensaje antes de publicar.',
    };
  }

  const normalized = normalizeForModeration(text);

  for (const rule of ZERO_TOLERANCE_RULES) {
    if (rule.regex.test(text) || rule.regex.test(normalized)) {
      return {
        allowed: false,
        severity: 'zero_tolerance',
        violatedLaw: rule.law,
        reason:
          'Contenido bloqueado al instante por infringir las Leyes de Tolerancia Cero de Noctabooks.',
      };
    }
  }

  for (const rule of EXPLICIT_SEX_RULES) {
    if (rule.regex.test(text) || rule.regex.test(normalized)) {
      return {
        allowed: false,
        severity: 'coexistence',
        violatedLaw: 'Prohibición de sexo explícito o contenido sexual gráfico en comentarios',
        reason: rule.reason,
      };
    }
  }

  for (const rule of DISCRIMINATION_HATE_INSULT_RULES) {
    if (rule.regex.test(text) || rule.regex.test(normalized)) {
      return {
        allowed: false,
        severity: 'coexistence',
        violatedLaw: 'Prohibición de discriminación, racismo, homofobia, insultos y acoso',
        reason: rule.reason,
      };
    }
  }

  for (const rule of SPAM_RULES) {
    if (rule.regex.test(text) || rule.regex.test(normalized)) {
      return {
        allowed: false,
        severity: 'coexistence',
        violatedLaw: 'Prohibición de spam y enlaces no autorizados',
        reason: rule.reason,
      };
    }
  }

  // Repeated character flood / copy-paste spam detection
  if (/(.)\1{14,}/.test(text)) {
    return {
      allowed: false,
      severity: 'coexistence',
      violatedLaw: 'Filtro anti-spam',
      reason: 'Evitá repetir el mismo carácter excesivamente.',
    };
  }

  if (!options?.isMarkedSpoiler) {
    for (const pat of UNMARKED_SPOILER_PATTERNS) {
      if (pat.test(text) || pat.test(normalized)) {
        return {
          allowed: false,
          severity: 'coexistence',
          violatedLaw: 'Protección contra spoilers malintencionados',
          reason:
            'Detectamos un posible spoiler sin marcar. Activá el aviso de spoilers o reformulá sin revelar el final.',
        };
      }
    }
  }

  return {
    allowed: true,
    severity: 'none',
    violatedLaw: 'Ninguna',
    reason: 'Comentario válido.',
  };
}
