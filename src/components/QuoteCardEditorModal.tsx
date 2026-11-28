import React, { useEffect, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookmarkPlus,
  Check,
  Download,
  ImagePlus,
  Palette,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import type {
  QuoteCardAlign,
  QuoteCardDesignConfig,
  QuoteCardFontFamily,
  QuoteCardFormat,
  QuoteCardFrameStyle,
  QuoteCardVerticalPosition,
  SavedQuoteCard,
} from '../types';
import {
  bakeCoverImageForExport,
  compressImageFileToDataUrl,
  DEFAULT_QUOTE_CARD_DESIGN,
  GENRE_TEMPLATES,
  isLightHexColor,
  QUICK_PALETTE_COLORS,
  QUOTE_CARD_DIMENSIONS,
  QUOTE_CARD_FONT_STACKS,
  QUOTE_GRADIENT_PRESETS,
} from '../utils/quoteCardPresets';
import { QuoteCardCanvas } from './QuoteCardCanvas';

export interface QuoteCardDraftInput {
  id?: string;
  novelId?: string;
  chapterId?: string;
  quoteText: string;
  novelTitle: string;
  chapterTitle: string;
  authorName: string;
  design?: QuoteCardDesignConfig;
  createdAt?: string;
}

interface QuoteCardEditorModalProps {
  initialDraft: QuoteCardDraftInput;
  onClose: () => void;
  onSaveCard: (card: SavedQuoteCard) => void;
}

interface EditorSnapshot {
  quoteText: string;
  design: QuoteCardDesignConfig;
}

const FORMAT_OPTIONS: QuoteCardFormat[] = ['1:1', '4:5', '9:16', '16:9'];
const FRAME_OPTIONS: Array<{ id: QuoteCardFrameStyle; label: string }> = [
  { id: 'editorial', label: 'Dorado Fino' },
  { id: 'doble', label: 'Marco Doble' },
  { id: 'esquinas', label: 'Esquinas' },
  { id: 'resplandor', label: 'Resplandor' },
  { id: 'ninguno', label: 'Sin marco' },
];

const TEXT_COLOR_SWATCHES = [
  { label: 'Crema', hex: '#F5EFE6' },
  { label: 'Blanco', hex: '#FFFFFF' },
  { label: 'Dorado', hex: '#D4AF37' },
  { label: 'Rosa pálido', hex: '#F4C2C2' },
  { label: 'Celeste', hex: '#89CFF0' },
  { label: 'Menta', hex: '#9FE2BF' },
  { label: 'Negro tinta', hex: '#14100E' },
  { label: 'Borgoña', hex: '#5C1624' },
];

export const QuoteCardEditorModal: React.FC<QuoteCardEditorModalProps> = ({
  initialDraft,
  onClose,
  onSaveCard,
}) => {
  const [quoteText, setQuoteText] = useState(initialDraft.quoteText);
  const [design, setDesign] = useState<QuoteCardDesignConfig>(
    initialDraft.design
      ? { ...DEFAULT_QUOTE_CARD_DESIGN, ...initialDraft.design }
      : { ...DEFAULT_QUOTE_CARD_DESIGN },
  );
  const [history, setHistory] = useState<EditorSnapshot[]>([]);
  const [activeTab, setActiveTab] = useState<'texto' | 'fondo' | 'plantillas' | 'imagen'>('texto');
  const [bakedExportBgUrl, setBakedExportBgUrl] = useState<string | null>(null);
  const [exportingKind, setExportingKind] = useState<'png' | 'jpg' | 'share' | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);

  const previewContainerRef = useRef<HTMLDivElement>(null);
  const exportStageRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(0.55);

  const dims = QUOTE_CARD_DIMENSIONS[design.format];

  // Dynamically scale live preview to fit available preview viewport cleanly
  useEffect(() => {
    const updateScale = () => {
      const containerW = previewContainerRef.current?.clientWidth ?? 340;
      const maxH = Math.min(440, window.innerHeight * 0.48);
      const maxW = Math.max(220, containerW - 24);
      const scaleW = maxW / dims.width;
      const scaleH = maxH / dims.height;
      setPreviewScale(Math.min(1, Math.max(0.28, Math.min(scaleW, scaleH))));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [dims.width, dims.height]);

  const pushHistorySnapshot = () => {
    setHistory((prev) => [...prev.slice(-24), { quoteText, design: { ...design } }]);
  };

  const updateDesign = (patch: Partial<QuoteCardDesignConfig>, recordHistory = true) => {
    if (recordHistory) {
      pushHistorySnapshot();
    }
    setSavedConfirmed(false);
    setDesign((prev) => ({ ...prev, ...patch }));
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setQuoteText(last.quoteText);
    setDesign(last.design);
    setSavedConfirmed(false);
    setFeedbackMsg('Cambio deshecho.');
  };

  const handleResetDesign = () => {
    pushHistorySnapshot();
    setQuoteText(initialDraft.quoteText);
    setDesign({ ...DEFAULT_QUOTE_CARD_DESIGN, format: design.format });
    setSavedConfirmed(false);
    setFeedbackMsg('Diseño restablecido al estilo editorial Noctabooks.');
  };

  const handleUploadDeviceImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedbackMsg(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 900);
      updateDesign({
        backgroundType: 'image',
        customImageUrl: dataUrl,
        overlayOpacity: design.overlayOpacity < 0.15 ? 0.42 : design.overlayOpacity,
        textColor: '#F5EFE6',
        accentColor: '#D4AF37',
        frameColor: '#D4AF37',
      });
      setActiveTab('imagen');
      setFeedbackMsg('Imagen cargada. Ajustá posición, oscurecimiento y contraste.');
    } catch (err: unknown) {
      setFeedbackMsg(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    } finally {
      e.target.value = '';
    }
  };

  const renderExportCanvas = async (): Promise<HTMLCanvasElement | null> => {
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    } catch {
      // ignore font wait errors
    }

    if (design.backgroundType === 'image' && design.customImageUrl) {
      const baked = await bakeCoverImageForExport(
        design.customImageUrl,
        dims.width,
        dims.height,
        design.imagePosX,
        design.imagePosY,
        design.imageContrast,
      );
      setBakedExportBgUrl(baked);
      await new Promise((r) => setTimeout(r, 90));
    } else {
      setBakedExportBgUrl(null);
      await new Promise((r) => setTimeout(r, 40));
    }

    if (!exportStageRef.current) return null;
    try {
      const canvas = await html2canvas(exportStageRef.current, {
        scale: dims.exportScale,
        width: dims.width,
        height: dims.height,
        backgroundColor: design.backgroundColor || '#0B090A',
        useCORS: true,
        logging: false,
      });
      return canvas;
    } finally {
      setBakedExportBgUrl(null);
    }
  };

  const safeSlug = (str: string) =>
    str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 32) || 'cita';

  const handleDownload = async (ext: 'png' | 'jpg') => {
    setExportingKind(ext);
    setFeedbackMsg(null);
    try {
      const canvas = await renderExportCanvas();
      if (!canvas) throw new Error('No se pudo preparar el lienzo de exportación.');
      const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
      const dataUrl = canvas.toDataURL(mime, ext === 'jpg' ? 0.94 : 1);
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `noctabooks-${safeSlug(initialDraft.novelTitle)}-${design.format.replace(':', 'x')}.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setFeedbackMsg(`Tarjeta descargada en ${ext.toUpperCase()} (${dims.width * dims.exportScale}×${dims.height * dims.exportScale}px).`);
    } catch {
      setFeedbackMsg('No se pudo generar la imagen. Intentá nuevamente.');
    } finally {
      setExportingKind(null);
    }
  };

  const handleNativeShare = async () => {
    setExportingKind('share');
    setFeedbackMsg(null);
    try {
      const canvas = await renderExportCanvas();
      if (!canvas) throw new Error('No se pudo preparar la imagen.');
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      );
      if (!blob) throw new Error('No se pudo generar el archivo PNG.');
      const file = new File(
        [blob],
        `noctabooks-${safeSlug(initialDraft.novelTitle)}-${design.format.replace(':', 'x')}.png`,
        { type: 'image/png' },
      );

      const nav = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
        share?: (data: ShareData) => Promise<void>;
      };

      if (nav.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `${initialDraft.novelTitle} — ${initialDraft.authorName}`,
        });
        setFeedbackMsg('Imagen compartida desde tu dispositivo.');
      } else {
        setFeedbackMsg(
          'Tu navegador no admite compartir archivos directo; usá Descargar PNG o JPG.',
        );
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setFeedbackMsg(null);
      } else {
        setFeedbackMsg(
          'No se pudo abrir el menú de compartir. Usá Descargar PNG o JPG.',
        );
      }
    } finally {
      setExportingKind(null);
    }
  };

  const handleSaveToLibrary = () => {
    const now = new Date().toISOString();
    const card: SavedQuoteCard = {
      id: initialDraft.id || `qcard_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      novelId: initialDraft.novelId,
      chapterId: initialDraft.chapterId,
      quoteText: quoteText.trim() || initialDraft.quoteText,
      novelTitle: initialDraft.novelTitle,
      chapterTitle: initialDraft.chapterTitle,
      authorName: initialDraft.authorName,
      design: { ...design },
      createdAt: initialDraft.createdAt || now,
      updatedAt: now,
    };
    onSaveCard(card);
    setSavedConfirmed(true);
    setFeedbackMsg('Tarjeta guardada en «Mis Tarjetas» dentro de Mi Biblioteca.');
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/85 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Editor Visual de Citas y Fragmentos"
    >
      <div className="w-full max-w-6xl rounded-2xl border border-[#D4AF37]/40 bg-[#140F11] text-[#F5EFE6] shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Header Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#3B161E] bg-[#0B090A]">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-[#D4AF37] font-semibold">
              Editor Visual de Citas · 100 % en tu navegador
            </p>
            <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EFE6]">
              Crear Tarjeta / Cita
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="flex items-center gap-1.5 rounded-lg border border-[#3B161E] bg-[#140F11] px-3 py-2 text-xs font-medium text-[#E3D8CA] hover:border-[#D4AF37] disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Deshacer</span>
            </button>

            <button
              type="button"
              onClick={handleResetDesign}
              className="flex items-center gap-1.5 rounded-lg border border-[#3B161E] bg-[#140F11] px-3 py-2 text-xs font-medium text-[#E3D8CA] hover:border-[#D4AF37]"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Restablecer diseño</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg border border-[#3B161E] bg-[#140F11] text-[#C9BFAF] hover:text-[#F5EFE6]"
              aria-label="Cerrar editor de citas"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Live Preview & Format/Export Bar */}
          <div className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-[#3B161E] bg-[#0B090A] p-4 sm:p-6 flex flex-col justify-between gap-4">
            {/* Format Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-wider text-[#C9BFAF]">
                Vista previa en vivo · {dims.label}
              </span>
              <div className="inline-flex rounded-xl border border-[#3B161E] bg-[#140F11] p-1 gap-1">
                {FORMAT_OPTIONS.map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => updateDesign({ format: fmt })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      design.format === fmt
                        ? 'bg-[#5C1624] text-[#D4AF37] border border-[#D4AF37]/50'
                        : 'text-[#C9BFAF] hover:text-[#F5EFE6]'
                    }`}
                  >
                    {QUOTE_CARD_DIMENSIONS[fmt].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scaled Live Preview Box */}
            <div
              ref={previewContainerRef}
              className="flex-1 min-h-[260px] flex items-center justify-center rounded-2xl border border-[#2B141A] bg-[#080607] p-3 overflow-hidden"
            >
              <div
                style={{
                  width: `${Math.round(dims.width * previewScale)}px`,
                  height: `${Math.round(dims.height * previewScale)}px`,
                  position: 'relative',
                  overflow: 'hidden',
                  borderRadius: '10px',
                  boxShadow: '0 20px 50px rgba(0,0,0,0.7)',
                }}
              >
                <div
                  style={{
                    width: `${dims.width}px`,
                    height: `${dims.height}px`,
                    transform: `scale(${previewScale})`,
                    transformOrigin: 'top left',
                  }}
                >
                  <QuoteCardCanvas
                    quoteText={quoteText}
                    novelTitle={initialDraft.novelTitle}
                    chapterTitle={initialDraft.chapterTitle}
                    authorName={initialDraft.authorName}
                    design={design}
                  />
                </div>
              </div>
            </div>

            {/* Preserved Authorship Banner + Export Actions */}
            <div className="space-y-3">
              <div className="rounded-xl border border-[#3B161E] bg-[#140F11] px-3.5 py-2 text-[11px] text-[#C9BFAF] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Autoría preservada: <strong className="text-[#D4AF37]">{initialDraft.authorName}</strong> · {initialDraft.novelTitle}
                </span>
                <span className="text-[#9C8D80]">El capítulo original no se modifica</span>
              </div>

              {feedbackMsg && (
                <p className="text-xs text-[#D4AF37] text-center font-medium">{feedbackMsg}</p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={exportingKind !== null}
                  onClick={() => handleDownload('png')}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#D4AF37] px-3 py-2.5 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C] disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingKind === 'png' ? 'Exportando...' : 'PNG'}</span>
                </button>

                <button
                  type="button"
                  disabled={exportingKind !== null}
                  onClick={() => handleDownload('jpg')}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#5C1624] px-3 py-2.5 text-xs font-semibold text-[#F5EFE6] hover:bg-[#701B2D] disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{exportingKind === 'jpg' ? 'Exportando...' : 'JPG'}</span>
                </button>

                <button
                  type="button"
                  disabled={exportingKind !== null}
                  onClick={handleNativeShare}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#3B161E] bg-[#140F11] px-3 py-2.5 text-xs font-semibold text-[#E3D8CA] hover:border-[#D4AF37] disabled:opacity-50"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{exportingKind === 'share' ? 'Preparando...' : 'Compartir'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveToLibrary}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                    savedConfirmed
                      ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                      : 'border-[#D4AF37]/60 bg-[#0B090A] text-[#D4AF37] hover:bg-[#5C1624] hover:text-[#F5EFE6]'
                  }`}
                >
                  {savedConfirmed ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <BookmarkPlus className="w-3.5 h-3.5" />
                  )}
                  <span>{savedConfirmed ? 'Guardada' : 'Mis Tarjetas'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Visual Controls Panel */}
          <div className="lg:col-span-6 p-4 sm:p-6 flex flex-col gap-4 overflow-y-auto max-h-[65vh] lg:max-h-[82vh]">
            {/* Control Category Tabs */}
            <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#3B161E] bg-[#0B090A] p-1">
              {[
                { id: 'texto', label: 'Texto', icon: Type },
                { id: 'fondo', label: 'Colores', icon: Palette },
                { id: 'plantillas', label: 'Géneros', icon: Sparkles },
                { id: 'imagen', label: 'Imagen', icon: ImagePlus },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#5C1624] text-[#D4AF37] border border-[#D4AF37]/40'
                        : 'text-[#C9BFAF] hover:text-[#F5EFE6]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: Texto y diseño */}
            {activeTab === 'texto' && (
              <div className="space-y-4 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[#C9BFAF] font-medium">
                      Texto de la cita en tarjeta
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-[#C9BFAF] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={design.showChapter}
                        onChange={(e) => updateDesign({ showChapter: e.target.checked })}
                        className="accent-[#D4AF37]"
                      />
                      <span>Mostrar capítulo</span>
                    </label>
                  </div>
                  <textarea
                    rows={3}
                    value={quoteText}
                    onChange={(e) => {
                      setSavedConfirmed(false);
                      setQuoteText(e.target.value);
                    }}
                    onFocus={() => pushHistorySnapshot()}
                    className="w-full rounded-xl border border-[#3B161E] bg-[#0B090A] p-3 text-xs leading-relaxed text-[#F5EFE6] focus:border-[#D4AF37] focus:outline-none"
                    placeholder="Fragmento seleccionado..."
                  />
                </div>

                {/* Editorial Font */}
                <div>
                  <p className="text-[#C9BFAF] font-medium mb-1.5">Tipografía editorial</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {(Object.keys(QUOTE_CARD_FONT_STACKS) as QuoteCardFontFamily[]).map((fk) => (
                      <button
                        key={fk}
                        type="button"
                        onClick={() => updateDesign({ fontFamily: fk })}
                        style={{ fontFamily: QUOTE_CARD_FONT_STACKS[fk].stack }}
                        className={`rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                          design.fontFamily === fk
                            ? 'border-[#D4AF37] bg-[#5C1624] text-[#F5EFE6]'
                            : 'border-[#3B161E] bg-[#0B090A] text-[#C9BFAF] hover:border-[#D4AF37]/50'
                        }`}
                      >
                        {QUOTE_CARD_FONT_STACKS[fk].label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Alignment + Vertical Position */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-[#C9BFAF] font-medium mb-1.5">Alineación</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'left', label: 'Izq.', icon: AlignLeft },
                          { id: 'center', label: 'Centro', icon: AlignCenter },
                          { id: 'right', label: 'Der.', icon: AlignRight },
                        ] as Array<{ id: QuoteCardAlign; label: string; icon: typeof AlignLeft }>
                      ).map((al) => {
                        const Icon = al.icon;
                        return (
                          <button
                            key={al.id}
                            type="button"
                            onClick={() => updateDesign({ textAlign: al.id })}
                            className={`flex items-center justify-center gap-1 rounded-lg border py-2 ${
                              design.textAlign === al.id
                                ? 'border-[#D4AF37] bg-[#5C1624] text-[#D4AF37]'
                                : 'border-[#3B161E] bg-[#0B090A] text-[#C9BFAF]'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{al.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[#C9BFAF] font-medium mb-1.5">Posición del texto</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'top', label: 'Arriba' },
                          { id: 'center', label: 'Centro' },
                          { id: 'bottom', label: 'Abajo' },
                        ] as Array<{ id: QuoteCardVerticalPosition; label: string }>
                      ).map((vp) => (
                        <button
                          key={vp.id}
                          type="button"
                          onClick={() => updateDesign({ verticalPosition: vp.id })}
                          className={`rounded-lg border py-2 ${
                            design.verticalPosition === vp.id
                              ? 'border-[#D4AF37] bg-[#5C1624] text-[#D4AF37]'
                              : 'border-[#3B161E] bg-[#0B090A] text-[#C9BFAF]'
                          }`}
                        >
                          {vp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Sliders: Font Size, Line Height, Letter Spacing, Margins */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-xl border border-[#3B161E] bg-[#0B090A] p-3.5">
                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#C9BFAF]">
                      <span>Tamaño de letra</span>
                      <span className="font-mono-tabular text-[#D4AF37]">{design.fontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min="12"
                      max="32"
                      step="1"
                      value={design.fontSize}
                      onChange={(e) =>
                        updateDesign({ fontSize: Number(e.target.value) }, false)
                      }
                      onMouseDown={pushHistorySnapshot}
                      onTouchStart={pushHistorySnapshot}
                      className="w-full accent-[#D4AF37]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#C9BFAF]">
                      <span>Interlineado</span>
                      <span className="font-mono-tabular text-[#D4AF37]">
                        {design.lineHeight.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1.2"
                      max="2.2"
                      step="0.05"
                      value={design.lineHeight}
                      onChange={(e) =>
                        updateDesign({ lineHeight: Number(e.target.value) }, false)
                      }
                      onMouseDown={pushHistorySnapshot}
                      onTouchStart={pushHistorySnapshot}
                      className="w-full accent-[#D4AF37]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#C9BFAF]">
                      <span>Espaciado entre letras</span>
                      <span className="font-mono-tabular text-[#D4AF37]">
                        {design.letterSpacing.toFixed(2)}em
                      </span>
                    </div>
                    <input
                      type="range"
                      min="-0.02"
                      max="0.12"
                      step="0.01"
                      value={design.letterSpacing}
                      onChange={(e) =>
                        updateDesign({ letterSpacing: Number(e.target.value) }, false)
                      }
                      onMouseDown={pushHistorySnapshot}
                      onTouchStart={pushHistorySnapshot}
                      className="w-full accent-[#D4AF37]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between text-[11px] text-[#C9BFAF]">
                      <span>Márgenes</span>
                      <span className="font-mono-tabular text-[#D4AF37]">{design.padding}px</span>
                    </div>
                    <input
                      type="range"
                      min="16"
                      max="56"
                      step="2"
                      value={design.padding}
                      onChange={(e) =>
                        updateDesign({ padding: Number(e.target.value) }, false)
                      }
                      onMouseDown={pushHistorySnapshot}
                      onTouchStart={pushHistorySnapshot}
                      className="w-full accent-[#D4AF37]"
                    />
                  </label>
                </div>

                {/* Gold Frames & Text Color */}
                <div>
                  <p className="text-[#C9BFAF] font-medium mb-1.5">Bordes y marcos dorados</p>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {FRAME_OPTIONS.map((fr) => (
                      <button
                        key={fr.id}
                        type="button"
                        onClick={() => updateDesign({ frameStyle: fr.id })}
                        className={`rounded-lg border px-2 py-2 text-[11px] transition-colors ${
                          design.frameStyle === fr.id
                            ? 'border-[#D4AF37] bg-[#5C1624] text-[#D4AF37]'
                            : 'border-[#3B161E] bg-[#0B090A] text-[#C9BFAF]'
                        }`}
                      >
                        {fr.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-[#C9BFAF] font-medium mb-1.5">Color de letra</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TEXT_COLOR_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() => updateDesign({ textColor: sw.hex })}
                          title={sw.label}
                          className={`w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 ${
                            design.textColor.toLowerCase() === sw.hex.toLowerCase()
                              ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/40'
                              : 'border-[#3B161E]'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                      <label
                        title="Selector libre de color de letra"
                        className="flex items-center gap-1 rounded-lg border border-[#3B161E] bg-[#0B090A] px-2 py-1 text-[11px] text-[#C9BFAF] cursor-pointer"
                      >
                        <input
                          type="color"
                          value={design.textColor}
                          onChange={(e) => updateDesign({ textColor: e.target.value }, false)}
                          className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                        />
                        <span>Libre</span>
                      </label>
                    </div>
                  </div>

                  <div>
                    <p className="text-[#C9BFAF] font-medium mb-1.5">Color de marco y acentos</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {['#D4AF37', '#F4C2C2', '#89CFF0', '#9FE2BF', '#5C1624', '#FFFFFF'].map(
                        (hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              updateDesign({ frameColor: hex, accentColor: hex })
                            }
                            className={`w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 ${
                              design.frameColor.toLowerCase() === hex.toLowerCase()
                                ? 'border-white ring-2 ring-[#D4AF37]/50'
                                : 'border-[#3B161E]'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ),
                      )}
                      <label className="flex items-center gap-1 rounded-lg border border-[#3B161E] bg-[#0B090A] px-2 py-1 text-[11px] text-[#C9BFAF] cursor-pointer">
                        <input
                          type="color"
                          value={design.frameColor}
                          onChange={(e) =>
                            updateDesign(
                              { frameColor: e.target.value, accentColor: e.target.value },
                              false,
                            )
                          }
                          className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                        />
                        <span>Libre</span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Paleta rápida & Degradados */}
            {activeTab === 'fondo' && (
              <div className="space-y-5 text-xs">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[#C9BFAF] font-medium">Paleta rápida de fondos</p>
                    <label className="flex items-center gap-1.5 rounded-lg border border-[#3B161E] bg-[#0B090A] px-2.5 py-1 text-[11px] text-[#D4AF37] cursor-pointer">
                      <input
                        type="color"
                        value={design.backgroundColor}
                        onChange={(e) => {
                          const hex = e.target.value;
                          const light = isLightHexColor(hex);
                          updateDesign(
                            {
                              backgroundType: 'solid',
                              backgroundColor: hex,
                              textColor: light ? '#1B1411' : '#F5EFE6',
                              accentColor: light ? '#5C1624' : '#D4AF37',
                              frameColor: light ? '#5C1624' : '#D4AF37',
                            },
                            false,
                          );
                        }}
                        className="w-5 h-5 bg-transparent border-0 cursor-pointer"
                      />
                      <span>Color libre</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {QUICK_PALETTE_COLORS.map((col) => {
                      const active =
                        design.backgroundType === 'solid' &&
                        design.backgroundColor.toLowerCase() === col.hex.toLowerCase();
                      return (
                        <button
                          key={col.name}
                          type="button"
                          onClick={() =>
                            updateDesign({
                              backgroundType: 'solid',
                              backgroundColor: col.hex,
                              textColor: col.isLight ? '#1B1411' : '#F5EFE6',
                              accentColor: col.isLight ? '#5C1624' : '#D4AF37',
                              frameColor: col.isLight ? '#5C1624' : '#D4AF37',
                            })
                          }
                          className={`flex items-center gap-2 rounded-xl border p-2 text-left transition-colors ${
                            active
                              ? 'border-[#D4AF37] bg-[#5C1624]/60'
                              : 'border-[#3B161E] bg-[#0B090A] hover:border-[#D4AF37]/50'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-white/25 shrink-0"
                            style={{ backgroundColor: col.hex }}
                          />
                          <span className="truncate text-[11px] text-[#E3D8CA]">{col.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="text-[#C9BFAF] font-medium mb-2">Degradados editoriales</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {QUOTE_GRADIENT_PRESETS.map((grad) => {
                      const active =
                        design.backgroundType === 'gradient' &&
                        design.backgroundGradient === grad.gradient;
                      return (
                        <button
                          key={grad.id}
                          type="button"
                          onClick={() =>
                            updateDesign({
                              backgroundType: 'gradient',
                              backgroundGradient: grad.gradient,
                              backgroundColor: grad.baseColor,
                              textColor: grad.textColor,
                              accentColor: grad.accentColor,
                              frameColor: grad.accentColor,
                            })
                          }
                          className={`rounded-xl border p-2 text-left transition-all ${
                            active
                              ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]'
                              : 'border-[#3B161E] hover:border-[#D4AF37]/50'
                          }`}
                        >
                          <div
                            className="h-12 w-full rounded-lg mb-1.5 border border-white/10"
                            style={{ backgroundImage: grad.gradient }}
                          />
                          <p className="text-[11px] font-medium text-[#F5EFE6] truncate">
                            {grad.name}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: 10 Plantillas Temáticas por Género */}
            {activeTab === 'plantillas' && (
              <div className="space-y-3 text-xs">
                <p className="text-[#C9BFAF]">
                  Elegí una de las 10 plantillas temáticas por género literario para aplicar colores, marco y tipografía al instante:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {GENRE_TEMPLATES.map((tpl) => {
                    const active =
                      design.backgroundType === 'template' && design.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => updateDesign(tpl.patch)}
                        className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition-all ${
                          active
                            ? 'border-[#D4AF37] bg-[#5C1624]/45 ring-1 ring-[#D4AF37]/50'
                            : 'border-[#3B161E] bg-[#0B090A] hover:border-[#D4AF37]/50'
                        }`}
                      >
                        <div
                          className="w-12 h-12 rounded-lg shrink-0 flex items-center justify-center border"
                          style={{
                            backgroundImage: tpl.patch.backgroundGradient,
                            backgroundColor: tpl.patch.backgroundColor,
                            borderColor: tpl.patch.frameColor,
                            color: tpl.patch.textColor,
                          }}
                        >
                          <span className="text-sm font-display font-semibold">Aa</span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#F5EFE6] text-xs">{tpl.genre}</p>
                          <p className="text-[11px] text-[#A89A8E] truncate">{tpl.subtitle}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: Imagen propia desde el dispositivo */}
            {activeTab === 'imagen' && (
              <div className="space-y-4 text-xs">
                <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4AF37]/55 bg-[#0B090A] p-6 text-center cursor-pointer hover:bg-[#190D11] transition-colors">
                  <ImagePlus className="w-7 h-7 text-[#D4AF37] mb-2" />
                  <span className="text-sm font-medium text-[#F5EFE6]">
                    {design.customImageUrl
                      ? 'Cambiar imagen de fondo'
                      : 'Subir imagen propia desde tu dispositivo'}
                  </span>
                  <span className="text-[11px] text-[#A89A8E] mt-1">
                    JPG, PNG o WebP. Se procesa 100 % en tu navegador sin subir costos ni usar IA.
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadDeviceImage}
                    className="hidden"
                  />
                </label>

                {design.customImageUrl && (
                  <div className="space-y-3.5 rounded-xl border border-[#3B161E] bg-[#0B090A] p-4">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#D4AF37]">
                        Ajustes de imagen de fondo
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateDesign({
                            backgroundType: 'gradient',
                            customImageUrl: undefined,
                          })
                        }
                        className="flex items-center gap-1 text-[11px] text-red-300 hover:text-red-200"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Quitar imagen</span>
                      </button>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] text-[#C9BFAF]">
                        <span>Posición horizontal</span>
                        <span className="font-mono-tabular text-[#D4AF37]">
                          {design.imagePosX}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={design.imagePosX}
                        onChange={(e) =>
                          updateDesign(
                            {
                              backgroundType: 'image',
                              imagePosX: Number(e.target.value),
                            },
                            false,
                          )
                        }
                        onMouseDown={pushHistorySnapshot}
                        onTouchStart={pushHistorySnapshot}
                        className="w-full accent-[#D4AF37]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] text-[#C9BFAF]">
                        <span>Posición vertical</span>
                        <span className="font-mono-tabular text-[#D4AF37]">
                          {design.imagePosY}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={design.imagePosY}
                        onChange={(e) =>
                          updateDesign(
                            {
                              backgroundType: 'image',
                              imagePosY: Number(e.target.value),
                            },
                            false,
                          )
                        }
                        onMouseDown={pushHistorySnapshot}
                        onTouchStart={pushHistorySnapshot}
                        className="w-full accent-[#D4AF37]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] text-[#C9BFAF]">
                        <span>Oscurecimiento (legibilidad)</span>
                        <span className="font-mono-tabular text-[#D4AF37]">
                          {Math.round(design.overlayOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="0.9"
                        step="0.05"
                        value={design.overlayOpacity}
                        onChange={(e) =>
                          updateDesign(
                            {
                              backgroundType: 'image',
                              overlayOpacity: Number(e.target.value),
                            },
                            false,
                          )
                        }
                        onMouseDown={pushHistorySnapshot}
                        onTouchStart={pushHistorySnapshot}
                        className="w-full accent-[#D4AF37]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[11px] text-[#C9BFAF]">
                        <span>Contraste</span>
                        <span className="font-mono-tabular text-[#D4AF37]">
                          {design.imageContrast}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="60"
                        max="160"
                        step="5"
                        value={design.imageContrast}
                        onChange={(e) =>
                          updateDesign(
                            {
                              backgroundType: 'image',
                              imageContrast: Number(e.target.value),
                            },
                            false,
                          )
                        }
                        onMouseDown={pushHistorySnapshot}
                        onTouchStart={pushHistorySnapshot}
                        className="w-full accent-[#D4AF37]"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Offscreen 1:1 full-dimension export stage so html2canvas renders crisp images without viewport scale distortion */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-9999px',
          top: 0,
          pointerEvents: 'none',
          opacity: 1,
        }}
      >
        <QuoteCardCanvas
          innerRef={exportStageRef}
          quoteText={quoteText}
          novelTitle={initialDraft.novelTitle}
          chapterTitle={initialDraft.chapterTitle}
          authorName={initialDraft.authorName}
          design={design}
          bakedExportBgUrl={bakedExportBgUrl}
        />
      </div>
    </div>
  );
};
