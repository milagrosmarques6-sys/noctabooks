import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';

export type PageTurnEffect = 'realistic' | 'torn' | 'crumple' | 'fire' | 'smooth';

export const PAGE_TURN_EFFECT_OPTIONS: Array<{
  id: PageTurnEffect;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'realistic',
    label: 'Hoja Realista (Libro físico)',
    shortLabel: 'Hoja Realista',
    description: 'Curva 3D de derecha a izquierda con sombra de libro en papel.',
  },
  {
    id: 'torn',
    label: 'Hoja Arrancada',
    shortLabel: 'Hoja Arrancada',
    description: 'Corte irregular desde el borde que cae revelando la nueva hoja.',
  },
  {
    id: 'crumple',
    label: 'Bollo de Papel',
    shortLabel: 'Bollo de Papel',
    description: 'Se arruga en el centro y sale volando antes de desplegar el texto.',
  },
  {
    id: 'fire',
    label: 'Fuego / Ceniza',
    shortLabel: 'Fuego / Ceniza',
    description: 'Brasas doradas y humo consumen la página de abajo hacia arriba.',
  },
  {
    id: 'smooth',
    label: 'Deslizamiento Suave (Clásico)',
    shortLabel: 'Deslizamiento Suave',
    description: 'Transición rápida y limpia ideal para lectura continua.',
  },
];

export interface OutgoingPageSnapshot {
  id: string;
  novelTitle: string;
  authorLine: string;
  chapterTitle: string;
  paragraphs: string[];
  effect: PageTurnEffect;
  direction: 'forward' | 'backward';
  paperTheme: 'dark' | 'burgundy' | 'parchment' | 'ivory';
}

interface PageTurnTransitionStageProps {
  outgoing: OutgoingPageSnapshot | null;
  isLightPaper: boolean;
  fontClass: string;
  fontSize: number;
  lineHeight: number;
  onAnimationComplete: () => void;
}

const FireEmberCanvas: React.FC<{ active: boolean }> = ({ active }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width));
    const height = Math.max(320, Math.round(rect.height));
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    interface Particle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      kind: 'spark' | 'ash';
      life: number;
      maxLife: number;
    }

    const particles: Particle[] = [];
    const durationMs = 760;
    const startTime = performance.now();
    let rafId = 0;

    const spawnRow = (burnY: number, count: number) => {
      for (let i = 0; i < count; i++) {
        if (particles.length >= 44) break;
        const isSpark = Math.random() > 0.35;
        particles.push({
          x: Math.random() * width,
          y: burnY + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.5) * 1.6,
          vy: isSpark ? -(1.4 + Math.random() * 2.4) : -(0.7 + Math.random() * 1.4),
          size: isSpark ? 1.6 + Math.random() * 2.4 : 2.2 + Math.random() * 3.2,
          alpha: isSpark ? 0.95 : 0.65,
          kind: isSpark ? 'spark' : 'ash',
          life: 0,
          maxLife: 24 + Math.random() * 22,
        });
      }
    };

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const burnY = height * (1 - progress);

      ctx.clearRect(0, 0, width, height);

      if (progress < 0.94) {
        spawnRow(burnY, 3);
      }

      // Soft ember glow line at burn front
      if (progress < 0.98) {
        const grad = ctx.createLinearGradient(0, burnY - 22, 0, burnY + 14);
        grad.addColorStop(0, 'rgba(92, 22, 36, 0)');
        grad.addColorStop(0.45, 'rgba(255, 90, 31, 0.55)');
        grad.addColorStop(0.75, 'rgba(212, 175, 55, 0.9)');
        grad.addColorStop(1, 'rgba(255, 243, 196, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, burnY - 22, width, 36);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life += 1;
        const fade = Math.max(0, 1 - p.life / p.maxLife);
        if (fade <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + fade * 0.6), 0, Math.PI * 2);
        if (p.kind === 'spark') {
          ctx.fillStyle = `rgba(212, 175, 55, ${(p.alpha * fade).toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(110, 96, 88, ${(p.alpha * fade).toFixed(2)})`;
        }
        ctx.fill();
      }

      if (elapsed < durationMs + 140) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-20"
    />
  );
};

export const PageTurnTransitionStage: React.FC<PageTurnTransitionStageProps> = ({
  outgoing,
  isLightPaper,
  fontClass,
  fontSize,
  lineHeight,
  onAnimationComplete,
}) => {
  const completedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!outgoing) return;
    completedRef.current = null;
    const durationMs =
      outgoing.effect === 'fire'
        ? 820
        : outgoing.effect === 'crumple'
          ? 700
          : outgoing.effect === 'torn'
            ? 620
            : outgoing.effect === 'realistic'
              ? 640
              : 240;

    const timer = window.setTimeout(() => {
      if (completedRef.current !== outgoing.id) {
        completedRef.current = outgoing.id;
        onAnimationComplete();
      }
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [outgoing, onAnimationComplete]);

  if (!outgoing || outgoing.effect === 'smooth') return null;

  const sheetSurfaceClass =
    outgoing.paperTheme === 'parchment'
      ? 'paper-texture-parchment border-[#D6CEBE] text-[#231B16]'
      : outgoing.paperTheme === 'ivory'
        ? 'paper-texture-ivory border-[#D8CEBE] text-[#1A1614]'
        : outgoing.paperTheme === 'burgundy'
          ? 'paper-texture-burgundy border-[#5C1624] text-[#F5EFE6]'
          : 'paper-texture-dark border-[#3B161E] text-[#F5EFE6]';

  const forward = outgoing.direction === 'forward';

  const SnapshotSheetBody = (
    <div className="p-5 sm:p-7 space-y-4 overflow-hidden select-none">
      <div className="border-b pb-3" style={{ borderColor: isLightPaper ? '#D6CEBE' : '#2E161C' }}>
        <p className="text-[11px] tracking-widest uppercase text-[#D4AF37] mb-1 truncate">
          {outgoing.novelTitle} · {outgoing.authorLine}
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-semibold truncate">
          {outgoing.chapterTitle}
        </h2>
      </div>
      <div
        className={`space-y-4 ${fontClass} opacity-90`}
        style={{ fontSize: `${Math.min(fontSize, 20)}px`, lineHeight }}
      >
        {outgoing.paragraphs.slice(0, 4).map((p, idx) => (
          <p key={idx} className="line-clamp-4">
            {p}
          </p>
        ))}
      </div>
    </div>
  );

  // 1. Hoja Realista (Libro físico)
  if (outgoing.effect === 'realistic') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 overflow-visible"
        style={{ perspective: '1800px' }}
      >
        <motion.div
          key={outgoing.id}
          initial={{
            rotateY: 0,
            skewY: 0,
            opacity: 1,
            scaleX: 1,
          }}
          animate={{
            rotateY: forward ? -162 : 162,
            skewY: forward ? [0, -3.5, -1.5, 0] : [0, 3.5, 1.5, 0],
            scaleX: [1, 0.96, 0.98],
            opacity: [1, 0.98, 0.72, 0],
          }}
          transition={{
            duration: 0.62,
            ease: [0.32, 0.08, 0.24, 1],
          }}
          style={{
            transformOrigin: forward ? 'left center' : 'right center',
            transformStyle: 'preserve-3d',
            backfaceVisibility: 'hidden',
            willChange: 'transform, opacity',
          }}
          className={`relative h-[min(78vh,640px)] rounded-2xl border shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden ${sheetSurfaceClass}`}
        >
          {SnapshotSheetBody}
          {/* Spine & Curl Shadow */}
          <motion.div
            initial={{ opacity: 0.08 }}
            animate={{ opacity: [0.08, 0.62, 0.25] }}
            transition={{ duration: 0.62 }}
            className="pointer-events-none absolute inset-0"
            style={{
              background: forward
                ? 'linear-gradient(90deg, rgba(0,0,0,0.45) 0%, rgba(212,175,55,0.09) 28%, rgba(0,0,0,0.22) 85%, rgba(0,0,0,0.5) 100%)'
                : 'linear-gradient(270deg, rgba(0,0,0,0.45) 0%, rgba(212,175,55,0.09) 28%, rgba(0,0,0,0.22) 85%, rgba(0,0,0,0.5) 100%)',
            }}
          />
        </motion.div>
      </div>
    );
  }

  // 2. Hoja Arrancada
  if (outgoing.effect === 'torn') {
    const tornClipPath = forward
      ? 'polygon(0% 0%, 96% 0%, 93% 6%, 98% 12%, 92% 18%, 97% 25%, 91% 31%, 98% 38%, 93% 45%, 97% 52%, 91% 59%, 98% 66%, 92% 74%, 97% 81%, 91% 88%, 96% 95%, 93% 100%, 0% 100%)'
      : 'polygon(4% 0%, 100% 0%, 100% 100%, 5% 100%, 8% 94%, 2% 87%, 9% 80%, 3% 73%, 8% 66%, 2% 58%, 9% 51%, 3% 44%, 8% 37%, 2% 30%, 9% 23%, 3% 16%, 8% 9%, 4% 3%)';

    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
        <motion.div
          key={outgoing.id}
          initial={{
            x: 0,
            y: 0,
            rotateZ: 0,
            opacity: 1,
          }}
          animate={{
            x: forward ? [0, -18, -140, -280] : [0, 18, 140, 280],
            y: [0, 12, 85, 220],
            rotateZ: forward ? [0, -2, -11, -22] : [0, 2, 11, 22],
            opacity: [1, 0.98, 0.85, 0],
          }}
          transition={{
            duration: 0.6,
            ease: [0.22, 0.68, 0.36, 1],
          }}
          style={{
            clipPath: tornClipPath,
            willChange: 'transform, opacity',
          }}
          className={`relative h-[min(78vh,640px)] rounded-l-xl border shadow-2xl overflow-hidden ${sheetSurfaceClass}`}
        >
          {SnapshotSheetBody}
          {/* Torn gold-paper rim highlight */}
          <div
            className="pointer-events-none absolute inset-y-0 w-3"
            style={{
              [forward ? 'right' : 'left']: 0,
              background:
                'linear-gradient(180deg, rgba(212,175,55,0.45), rgba(92,22,36,0.55), rgba(212,175,55,0.35))',
            }}
          />
        </motion.div>
      </div>
    );
  }

  // 3. Bollo de Papel
  if (outgoing.effect === 'crumple') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
        <motion.div
          key={outgoing.id}
          initial={{
            scale: 1,
            x: 0,
            y: 0,
            rotateZ: 0,
            borderRadius: '16px',
            opacity: 1,
          }}
          animate={{
            scale: [1, 0.56, 0.28, 0.16, 0.06],
            x: forward ? [0, 0, 20, 180, 320] : [0, 0, -20, -180, -320],
            y: [0, -10, -20, -130, -260],
            rotateZ: forward ? [0, -18, 95, 320, 560] : [0, 18, -95, -320, -560],
            borderRadius: ['16px', '38%', '48%', '50%', '50%'],
            opacity: [1, 0.98, 0.94, 0.72, 0],
          }}
          transition={{
            duration: 0.68,
            times: [0, 0.28, 0.5, 0.78, 1],
            ease: [0.35, 0.1, 0.25, 1],
          }}
          style={{
            willChange: 'transform, opacity, border-radius',
            transformOrigin: 'center center',
          }}
          className={`relative h-[min(78vh,640px)] border shadow-2xl overflow-hidden ${sheetSurfaceClass}`}
        >
          {SnapshotSheetBody}
          {/* Paper crease fold overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.55, 0.9, 0.95] }}
            transition={{ duration: 0.68 }}
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                'conic-gradient(from 45deg at 50% 50%, rgba(0,0,0,0.38) 0deg, rgba(212,175,55,0.16) 55deg, rgba(0,0,0,0.42) 115deg, rgba(255,255,255,0.14) 170deg, rgba(0,0,0,0.45) 235deg, rgba(212,175,55,0.12) 300deg, rgba(0,0,0,0.38) 360deg)',
            }}
          />
        </motion.div>
      </div>
    );
  }

  // 4. Fuego / Ceniza
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      <div className="relative h-[min(78vh,640px)]">
        <motion.div
          key={outgoing.id}
          initial={{
            clipPath: 'inset(0% 0% 0% 0%)',
            opacity: 1,
            filter: 'brightness(1)',
          }}
          animate={{
            clipPath: 'inset(0% 0% 100% 0%)',
            opacity: [1, 0.98, 0.92, 0.85],
            filter: ['brightness(1)', 'brightness(0.95)', 'brightness(0.85)'],
          }}
          transition={{
            duration: 0.76,
            ease: [0.37, 0, 0.63, 1],
          }}
          style={{ willChange: 'clip-path, opacity' }}
          className={`relative h-full rounded-2xl border shadow-2xl overflow-hidden ${sheetSurfaceClass}`}
        >
          {SnapshotSheetBody}
          {/* Darkened scorched gradient edge at bottom */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
            style={{
              background:
                'linear-gradient(to top, rgba(28,8,12,0.92) 0%, rgba(92,22,36,0.55) 45%, transparent 100%)',
            }}
          />
        </motion.div>
        <FireEmberCanvas active={true} />
      </div>
    </div>
  );
};
