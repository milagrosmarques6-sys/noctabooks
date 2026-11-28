import React, { useMemo, useState } from 'react';
import { BarChart3, BookOpen, Clock, Moon, Plus } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { LibraryEntry, Novel, ReadingStreakState } from '../types';

interface AnnualReadingSummaryProps {
  readingStreak: ReadingStreakState;
  library: LibraryEntry[];
  novels: Novel[];
  onActionEmptyLibrary?: () => void;
}

interface MonthlyHoursDatum {
  monthKey: string;
  mes: string;
  mesLargo: string;
  horas: number;
  minutos: number;
  libros: number;
  terminados: number;
}

interface FavoriteGenreDatum {
  genre: string;
  libros: number;
  terminados: number;
  promedio: number;
}

const MONTHS_ES: Array<{ code: string; short: string; long: string }> = [
  { code: '01', short: 'Ene', long: 'Enero' },
  { code: '02', short: 'Feb', long: 'Febrero' },
  { code: '03', short: 'Mar', long: 'Marzo' },
  { code: '04', short: 'Abr', long: 'Abril' },
  { code: '05', short: 'May', long: 'Mayo' },
  { code: '06', short: 'Jun', long: 'Junio' },
  { code: '07', short: 'Jul', long: 'Julio' },
  { code: '08', short: 'Ago', long: 'Agosto' },
  { code: '09', short: 'Sep', long: 'Septiembre' },
  { code: '10', short: 'Oct', long: 'Octubre' },
  { code: '11', short: 'Nov', long: 'Noviembre' },
  { code: '12', short: 'Dic', long: 'Diciembre' },
];

const GENRE_BAR_COLORS = [
  '#D4AF37',
  '#9E2A40',
  '#C59B27',
  '#7A1E30',
  '#E0BE4C',
  '#5C1624',
  '#A67C2E',
];

function formatMinutesAsHours(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export const AnnualReadingSummary: React.FC<AnnualReadingSummaryProps> = ({
  readingStreak,
  library,
  novels,
  onActionEmptyLibrary,
}) => {
  const safeLibrary = useMemo(
    () =>
      Array.isArray(library)
        ? library.filter((e): e is LibraryEntry => Boolean(e && typeof e === 'object'))
        : [],
    [library],
  );
  const safeNovels = useMemo(
    () =>
      Array.isArray(novels)
        ? novels.filter((n): n is Novel => Boolean(n && typeof n === 'object'))
        : [],
    [novels],
  );
  const safeStreak = useMemo<ReadingStreakState>(
    () => ({
      consecutiveNights: Number.isFinite(readingStreak?.consecutiveNights)
        ? readingStreak.consecutiveNights
        : 0,
      lastReadDate:
        typeof readingStreak?.lastReadDate === 'string' ? readingStreak.lastReadDate : '',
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
    }),
    [readingStreak],
  );

  const currentYear = String(new Date().getFullYear());

  const availableYears = useMemo(() => {
    const years = new Set<string>([currentYear]);
    for (const entry of safeLibrary) {
      const yr = typeof entry.exactDate === 'string' ? entry.exactDate.slice(0, 4) : '';
      if (yr && /^\d{4}$/.test(yr)) years.add(yr);
    }
    if (safeStreak.lastReadDate && /^\d{4}/.test(safeStreak.lastReadDate)) {
      years.add(safeStreak.lastReadDate.slice(0, 4));
    }
    if (safeStreak.monthlyMinutes) {
      for (const key of Object.keys(safeStreak.monthlyMinutes)) {
        const yr = key.slice(0, 4);
        if (/^\d{4}$/.test(yr)) years.add(yr);
      }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [currentYear, safeLibrary, safeStreak]);

  const [selectedYear, setSelectedYear] = useState<string>(currentYear);

  const activeYear = availableYears.includes(selectedYear) ? selectedYear : currentYear;

  const yearLibraryEntries = useMemo(
    () =>
      safeLibrary.filter(
        (entry) => typeof entry.exactDate === 'string' && entry.exactDate.startsWith(activeYear),
      ),
    [safeLibrary, activeYear],
  );

  const monthlyData = useMemo<MonthlyHoursDatum[]>(() => {
    const recordedMap = safeStreak.monthlyMinutes ?? {};
    const hasRecordedForYear = Object.keys(recordedMap).some((k) => k.startsWith(`${activeYear}-`));

    const fallbackMonthKey = (() => {
      if (hasRecordedForYear || safeStreak.totalReadingMinutes <= 0) return '';
      if (safeStreak.lastReadDate && safeStreak.lastReadDate.startsWith(activeYear)) {
        return safeStreak.lastReadDate.slice(0, 7);
      }
      if (activeYear === currentYear) {
        return new Date().toISOString().slice(0, 7);
      }
      return '';
    })();

    return MONTHS_ES.map((m) => {
      const monthKey = `${activeYear}-${m.code}`;
      const rawMinutes =
        recordedMap[monthKey] ??
        (fallbackMonthKey === monthKey ? safeStreak.totalReadingMinutes : 0);
      const minutos = Number.isFinite(rawMinutes) ? Math.max(0, Math.round(rawMinutes)) : 0;
      const horas = Math.round((minutos / 60) * 100) / 100;

      const monthEntries = yearLibraryEntries.filter(
        (entry) => typeof entry.exactDate === 'string' && entry.exactDate.startsWith(monthKey),
      );
      const terminados = monthEntries.filter((e) => e.status === 'Terminado').length;

      return {
        monthKey,
        mes: m.short,
        mesLargo: m.long,
        horas,
        minutos,
        libros: monthEntries.length,
        terminados,
      };
    });
  }, [activeYear, currentYear, safeStreak, yearLibraryEntries]);

  const peakMonthHours = useMemo(
    () => monthlyData.reduce((max, item) => Math.max(max, item.horas), 0),
    [monthlyData],
  );

  const totalMinutesInYear = useMemo(
    () => monthlyData.reduce((sum, item) => sum + item.minutos, 0),
    [monthlyData],
  );

  const genreData = useMemo<FavoriteGenreDatum[]>(() => {
    const sourceEntries = yearLibraryEntries.length > 0 ? yearLibraryEntries : safeLibrary;
    const grouped = new Map<string, { libros: number; terminados: number; ratingSum: number }>();

    for (const entry of sourceEntries) {
      const safeTitle = typeof entry.title === 'string' ? entry.title : '';
      const linkedNovel = safeNovels.find(
        (n) =>
          (entry.novelId && n.id === entry.novelId) ||
          (typeof n.title === 'string' &&
            n.title.trim().toLowerCase() === safeTitle.trim().toLowerCase()),
      );
      const genreLabel =
        entry.category ||
        linkedNovel?.category ||
        (Array.isArray(entry.importedChapters) && entry.importedChapters.length > 0
          ? 'Archivo privado'
          : 'Lectura general');

      const prev = grouped.get(genreLabel) ?? { libros: 0, terminados: 0, ratingSum: 0 };
      grouped.set(genreLabel, {
        libros: prev.libros + 1,
        terminados: prev.terminados + (entry.status === 'Terminado' ? 1 : 0),
        ratingSum: prev.ratingSum + (Number.isFinite(entry.rating) ? entry.rating : 0),
      });
    }

    return Array.from(grouped.entries())
      .map(([genre, stats]) => ({
        genre,
        libros: stats.libros,
        terminados: stats.terminados,
        promedio:
          stats.libros > 0 ? Math.round((stats.ratingSum / stats.libros) * 10) / 10 : 0,
      }))
      .sort((a, b) => b.libros - a.libros || b.terminados - a.terminados || b.promedio - a.promedio)
      .slice(0, 7);
  }, [safeLibrary, safeNovels, yearLibraryEntries]);

  const finishedInYear = useMemo(
    () => yearLibraryEntries.filter((e) => e.status === 'Terminado').length,
    [yearLibraryEntries],
  );

  const topGenreLabel = genreData[0]?.genre ?? '—';

  return (
    <section
      aria-label="Resumen Anual de Lectura"
      className="rounded-2xl border border-[#5C1624] bg-[#140F11] p-5 sm:p-6 space-y-5"
    >
      {/* Header + Year Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#3B161E] pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/40 bg-[#5C1624] shrink-0">
            <BarChart3 className="w-5 h-5 text-[#D4AF37]" />
          </div>
          <div>
            <p className="text-xs tracking-widest uppercase text-[#D4AF37]">
              Estadísticas Personales
            </p>
            <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EFE6]">
              Resumen Anual de Lectura
            </h3>
          </div>
        </div>

        <div
          role="group"
          aria-label="Seleccionar año"
          className="inline-flex items-center gap-1 rounded-xl border border-[#3B161E] bg-[#0B090A] p-1"
        >
          {availableYears.map((yr) => {
            const active = yr === activeYear;
            return (
              <button
                key={yr}
                type="button"
                onClick={() => setSelectedYear(yr)}
                className={`rounded-lg px-3 py-1.5 text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#5C1624] text-[#D4AF37]'
                    : 'text-[#C9BFAF] hover:text-[#F5EFE6]'
                }`}
              >
                {yr}
              </button>
            );
          })}
        </div>
      </div>

      {/* Key Metrics Strip (unboxed tabular figures) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#3B161E] bg-[#0B090A] p-4">
          <p className="text-xs text-[#A89A8E]">Horas leídas en {activeYear}</p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#D4AF37] mt-1">
            {formatMinutesAsHours(totalMinutesInYear)}
          </p>
        </div>

        <div className="rounded-xl border border-[#3B161E] bg-[#0B090A] p-4">
          <p className="text-xs text-[#A89A8E]">Lectura de madrugada</p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#F5EFE6] mt-1">
            {formatMinutesAsHours(safeStreak.midnightMinutes)}
          </p>
        </div>

        <div className="rounded-xl border border-[#3B161E] bg-[#0B090A] p-4">
          <p className="text-xs text-[#A89A8E]">Racha nocturna actual</p>
          <p className="font-mono-tabular text-xl sm:text-2xl font-semibold text-[#F5EFE6] mt-1">
            {safeStreak.consecutiveNights} {safeStreak.consecutiveNights === 1 ? 'noche' : 'noches'}
          </p>
        </div>

        <div className="rounded-xl border border-[#3B161E] bg-[#0B090A] p-4">
          <p className="text-xs text-[#A89A8E]">Género favorito · {finishedInYear} terminados</p>
          <p className="font-display text-xl sm:text-2xl font-semibold text-[#D4AF37] mt-1 truncate">
            {topGenreLabel}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: Horas leídas por mes */}
        <div className="rounded-xl border border-[#3B161E] bg-[#0B090A] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F5EFE6]">
              <Clock className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Horas leídas por mes ({activeYear})</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#9C8D80]">
              {totalMinutesInYear > 0
                ? `${(totalMinutesInYear / 60).toFixed(1).replace('.', ',')} h acumuladas`
                : 'Sin minutos aún'}
            </span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData}
                margin={{ top: 10, right: 8, left: -16, bottom: 2 }}
              >
                <CartesianGrid stroke="#251116" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="mes"
                  stroke="#9C8D80"
                  tick={{ fill: '#C9BFAF', fontSize: 11 }}
                  axisLine={{ stroke: '#3B161E' }}
                  tickLine={false}
                />
                <YAxis
                  stroke="#9C8D80"
                  tick={{ fill: '#9C8D80', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, (dataMax: number) => Math.max(1, Math.ceil(dataMax))]}
                  tickFormatter={(val: number) => `${val}h`}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(92, 22, 36, 0.28)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload as MonthlyHoursDatum;
                    return (
                      <div className="rounded-lg border border-[#D4AF37]/60 bg-[#140F11] px-3 py-2 text-xs shadow-xl space-y-0.5">
                        <p className="font-semibold text-[#D4AF37]">
                          {item.mesLargo} {activeYear}
                        </p>
                        <p className="text-[#F5EFE6] font-mono-tabular">
                          Tiempo leído: {formatMinutesAsHours(item.minutos)}
                        </p>
                        <p className="text-[#C9BFAF] font-mono-tabular">
                          Biblioteca: {item.libros} libro(s) · {item.terminados} terminado(s)
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="horas" radius={[6, 6, 0, 0]} maxBarSize={32}>
                  {monthlyData.map((entry) => (
                    <Cell
                      key={entry.monthKey}
                      fill={
                        entry.horas > 0 && entry.horas === peakMonthHours
                          ? '#D4AF37'
                          : '#9E2A40'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {totalMinutesInYear === 0 && (
            <p className="text-[11px] text-[#9C8D80] flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>
                Leé capítulos dentro del lector Noctabooks para registrar tus horas mensuales automáticamente.
              </span>
            </p>
          )}
        </div>

        {/* Chart 2: Géneros favoritos desde Mi Biblioteca */}
        <div className="rounded-xl border border-[#3B161E] bg-[#0B090A] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F5EFE6]">
              <BookOpen className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Géneros favoritos en tu biblioteca</span>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#9C8D80]">
              {safeLibrary.length} {safeLibrary.length === 1 ? 'libro' : 'libros'}
            </span>
          </div>

          <div className="h-60 w-full">
            {genreData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-2.5">
                <BookOpen className="w-6 h-6 text-[#D4AF37]/70" />
                <p className="text-xs text-[#C9BFAF] max-w-xs leading-relaxed">
                  Agregá libros o importá tus lecturas en Mi Biblioteca para visualizar tu ranking de géneros favoritos.
                </p>
                {onActionEmptyLibrary && (
                  <button
                    type="button"
                    onClick={onActionEmptyLibrary}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/50 bg-[#5C1624] px-3.5 py-2 text-xs font-semibold text-[#F5EFE6] hover:bg-[#701B2D] transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Agregar primer libro</span>
                  </button>
                )}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={genreData}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 4, bottom: 2 }}
                >
                  <CartesianGrid stroke="#251116" strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    stroke="#9C8D80"
                    tick={{ fill: '#9C8D80', fontSize: 11 }}
                    axisLine={{ stroke: '#3B161E' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="genre"
                    width={108}
                    stroke="#9C8D80"
                    tick={{ fill: '#E3D8CA', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(92, 22, 36, 0.28)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0].payload as FavoriteGenreDatum;
                      return (
                        <div className="rounded-lg border border-[#D4AF37]/60 bg-[#140F11] px-3 py-2 text-xs shadow-xl space-y-0.5">
                          <p className="font-semibold text-[#D4AF37]">{item.genre}</p>
                          <p className="text-[#F5EFE6] font-mono-tabular">
                            {item.libros} libro(s) · {item.terminados} terminado(s)
                          </p>
                          <p className="text-[#C9BFAF] font-mono-tabular">
                            Calificación promedio: ★ {item.promedio.toFixed(1).replace('.', ',')}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="libros" radius={[0, 6, 6, 0]} maxBarSize={28}>
                    {genreData.map((entry, idx) => (
                      <Cell
                        key={entry.genre}
                        fill={GENRE_BAR_COLORS[idx % GENRE_BAR_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
