"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import type { StyleProfile } from "@/app/services/admin/styleService";
import { bgDarkenStyle, type EventProfile } from "@/app/services/photo-booth/eventService";
import { getPhotoBoothPromptById } from "@/app/services/photo-booth/brandService";
import BackgroundAnimation from "@/app/components/common/BackgroundAnimation";
import RocketLoader from "@/app/components/photo-booth/RocketLoader";
import RunwayLoader from "@/app/components/photo-booth/RunwayLoader";
import { isVideoMediaSrc } from "@/app/components/photo-booth/loadingMedia";
import {
  LOADER_LOGO_HEIGHT,
  bottomLogoScalePct,
  CORNER_PAD_BOTTOM,
  CORNER_PAD_TOP,
  CORNER_PAD_X,
  bottomLogoJustifyClass,
  cornerBottomLogoStyle,
  cornerLogoLayout,
  cornerTopLogoStyle,
  scaledLogoStyle,
  scaledWideLogoStyle,
} from "@/app/components/photo-booth/logoBarSizing";

import type { BrandGenerationType } from "@/app/services/photo-booth/brandService";
import {
  PROGRESS_CAP,
  estimatedDurationMs,
  resolveGenerationKind,
  simulatedProgress,
} from "@/app/components/photo-booth/loaderTiming";

// No hay progreso real del backend (el doc de imageTasks solo pasa de
// "queued" a "done", sin pasos intermedios), así que el % es simulado contra
// una duración estimada que depende del tipo de generación (imagen simple,
// facetas, multi-prompt, video) — ver loaderTiming.ts. El wizard desmonta
// este componente apenas Firestore marca "done", así que nunca llega a 100%
// antes de que la imagen esté lista de verdad.

export default function LoaderStep({
  brandIdOverride,
  eventOverride,
  wide = false,
}: {
  /** Modo espejo (BoothMirror): id de marca transmitido por el líder, en vez
   * de leerlo de sessionStorage("selectedBrand") — ese valor es por-pestaña,
   * así que la pantalla espejo nunca lo tiene (la selección ocurre en la
   * tablet líder, no acá). */
  brandIdOverride?: string | null;
  /** Config del evento pasada por el padre (wizard / pantalla espejo). Tiene
   * prioridad sobre `sessionStorage("currentEvent")`, que puede estar viejo si
   * el evento se editó en el admin después de abrir la pestaña — es lo que
   * hacía que el tamaño de logos configurado no se viera acá. */
  eventOverride?: EventProfile | null;
  /** Agranda el anillo de progreso y los logos (pensados para tablet, con
   * topes chicos en vmin/vh) para una pantalla gigante 1920x1080. Off por
   * defecto (comportamiento original en la tablet). */
  wide?: boolean;
} = {}) {
  const [dots, setDots] = useState("");
  const [style, setStyle] = useState<StyleProfile | null>(null);
  const [cachedEvent, setCachedEvent] = useState<EventProfile | null>(null);
  const event = eventOverride ?? cachedEvent;
  const [brandName, setBrandName] = useState<string | null>(null);
  // Tipo de generación del filtro ("" = hereda el del evento), para estimar
  // cuánto va a tardar. Llega async con el doc del filtro.
  const [brandGenerationType, setBrandGenerationType] =
    useState<BrandGenerationType | null>(null);
  const [progress, setProgress] = useState(0);
  const generationKind = resolveGenerationKind(event, brandGenerationType);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return; // evita animación si el usuario lo prefiere

    const id = setInterval(
      () => setDots((p) => (p.length < 3 ? p + "." : "")),
      500
    );
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      let data = sessionStorage.getItem("currentEvent");
      if (data) {
        const parsed = JSON.parse(data);
        setCachedEvent(parsed);
        // Usar el evento como estilo si está disponible
        setStyle(parsed);
      } else {
        data = sessionStorage.getItem("photoBoothStyle");
        if (data) {
          const parsed = JSON.parse(data);
          setStyle(parsed);
        }
      }

      // Nombre de marca/estilo para el badge, a partir del brand elegido
      // (guardado en sessionStorage por EventPhotoBoothLanding / el wizard) —
      // o el transmitido por el líder, en modo espejo.
      const brandId = brandIdOverride ?? sessionStorage.getItem("selectedBrand");
      if (brandId) {
        getPhotoBoothPromptById(brandId)
          .then((prompt) => {
            if (prompt) {
              setBrandName(prompt.brandName || prompt.brand || null);
              setBrandGenerationType(prompt.generationType ?? null);
            }
          })
          .catch(() => {
            // Silently continue sin badge si falla
          });
      }
    } catch (e) {
      // Error reading sessionStorage
    }
  }, [brandIdOverride]);

  // El inicio se fija al montar; la duración puede cambiar después (el tipo
  // del filtro llega async), así que se recalcula sin reiniciar el reloj y el
  // % nunca baja (Math.max) aunque la estimación nueva sea más larga.
  const [startedAt] = useState(() => Date.now());
  useEffect(() => {
    const durationMs = estimatedDurationMs(generationKind);
    const tick = () => {
      const pct = simulatedProgress(Date.now() - startedAt, durationMs);
      setProgress((prev) => Math.max(prev, pct));
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [generationKind, startedAt]);

  // Priorizar loadingPageImage del evento, si no usar bgLoading, bgLanding, etc
  const bgUrl = event?.loadingPageImage
    ? event.loadingPageImage
    : style
    ? style.bgLoading || style.bgLanding || "/Lenovo/app-avatars-01.png"
    : "/Lenovo/app-avatars-01.png";

  // Video o GIF opcional: se dibuja encima de bgUrl, que queda de respaldo
  // mientras el video carga (y si falla, o en modo ahorro de datos, que lo
  // quita en applyLowBandwidth).
  const loadingMediaUrl = event?.loadingMediaUrl || null;
  const loadingMediaIsVideo = loadingMediaUrl ? isVideoMediaSrc(loadingMediaUrl) : false;

  // Título y subtítulo personalizables por evento (subtítulo con default
  // genérico, igual que el título, para que siempre se vea algo aunque el
  // evento no lo haya configurado todavía).
  const loadingMessage = event?.loadingMessage || "Generando imagen";
  const loadingSubtitle = event?.loadingSubtitle || "Estamos creando tu imagen";
  const loadingTitleColor = event?.loadingTitleColor || "#ef4444";
  const loadingSubtitleColor = event?.loadingSubtitleColor || "#1a1a1a";
  const loadingProgressColor = event?.loadingProgressColor || "#ef4444";
  const loadingProgressTrackColor = event?.loadingProgressTrackColor || "rgba(0,0,0,0.15)";
  const loadingPercentColor = event?.loadingPercentColor || "#000000";
  // "RING" (default, el anillo de siempre) o "ROCKET" (cohete despegando).
  // "CUSTOM" = GIF/imagen subido en el admin; sin archivo (o quitado por el
  // modo ahorro de datos) cae al anillo.
  const loadingEffect = event?.loadingEffect || "RING";
  const customIndicatorUrl = event?.loadingIndicatorUrl || null;
  const customIndicatorScale =
    Math.min(300, Math.max(30, event?.loadingIndicatorScalePct ?? 100)) / 100;

  // Controlar si mostrar logos basado en la configuración del evento
  // `style !== null` era la única señal de "ya cargó la config"; con
  // `eventOverride` el padre la pasa directo, así que ese caso también cuenta.
  const showLogos =
    event?.showLogosInLoader !== false && (style !== null || event !== null);

  const topLogo = showLogos
    ? (event?.logoTop || style?.logoLoadingTop || style?.logoLandingTop || null)
    : null;

  const bottomLogo = showLogos
    ? (event?.logoBottom || style?.logoLoadingBottom || style?.logoLandingBottom || null)
    : null;

  // Arriba van dos logos lado a lado. Por defecto `logoTop` | `logoBottom`;
  // en el layout de esquinas (`logoTopLeft` cargado) `logoTopLeft` | `logoTop`,
  // y `logoBottom` pasa a ir centrado abajo del todo.
  const corners = showLogos ? cornerLogoLayout(event) : null;
  const rowLeft = corners
    ? corners.topLeft
    : topLogo
      ? { src: topLogo, scalePct: event?.logoTopScalePct }
      : null;
  const rowRight = corners
    ? corners.topRight
    : bottomLogo
      ? { src: bottomLogo, scalePct: bottomLogoScalePct(event?.logoBottomScalePct) }
      : null;
  const footerLogo = corners?.bottom ?? null;
  // En el layout de esquinas los logos de arriba usan las medidas CORNER_*
  // compartidas con el header del wizard y la cámara: antes acá salían más
  // chicos que en el resto de pantallas (LOADER_LOGO_HEIGHT).
  const loaderLogoStyle = (scalePct?: number) =>
    wide
      ? scaledWideLogoStyle({ scalePct })
      : corners
        ? cornerTopLogoStyle(scalePct, !(rowLeft && rowRight))
        : scaledLogoStyle({
          baseHeight: LOADER_LOGO_HEIGHT,
          baseMaxWidth: "42vw",
          scalePct,
          viewportMaxWidth: "46vw",
        });

  const ringSize = 128;
  const strokeWidth = 10;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress / 100);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center text-white">
      {/* Fondo */}
      {/* Una `loadingPageImage` propia usa su propio oscurecido
          (`loadingBgDarkenPct`); el fondo de respaldo, el del evento. */}
      <div
        className="absolute inset-0 -z-10 bg-cover bg-center"
        style={{
          backgroundImage: `url('${bgUrl}')`,
          ...bgDarkenStyle(
            event?.loadingPageImage ? event.loadingBgDarkenPct : event?.bgDarkenPct
          ),
        }}
        aria-hidden
      />
      {loadingMediaUrl &&
        (loadingMediaIsVideo ? (
          <video
            key={loadingMediaUrl}
            src={loadingMediaUrl}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 -z-10 w-full h-full object-cover"
            aria-hidden
          />
        ) : (
          <img
            src={loadingMediaUrl}
            alt=""
            className="absolute inset-0 -z-10 w-full h-full object-cover"
            aria-hidden
          />
        ))}
      {/* Velo para legibilidad */}
      <div className="absolute inset-0 bg-black/20" />
      {/* Animación de fondo del evento: este paso tapa la global de
          booth/[slug] con su propio fondo, así que la dibuja él mismo. */}
      <BackgroundAnimation
        type={event?.backgroundAnimation}
        logos={event?.logoRainImages}
        logoCount={event?.logoRainCount}
        logoSizePx={event?.logoRainSizePx}
        lightsColor={event?.runwayLightsColor}
        contained
      />

      {/* Logos: juntos arriba, lado a lado */}
      {(rowLeft || rowRight) && (
        <div
          /* Con los dos logos van uno a cada lado; con uno solo va centrado.
             Antes era `justify-between` fijo con un <span/> vacío haciendo de
             relleno, así que si faltaba uno el otro quedaba pegado a un
             costado en vez de centrado. */
          className={`relative z-20 flex-shrink-0 w-full flex items-center gap-4 ${
            corners ? "" : "px-6"
          } ${rowLeft && rowRight ? "justify-between" : "justify-center"}`}
          style={
            corners
              ? { paddingTop: CORNER_PAD_TOP, paddingLeft: CORNER_PAD_X, paddingRight: CORNER_PAD_X }
              : { paddingTop: CORNER_PAD_TOP }
          }
        >
          {/* Misma escala configurable que el header/footer del wizard, para
              que el tamaño elegido en el admin no "salte" al entrar y salir
              de la pantalla de carga. En `wide` (pantalla gigante), ancho
              fijo + object-fill igual que TopLogosBar (pantalla de filtro) en
              vez de un tope de ancho con object-contain — si no, quedaba
              angosta en comparación. */}
          {[rowLeft, rowRight].map((logo, i) =>
            logo ? (
              <img
                key={i}
                src={logo.src}
                alt=""
                className={`select-none ${wide ? "object-fill" : "w-auto object-contain"}`}
                style={loaderLogoStyle(logo.scalePct)}
                draggable={false}
              />
            ) : null,
          )}
        </div>
      )}

      {/* Contenido central */}
      <div className="relative z-20 flex-1 min-h-0 w-full flex flex-col items-center justify-center gap-5 px-6">
        {loadingEffect === "CUSTOM" && customIndicatorUrl ? (
          // GIF/imagen/video del evento en lugar del anillo, con el mismo
          // tamaño base que el anillo × la escala del admin.
          //
          // Ese tamaño es un máximo, no un mínimo: es el único hijo de la
          // columna que puede encogerse (`minHeight: 0` + shrink; textos,
          // porcentaje y estilo van `flex-shrink-0`). Antes tenía alto fijo y,
          // con los logos, el título y el subtítulo, la columna (centrada)
          // pasaba del alto de la pantalla: el GIF se veía enorme y todo se
          // salía por arriba y por abajo. Ahora cede alto y el
          // `object-contain` lo achica sin deformarlo.
          <>
            <div
              className="relative flex items-center justify-center shrink"
              style={{
                width: `calc(${wide ? "clamp(220px, 32vmin, 380px)" : "clamp(125px, 16vmin, 185px)"} * ${customIndicatorScale})`,
                height: `calc(${wide ? "clamp(220px, 32vmin, 380px)" : "clamp(125px, 16vmin, 185px)"} * ${customIndicatorScale})`,
                maxWidth: "88vw",
                maxHeight: "45dvh",
                minHeight: 0,
              }}
            >
              {isVideoMediaSrc(customIndicatorUrl) ? (
                <video
                  key={customIndicatorUrl}
                  src={customIndicatorUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-contain"
                  aria-hidden
                />
              ) : (
                <img
                  src={customIndicatorUrl}
                  alt=""
                  draggable={false}
                  className="w-full h-full object-contain select-none"
                  aria-hidden
                />
              )}
            </div>
            {event?.loadingIndicatorShowPercent !== false && (
              <span
                className="flex-shrink-0 font-black drop-shadow-sm -mt-2"
                style={{ fontSize: "clamp(1.7rem, 4.5vmin, 2.5rem)", color: loadingPercentColor }}
              >
                {progress}%
              </span>
            )}
          </>
        ) : loadingEffect === "RUNWAY" ? (
          <RunwayLoader
            progress={progress}
            progressCap={PROGRESS_CAP}
            percentColor={loadingPercentColor}
            lightColor={event?.runwayLightsColor || undefined}
            wide={wide}
          />
        ) : loadingEffect === "ROCKET" ? (
          <RocketLoader
            progress={progress}
            progressCap={PROGRESS_CAP}
            percentColor={loadingPercentColor}
            wide={wide}
          />
        ) : (
          <>
          {/* Anillo de progreso (simulado — el backend no reporta % real).
              El viewBox usa unidades fijas (ringSize) solo para la matemática
              del círculo; el tamaño visual real lo da el wrapper con clamp(),
              así queda responsive en cualquier pantalla. */}
          <div
            className="relative"
            style={
              wide
                ? { width: "clamp(220px, 32vmin, 380px)", height: "clamp(220px, 32vmin, 380px)" }
                : { width: "clamp(125px, 16vmin, 185px)", height: "clamp(125px, 16vmin, 185px)" }
            }
          >
            <svg
              viewBox={`0 0 ${ringSize} ${ringSize}`}
              className="-rotate-90 w-full h-full"
            >
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke={loadingProgressTrackColor}
                strokeWidth={strokeWidth}
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke={loadingProgressColor}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{ transition: "stroke-dashoffset 0.2s linear" }}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span
                className="font-black drop-shadow-sm"
                style={{ fontSize: "clamp(1.7rem, 4.5vmin, 2.5rem)", color: loadingPercentColor }}
              >
                {progress}%
              </span>
            </div>
          </div>
          </>
        )}

        <div className="flex-shrink-0 flex flex-col items-center gap-2">
          <h1
            className="text-center font-black uppercase tracking-tight drop-shadow-sm"
            style={{
              fontSize: wide ? "clamp(3rem, 7.5vmin, 4.6rem)" : "clamp(1.75rem, 5vmin, 2.6rem)",
              color: loadingTitleColor,
            }}
            role="status"
            aria-live="polite"
          >
            {loadingMessage}
          </h1>

          {loadingSubtitle && (
            <p
              className="text-center font-semibold drop-shadow-sm"
              style={{
                fontSize: wide ? "clamp(1.6rem, 3.6vmin, 2.2rem)" : "clamp(1rem, 2.6vmin, 1.35rem)",
                color: loadingSubtitleColor,
              }}
            >
              {loadingSubtitle}
              {dots}
            </p>
          )}
        </div>

        {brandName && (
          <div
            className={`flex-shrink-0 inline-flex items-center gap-2 bg-white/85 backdrop-blur-sm rounded-full shadow-lg ${
              wide ? "px-6 py-3" : "px-4 py-2"
            }`}
          >
            <span className={`rounded-full bg-red-500 animate-pulse flex-shrink-0 ${wide ? "w-3 h-3" : "w-2 h-2"}`} />
            <span
              className="font-semibold text-black"
              style={{ fontSize: wide ? "clamp(1.5rem, 3.2vmin, 2rem)" : "clamp(0.95rem, 2.3vmin, 1.2rem)" }}
            >
              Estilo: {brandName}
            </span>
          </div>
        )}
      </div>

      <div
        className={`relative z-20 flex-shrink-0 text-white/90 font-bold tracking-[0.2em] uppercase drop-shadow-sm ${
          footerLogo ? "pb-3" : "pb-6"
        }`}
        style={{
          ...(footerLogo ? {} : { paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }),
          fontSize: wide ? "clamp(1.2rem, 2.6vmin, 1.7rem)" : "clamp(0.75rem, 1.8vmin, 1rem)",
        }}
      >
        Generando con IA
      </div>

      {/* Layout de esquinas: `logoBottom` abajo del todo (centrado o a un
          lado, según `logoBottomAlign`). */}
      {footerLogo && (
        <div
          className={`relative z-20 flex-shrink-0 w-full flex px-6 ${bottomLogoJustifyClass(corners?.bottomAlign)}`}
          style={{ paddingBottom: CORNER_PAD_BOTTOM }}
        >
          <img
            src={footerLogo.src}
            alt=""
            className={`select-none ${wide ? "object-fill" : "w-auto object-contain"}`}
            style={
              wide
                ? scaledWideLogoStyle({ scalePct: footerLogo.scalePct })
                : cornerBottomLogoStyle(footerLogo.scalePct)
            }
            draggable={false}
          />
        </div>
      )}
    </div>
  );
}
