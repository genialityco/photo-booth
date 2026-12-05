"use client";

import React, { useState, useEffect, type ReactNode } from "react";
import {
  FaInfoCircle,
  FaImage,
  FaCamera,
  FaHandPaper,
  FaDesktop,
  FaRobot,
  FaChevronDown,
  FaCheckCircle,
  FaProjectDiagram,
  FaClipboardList,
} from "react-icons/fa";
import type { IconType } from "react-icons";
import {
  EventProfile,
  createEventProfile,
  updateEventProfile,
  BG_DARKEN_DEFAULT,
  BG_DARKEN_MAX,
  BG_DARKEN_MIN,
  bgDarkenStyle,
  clampBgDarken,
  type FacetsLayout,
  type SplashHeaderLogo,
  type SplashLayout,
} from "@/app/services/photo-booth/eventService";
import { getActivePhotoBoothPrompts, type PhotoBoothPrompt } from "@/app/services/photo-booth/brandService";
import { BUTTON_CLICK_EFFECT_OPTIONS, type ButtonClickEffectId } from "@/app/components/common/click-effects";
import { SPLASH_FONT_OPTIONS, resolveSplashFont } from "@/app/components/photo-booth/SplashScreen";
import {
  LOGO_SCALE_DEFAULT,
  LOGO_SCALE_MAX,
  LOGO_SCALE_MIN,
} from "@/app/components/photo-booth/logoBarSizing";
import ImageUploadField from "./ImageUploadField";
import VideoUploadField from "./VideoUploadField";
import LoadingMediaUploadField from "./LoadingMediaUploadField";
import HeaderLogoEditor from "./HeaderLogoEditor";
import SplashLayoutEditor from "./SplashLayoutEditor";
import BoothFlowPanel from "./BoothFlowPanel";
import {
  BUTTONS_LIFT_MAX_PCT,
  BUTTONS_SCALE_MAX_PCT,
  BUTTONS_SCALE_MIN_PCT,
  BUTTONS_TEXT_SCALE_MAX_PCT,
  BUTTONS_TEXT_SCALE_MIN_PCT,
  RESULT_IMAGE_OFFSET_MAX_PCT,
} from "@/app/components/photo-booth/buttonsLift";
import MultiImageUploadField from "./MultiImageUploadField";
import SurveyEditor, { SurveyResultsPanel } from "./SurveyEditor";
import {
  LOGO_RAIN_DEFAULT_COUNT,
  LOGO_RAIN_DEFAULT_SIZE_PX,
  RUNWAY_LIGHTS_DEFAULT_COLOR,
  NEURAL_NETWORK_DEFAULT_COLOR,
} from "@/app/components/common/BackgroundAnimation";

/** Los seis textos fijos de la animación editorial, en el orden en que se ven
 * en pantalla (fila de arriba y fila de abajo). Los placeholders son los
 * ejemplos de la referencia editorial: una sugerencia de qué escribir, NO un
 * valor por defecto — el campo vacío se traduce en una esquina sin texto. */
const EDITORIAL_TEXT_FIELDS = [
  { key: "topLeft", placeholder: "SATURDAY", hint: "Arriba izquierda" },
  { key: "topCenter", placeholder: "CURATED INSPIRATION", hint: "Arriba centro" },
  { key: "topRight", placeholder: "FOR YOU", hint: "Arriba derecha" },
  { key: "bottomLeft", placeholder: "BEAUTY FOR EVERYONE", hint: "Abajo izquierda" },
  { key: "bottomCenter", placeholder: "INSPIRING YOU TO INSPIRE OTHERS", hint: "Abajo centro" },
  { key: "bottomRight", placeholder: "SAVES", hint: "Abajo derecha" },
] as const;

/** Sección colapsable: agrupa campos relacionados bajo un título con ícono. */
function AccordionSection({
  title,
  icon: Icon,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon: IconType;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-gray-50 hover:bg-gray-100 text-left transition-colors"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 text-gray-500 shrink-0" />
          <span className="text-sm sm:text-base font-semibold text-gray-800">{title}</span>
        </span>
        <FaChevronDown
          className={`w-3 h-3 text-gray-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="px-4 py-4 sm:px-5 sm:py-5 space-y-4 border-t border-gray-200 bg-white">
          {children}
        </div>
      )}
    </div>
  );
}

/** Checkbox + label + descripción, con estilo consistente para todos los toggles del form. */
function ToggleField({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      htmlFor={id}
      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
        checked ? "border-blue-200 bg-blue-50/50" : "border-gray-200 hover:border-gray-300"
      }`}
    >
      <input
        type="checkbox"
        id={id}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
      />
      <span>
        <span className="block text-sm font-medium text-gray-800">{label}</span>
        {description && <span className="block text-xs text-gray-500 mt-0.5">{description}</span>}
      </span>
    </label>
  );
}

/**
 * Slider + número para el tamaño de un logo, en % del tamaño base.
 *
 * Vacío/undefined = 100 (el tamaño de siempre), así los eventos ya creados no
 * cambian de aspecto solo por abrir y guardar el formulario. El rango coincide
 * con el que aplica `clampLogoScale` al renderizar.
 */
/**
 * Oscurecido de la imagen de fondo del booth (`bgDarkenPct`), con vista
 * previa antes/después.
 */
function BgDarkenField({
  label,
  bgImage,
  value,
  onChange,
  hint,
}: {
  label: string;
  bgImage: string;
  value?: number;
  onChange: (value: number | undefined) => void;
  /** Texto de ayuda; sin él, el del fondo general del booth. */
  hint?: string;
}) {
  const current = clampBgDarken(value);
  return (
    <div>
      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={BG_DARKEN_MIN}
          max={BG_DARKEN_MAX}
          step={5}
          value={current}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 min-w-0 accent-blue-600"
          aria-label={label}
        />
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            min={BG_DARKEN_MIN}
            max={BG_DARKEN_MAX}
            value={value ?? ""}
            placeholder={String(BG_DARKEN_DEFAULT)}
            onChange={(e) =>
              onChange(e.target.value === "" ? undefined : Number(e.target.value))
            }
            className="w-20 px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <span className="text-sm text-gray-500">%</span>
        </div>
      </div>
      {bgImage && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <figure>
            <div
              className="h-24 rounded-lg bg-cover bg-center"
              style={{ backgroundImage: `url('${bgImage}')` }}
            />
            <figcaption className="mt-1 text-center text-xs text-gray-500">Original</figcaption>
          </figure>
          <figure>
            <div
              className="h-24 rounded-lg bg-cover bg-center"
              style={{ backgroundImage: `url('${bgImage}')`, ...bgDarkenStyle(current) }}
            />
            <figcaption className="mt-1 text-center text-xs text-gray-500">Con {current}%</figcaption>
          </figure>
        </div>
      )}
      <p className="text-xs text-gray-500 mt-1">
        {hint ??
          `0% = imagen tal cual (por defecto), ${BG_DARKEN_MAX}% = casi negra. Se aplica en todas las pantallas del booth, en la tablet y en la pantalla espejo: splash, selección, cámara, carga, revelado y resultado. La página de descarga del celular no cambia.`}
      </p>
    </div>
  );
}

/** "Subir botones" — ver components/photo-booth/buttonsLift.ts. */
function ButtonsLiftField({
  value,
  onChange,
}: {
  value?: number;
  onChange: (value: number | undefined) => void;
}) {
  const label = "Subir los botones";
  return (
    <div>
      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={BUTTONS_LIFT_MAX_PCT}
          step={1}
          value={value ?? 0}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 min-w-0 accent-blue-600"
          aria-label={label}
        />
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            min={0}
            max={BUTTONS_LIFT_MAX_PCT}
            value={value ?? ""}
            placeholder="0"
            onChange={(e) =>
              onChange(e.target.value === "" ? undefined : Number(e.target.value))
            }
            className="w-20 px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <span className="text-sm text-gray-500">%</span>
        </div>
      </div>
      <p className="text-xs text-gray-500 mt-1">
        % del alto de la pantalla que suben los botones (0 = posición de siempre, máximo {BUTTONS_LIFT_MAX_PCT}%).
        Aplica al botón de inicio de la selección de marca, preview (Repetir/Confirmar), personalización y
        resultado (Nueva foto/Descargar). La splash tiene su propio editor de posiciones.
      </p>
    </div>
  );
}

/** "Tamaño de los botones" — ver buttonsScaleFactor en
 * components/photo-booth/buttonsLift.ts. 100 = tamaño de siempre. */
function ButtonsScaleField({
  value,
  onChange,
}: {
  value?: number;
  onChange: (value: number | undefined) => void;
}) {
  const label = "Tamaño de los botones";
  return (
    <div>
      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <span className="text-xs text-gray-500 shrink-0">Más chicos</span>
        <input
          type="range"
          min={BUTTONS_SCALE_MIN_PCT}
          max={BUTTONS_SCALE_MAX_PCT}
          step={5}
          value={value ?? 100}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 min-w-0 accent-blue-600"
          aria-label={label}
        />
        <span className="text-xs text-gray-500 shrink-0">Más grandes</span>
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            min={BUTTONS_SCALE_MIN_PCT}
            max={BUTTONS_SCALE_MAX_PCT}
            value={value ?? ""}
            placeholder="100"
            onChange={(e) =>
              onChange(e.target.value === "" ? undefined : Number(e.target.value))
            }
            className="w-20 px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <span className="text-sm text-gray-500">%</span>
        </div>
      </div>
      <p className="text-xs text-gray-500 mt-1">
        % del tamaño normal de los botones (100 = tamaño de siempre, entre {BUTTONS_SCALE_MIN_PCT}% y{" "}
        {BUTTONS_SCALE_MAX_PCT}%). Aplica a los mismos botones que &quot;Subir los botones&quot;: inicio de la
        selección de marca, preview, personalización y resultado. La splash tiene su propio editor.
      </p>
    </div>
  );
}

/** "Tamaño del texto de los botones" — ver buttonsTextScaleFactor en
 * components/photo-booth/buttonsLift.ts. 100 = tamaño de siempre. */
function ButtonsTextScaleField({
  value,
  onChange,
}: {
  value?: number;
  onChange: (value: number | undefined) => void;
}) {
  const label = "Tamaño del texto de los botones";
  return (
    <div>
      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <span className="text-xs text-gray-500 shrink-0">Más chico</span>
        <input
          type="range"
          min={BUTTONS_TEXT_SCALE_MIN_PCT}
          max={BUTTONS_TEXT_SCALE_MAX_PCT}
          step={5}
          value={value ?? 100}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 min-w-0 accent-blue-600"
          aria-label={label}
        />
        <span className="text-xs text-gray-500 shrink-0">Más grande</span>
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            min={BUTTONS_TEXT_SCALE_MIN_PCT}
            max={BUTTONS_TEXT_SCALE_MAX_PCT}
            value={value ?? ""}
            placeholder="100"
            onChange={(e) =>
              onChange(e.target.value === "" ? undefined : Number(e.target.value))
            }
            className="w-20 px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <span className="text-sm text-gray-500">%</span>
        </div>
      </div>
      <p className="text-xs text-gray-500 mt-1">
        % del tamaño normal del texto de los botones (100 = tamaño de siempre, entre{" "}
        {BUTTONS_TEXT_SCALE_MIN_PCT}% y {BUTTONS_TEXT_SCALE_MAX_PCT}%), sin cambiar el tamaño del botón. Se suma al
        &quot;Tamaño de los botones&quot;: si los botones están al 150% y el texto al 80%, el texto queda al 120%.
        Un texto muy grande puede salirse del botón.
      </p>
    </div>
  );
}

/** "Mover la imagen del resultado" — ver resultImageOffsetStyle en
 * components/photo-booth/buttonsLift.ts. Positivo sube, negativo baja. */
function ResultImageOffsetField({
  value,
  onChange,
}: {
  value?: number;
  onChange: (value: number | undefined) => void;
}) {
  const label = "Mover la imagen del resultado (subir / bajar)";
  const max = RESULT_IMAGE_OFFSET_MAX_PCT;
  return (
    <div>
      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <span className="text-xs text-gray-500 shrink-0">Bajar</span>
        <input
          type="range"
          min={-max}
          max={max}
          step={1}
          value={value ?? 0}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 min-w-0 accent-blue-600"
          aria-label={label}
        />
        <span className="text-xs text-gray-500 shrink-0">Subir</span>
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            min={-max}
            max={max}
            value={value ?? ""}
            placeholder="0"
            onChange={(e) =>
              onChange(e.target.value === "" ? undefined : Number(e.target.value))
            }
            className="w-20 px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <span className="text-sm text-gray-500">%</span>
        </div>
      </div>
      <p className="text-xs text-gray-500 mt-1">
        % del alto de la pantalla: positivo sube la foto, negativo la baja (0 = posición de siempre, entre
        -{max}% y {max}%). Solo mueve la foto en la pantalla de resultado de la tablet, sin cambiar su tamaño;
        los botones siempre quedan por encima para poder tocarlos. No cambia la foto descargada ni la
        pantalla espejo.
      </p>
    </div>
  );
}

function LogoScaleField({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: number;
  onChange: (value: number | undefined) => void;
}) {
  const current = value ?? LOGO_SCALE_DEFAULT;
  return (
    <div>
      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
        {label}
      </label>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={LOGO_SCALE_MIN}
          max={LOGO_SCALE_MAX}
          step={5}
          value={current}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 min-w-0 accent-blue-600"
          aria-label={label}
        />
        <div className="flex items-center gap-1 shrink-0">
          <input
            type="number"
            min={LOGO_SCALE_MIN}
            max={LOGO_SCALE_MAX}
            value={value ?? ""}
            placeholder={String(LOGO_SCALE_DEFAULT)}
            onChange={(e) =>
              onChange(e.target.value === "" ? undefined : Number(e.target.value))
            }
            className="w-20 px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <span className="text-sm text-gray-500">%</span>
        </div>
      </div>
    </div>
  );
}

/** Label + <select> + texto de ayuda opcional, con estilo consistente. */
function SelectField({
  label,
  value,
  onChange,
  helperText,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  helperText?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      >
        {children}
      </select>
      {helperText && <p className="text-xs text-gray-500 mt-1">{helperText}</p>}
    </div>
  );
}

export default function EventForm({
  event,
  onClose,
  onSave,
}: {
  event: EventProfile | null;
  onClose: () => void;
  onSave: () => void;
}) {
  const [loading, setLoading] = useState(false);
  // Id del evento que se está editando — empieza en el prop, pero después de
  // crear uno nuevo se actualiza acá mismo (sin depender de que el padre
  // vuelva a renderizar con otro `event`), así los guardados siguientes usan
  // updateEventProfile en vez de crear un evento duplicado.
  const [currentEventId, setCurrentEventId] = useState<string | null>(event?.id ?? null);
  const [showSaved, setShowSaved] = useState(false);
  const [availablePrompts, setAvailablePrompts] = useState<PhotoBoothPrompt[]>([]);
  const [loadingPrompts, setLoadingPrompts] = useState(true);
  const [formData, setFormData] = useState<Partial<EventProfile>>({
    name: event?.name || "",
    slug: event?.slug || "",
    description: event?.description || "",
    bgImage: event?.bgImage || "",
    bgDarkenPct: event?.bgDarkenPct,
    logoTop: event?.logoTop || "",
    logoTopLeft: event?.logoTopLeft || "",
    logoTopLeftScalePct: event?.logoTopLeftScalePct,
    logoBottom: event?.logoBottom || "",
    // Sin `|| 100`: dejarlos en undefined mantiene el campo fuera del doc de
    // Firestore mientras nadie lo toque, y el render ya trata "sin valor" como
    // 100 (ver clampLogoScale).
    logoTopScalePct: event?.logoTopScalePct,
    logoBottomScalePct: event?.logoBottomScalePct,
    logoBottomAlign: event?.logoBottomAlign,
    buttonsLiftPct: event?.buttonsLiftPct,
    buttonsScalePct: event?.buttonsScalePct,
    buttonsTextScalePct: event?.buttonsTextScalePct,
    resultImageOffsetPct: event?.resultImageOffsetPct,
    shareEnabled: event?.shareEnabled !== false,
    shareText: event?.shareText || "",
    frameImage: event?.frameImage || "",
    gridPieceFrameImage: event?.gridPieceFrameImage || "",
    buttonImage: event?.buttonImage || "",
    loadingPageImage: event?.loadingPageImage || "",
    loadingBgDarkenPct: event?.loadingBgDarkenPct,
    loadingMediaUrl: event?.loadingMediaUrl || "",
    splashImage: event?.splashImage || "",
    screenSaverVideoUrl: event?.screenSaverVideoUrl || "",
    screenSaverInactivityTimeoutSec: event?.screenSaverInactivityTimeoutSec,
    screenSaverSlideDurationSec: event?.screenSaverSlideDurationSec,
    screenSaverGalleryPhotoIntervalSec: event?.screenSaverGalleryPhotoIntervalSec,
    screenSaverMediaSlideEnabled: event?.screenSaverMediaSlideEnabled !== false,
    screenSaverSplashSlideEnabled: event?.screenSaverSplashSlideEnabled !== false,
    screenSaverGallerySlideEnabled: event?.screenSaverGallerySlideEnabled !== false,
    screenSaverFiltersSlideEnabled: event?.screenSaverFiltersSlideEnabled !== false,
    // Apagada salvo que el evento la pida: es una pantalla nueva y no debe
    // aparecer sola en el screensaver de los eventos ya existentes.
    screenSaverFolderSlideEnabled: event?.screenSaverFolderSlideEnabled === true,
    // Sin valor guardado, la carpeta: es la animación que ya corrían los
    // eventos que activaron esta pantalla antes de que existiera la editorial.
    screenSaverAnimationType: event?.screenSaverAnimationType || "FOLDER",
    screenSaverEditorialTexts: event?.screenSaverEditorialTexts || {},
    screenSaverFolderLabel: event?.screenSaverFolderLabel || "",
    screenSaverFolderLogo: event?.screenSaverFolderLogo || "",
    loadingMessage: event?.loadingMessage || "Generando imagen",
    loadingSubtitle: event?.loadingSubtitle || "",
    loadingTitleColor: event?.loadingTitleColor || "#ef4444",
    loadingSubtitleColor: event?.loadingSubtitleColor || "#1a1a1a",
    loadingProgressColor: event?.loadingProgressColor || "#ef4444",
    loadingProgressTrackColor: event?.loadingProgressTrackColor || "",
    loadingPercentColor: event?.loadingPercentColor || "#000000",
    showLogosInLoader: event?.showLogosInLoader !== false,
    loadingEffect: event?.loadingEffect || "RING",
    loadingIndicatorUrl: event?.loadingIndicatorUrl || "",
    loadingIndicatorScalePct: event?.loadingIndicatorScalePct,
    loadingIndicatorShowPercent: event?.loadingIndicatorShowPercent !== false,
    enableFrame: event?.enableFrame !== false,
    dataProcessingText: event?.dataProcessingText || "",
    generationType: event?.generationType || "IMAGE",
    facetsPrompt: event?.facetsPrompt || "",
    facetsLayout: event?.facetsLayout || "2x2",
    buttonClickEffect: event?.buttonClickEffect || "NONE",
    lowBandwidthMode: event?.lowBandwidthMode === true,
    handCursorEnabled: event?.handCursorEnabled === true,
    handRevealEnabled: event?.handRevealEnabled === true,
    revealEffect: event?.revealEffect || "HAND_WIPE",
    showSplashScreen: event?.showSplashScreen === true,
    splashUseVideo: event?.splashUseVideo === true,
    splashVideoUrl: event?.splashVideoUrl || "",
    splashHeaderHeightPct: event?.splashHeaderHeightPct || 18,
    splashHeaderLogos: event?.splashHeaderLogos || ([] as SplashHeaderLogo[]),
    splashFooterHeightPct: event?.splashFooterHeightPct || 14,
    splashFooterLogos: event?.splashFooterLogos || ([] as SplashHeaderLogo[]),
    splashFreeLayoutEnabled: event?.splashFreeLayoutEnabled === true,
    splashLayout: event?.splashLayout || ({} as SplashLayout),
    splashTitle: event?.splashTitle || "",
    splashTitleColor: event?.splashTitleColor || "#E4032E",
    splashTitleMode: event?.splashTitleMode || "TEXT",
    // `=== true` acá y `!== false` en el subtítulo: ver la nota en
    // EventProfile.splashTitleUppercase — el punto de partida de cada texto es
    // distinto, así que el default que "no cambia nada" también lo es.
    splashTitleUppercase: event?.splashTitleUppercase === true,
    splashTitleSkewDeg: event?.splashTitleSkewDeg ?? -9,
    splashTitleImage: event?.splashTitleImage || "",
    splashSubtitle: event?.splashSubtitle || "",
    splashSubtitleColor: event?.splashSubtitleColor || "#2B2118",
    // `!== false`, no `=== true`: sin el campo (eventos ya creados) el toggle
    // arranca activo, que es como se venían viendo.
    splashSubtitleUppercase: event?.splashSubtitleUppercase !== false,
    splashCardImage: event?.splashCardImage || "",
    splashWord1: event?.splashWord1 || "",
    splashWord1Color: event?.splashWord1Color || "#1FB6C4",
    splashWord2: event?.splashWord2 || "",
    splashWord2Color: event?.splashWord2Color || "#F0369A",
    splashLoaderColorFrom: event?.splashLoaderColorFrom || "#F7A600",
    splashLoaderColorTo: event?.splashLoaderColorTo || "#E4032E",
    splashLoaderStyle: event?.splashLoaderStyle || "PAINT",
    splashButtonText: event?.splashButtonText || "",
    splashButtonColorFrom: event?.splashButtonColorFrom || "#F2143C",
    splashButtonColorTo: event?.splashButtonColorTo || "#C40024",
    splashTitleFont: event?.splashTitleFont || "default",
    splashSubtitleFont: event?.splashSubtitleFont || "default",
    // Defaults asimétricos a propósito, para no cambiarle el look a los
    // eventos ya creados: el título nunca fijó peso (false) y el subtítulo iba
    // con 800 fijo (true). Ver splashTitleBold/splashSubtitleBold.
    splashTitleBold: event?.splashTitleBold === true,
    splashSubtitleBold: event?.splashSubtitleBold !== false,
    splashWordsFont: event?.splashWordsFont || "default",
    captureBeforeFilter: event?.captureBeforeFilter === true,
    captureViewStyle: event?.captureViewStyle || "CLASSIC",
    imageCustomizationEnabled: event?.imageCustomizationEnabled === true,
    backgroundAnimation: event?.backgroundAnimation || "NONE",
    logoRainImages: event?.logoRainImages || [],
    logoRainCount: event?.logoRainCount,
    logoRainSizePx: event?.logoRainSizePx,
    runwayLightsColor: event?.runwayLightsColor || "",
    resultImageEffect: event?.resultImageEffect || "NONE",
    resultGridLayout: event?.resultGridLayout,
    paintTimeSeconds: event?.paintTimeSeconds,
    mirrorScreenEnabled: event?.mirrorScreenEnabled !== false,
    photoAspectRatio: event?.photoAspectRatio || "SQUARE",
    brandingLogoUrl: event?.brandingLogoUrl || "",
    brandingFooterText: event?.brandingFooterText || "",
    prompts: event?.prompts || [],
    isActive: event?.isActive !== false,
    boothFlow: event?.boothFlow || "CLASSIC",
    multiPromptLayout: event?.multiPromptLayout,
    multiPromptBgColor: event?.multiPromptBgColor,
    multiPromptGapPct: event?.multiPromptGapPct,
    multiPromptShowcaseSeconds: event?.multiPromptShowcaseSeconds,
    multiPromptResultEffect: event?.multiPromptResultEffect,
    multiPromptSplitGrid: event?.multiPromptSplitGrid,
    multiPromptAssembleFlashes: event?.multiPromptAssembleFlashes,
    multiPromptFrameImage: event?.multiPromptFrameImage || "",
    surveyEnabled: event?.surveyEnabled === true,
    survey: event?.survey || { questions: [] },
  });

  const [selectedPromptIds, setSelectedPromptIds] = useState<string[]>(event?.prompts || []);

  // Load available prompts
  useEffect(() => {
    const loadPrompts = async () => {
      try {
        setLoadingPrompts(true);
        const data = await getActivePhotoBoothPrompts(100);
        setAvailablePrompts(data.data);
      } catch (error) {
        console.error("Error loading prompts:", error);
      } finally {
        setLoadingPrompts(false);
      }
    };

    loadPrompts();
  }, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  const setField = <K extends keyof EventProfile>(field: K, value: EventProfile[K]) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleImageChange = (field: string, value: string) => {
    setFormData((prev) => {
      // Evitar actualización si el valor no ha cambiado
      if (prev[field as keyof typeof prev] === value) {
        return prev;
      }
      return {
        ...prev,
        [field]: value,
      };
    });
  };

  // Imágenes ya cargadas a nivel de evento, ofrecidas como atajo para
  // agregarlas al header de la splash sin tener que volver a subirlas.
  const headerAvailableImages = (
    [
      { label: "Logo Superior", url: formData.logoTop },
      { label: "Logo Superior Izquierdo", url: formData.logoTopLeft },
      { label: "Logo Inferior", url: formData.logoBottom },
      { label: "Imagen de Fondo", url: formData.bgImage },
      { label: "Imagen del Botón", url: formData.buttonImage },
      { label: "Tarjeta Central (Splash)", url: formData.splashCardImage },
    ] as { label: string; url: string | undefined }[]
  ).filter((img): img is { label: string; url: string } => !!img.url);

  const handleAddPrompt = (promptId: string) => {
    if (!selectedPromptIds.includes(promptId)) {
      setSelectedPromptIds([...selectedPromptIds, promptId]);
    }
  };

  const handleRemovePrompt = (promptId: string) => {
    setSelectedPromptIds(selectedPromptIds.filter((id) => id !== promptId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim() || !formData.slug?.trim()) {
      alert("Nombre y Slug son requeridos");
      return;
    }

    if (formData.boothFlow === "MULTI_PROMPT" && selectedPromptIds.length === 0) {
      alert('El flujo "Multi-prompt" necesita al menos un prompt (sección "Prompts (Marca IA)").');
      return;
    }

    try {
      setLoading(true);
      const eventData = {
        ...formData,
        prompts: selectedPromptIds,
      };

      if (currentEventId) {
        await updateEventProfile(currentEventId, eventData);
      } else {
        const newId = await createEventProfile(eventData);
        setCurrentEventId(newId);
      }

      // Refresca la lista en segundo plano (para que quede al día cuando el
      // usuario vuelva), pero ya NO cierra el formulario — se queda en
      // "Editar" y solo avisa que guardó.
      onSave();
      setShowSaved(true);
      window.setTimeout(() => setShowSaved(false), 3000);
    } catch (error) {
      console.error("Error saving event:", error);
      alert("Error al guardar el evento");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Aviso de guardado — fijo arriba a la derecha, no depende de scroll */}
      {showSaved && (
        <div
          className="fixed top-4 right-4 z-50 flex items-center gap-2 bg-green-600 text-white px-4 py-3 rounded-lg shadow-lg animate-fadeIn"
          role="status"
          aria-live="polite"
        >
          <FaCheckCircle className="w-4 h-4 flex-shrink-0" aria-hidden />
          <span className="text-sm font-medium">Evento guardado correctamente</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <h1 className="text-xl sm:text-2xl font-bold">
          {currentEventId ? "Editar Evento" : "Crear Evento"}
        </h1>
        <button
          onClick={onClose}
          className="w-full sm:w-auto px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 text-sm sm:text-base"
        >
          Volver
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
        {/* Información Básica */}
        <AccordionSection title="Información Básica" icon={FaInfoCircle} defaultOpen>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                Nombre del Evento *
              </label>
              <input
                type="text"
                name="name"
                value={formData.name || ""}
                onChange={handleChange}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                Slug (URL) *
              </label>
              <input
                type="text"
                name="slug"
                value={formData.slug || ""}
                onChange={handleChange}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="ej: fenalco, congresoEdu"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
              Descripción
            </label>
            <textarea
              name="description"
              value={formData.description || ""}
              onChange={handleChange}
              rows={3}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
              Tratamiento de Datos
            </label>
            <textarea
              name="dataProcessingText"
              value={formData.dataProcessingText || ""}
              onChange={handleChange}
              rows={5}
              placeholder="Ingrese el texto sobre el tratamiento de datos personales..."
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <p className="text-xs text-gray-500 mt-1">
              Texto informativo sobre el tratamiento de datos personales para este evento
            </p>
          </div>

          <ToggleField
            id="isActive"
            label="Evento Activo"
            checked={formData.isActive !== false}
            onChange={(checked) => setField("isActive", checked)}
          />

          <SelectField
            label="Tipo de Generación"
            value={formData.generationType || "IMAGE"}
            onChange={(v) => setField("generationType", v as NonNullable<EventProfile["generationType"]>)}
          >
            <option value="IMAGE">IMAGE</option>
            <option value="BGVIDEO">BGVIDEO</option>
            <option value="VIDEO">VIDEO</option>
            <option value="FACETS">FACETAS (varias imágenes, carrusel 3D)</option>
          </SelectField>
          <p className="-mt-2 text-xs text-gray-500">
            Es el tipo por defecto. Cada filtro (Prompts → &quot;Tipo de filtro&quot;) puede definir el suyo
            — Imagen simple o Facetas — para mezclar ambos en el mismo evento.
          </p>

          {/* Modo facetas: una sola llamada a la IA genera una cuadrícula con
              varias versiones de la persona, que se corta en imágenes sueltas
              y se muestra como carrusel 3D en el resultado. */}
          {formData.generationType === "FACETS" && (
            <div className="space-y-4 rounded-lg border border-gray-200 bg-gray-50 p-3 sm:p-4">
              <SelectField
                label="Cantidad de facetas (cuadrícula)"
                value={formData.facetsLayout || "2x2"}
                onChange={(v) => setField("facetsLayout", v as FacetsLayout)}
              >
                <option value="2x1">2 facetas (2 columnas × 1 fila)</option>
                <option value="3x1">3 facetas (3 columnas × 1 fila)</option>
                <option value="2x2">4 facetas (2 × 2)</option>
                <option value="3x2">6 facetas (3 columnas × 2 filas)</option>
              </SelectField>

              <div>
                <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                  Descripción de las facetas
                </label>
                <textarea
                  name="facetsPrompt"
                  value={formData.facetsPrompt || ""}
                  onChange={handleChange}
                  rows={6}
                  placeholder={
                    "Describe qué muestra cada panel, en orden (izquierda a derecha, arriba a abajo). Ej.:\n" +
                    "1. El ejecutivo: traje elegante, oficina moderna con vista a la ciudad.\n" +
                    "2. El aventurero: ropa de montaña, cima nevada al amanecer.\n" +
                    "3. El artista: taller lleno de color, pinceles en mano.\n" +
                    "4. El deportista: uniforme de fútbol, estadio iluminado."
                  }
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Se suma al prompt de la marca seleccionada (estilo, logo, fondo). Describe tantas facetas
                  como paneles tenga la cuadrícula. Vacío = facetas genéricas de personalidad. Cada faceta
                  sale más chica que una foto normal, así que la cuadrícula se pide a la máxima resolución
                  del modelo.
                </p>
              </div>
            </div>
          )}
        </AccordionSection>

        {/* Flujo del Photobooth: qué pantallas recorre el asistente */}
        <AccordionSection title="Flujo del Photobooth" icon={FaProjectDiagram} defaultOpen>
          <BoothFlowPanel
            formData={formData}
            setField={setField}
            promptIds={selectedPromptIds}
            onPromptIdsChange={setSelectedPromptIds}
            availablePrompts={availablePrompts}
            onFrameImageChange={(value) => handleImageChange("multiPromptFrameImage", value)}
          />
        </AccordionSection>

        {/* Imágenes y Marca */}
        <AccordionSection title="Imágenes y Marca" icon={FaImage}>
          <ImageUploadField
            label="Imagen de Fondo"
            value={formData.bgImage || ""}
            onChange={(value) => handleImageChange("bgImage", value)}
          />

          <BgDarkenField
            label="Oscurecer la imagen de fondo"
            bgImage={formData.bgImage || ""}
            value={formData.bgDarkenPct}
            onChange={(value) => setField("bgDarkenPct", value)}
          />

          <ImageUploadField
            label="Logo Superior"
            value={formData.logoTop || ""}
            onChange={(value) => handleImageChange("logoTop", value)}
          />

          <ImageUploadField
            label="Logo Inferior"
            value={formData.logoBottom || ""}
            onChange={(value) => handleImageChange("logoBottom", value)}
          />

          {/* Tamaño de los logos. Los logos se dimensionan por ALTO (ancho
              automático), así que subir el % los agranda sin deformarlos y sin
              que el de arriba y el de abajo se descuadren entre sí. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <LogoScaleField
              label="Tamaño del Logo Superior"
              value={formData.logoTopScalePct}
              onChange={(value) => setField("logoTopScalePct", value)}
            />
            <LogoScaleField
              label="Tamaño del Logo Inferior"
              value={formData.logoBottomScalePct}
              onChange={(value) => setField("logoBottomScalePct", value)}
            />
          </div>
          <p className="text-xs text-gray-500 -mt-1">
            100% es el tamaño por defecto. Se aplica en todas las pantallas del flujo: selección de marca, captura, preview, personalización, carga, revelado y resultado (también en la pantalla espejo). La splash tiene su propio editor de logos y no se ve afectada.
          </p>

          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
              Posición del Logo Inferior
            </label>
            <div className="inline-flex rounded-lg border border-gray-300 overflow-hidden">
              {(
                [
                  ["LEFT", "Izquierda"],
                  ["CENTER", "Centrado"],
                  ["RIGHT", "Derecha"],
                ] as const
              ).map(([value, text]) => {
                const selected = (formData.logoBottomAlign || "CENTER") === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setField("logoBottomAlign", value)}
                    aria-pressed={selected}
                    className={`px-4 py-2 text-sm border-l first:border-l-0 border-gray-300 ${
                      selected ? "bg-blue-600 text-white" : "bg-white text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {text}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Dónde va el logo inferior, abajo, en todas las pantallas del flujo (también en la pantalla espejo). La splash no cambia.
            </p>
          </div>

          {/* Layout de esquinas: ver `cornerLogoLayout` en logoBarSizing.ts. */}
          <div className="rounded-lg border border-gray-200 p-3 sm:p-4 space-y-3">
            <ImageUploadField
              label="Logo Superior Izquierdo (opcional)"
              value={formData.logoTopLeft || ""}
              onChange={(value) => handleImageChange("logoTopLeft", value)}
            />
            {formData.logoTopLeft ? (
              <LogoScaleField
                label="Tamaño del Logo Superior Izquierdo"
                value={formData.logoTopLeftScalePct}
                onChange={(value) => setField("logoTopLeftScalePct", value)}
              />
            ) : null}
            <p className="text-xs text-gray-500">
              Si lo cargas, cambia la posición de los logos en todas las pantallas menos la splash:
              este logo va <b>arriba a la izquierda</b>, el Logo Superior <b>arriba a la derecha</b> y
              el Logo Inferior <b>centrado abajo</b>. Sin él, los logos quedan como siempre.
            </p>
          </div>

          <ImageUploadField
            label="Marco de Foto"
            value={formData.frameImage || ""}
            onChange={(value) => handleImageChange("frameImage", value)}
          />

          <ToggleField
            id="enableFrame"
            label="Habilitar marco en resultados"
            description="Si está activado, se mostrará el marco de foto de arriba sobre la imagen generada en la pantalla de resultados."
            checked={formData.enableFrame !== false}
            onChange={(checked) => setField("enableFrame", checked)}
          />

          <ImageUploadField
            label="Marco de cada foto (cuadrícula)"
            value={formData.gridPieceFrameImage || ""}
            onChange={(value) => handleImageChange("gridPieceFrameImage", value)}
          />
          <p className="text-xs text-gray-500 -mt-3 mb-3">
            Para resultados en cuadrícula (efecto &quot;Cuadrícula desde el centro&quot; o la foto dividida del
            multi-prompt): este marco se pone sobre <b>cada foto</b> de la cuadrícula — en pantalla, al
            agrandar una foto y en las descargas de la tablet y del celular. Ideal un PNG con el centro
            transparente, con la misma forma que cada foto (ej. cuadrado en un 2x2). Si lo cargas, la
            cuadrícula ya no lleva el &quot;Marco de Foto&quot; general.
          </p>

          <ImageUploadField
            label="Imagen de Botones"
            value={formData.buttonImage || ""}
            onChange={(value) => handleImageChange("buttonImage", value)}
          />

          <ButtonsLiftField
            value={formData.buttonsLiftPct}
            onChange={(value) => setField("buttonsLiftPct", value)}
          />

          <ButtonsScaleField
            value={formData.buttonsScalePct}
            onChange={(value) => setField("buttonsScalePct", value)}
          />

          <ButtonsTextScaleField
            value={formData.buttonsTextScalePct}
            onChange={(value) => setField("buttonsTextScalePct", value)}
          />

          <ResultImageOffsetField
            value={formData.resultImageOffsetPct}
            onChange={(value) => setField("resultImageOffsetPct", value)}
          />

          <ToggleField
            id="shareEnabled"
            label="Botón &quot;Compartir&quot; en el resultado"
            description="Agrega un botón COMPARTIR junto a NUEVA FOTO y DESCARGAR en la pantalla de resultado de la tablet (foto simple, facetas y multi-prompt). Abre el menú de compartir de la propia tablet con la foto lista (Instagram, WhatsApp, Quick Share/AirDrop, etc., con las cuentas que tenga la tablet). Si la tablet no puede compartir, muestra un QR para compartir desde el celular. No aplica a resultados en video."
            checked={formData.shareEnabled !== false}
            onChange={(checked) => setField("shareEnabled", checked)}
          />

          {formData.shareEnabled !== false && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Texto sugerido al compartir (opcional)
              </label>
              <textarea
                name="shareText"
                value={formData.shareText || ""}
                onChange={handleChange}
                rows={2}
                placeholder={"¡Mi foto en el evento! #MiMarca #Evento2026"}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <p className="text-xs text-gray-500 mt-1">
                Se copia al portapapeles al compartir, para pegarlo en la publicación
                (Instagram y otras apps no reciben el texto junto con la foto).
              </p>
            </div>
          )}

          <ImageUploadField
            label="Logo de Auspiciante (foto resultante)"
            value={formData.brandingLogoUrl || ""}
            onChange={(value) => handleImageChange("brandingLogoUrl", value)}
          />
          <p className="text-xs text-gray-500 -mt-3 mb-3">
            Se dibuja en la esquina superior izquierda de la foto RESULTANTE
            (no del wizard) — se ve al mostrarla, descargarla e imprimirla.
            Distinto del &quot;Logo Superior&quot; de arriba, que es solo del
            encabezado durante la captura.
          </p>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Texto de Contacto (foto resultante)
            </label>
            <textarea
              name="brandingFooterText"
              value={formData.brandingFooterText || ""}
              onChange={handleChange}
              rows={2}
              placeholder={"www.ejemplo.com\nContáctanos: (601) 000 0000"}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-500 mt-1">
              Centrado en la parte inferior de la foto resultante, sobre una
              franja semi-transparente. Cada línea aparece por separado.
            </p>
          </div>
        </AccordionSection>

        {/* Flujo de Captura */}
        <AccordionSection title="Flujo de Captura" icon={FaCamera}>
          <SelectField
            label="Relación de Aspecto de la Foto"
            value={formData.photoAspectRatio || "SQUARE"}
            onChange={(v) => setField("photoAspectRatio", v as "SQUARE" | "3:4")}
            helperText='Afecta la captura, lo enviado a la IA, el revelado, la descarga y la impresión. "3:4" es para eventos que imprimen con una Canon Selphy CP1500.'
          >
            <option value="SQUARE">Cuadrada 1:1 (actual)</option>
            <option value="3:4">3:4 (impresora Canon Selphy CP1500)</option>
          </SelectField>

          <ToggleField
            id="captureBeforeFilter"
            label="Tomar la foto primero, elegir filtro/marca después"
            description="Por defecto se elige primero el filtro/marca y después se toma la foto. Si está activado, se invierte: se toma la foto, se confirma, y recién ahí aparece la selección de filtro/marca (con el tratamiento de datos si aplica), antes de generar el resultado."
            checked={formData.captureBeforeFilter === true}
            onChange={(checked) => setField("captureBeforeFilter", checked)}
          />

          <SelectField
            label="Estilo de la Pantalla de Captura"
            value={formData.captureViewStyle || "CLASSIC"}
            onChange={(v) => setField("captureViewStyle", v as "CLASSIC" | "VIEWFINDER")}
            helperText='"Visor con guía" agrega una grilla de tercios, esquinas de encuadre y una silueta de rostro sobre la vista de la cámara, para ayudar a ubicarse antes de la foto.'
          >
            <option value="CLASSIC">Clásica (actual)</option>
            <option value="VIEWFINDER">Visor con guía (grilla, esquinas y silueta de rostro)</option>
          </SelectField>

          <ToggleField
            id="imageCustomizationEnabled"
            label='Habilitar pantalla "Dale tu toque" (paleta, textura e intensidad)'
            description="Si está activado, después de confirmar la foto (y antes de generar) aparece una pantalla para elegir un color de paleta, una textura y una intensidad. Esas elecciones se guardan en la tarea y se agregan al prompt de IA."
            checked={formData.imageCustomizationEnabled === true}
            onChange={(checked) => setField("imageCustomizationEnabled", checked)}
          />

          <SelectField
            label="Efecto al Tocar Botones"
            value={formData.buttonClickEffect || "NONE"}
            onChange={(v) => setField("buttonClickEffect", v as ButtonClickEffectId)}
            helperText="Animación que se dispara al tocar los botones (tomar foto, repetir, confirmar, etc.) en este evento."
          >
            {BUTTON_CLICK_EFFECT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </SelectField>

          <ToggleField
            id="mirrorScreenEnabled"
            label="Pantalla espejo automática en un segundo dispositivo"
            description='Si está activado (por defecto), al abrir la misma URL del booth en una segunda pestaña/dispositivo mientras el primero ya está activo, esa segunda pantalla se convierte automáticamente en un espejo pasivo en tiempo real del primero (útil para una TV o pantalla de apoyo detrás del booth). Si se desactiva, cada dispositivo que abra la URL funciona de forma independiente como booth interactivo normal, sin detectar ni reflejar a otros.'
            checked={formData.mirrorScreenEnabled !== false}
            onChange={(checked) => setField("mirrorScreenEnabled", checked)}
          />
        </AccordionSection>

        {/* Revelado de la Foto */}
        <AccordionSection title="Revelado de la Foto" icon={FaHandPaper}>
          <SelectField
            label="Efecto de Revelado de la Foto"
            value={formData.revealEffect || "HAND_WIPE"}
            onChange={(v) =>
              setField(
                "revealEffect",
                v as "NONE" | "HAND_WIPE" | "ROLLER" | "ROLLER_COLOR" | "KINECT_ROLLER"
              )
            }
            helperText='Cómo se revela la foto generada antes de mostrar el resultado final. Con "Rodillo" basta con pasar la mano (o el dedo, si no hay cámara) sobre la foto. "Blanco y negro a color" usa el mismo rodillo pero arranca la foto en blanco y negro y va pintando el color al pasarlo. "Rodillo Kinect" es para instalaciones con pantalla gigante + Kinect + rodillo físico: el tablet no revela nada por sí mismo, solo espera a que termine en la pantalla grande.'
          >
            <option value="NONE">Sin efecto (pasa directo al resultado)</option>
            <option value="HAND_WIPE">Borrar el velo con la mano</option>
            <option value="ROLLER">Rodillo de pintura (descubre la foto)</option>
            <option value="ROLLER_COLOR">Rodillo: blanco y negro a color</option>
            <option value="KINECT_ROLLER">Rodillo Kinect (pantalla gigante)</option>
          </SelectField>

          <ToggleField
            id="lowBandwidthMode"
            label="Modo ahorro de datos (sedes con wifi lento)"
            description="Apaga de una sola vez todo lo que pesa en red durante la sesión: el revelado con rodillo (que descarga ~49 MB de modelos en plena sesión, compitiendo con la subida de la foto) pasa a 'Borrar el velo con la mano', se desactiva la detección de manos por cámara (~20 MB de MediaPipe), se quitan los videos de fondo y del salvapantallas, y la foto se sube más liviana (1080 px). De paso apaga las animaciones y el confeti, que no gastan datos pero traban las tablets lentas. Se puede activar también en sitio, desde el punto discreto de la esquina inferior izquierda del booth, o agregando ?lite=1 a la URL."
            checked={formData.lowBandwidthMode === true}
            onChange={(checked) => setField("lowBandwidthMode", checked)}
          />

          <ToggleField
            id="handCursorEnabled"
            label="Controlar la app con un cursor de mano (sin tocar la pantalla)"
            description="Si está activado, se usa una cámara en segundo plano para detectar la mano y mover un cursor en pantalla; juntar el pulgar y el índice (pellizco) simula un click. Útil para kioscos sin contacto."
            checked={formData.handCursorEnabled === true}
            onChange={(checked) => setField("handCursorEnabled", checked)}
          />

          <ToggleField
            id="handRevealEnabled"
            label='Usar la cámara para revelar la foto con la mano (efectos "Borrar el velo" / rodillo)'
            description="Independiente del cursor de arriba. Si está desactivado, revelar la foto se hace solo tocando/arrastrando la pantalla — recomendado si los asistentes abren el booth desde su propio celular, ya que activar la cámara ahí no encuentra una mano estable y aparece un punto flotante parpadeando. Actívalo solo para kioscos fijos con cámara apuntando a las manos."
            checked={formData.handRevealEnabled === true}
            onChange={(checked) => setField("handRevealEnabled", checked)}
          />

          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
              Tiempo para Pintar/Revelar (segundos)
            </label>
            <input
              type="number"
              min={5}
              max={120}
              value={formData.paintTimeSeconds ?? ""}
              onChange={(e) =>
                setField(
                  "paintTimeSeconds",
                  e.target.value === "" ? undefined : Number(e.target.value)
                )
              }
              placeholder="28 (por defecto)"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <p className="text-xs text-gray-500 mt-1">
              Tiempo máximo que se le da a la persona para revelar la foto (borrar el velo o pintar con el rodillo) antes de avanzar solo al resultado. Vacío = 28 segundos.
            </p>
          </div>
        </AccordionSection>

        {/* Pantalla 1: Splash inicial — primero porque es lo primero que ve el asistente */}
        <AccordionSection title="Pantalla 1 · Splash Inicial" icon={FaDesktop}>
          <ToggleField
            id="showSplashScreen"
            label="Mostrar pantalla de splash inicial"
            description="Si está activado, antes de la selección de marca/foto se muestra la pantalla de bienvenida configurable de abajo (título, tarjeta, botón); tocar el botón, o la pantalla una vez cargó, arranca el evento."
            checked={formData.showSplashScreen === true}
            onChange={(checked) => setField("showSplashScreen", checked)}
          />

          <ToggleField
            id="splashUseVideo"
            label="Reemplazar la animación de la splash por un video de fondo"
            description="Si está activado y hay un video cargado abajo, la splash muestra ese video en loop en vez de la animación (logo, título, subtítulo, tarjeta, palabras); la barra de carga y el botón se mantienen superpuestos abajo, sobre el video."
            checked={formData.splashUseVideo === true}
            onChange={(checked) => setField("splashUseVideo", checked)}
          />

          <VideoUploadField
            label="Video de Fondo de la Splash (loop, opcional)"
            value={formData.splashVideoUrl || ""}
            eventSlug={formData.slug || event?.slug || "event"}
            onChange={(value) => handleImageChange("splashVideoUrl", value)}
          />

          <div className="border-t border-gray-200 pt-4 space-y-4">
            <div>
              <h4 className="text-sm font-semibold text-gray-800">Contenido de la Splash</h4>
              <p className="text-xs text-gray-500 mt-0.5">
                El fondo de esta pantalla es el mismo configurado arriba como &quot;Imagen de
                Fondo&quot; del evento. El logo de arriba usa &quot;Logo Superior&quot; salvo que
                agregues logos al header de abajo, que lo reemplaza.
              </p>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-gray-800 mb-2">Header (logos)</h4>
              <HeaderLogoEditor
                logos={formData.splashHeaderLogos || []}
                heightPct={formData.splashHeaderHeightPct || 18}
                onChangeLogos={(logos) => setField("splashHeaderLogos", logos)}
                onChangeHeightPct={(pct) => setField("splashHeaderHeightPct", pct)}
                availableImages={headerAvailableImages}
              />
            </div>

            <div>
              <h4 className="text-sm font-semibold text-gray-800 mb-1">Footer (logos)</h4>
              <p className="text-xs text-gray-500 mb-2">
                Franja de logos pegada abajo de la splash, debajo del botón. Opcional: sin logos acá,
                la splash queda como siempre.
              </p>
              <HeaderLogoEditor
                zoneName="footer"
                logos={formData.splashFooterLogos || []}
                heightPct={formData.splashFooterHeightPct || 14}
                onChangeLogos={(logos) => setField("splashFooterLogos", logos)}
                onChangeHeightPct={(pct) => setField("splashFooterHeightPct", pct)}
                availableImages={headerAvailableImages}
              />
            </div>

            {formData.splashUseVideo ? (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Con el video de fondo activado, el título/subtítulo/tarjeta/palabras de abajo no se
                muestran (los reemplaza el video) — se guardan igual por si desactivás el video más
                adelante.
              </p>
            ) : null}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Título</label>

              <SelectField
                label="Tipo de título"
                value={formData.splashTitleMode || "TEXT"}
                onChange={(v) => setField("splashTitleMode", v as "TEXT" | "IMAGE")}
                helperText="Imagen reemplaza el texto animado por un logo o texto ya diseñado."
              >
                <option value="TEXT">Texto</option>
                <option value="IMAGE">Imagen</option>
              </SelectField>

              {formData.splashTitleMode === "IMAGE" ? (
                <div className="mt-2">
                  <ImageUploadField
                    label="Imagen del Título"
                    value={formData.splashTitleImage || ""}
                    onChange={(value) => handleImageChange("splashTitleImage", value)}
                  />
                  <p className="text-xs text-gray-500 -mt-2">
                    Se muestra donde iría el título de texto, con la misma animación de entrada. Si no se
                    sube ninguna imagen, se usa el texto de abajo como respaldo.
                  </p>
                </div>
              ) : null}

              <div className={formData.splashTitleMode === "IMAGE" ? "mt-4 opacity-60" : "mt-2"}>
                <textarea
                  name="splashTitle"
                  value={formData.splashTitle || ""}
                  onChange={handleChange}
                  placeholder={"Ej: TU ROSTRO,\nTU ARTE"}
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Si no se especifica, muestra el título de referencia (&quot;Tu rostro, tu
                  arte&quot;). Un salto de línea separa el texto en dos líneas animadas.
                </p>
                <div className="flex items-center gap-3 mt-2">
                  <label htmlFor="splashTitleColor" className="text-sm text-gray-700">
                    Color del título
                  </label>
                  <input
                    type="color"
                    id="splashTitleColor"
                    name="splashTitleColor"
                    value={formData.splashTitleColor || "#E4032E"}
                    onChange={handleChange}
                    className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
                  />
                  <span className="text-xs text-gray-500">{formData.splashTitleColor || "#E4032E"}</span>
                </div>
                <div className="mt-2">
                  <SelectField
                    label="Fuente del título"
                    value={formData.splashTitleFont || "default"}
                    onChange={(v) => setField("splashTitleFont", v)}
                  >
                    {SPLASH_FONT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <div className="mt-2">
                  <ToggleField
                    id="splashTitleBold"
                    label="Título en negrita"
                    description="Desactivado (por defecto) el título usa el grosor propio de la fuente elegida. Actívalo para forzarlo en negrita. Ojo con fuentes de un solo grosor (Anton, Selima): ahí el navegador la simula y el texto se ve deformado."
                    checked={formData.splashTitleBold === true}
                    onChange={(checked) => setField("splashTitleBold", checked)}
                  />
                </div>
                <div className="mt-2">
                  <ToggleField
                    id="splashTitleUppercase"
                    label="Título en mayúsculas"
                    description="Desactivado (por defecto) el título sale literal, tal cual lo escribiste. Actívalo para forzarlo TODO EN MAYÚSCULAS. No aplica si el título es una imagen."
                    checked={formData.splashTitleUppercase === true}
                    onChange={(checked) => setField("splashTitleUppercase", checked)}
                  />
                </div>
                <div className="flex items-center gap-3 mt-2">
                  <label htmlFor="splashTitleSkewDeg" className="text-sm text-gray-700">
                    Inclinación del título
                  </label>
                  <input
                    type="number"
                    id="splashTitleSkewDeg"
                    min={-45}
                    max={45}
                    step={1}
                    value={formData.splashTitleSkewDeg ?? -9}
                    onChange={(e) => setField("splashTitleSkewDeg", Number(e.target.value))}
                    className="w-20 px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <span className="text-xs text-gray-500">grados (0 = recto, sin cursiva)</span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subtítulo</label>
              <input
                type="text"
                name="splashSubtitle"
                value={formData.splashSubtitle || ""}
                onChange={handleChange}
                placeholder="Ej: Conviértete en una obra de arte"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <div className="flex items-center gap-3 mt-2">
                <label htmlFor="splashSubtitleColor" className="text-sm text-gray-700">
                  Color del subtítulo
                </label>
                <input
                  type="color"
                  id="splashSubtitleColor"
                  name="splashSubtitleColor"
                  value={formData.splashSubtitleColor || "#2B2118"}
                  onChange={handleChange}
                  className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
                />
                <span className="text-xs text-gray-500">{formData.splashSubtitleColor || "#2B2118"}</span>
              </div>
              <div className="mt-2">
                <SelectField
                  label="Fuente del subtítulo"
                  value={formData.splashSubtitleFont || "default"}
                  onChange={(v) => setField("splashSubtitleFont", v)}
                >
                  {SPLASH_FONT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="mt-2">
                <ToggleField
                  id="splashSubtitleBold"
                  label="Subtítulo en negrita"
                  description="Activado (por defecto) porque el subtítulo siempre salió en negrita. Desactivalo para verlo con el grosor propio de la fuente: con Anton o Selima (un solo grosor) es la única forma de que la fuente elegida se vea como es, sin la negrita simulada del navegador."
                  checked={formData.splashSubtitleBold !== false}
                  onChange={(checked) => setField("splashSubtitleBold", checked)}
                />
              </div>
              <div className="mt-2">
                <ToggleField
                  id="splashSubtitleUppercase"
                  label="Subtítulo en mayúsculas"
                  description="Activado (por defecto) muestra el subtítulo TODO EN MAYÚSCULAS, sin importar cómo se haya escrito. Desactivalo para que salga literal, tal cual lo escribiste acá arriba."
                  checked={formData.splashSubtitleUppercase !== false}
                  onChange={(checked) => setField("splashSubtitleUppercase", checked)}
                />
              </div>
            </div>

            <ImageUploadField
              label="Imagen de la Tarjeta Central (logo, mascota u otra imagen)"
              value={formData.splashCardImage || ""}
              onChange={(value) => handleImageChange("splashCardImage", value)}
            />
            <p className="text-xs text-gray-500 -mt-2">
              Si no se sube ninguna imagen, la tarjeta central no se muestra.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Palabra decorativa 1 (ej. &quot;ARTE&quot;)
                </label>
                <input
                  type="text"
                  name="splashWord1"
                  value={formData.splashWord1 || ""}
                  onChange={handleChange}
                  placeholder="ARTE"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <div className="flex items-center gap-3 mt-2">
                  <input
                    type="color"
                    id="splashWord1Color"
                    name="splashWord1Color"
                    value={formData.splashWord1Color || "#1FB6C4"}
                    onChange={handleChange}
                    className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
                  />
                  <span className="text-xs text-gray-500">{formData.splashWord1Color || "#1FB6C4"}</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Palabra decorativa 2 (ej. &quot;COLOR&quot;)
                </label>
                <input
                  type="text"
                  name="splashWord2"
                  value={formData.splashWord2 || ""}
                  onChange={handleChange}
                  placeholder="COLOR"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <div className="flex items-center gap-3 mt-2">
                  <input
                    type="color"
                    id="splashWord2Color"
                    name="splashWord2Color"
                    value={formData.splashWord2Color || "#F0369A"}
                    onChange={handleChange}
                    className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
                  />
                  <span className="text-xs text-gray-500">{formData.splashWord2Color || "#F0369A"}</span>
                </div>
              </div>
            </div>

            <SelectField
              label="Fuente de las palabras decorativas"
              value={formData.splashWordsFont || "default"}
              onChange={(v) => setField("splashWordsFont", v)}
              helperText="Aplica a las dos palabras (ARTE / COLOR) de arriba."
            >
              {SPLASH_FONT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SelectField>

            <SelectField
              label="Barra de carga (decorativa)"
              value={formData.splashLoaderStyle || "PAINT"}
              onChange={(v) => setField("splashLoaderStyle", v as EventProfile["splashLoaderStyle"])}
              helperText='Barra animada sobre el botón de la splash. Es solo decorativa (no mide ninguna carga real). "Costura" es una aguja que va cosiendo puntadas con el degradado de abajo.'
            >
              <option value="PAINT">Pintura con gota (actual)</option>
              <option value="STITCH">Costura con aguja</option>
              <option value="NONE">Sin barra</option>
            </SelectField>

            {formData.splashLoaderStyle !== "NONE" && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Degradado de la barra de carga
              </label>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    id="splashLoaderColorFrom"
                    name="splashLoaderColorFrom"
                    value={formData.splashLoaderColorFrom || "#F7A600"}
                    onChange={handleChange}
                    className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
                  />
                  <span className="text-xs text-gray-500">Inicio</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    id="splashLoaderColorTo"
                    name="splashLoaderColorTo"
                    value={formData.splashLoaderColorTo || "#E4032E"}
                    onChange={handleChange}
                    className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
                  />
                  <span className="text-xs text-gray-500">Final</span>
                </div>
              </div>
            </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Botón &quot;Toca para comenzar&quot; (texto, solo de la splash)
              </label>
              <input
                type="text"
                name="splashButtonText"
                value={formData.splashButtonText || ""}
                onChange={handleChange}
                placeholder="Toca para comenzar"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <p className="text-xs text-gray-500 mt-2">
                Degradado de los botones principales — se usa acá en la splash y también en el resto
                del flujo (Repetir/Confirmar, ¡Listo!, Nueva foto/Descargar, Empezar), salvo que ese
                botón tenga su propia imagen configurada (&quot;Imagen del Botón&quot; arriba).
              </p>
              <div className="flex items-center gap-4 mt-2">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    id="splashButtonColorFrom"
                    name="splashButtonColorFrom"
                    value={formData.splashButtonColorFrom || "#F2143C"}
                    onChange={handleChange}
                    className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
                  />
                  <span className="text-xs text-gray-500">Inicio</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    id="splashButtonColorTo"
                    name="splashButtonColorTo"
                    value={formData.splashButtonColorTo || "#C40024"}
                    onChange={handleChange}
                    className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
                  />
                  <span className="text-xs text-gray-500">Final</span>
                </div>
              </div>
            </div>

            <div className="border-t border-gray-200 pt-4">
              <SplashLayoutEditor
                enabled={formData.splashFreeLayoutEnabled === true}
                onToggleEnabled={(v) => setField("splashFreeLayoutEnabled", v)}
                layout={formData.splashLayout || {}}
                onChangeLayout={(layout) => setField("splashLayout", layout)}
                onReset={() => setField("splashLayout", {})}
                headerLogos={formData.splashHeaderLogos || []}
                footerLogos={formData.splashFooterLogos || []}
                preview={{
                  logoTop: formData.logoTop || "",
                  titleIsImage: formData.splashTitleMode === "IMAGE",
                  titleImage: formData.splashTitleImage || "",
                  titleText: formData.splashTitle || "TU ROSTRO,\nTU ARTE",
                  titleColor: formData.splashTitleColor || "#E4032E",
                  titleFontCss: resolveSplashFont(formData.splashTitleFont, "title"),
                  titleFontWeight: formData.splashTitleBold === true ? 800 : undefined,
                  titleUppercase: formData.splashTitleUppercase === true,
                  subtitleText: formData.splashSubtitle || "Conviértete en una obra de arte",
                  subtitleColor: formData.splashSubtitleColor || "#2B2118",
                  subtitleFontCss: resolveSplashFont(formData.splashSubtitleFont, "subtitle"),
                  subtitleFontWeight: formData.splashSubtitleBold === false ? 400 : 800,
                  subtitleUppercase: formData.splashSubtitleUppercase !== false,
                  word1Text: formData.splashWord1 || "ARTE",
                  word1Color: formData.splashWord1Color || "#1FB6C4",
                  word2Text: formData.splashWord2 || "COLOR",
                  word2Color: formData.splashWord2Color || "#F0369A",
                  wordsFontCss: resolveSplashFont(formData.splashWordsFont, "title"),
                  cardImage: formData.splashCardImage || "",
                  loaderFrom: formData.splashLoaderColorFrom || "#F7A600",
                  loaderTo: formData.splashLoaderColorTo || "#E4032E",
                  buttonText: formData.splashButtonText || "Toca para comenzar",
                  buttonFrom: formData.splashButtonColorFrom || "#F2143C",
                  buttonTo: formData.splashButtonColorTo || "#C40024",
                }}
              />
            </div>
          </div>
        </AccordionSection>

        {/* Pantalla 2: Carga (Loading) — se muestra mientras se genera la imagen */}
        <AccordionSection title="Pantalla 2 · Carga (Loading)" icon={FaDesktop}>
          <SelectField
            label="Efecto de Carga"
            value={formData.loadingEffect || "RING"}
            onChange={(v) => setField("loadingEffect", v as EventProfile["loadingEffect"])}
            helperText='Animación que acompaña el progreso mientras se genera la imagen. "Cohete despegando" muestra un cohete que sube con el progreso, con fuego y humo. "Pasarela con flashes" muestra una pasarela cuyas luces se encienden con el progreso mientras los fotógrafos disparan flashes a los costados (usa el color de las luces de pasarela, si lo configuraste). "GIF / imagen propia" reemplaza el anillo por el archivo que subas. El color del porcentaje es el mismo configurado abajo.'
          >
            <option value="RING">Anillo de progreso (actual)</option>
            <option value="ROCKET">Cohete despegando</option>
            <option value="RUNWAY">Pasarela con flashes</option>
            <option value="CUSTOM">GIF / imagen propia</option>
          </SelectField>

          {formData.loadingEffect === "CUSTOM" && (
            <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
              <LoadingMediaUploadField
                label="GIF de carga (reemplaza el anillo)"
                value={formData.loadingIndicatorUrl || ""}
                eventSlug={formData.slug || event?.slug || "event"}
                fileNamePrefix="loadingIndicator"
                onChange={(value) => setField("loadingIndicatorUrl", value)}
              />
              <p className="text-xs text-gray-500 -mt-2">
                Ideal un GIF, PNG/WEBP o SVG animado con fondo transparente, cuadrado. El SVG anima si usa
                SMIL o CSS (no si la animación depende de JavaScript). También acepta MP4/WEBM
                (en modo ahorro de datos el video se omite y vuelve el anillo). Sin archivo se muestra el anillo.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                    Tamaño (% del anillo)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={300}
                    value={formData.loadingIndicatorScalePct ?? ""}
                    onChange={(e) =>
                      setField(
                        "loadingIndicatorScalePct",
                        e.target.value === "" ? undefined : Number(e.target.value)
                      )
                    }
                    placeholder="100 (por defecto)"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <p className="text-xs text-gray-500 mt-1">30 a 300. Nunca pasa del 45% del alto de la pantalla.</p>
                </div>
                <div className="flex items-start pt-6">
                  <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.loadingIndicatorShowPercent !== false}
                      onChange={(e) => setField("loadingIndicatorShowPercent", e.target.checked)}
                      className="w-4 h-4"
                    />
                    Mostrar el porcentaje debajo del GIF
                  </label>
                </div>
              </div>
            </div>
          )}

          <ImageUploadField
            label="Imagen de Pantalla de Carga (Loading Page)"
            value={formData.loadingPageImage || ""}
            onChange={(value) => handleImageChange("loadingPageImage", value)}
          />

          {formData.loadingPageImage && (
            <BgDarkenField
              label="Oscurecer la imagen de la pantalla de carga"
              bgImage={formData.loadingPageImage}
              value={formData.loadingBgDarkenPct}
              onChange={(value) => setField("loadingBgDarkenPct", value)}
              hint={`0% = imagen tal cual (por defecto), ${BG_DARKEN_MAX}% = casi negra. Se aplica a la pantalla de carga en la tablet y en la pantalla espejo. Si se sube un video/GIF de carga, este se ve encima y no se oscurece.`}
            />
          )}

          <LoadingMediaUploadField
            label="Video / GIF de Pantalla de Carga (loop, opcional)"
            value={formData.loadingMediaUrl || ""}
            eventSlug={formData.slug || event?.slug || "event"}
            onChange={(value) => handleImageChange("loadingMediaUrl", value)}
          />
          <p className="text-xs text-gray-500 -mt-2">
            Si se sube, tiene prioridad sobre la imagen de arriba y se reproduce en loop, sin sonido, a pantalla
            completa. La imagen sigue sirviendo de respaldo mientras carga el video y en modo ahorro de datos.
          </p>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Mensaje de Pantalla de Carga
            </label>
            <input
              type="text"
              name="loadingMessage"
              value={formData.loadingMessage || ""}
              onChange={handleChange}
              placeholder="Ej: Generando imagen"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-500 mt-1">
              Si no se especifica, mostrará &quot;Generando imagen&quot;
            </p>
            <div className="flex items-center gap-3 mt-2">
              <label htmlFor="loadingTitleColor" className="text-sm text-gray-700">
                Color del texto
              </label>
              <input
                type="color"
                id="loadingTitleColor"
                name="loadingTitleColor"
                value={formData.loadingTitleColor || "#ef4444"}
                onChange={handleChange}
                className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
              />
              <span className="text-xs text-gray-500">{formData.loadingTitleColor || "#ef4444"}</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Subtítulo de Pantalla de Carga
            </label>
            <input
              type="text"
              name="loadingSubtitle"
              value={formData.loadingSubtitle || ""}
              onChange={handleChange}
              placeholder="Ej: Estamos mezclando los colores..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-500 mt-1">
              Texto más chico debajo del mensaje principal. Si no se especifica, mostrará &quot;Estamos creando tu imagen&quot;
            </p>
            <div className="flex items-center gap-3 mt-2">
              <label htmlFor="loadingSubtitleColor" className="text-sm text-gray-700">
                Color del texto
              </label>
              <input
                type="color"
                id="loadingSubtitleColor"
                name="loadingSubtitleColor"
                value={formData.loadingSubtitleColor || "#1a1a1a"}
                onChange={handleChange}
                className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
              />
              <span className="text-xs text-gray-500">{formData.loadingSubtitleColor || "#1a1a1a"}</span>
            </div>
          </div>

          <div>
            <label htmlFor="loadingProgressColor" className="block text-sm font-medium text-gray-700 mb-1">
              Color del anillo de progreso
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Color de la parte YA RELLENADA del círculo/barra de carga animada mientras se genera la imagen.
            </p>
            <div className="flex items-center gap-3">
              <input
                type="color"
                id="loadingProgressColor"
                name="loadingProgressColor"
                value={formData.loadingProgressColor || "#ef4444"}
                onChange={handleChange}
                className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
              />
              <span className="text-xs text-gray-500">{formData.loadingProgressColor || "#ef4444"}</span>
            </div>
          </div>

          <div>
            <label htmlFor="loadingProgressTrackColor" className="block text-sm font-medium text-gray-700 mb-1">
              Color del fondo del anillo
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Color de la parte AÚN NO rellenada del anillo. Por defecto es gris translúcido — al elegir un color acá
              se vuelve sólido (sin transparencia).
            </p>
            <div className="flex items-center gap-3">
              <input
                type="color"
                id="loadingProgressTrackColor"
                name="loadingProgressTrackColor"
                value={
                  formData.loadingProgressTrackColor && formData.loadingProgressTrackColor.startsWith("#")
                    ? formData.loadingProgressTrackColor
                    : "#000000"
                }
                onChange={handleChange}
                className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
              />
              <span className="text-xs text-gray-500">
                {formData.loadingProgressTrackColor || "rgba(0,0,0,0.15) (por defecto)"}
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="loadingPercentColor" className="block text-sm font-medium text-gray-700 mb-1">
              Color del porcentaje
            </label>
            <p className="text-xs text-gray-500 mb-2">Color del número (%) en el centro del anillo.</p>
            <div className="flex items-center gap-3">
              <input
                type="color"
                id="loadingPercentColor"
                name="loadingPercentColor"
                value={formData.loadingPercentColor || "#000000"}
                onChange={handleChange}
                className="h-9 w-14 rounded border border-gray-300 cursor-pointer"
              />
              <span className="text-xs text-gray-500">{formData.loadingPercentColor || "#000000"}</span>
            </div>
          </div>

          <ToggleField
            id="showLogosInLoader"
            label="Mostrar logos en pantalla de carga"
            description="Si está activado, se muestran los dos logos juntos arriba en la pantalla de carga. Si está desactivado, no se muestra ningún logo ahí."
            checked={formData.showLogosInLoader !== false}
            onChange={(checked) => setField("showLogosInLoader", checked)}
          />
        </AccordionSection>

        {/* Pantalla 3: Inactividad (screensaver) y fondo animado de toda la app */}
        <AccordionSection title="Pantalla 3 · Inactividad y Fondo" icon={FaDesktop}>
          <ImageUploadField
            label="Imagen o GIF de Pantalla de Inactividad (screensaver)"
            value={formData.splashImage || ""}
            onChange={(value) => handleImageChange("splashImage", value)}
          />
          <p className="text-xs text-gray-500 -mt-2">
            Se usa como fondo de la pantalla de inactividad (screensaver), que aparece tras un rato sin uso, si no
            hay video configurado más abajo. No agrega texto ni botón encima — si querés un aviso tipo &quot;toca
            para continuar&quot;, incluilo en el diseño de la imagen/gif. No afecta la splash inicial.
          </p>

          <VideoUploadField
            label="Video de Pantalla de Inactividad / Salvapantallas (loop, opcional)"
            value={formData.screenSaverVideoUrl || ""}
            eventSlug={formData.slug || event?.slug || "event"}
            onChange={(value) => handleImageChange("screenSaverVideoUrl", value)}
          />
          <p className="text-xs text-gray-500 -mt-2">
            Si se sube un video, tiene prioridad sobre la imagen/gif de arriba y se reproduce en loop en la pantalla
            de inactividad. No afecta la splash inicial.
          </p>

          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
              Tiempo de Inactividad antes del Salvapantallas (segundos)
            </label>
            <input
              type="number"
              min={5}
              max={3600}
              value={formData.screenSaverInactivityTimeoutSec ?? ""}
              onChange={(e) =>
                setField(
                  "screenSaverInactivityTimeoutSec",
                  e.target.value === "" ? undefined : Number(e.target.value)
                )
              }
              placeholder="150 (por defecto)"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <p className="text-xs text-gray-500 mt-1">
              Cuánto tiempo sin actividad en pantalla antes de mostrar el salvapantallas. Vacío = 150 segundos (2.5 min).
            </p>
          </div>

          <p className="text-xs sm:text-sm font-medium text-gray-700 -mb-2">
            El salvapantallas rota en loop entre estas pantallas (cada una se incluye sola si hay contenido, salvo
            que la apagues acá abajo):
          </p>

          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
              Duración de cada Pantalla del Loop (segundos)
            </label>
            <input
              type="number"
              min={3}
              max={120}
              value={formData.screenSaverSlideDurationSec ?? ""}
              onChange={(e) =>
                setField(
                  "screenSaverSlideDurationSec",
                  e.target.value === "" ? undefined : Number(e.target.value)
                )
              }
              placeholder="10 (por defecto)"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
              Intervalo de Fotos en la Galería (segundos)
            </label>
            <input
              type="number"
              min={2}
              max={30}
              value={formData.screenSaverGalleryPhotoIntervalSec ?? ""}
              onChange={(e) =>
                setField(
                  "screenSaverGalleryPhotoIntervalSec",
                  e.target.value === "" ? undefined : Number(e.target.value)
                )
              }
              placeholder="4 (por defecto)"
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <p className="text-xs text-gray-500 mt-1">
              Cada cuánto cambia de foto la pantalla de galería (fotos ya generadas en el evento), dentro de su turno
              del loop.
            </p>
          </div>

          <ToggleField
            id="screenSaverMediaSlideEnabled"
            label="Incluir Video/Imagen de Inactividad en el Loop"
            description="Se omite automáticamente si no hay video ni imagen configurados arriba."
            checked={formData.screenSaverMediaSlideEnabled !== false}
            onChange={(checked) => setField("screenSaverMediaSlideEnabled", checked)}
          />

          <ToggleField
            id="screenSaverSplashSlideEnabled"
            label="Incluir Pantalla de Inicio (splash) en el Loop"
            description="Muestra una vista previa (no interactiva) de la pantalla de inicio del evento."
            checked={formData.screenSaverSplashSlideEnabled !== false}
            onChange={(checked) => setField("screenSaverSplashSlideEnabled", checked)}
          />

          <ToggleField
            id="screenSaverGallerySlideEnabled"
            label="Incluir Galería de Fotos Generadas en el Loop"
            description="Se omite automáticamente si el evento todavía no tiene fotos generadas."
            checked={formData.screenSaverGallerySlideEnabled !== false}
            onChange={(checked) => setField("screenSaverGallerySlideEnabled", checked)}
          />

          <ToggleField
            id="screenSaverFiltersSlideEnabled"
            label="Incluir Presentación de Marcas/Filtros en el Loop"
            description="Se omite automáticamente si el evento tiene menos de 2 marcas configuradas."
            checked={formData.screenSaverFiltersSlideEnabled !== false}
            onChange={(checked) => setField("screenSaverFiltersSlideEnabled", checked)}
          />

          <ToggleField
            id="screenSaverFolderSlideEnabled"
            label="Incluir Animación de Fotos en el Loop"
            description="Turno con una animación hecha con las fotos ya generadas en el evento. Cada pasada toma fotos distintas, repartidas entre las marcas. Se omite si el evento todavía no tiene fotos generadas. Cuál de las animaciones corre se elige abajo."
            checked={formData.screenSaverFolderSlideEnabled === true}
            onChange={(checked) => setField("screenSaverFolderSlideEnabled", checked)}
          />

          {formData.screenSaverFolderSlideEnabled === true && (
            <div className="space-y-4 pl-3 border-l-2 border-blue-100">
              <SelectField
                label="Animación"
                value={formData.screenSaverAnimationType || "FOLDER"}
                onChange={(v) =>
                  setField("screenSaverAnimationType", v as "FOLDER" | "EDITORIAL")
                }
                helperText='La duración de la secuencia es la del turno configurado arriba ("Duración de cada pantalla"): con turnos cortos se ve más apurada.'
              >
                <option value="FOLDER">Carpeta de fotos (fondo claro)</option>
                <option value="EDITORIAL">Tablero editorial (fondo negro)</option>
              </SelectField>

              {(formData.screenSaverAnimationType || "FOLDER") === "FOLDER" && (
                <div>
                  <p className="text-xs text-gray-500 mb-3">
                    Una carpeta que un cursor abre, de la que sale una pila con fotos del evento
                    pasándose como tarjetas, y que cierra con el logo del evento.
                  </p>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Etiqueta de la carpeta
                  </label>
                  <input
                    type="text"
                    name="screenSaverFolderLabel"
                    value={formData.screenSaverFolderLabel || ""}
                    onChange={handleChange}
                    placeholder={formData.name || "Nombre del evento"}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Texto debajo de la carpeta al arrancar la animación. Vacío = el nombre del
                    evento.
                  </p>

                  <div className="mt-4">
                    <ImageUploadField
                      label="Logo del cierre de la animación"
                      value={formData.screenSaverFolderLogo || ""}
                      onChange={(value) => handleImageChange("screenSaverFolderLogo", value)}
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Se muestra al final de la secuencia. Si no subes nada se usa el Logo Superior
                      del evento. Conviene subir uno aparte cuando el Logo Superior está pensado
                      para fondo oscuro: esta pantalla va sobre fondo claro.
                    </p>
                  </div>
                </div>
              )}

              {formData.screenSaverAnimationType === "EDITORIAL" && (
                <div>
                  <p className="text-xs text-gray-500 mb-3">
                    Tablero vertical tipo Pinterest sobre fondo negro: las fotos suben en cuatro
                    columnas a velocidades distintas mientras la cámara hace un zoom lento con
                    inclinación, y cierra fundiendo a negro. Los textos de los bordes quedan fijos.
                  </p>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Textos fijos de los bordes
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {EDITORIAL_TEXT_FIELDS.map(({ key, placeholder, hint }) => (
                      <input
                        key={key}
                        type="text"
                        value={formData.screenSaverEditorialTexts?.[key] || ""}
                        onChange={(e) =>
                          setField("screenSaverEditorialTexts", {
                            ...(formData.screenSaverEditorialTexts || {}),
                            [key]: e.target.value,
                          })
                        }
                        placeholder={placeholder}
                        aria-label={hint}
                        title={hint}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    Tres arriba (izquierda, centro, derecha) y tres abajo, en el mismo orden. Se
                    muestran en mayúsculas. El que dejes vacío no se muestra, y si los dejas todos
                    vacíos la animación va sin textos. Los ejemplos grises son solo una sugerencia.
                  </p>
                </div>
              )}
            </div>
          )}

          <SelectField
            label="Animación de Fondo"
            value={formData.backgroundAnimation || "NONE"}
            onChange={(v) => setField("backgroundAnimation", v as EventProfile["backgroundAnimation"])}
            helperText='Se muestra detrás de toda la app (selección de marca, cámara, resultado). "Esferas de colores" agrega formas difuminadas de colores derivando lentamente de fondo. "Estrellas arriba" dibuja estrellas titilando (y alguna fugaz) en la parte superior — ocupan los 2/3 superiores; luce mejor sobre fondos oscuros. "Lluvia de logos" hace caer los logos que subas abajo, girando. "Urbano (neón y spray)" pone letreros de neón que parpadean en los bordes (gancho de ropa, estrella, rayo, corona…), chorreados de spray y manchas de aerosol — estilo calle/grafiti; luce mejor sobre fondos oscuros. "Urbano + luces de pasarela" lo combina con los reflectores. "Red de neuronas" dibuja neuronas conectadas con impulsos eléctricos que viajan entre ellas y se encienden en cadena; luce mejor sobre fondos oscuros.'
          >
            <option value="NONE">Sin animación (actual)</option>
            <option value="FLOATING_ORBS">Esferas de colores flotando</option>
            <option value="TOP_STARS">Estrellas en la parte superior</option>
            <option value="LOGO_RAIN">Lluvia de logos</option>
            <option value="RUNWAY_LIGHTS">Luces de pasarela a los costados</option>
            <option value="URBAN_NEON">Urbano (neón y spray)</option>
            <option value="URBAN_RUNWAY">Urbano + luces de pasarela</option>
            <option value="NEURAL_NETWORK">Red de neuronas (impulsos eléctricos)</option>
          </SelectField>

          {formData.backgroundAnimation === "NEURAL_NETWORK" && (
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
              <label
                htmlFor="neuralColor"
                className="block text-xs sm:text-sm font-medium text-gray-700 mb-1"
              >
                Color de la red y los impulsos
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  id="neuralColor"
                  value={formData.runwayLightsColor || NEURAL_NETWORK_DEFAULT_COLOR}
                  onChange={(e) => setField("runwayLightsColor", e.target.value)}
                  className="h-10 w-16 cursor-pointer rounded border border-gray-300"
                />
                <span className="text-sm text-gray-600 font-mono">
                  {(formData.runwayLightsColor || NEURAL_NETWORK_DEFAULT_COLOR).toUpperCase()}
                </span>
                {formData.runwayLightsColor && (
                  <button
                    type="button"
                    onClick={() => setField("runwayLightsColor", "")}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Volver al cian eléctrico
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Neuronas con dendritas que se mueven lento, conectadas por sinapsis; los impulsos viajan por las
                conexiones y, al llegar, encienden la neurona y disparan a las vecinas. El centro de cada impulso
                siempre es blanco; este color tiñe la red y el brillo. Se ve mucho mejor sobre fondos oscuros.
              </p>
            </div>
          )}

          {(formData.backgroundAnimation === "RUNWAY_LIGHTS" || formData.backgroundAnimation === "URBAN_RUNWAY") && (
            <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
              <label
                htmlFor="runwayLightsColor"
                className="block text-xs sm:text-sm font-medium text-gray-700 mb-1"
              >
                Color de las luces
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  id="runwayLightsColor"
                  value={formData.runwayLightsColor || RUNWAY_LIGHTS_DEFAULT_COLOR}
                  onChange={(e) => setField("runwayLightsColor", e.target.value)}
                  className="h-10 w-16 cursor-pointer rounded border border-gray-300"
                />
                <span className="text-sm text-gray-600 font-mono">
                  {(formData.runwayLightsColor || RUNWAY_LIGHTS_DEFAULT_COLOR).toUpperCase()}
                </span>
                {formData.runwayLightsColor && (
                  <button
                    type="button"
                    onClick={() => setField("runwayLightsColor", "")}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Volver al blanco cálido
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Reflectores que salen de los bordes izquierdo y derecho y barren hacia el centro, como en una pasarela. Se ven mucho mejor sobre fondos oscuros.
              </p>
            </div>
          )}

          {formData.backgroundAnimation === "LOGO_RAIN" && (
            <div className="space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
              <MultiImageUploadField
                label="Logos que caen"
                value={formData.logoRainImages || []}
                onChange={(v) => setField("logoRainImages", v)}
                helperText="PNG con fondo transparente para que se vean recortados. Se reparten en orden entre las gotas de la lluvia. Sin logos, no se muestra nada."
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                    Cantidad de logos en pantalla
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={formData.logoRainCount ?? ""}
                    onChange={(e) =>
                      setField("logoRainCount", e.target.value === "" ? undefined : Number(e.target.value))
                    }
                    placeholder={`${LOGO_RAIN_DEFAULT_COUNT} (por defecto)`}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <p className="text-xs text-gray-500 mt-1">1 a 80. Muchos logos grandes pueden trabar tablets lentas.</p>
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">
                    Tamaño de cada logo (px)
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={400}
                    value={formData.logoRainSizePx ?? ""}
                    onChange={(e) =>
                      setField("logoRainSizePx", e.target.value === "" ? undefined : Number(e.target.value))
                    }
                    placeholder={`${LOGO_RAIN_DEFAULT_SIZE_PX} (por defecto)`}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <p className="text-xs text-gray-500 mt-1">Tamaño base; cada logo varía ±35% para dar profundidad.</p>
                </div>
              </div>
            </div>
          )}

          <SelectField
            label="Efecto de la Imagen Resultante"
            value={formData.resultImageEffect || "NONE"}
            onChange={(v) => setField("resultImageEffect", v as NonNullable<EventProfile["resultImageEffect"]>)}
            helperText='Animación de la foto final, en la tablet y en la pantalla espejo. "Flotando en el espacio" le quita el fondo a la imagen (en el servidor, unos segundos después de generarla) y deja a la persona flotando, subiendo, bajando y girando suavemente — combina bien con el fondo de estrellas. "Cuadrícula desde el centro" es para prompts que devuelven UNA imagen con varios paneles (ej. 4 facetas en 2x2): en pantalla se separan los paneles y cada uno aparece en el centro y viaja a su lugar, uno por uno, hasta armar la imagen. La descarga, el QR y la impresión siguen siendo la imagen original.'
          >
            <option value="NONE">Sin efecto (actual)</option>
            <option value="SPACE_FLOAT">Flotando en el espacio</option>
            <option value="GRID_ASSEMBLE">Cuadrícula desde el centro (una por una)</option>
          </SelectField>
          {formData.resultImageEffect === "GRID_ASSEMBLE" && (
            <SelectField
              label="Cuadrícula de la imagen generada (columnas × filas)"
              value={formData.resultGridLayout || "2x2"}
              onChange={(v) => setField("resultGridLayout", v as NonNullable<EventProfile["resultGridLayout"]>)}
              helperText="Cómo viene dividida la imagen que devuelve el prompt. Los paneles entran en orden de lectura: de izquierda a derecha y de arriba a abajo."
            >
              <option value="2x2">2 × 2 (4 paneles)</option>
              <option value="2x1">2 × 1 (2 paneles lado a lado)</option>
              <option value="3x1">3 × 1 (3 paneles lado a lado)</option>
              <option value="3x2">3 × 2 (6 paneles)</option>
            </SelectField>
          )}
        </AccordionSection>

        {/* Encuesta opcional en la página de descarga (/survey) */}
        <AccordionSection title="Encuesta en la descarga" icon={FaClipboardList}>
          <ToggleField
            id="surveyEnabled"
            label="Mostrar encuesta en la página de descarga"
            description="Al escanear el QR de la foto, debajo del botón de descarga aparece esta encuesta, una pregunta a la vez. Es opcional: nunca bloquea la descarga. Quien ya respondió en ese celular ve el agradecimiento en vez de la encuesta. Las respuestas se guardan en la colección surveyResponses."
            checked={formData.surveyEnabled === true}
            onChange={(checked) => setField("surveyEnabled", checked)}
          />

          {formData.surveyEnabled && (
            <>
              <SurveyEditor
                value={formData.survey || { questions: [] }}
                onChange={(next) => setField("survey", next)}
              />
              {currentEventId ? (
                <SurveyResultsPanel
                  eventId={currentEventId}
                  eventSlug={formData.slug}
                  survey={formData.survey || { questions: [] }}
                />
              ) : (
                <p className="text-xs text-gray-500">
                  Guarda el evento para ver aquí los resultados.
                </p>
              )}
            </>
          )}
        </AccordionSection>

        {/* Prompts */}
        <AccordionSection title="Prompts (Marca IA)" icon={FaRobot}>
          {loadingPrompts ? (
            <p className="text-gray-600 text-sm">Cargando prompts disponibles...</p>
          ) : availablePrompts.length === 0 ? (
            <p className="text-gray-600 text-sm">No hay prompts disponibles</p>
          ) : (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Seleccionar Prompts
                </label>
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      handleAddPrompt(e.target.value);
                      e.target.value = "";
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="">Selecciona un prompt...</option>
                  {availablePrompts.map((prompt) => (
                    <option
                      key={prompt.id}
                      value={prompt.id}
                      disabled={selectedPromptIds.includes(prompt.id)}
                    >
                      {prompt.brandName || prompt.brand || prompt.id}
                    </option>
                  ))}
                </select>
              </div>

              {selectedPromptIds.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Prompts Seleccionados ({selectedPromptIds.length})
                  </label>
                  <ul className="space-y-2">
                    {selectedPromptIds.map((promptId) => {
                      const prompt = availablePrompts.find((p) => p.id === promptId);
                      return (
                        <li
                          key={promptId}
                          className="flex items-center justify-between bg-gray-50 p-3 rounded border border-gray-200"
                        >
                          <span className="text-gray-700">
                            {prompt ? prompt.brandName || prompt.brand || prompt.id : promptId}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePrompt(promptId)}
                            className="text-red-600 hover:text-red-700 font-medium text-sm"
                          >
                            Eliminar
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}
        </AccordionSection>

        {/* Form Actions */}
        <div className="flex gap-3 bg-white rounded-lg shadow-md p-4 sm:p-5 sticky bottom-0">
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-green-400"
          >
            {loading ? "Guardando..." : "Guardar Evento"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
