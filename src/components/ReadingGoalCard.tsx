import React, { useEffect, useState } from 'react';
import { Check, Clock, Target } from 'lucide-react';
import type { ReadingGoal, ReadingStreakState } from '../types';

interface ReadingGoalCardProps {
  readingStreak: ReadingStreakState;
  readingGoal?: ReadingGoal;
  onSaveGoal: (goal: ReadingGoal) => void;
}

const DAILY_PRESETS = [15, 30, 45, 60];
const MONTHLY_PRESETS = [300, 600, 900, 1500];

export const ReadingGoalCard: React.FC<ReadingGoalCardProps> = ({
  readingStreak,
  readingGoal,
  onSaveGoal,
}) => {
  const activeGoal: ReadingGoal = readingGoal ?? {
    period: 'daily',
    targetMinutes: 30,
  };

  const [periodDraft, setPeriodDraft] = useState<'daily' | 'monthly'>(activeGoal.period);
  const [minutesDraft, setMinutesDraft] = useState<string>(String(activeGoal.targetMinutes));
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setPeriodDraft(activeGoal.period);
    setMinutesDraft(String(activeGoal.targetMinutes));
  }, [activeGoal.period, activeGoal.targetMinutes]);

  const safeStreak: ReadingStreakState = {
    consecutiveNights: Number.isFinite(readingStreak?.consecutiveNights)
      ? readingStreak.consecutiveNights
      : 0,
    lastReadDate: typeof readingStreak?.lastReadDate === 'string' ? readingStreak.lastReadDate : '',
    midnightMinutes: Number.isFinite(readingStreak?.midnightMinutes)
      ? readingStreak.midnightMinutes
      : 0,
    totalReadingMinutes: Number.isFinite(readingStreak?.totalReadingMinutes)
      ? readingStreak.totalReadingMinutes
      : 0,
    unlockedBadges: Array.isArray(readingStreak?.unlockedBadges)
      ? readingStreak.unlockedBadges
      : [],
    dailyMinutes:
      readingStreak?.dailyMinutes && typeof readingStreak.dailyMinutes === 'object'
        ? readingStreak.dailyMinutes
        : {},
    monthlyMinutes:
      readingStreak?.monthlyMinutes && typeof readingStreak.monthlyMinutes === 'object'
        ? readingStreak.monthlyMinutes
        : {},
  };

  const today = new Date().toISOString().slice(0, 10);
  const monthKey = today.slice(0, 7);

  const rawCurrentMinutes =
    activeGoal.period === 'daily'
      ? safeStreak.dailyMinutes?.[today] ?? 0
      : safeStreak.monthlyMinutes?.[monthKey] ??
        (safeStreak.lastReadDate.startsWith(monthKey) ? safeStreak.totalReadingMinutes : 0);
  const currentMinutes = Number.isFinite(rawCurrentMinutes) ? Math.max(0, rawCurrentMinutes) : 0;

  const safeTarget = Math.max(
    1,
    Number.isFinite(activeGoal.targetMinutes) ? activeGoal.targetMinutes : 30,
  );
  const progressRatio = Math.min(1, currentMinutes / safeTarget);
  const progressPct = Math.round(progressRatio * 100);
  const isGoalReached = currentMinutes >= safeTarget;
  const remainingMinutes = Math.max(0, safeTarget - currentMinutes);

  // Circular SVG progress ring math
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressRatio);

  const commitGoal = (nextPeriod: 'daily' | 'monthly', nextMinutes: number) => {
    const clamped = Math.max(5, Math.min(20000, Math.round(nextMinutes)));
    onSaveGoal({
      period: nextPeriod,
      targetMinutes: clamped,
      lastCelebratedPeriodKey: readingGoal?.lastCelebratedPeriodKey,
    });
    setMinutesDraft(String(clamped));
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const handlePeriodSwitch = (nextPeriod: 'daily' | 'monthly') => {
    setPeriodDraft(nextPeriod);
    const suggested =
      nextPeriod === 'daily'
        ? activeGoal.period === 'daily'
          ? activeGoal.targetMinutes
          : 30
        : activeGoal.period === 'monthly'
          ? activeGoal.targetMinutes
          : 600;
    commitGoal(nextPeriod, suggested);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(minutesDraft);
    if (!Number.isFinite(parsed) || parsed < 5) return;
    commitGoal(periodDraft, parsed);
  };

  const presets = periodDraft === 'daily' ? DAILY_PRESETS : MONTHLY_PRESETS;

  return (
    <section
      aria-label="Meta de minutos de lectura"
      className="rounded-2xl border border-[#5C1624] bg-[#140F11] p-5 sm:p-6"
    >
      <div className="flex flex-col md:flex-row md:items-center gap-6">
        {/* Circular Progress Bar */}
        <div className="flex items-center gap-5 shrink-0">
          <div className="relative h-32 w-32 flex items-center justify-center shrink-0">
            <svg
              className="h-32 w-32 -rotate-90"
              viewBox="0 0 128 128"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Progreso de meta ${activeGoal.period === 'daily' ? 'diaria' : 'mensual'}: ${progressPct}%`}
            >
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke="#251116"
                strokeWidth="10"
              />
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke={isGoalReached ? '#E0BE4C' : '#D4AF37'}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-500 ease-out"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono-tabular text-2xl font-bold text-[#F5EFE6]">
                {progressPct}%
              </span>
              <span className="font-mono-tabular text-[11px] text-[#C9BFAF]">
                {currentMinutes}/{safeTarget} m
              </span>
            </div>
          </div>

          <div className="md:hidden space-y-1">
            <p className="text-xs uppercase tracking-widest text-[#D4AF37]">
              Meta de Lectura
            </p>
            <h3 className="font-display text-2xl font-semibold text-[#F5EFE6]">
              {activeGoal.period === 'daily' ? 'Objetivo Diario' : 'Objetivo Mensual'}
            </h3>
            <p className="text-xs text-[#C9BFAF]">
              {isGoalReached
                ? 'Meta alcanzada'
                : `Faltan ${remainingMinutes} min`}
            </p>
          </div>
        </div>

        {/* Controls & Status */}
        <div className="flex-1 space-y-4 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="hidden md:block">
              <p className="text-xs uppercase tracking-widest text-[#D4AF37]">
                Meta de Lectura · {activeGoal.period === 'daily' ? 'Diaria' : 'Mensual'}
              </p>
              <h3 className="font-display text-2xl font-semibold text-[#F5EFE6]">
                {activeGoal.period === 'daily'
                  ? `Meta de hoy: ${safeTarget} minutos`
                  : `Meta del mes: ${safeTarget} minutos`}
              </h3>
            </div>

            <div
              role="group"
              aria-label="Frecuencia de meta"
              className="inline-flex items-center gap-1 rounded-xl border border-[#3B161E] bg-[#0B090A] p-1"
            >
              <button
                type="button"
                onClick={() => handlePeriodSwitch('daily')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  periodDraft === 'daily'
                    ? 'bg-[#5C1624] text-[#D4AF37]'
                    : 'text-[#C9BFAF] hover:text-[#F5EFE6]'
                }`}
              >
                Meta diaria
              </button>
              <button
                type="button"
                onClick={() => handlePeriodSwitch('monthly')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  periodDraft === 'monthly'
                    ? 'bg-[#5C1624] text-[#D4AF37]'
                    : 'text-[#C9BFAF] hover:text-[#F5EFE6]'
                }`}
              >
                Meta mensual
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {isGoalReached ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#D4AF37]">
                <Check className="w-4 h-4 shrink-0" />
                <span>
                  ¡Meta cumplida! Leíste {currentMinutes} de {safeTarget} min{' '}
                  {activeGoal.period === 'daily' ? 'hoy' : 'este mes'}.
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#C9BFAF]">
                <Clock className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>
                  Llevás <strong className="font-mono-tabular text-[#F5EFE6]">{currentMinutes} min</strong>{' '}
                  · Te faltan{' '}
                  <strong className="font-mono-tabular text-[#D4AF37]">{remainingMinutes} min</strong>{' '}
                  {activeGoal.period === 'daily' ? 'hoy' : 'este mes'}.
                </span>
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {presets.map((preset) => {
                const selected = activeGoal.period === periodDraft && activeGoal.targetMinutes === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => commitGoal(periodDraft, preset)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'border-[#D4AF37] bg-[#5C1624] text-[#D4AF37] font-semibold'
                        : 'border-[#3B161E] bg-[#0B090A] text-[#C9BFAF] hover:border-[#D4AF37]/50 hover:text-[#F5EFE6]'
                    }`}
                  >
                    {preset} min
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="reading-goal-minutes" className="sr-only">
                Minutos objetivo
              </label>
              <input
                id="reading-goal-minutes"
                type="number"
                min={5}
                max={20000}
                step={5}
                value={minutesDraft}
                onChange={(e) => setMinutesDraft(e.target.value)}
                className="w-24 rounded-lg border border-[#3B161E] bg-[#0B090A] px-3 py-1.5 text-xs font-mono-tabular text-[#F5EFE6] focus:border-[#D4AF37] focus:outline-none min-h-[36px]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-1.5 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C] transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <Target className="w-3.5 h-3.5" />
                <span>Guardar meta</span>
              </button>
            </div>

            {savedToast && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D4AF37]">
                <Check className="w-3.5 h-3.5" />
                Meta actualizada
              </span>
            )}
          </form>
        </div>
      </div>
    </section>
  );
};
