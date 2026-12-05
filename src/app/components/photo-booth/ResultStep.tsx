"use client";

import React, { useMemo, useEffect, useState } from "react";
import type { StyleProfile } from "@/app/services/admin/styleService";
import type { EventProfile } from "@/app/services/photo-booth/eventService";
import ButtonPrimary from "@/app/components/common/ButtonPrimary";
import type { ButtonClickEffectId } from "@/app/components/common/click-effects";
import QrTag from "@/app/components/photo-booth/QrTag";
import PixelateImage from "@/app/components/photo-booth/PixelateImage";
import SpaceFloatCutout, { getResolvedCutout, useCutoutShown, useTaskCutout } from "@/app/components/photo-booth/SpaceFloatCutout";
import { composeFramedCanvas, composeFramedImageDataUrl } from "@/app/components/photo-booth/composeFramedImage";
import { getPixelDims } from "@/app/components/photo-booth/photoAspectRatio";
import { useFitAspectBox } from "@/app/components/photo-booth/useFitAspectBox";
import FacetCarousel3D from "@/app/components/photo-booth/FacetCarousel3D";
import GridAssembleImage, { parseGridLayout } from "@/app/components/photo-booth/GridAssembleImage";
import GridPiecePicker from "@/app/components/photo-booth/GridPiecePicker";
import { buttonsLiftStyle, clampButtonsLift, buttonsScaleFactor, buttonsTextScaleFactor, resultImageOffsetStyle } from "@/app/components/photo-booth/buttonsLift";

/** Tamaño de la faceta activa del carrusel respecto de la caja disponible. */
const FACET_CARD_SCALE = 0.78;

type Props = {
  taskId: string;
  aiUrl: string;
  videoUrl?: string;
  onAgain: () => void;
  footer?: React.ReactNode;
  buttonImage?: string;
  buttonClickEffect?: ButtonClickEffectId;
  /** Controlado por el padre (PhotoBoothWizard) en vez de estado local, para
   * poder transmitirlo a la pantalla espejo (BoothMirror) — ver
   * useBoothLiveSession. */
  showQr: boolean;
  onShowQrChange: (value: boolean) => void;
  /** Efecto continuo de la foto final, desde el evento que pasa el wizard (el
   * `currentEvent` de sessionStorage puede estar viejo). */
  resultImageEffect?: EventProfile["resultImageEffect"];
  /** Cuadrícula de la imagen para resultImageEffect="GRID_ASSEMBLE" (mismo
   * motivo que `resultImageEffect`: el evento cacheado puede estar viejo). */
  resultGridLayout?: EventProfile["resultGridLayout"];
  /** Modo facetas (generationType="FACETS"): todas las imágenes, en orden.
   * Con 2 o más se muestra el carrusel 3D en vez de la foto única, y la
   * descarga/QR usan la faceta visible. */
  facetUrls?: string[];
  /** Controlados por el wizard para transmitirlos a la pantalla espejo. */
  facetIndex?: number;
  onFacetIndexChange?: (index: number) => void;
  /** `event.buttonsLiftPct` — ver buttonsLift.ts. Prop explícita por el
   * mismo motivo que `resultImageEffect` (evento cacheado viejo). */
  buttonsLiftPct?: number;
  /** `event.buttonsScalePct` — ver buttonsLift.ts. Prop explícita por lo mismo. */
  buttonsScalePct?: number;
  /** `event.buttonsTextScalePct` — ver buttonsLift.ts. Prop explícita por lo mismo. */
  buttonsTextScalePct?: number;
  /** `event.resultImageOffsetPct` — ver buttonsLift.ts. */
  resultImageOffsetPct?: number;
  /** Paneles sueltos (`splitUrls` de la tarea) de una imagen con
   * "cuadrícula desde el centro": ya armada, tocar un panel lo agranda y el
   * QR/descarga pasan a ser solo ese (ver GridPiecePicker). */
  pieceUrls?: string[] | null;
  /** `event.shareEnabled` — botón COMPARTIR (sin valor = true). Prop
   * explícita por el mismo motivo que `resultImageEffect`. */
  shareEnabled?: boolean;
};

export default function ResultStep({
  taskId,
  aiUrl,
  videoUrl,
  onAgain,
  buttonImage,
  buttonClickEffect,
  showQr,
  onShowQrChange,
  resultImageEffect,
  resultGridLayout,
  facetUrls,
  facetIndex = 0,
  onFacetIndexChange,
  buttonsLiftPct,
  buttonsScalePct,
  buttonsTextScalePct,
  resultImageOffsetPct,
  pieceUrls,
  shareEnabled,
}: Props) {
  const facetsMode = (facetUrls?.length ?? 0) > 1;
  // En facetas, todo lo que antes usaba `aiUrl` (QR, descarga) pasa a usar
  // la faceta que está al frente del carrusel (y con cuadrícula, el panel
  // agrandado — ver `activeUrl` más abajo).
  const baseActiveUrl = facetsMode ? facetUrls![Math.min(facetIndex, facetUrls!.length - 1)] : aiUrl;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const [style, setStyle] = useState<StyleProfile | null>(null);
  const [event, setEvent] = useState<EventProfile | null>(null);
  const buttonScale = buttonsScaleFactor(buttonsScalePct ?? event?.buttonsScalePct);
  const buttonTextScale = buttonsTextScaleFactor(buttonsTextScalePct ?? event?.buttonsTextScalePct);
  const [qrSize, setQrSize] = useState(500);
  const enableFrame = event?.enableFrame ?? style?.enableFrame ?? true;
  const frameSrc = event?.frameImage ?? null;
  // Logo de auspiciante + texto de contacto "quemados" en la foto resultante
  // (composeFramedImage.ts) — a diferencia de frameSrc, no dependen de
  // enableFrame: son branding del evento, independiente del marco decorativo.
  const brandingLogoSrc = event?.brandingLogoUrl ?? null;
  const brandingFooterText = event?.brandingFooterText ?? null;
  const aspectRatio = event?.photoAspectRatio;
  // "Flotar en el espacio": la que flota es la versión SIN fondo
  // (`cutoutUrl`, ver SpaceFloatCutout). La original sigue siendo la de la
  // descarga/QR. No aplica a video.
  const spaceFloat =
    (resultImageEffect ?? event?.resultImageEffect) === "SPACE_FLOAT" && !videoUrl && !facetsMode;
  const { cutoutUrl, failed: cutoutFailed } = useTaskCutout(taskId, spaceFloat);
  // "Cuadrícula desde el centro": la imagen (una sola, con varios paneles) se
  // corta en pantalla y se arma pieza por pieza (GridAssembleImage). El sello
  // del QR aparece cuando ya quedó armada.
  const gridAssemble =
    (resultImageEffect ?? event?.resultImageEffect) === "GRID_ASSEMBLE" && !videoUrl && !facetsMode;
  const [gridAssembled, setGridAssembled] = useState(false);
  const hideQrSeal = gridAssemble && !gridAssembled && !showQr;
  // Panel agrandado de la cuadrícula (-1 = la imagen completa). Solo con la
  // imagen ya armada y un panel suelto guardado por celda (`pieceUrls`).
  const gridSpec = gridAssemble ? parseGridLayout(resultGridLayout ?? event?.resultGridLayout) : null;
  const pieces = gridSpec && pieceUrls?.length === gridSpec.cols * gridSpec.rows ? pieceUrls : null;
  // Marco de cada foto de la cuadrícula (`gridPieceFrameImage`): en ese caso
  // la cuadrícula ya no lleva el marco general (`frameImage`).
  const gridPieceFrameSrc = gridSpec ? event?.gridPieceFrameImage || null : null;
  const gridCols = gridSpec?.cols ?? 1;
  const gridRows = gridSpec?.rows ?? 1;
  const canPick = !!pieces && gridAssembled;
  const [selectedPiece, setSelectedPiece] = useState(-1);
  useEffect(() => {
    setSelectedPiece(-1);
  }, [taskId, aiUrl]);
  const piece = canPick && selectedPiece >= 0 ? selectedPiece : -1;
  // Lo que bajan el QR y el botón de descarga.
  const activeUrl = piece >= 0 ? pieces![piece] : baseActiveUrl;
  const singleIndex = piece >= 0 ? piece : facetsMode ? facetIndex : -1;
  // Lo normal: el wizard esperó el recorte en "loading", así que ya está
  // listo al montar — se arranca directo con la persona flotando y la
  // original (con su rearmado en partículas) ni se monta. Si llegó tarde
  // (tope de espera vencido), se muestra la original y se cruza al recorte
  // después del rearmado (reassembleMs=1800 más abajo).
  const [cutoutReadyAtMount] = useState(() => spaceFloat && !!getResolvedCutout(taskId));
  const { shown: cutoutShown, onLoad: onCutoutLoad } = useCutoutShown(
    cutoutUrl,
    cutoutReadyAtMount ? 0 : 2600
  );
  const hideOriginal = cutoutReadyAtMount || cutoutShown;
  // Si el recorte falla, flota la tarjeta con la original como respaldo —
  // quieta con el QR ampliado, para que se pueda escanear.
  const floatCard = spaceFloat && cutoutFailed && !showQr;
  const pixelDims = useMemo(() => getPixelDims(aspectRatio), [aspectRatio]);
  // Mide el contenedor real y encoge la foto para que todo (foto + botones)
  // quepa sin scroll, en vez del "scroll de emergencia" que había antes —
  // mismo mecanismo que PreviewStep, importante ahora que la relación de
  // aspecto es configurable por evento (3:4 ocupa más alto que el cuadrado
  // original).
  const { containerRef, boxDims } = useFitAspectBox(aspectRatio);
  // En facetas la tarjeta activa es más chica que la caja disponible, para
  // que se asomen las vecinas del carrusel y quede lugar para los puntos.
  const cardDims =
    facetsMode && boxDims
      ? { width: boxDims.width * FACET_CARD_SCALE, height: boxDims.height * FACET_CARD_SCALE }
      : boxDims;
  // El mate (degradado + sombra) lo pone la tarjeta del carrusel en facetas.
  const showMat = !hideOriginal && !facetsMode;

  // Para qué es el QR ampliado: descargar (el sello de siempre) o compartir
  // (botón COMPARTIR). Compartir se hace desde el celular — en la tablet no
  // están las cuentas del asistente —, así que es el mismo QR a /survey con
  // `share=1`. Al cerrarlo vuelve a ser el de descarga. Lo que se comparte es
  // lo mismo que se descarga: la faceta al frente o el panel agrandado.
  const canShare = (shareEnabled ?? event?.shareEnabled) !== false && !videoUrl;
  const [qrIntent, setQrIntent] = useState<"download" | "share">("download");
  useEffect(() => {
    if (!showQr) setQrIntent("download");
  }, [showQr]);
  const sharing = qrIntent === "share" && canShare;
  // Diámetro del botón flotante de compartir: el alto de los botones de la
  // fila (clamp(40px, 8vh, 60px)) con "Tamaño de los botones" aplicado.
  const shareFabSize = `calc(clamp(48px, 8vh, 64px) * ${buttonScale})`;
  const openShareQr = () => {
    if (showQr && sharing) {
      onShowQrChange(false);
      return;
    }
    setQrIntent("share");
    onShowQrChange(true);
  };

  const surveyAI = useMemo(() => {
    const url = new URL(`${origin}/survey`);
    
    if (videoUrl) {
      url.searchParams.set("src", videoUrl);
      url.searchParams.set("kind", "video");
      url.searchParams.set("filename", `video-ia-${taskId}.mp4`);
    } else {
      const withFrame = enableFrame && !!frameSrc && !gridPieceFrameSrc;
      url.searchParams.set("src", activeUrl);
      url.searchParams.set("kind", "raw");
      // Las facetas se guardan en JPEG (ver splitFacetsGrid); con marco,
      // /survey recompone en canvas y baja PNG.
      url.searchParams.set(
        "filename",
        singleIndex >= 0
          ? `foto-ia-${taskId}-${singleIndex + 1}.${withFrame || gridPieceFrameSrc ? "png" : "jpg"}`
          : `foto-ia-${taskId}.png`
      );
      // Un panel de la cuadrícula: /survey muestra solo ese.
      if (piece >= 0) url.searchParams.set("piece", String(piece + 1));

      if (gridPieceFrameSrc) {
        // Marco de cada foto: /survey lo pone en cada panel y, con `grid`,
        // en cada celda de la imagen completa.
        url.searchParams.set("cellFrameUrl", gridPieceFrameSrc);
        url.searchParams.set("grid", `${gridCols}x${gridRows}`);
      } else if (withFrame) {
        // Agregar frameUrl solo si enableFrame está activado y hay frameImage
        url.searchParams.set("frameUrl", frameSrc);
      }
    }

    // El QR se escanea desde el celular del asistente — otro dispositivo, sin
    // el sessionStorage del kiosco — así que la identidad del evento viaja en
    // la URL para que /survey pueda mostrar los logos del evento.
    if (event?.id) {
      url.searchParams.set("eventId", event.id);
    }
    // Liga la respuesta de la encuesta opcional de /survey a esta foto.
    if (taskId) url.searchParams.set("taskId", taskId);
    // QR de COMPARTIR: /survey abre directo con la hoja de compartir.
    if (sharing) url.searchParams.set("share", "1");

    return url.toString();
  }, [origin, activeUrl, videoUrl, taskId, enableFrame, frameSrc, event?.id, singleIndex, piece, gridPieceFrameSrc, gridCols, gridRows, sharing]);

  // === Componer imagen con marco (para preview en pantalla) ===
  const [framedImageUrl, setFramedImageUrl] = useState<string>("");

  useEffect(() => {
    if (!aiUrl) return;

    const composeFrame = async () => {
      try {
        // Cuadrícula con marco por foto: ese marco en cada celda, sin el general.
        const wholeFrame = enableFrame && !!frameSrc && !gridPieceFrameSrc;
        // Si no hay marco NI branding, mostrar la imagen tal cual (evita el
        // round-trip a canvas cuando no hace falta componer nada).
        if (!wholeFrame && !gridPieceFrameSrc && !brandingLogoSrc && !brandingFooterText) {
          setFramedImageUrl(aiUrl);
          return;
        }

        const dataUrl = await composeFramedImageDataUrl({
          aiUrl,
          frameSrc,
          enableFrame: wholeFrame,
          cellFrame: gridPieceFrameSrc
            ? { src: gridPieceFrameSrc, cols: gridCols, rows: gridRows }
            : null,
          brandingLogoSrc,
          brandingFooterText,
          width: pixelDims.width,
          height: pixelDims.height,
        });
        setFramedImageUrl(dataUrl);
      } catch (err) {
        console.error("Error composing frame:", err);
        setFramedImageUrl(aiUrl); // Fallback a imagen sin marco
      }
    };

    composeFrame();
  }, [aiUrl, frameSrc, enableFrame, brandingLogoSrc, brandingFooterText, pixelDims.width, pixelDims.height, gridPieceFrameSrc, gridCols, gridRows]);

  // Lo mismo para cada faceta del carrusel. Mientras se componen (o si
  // alguna falla) se muestra la faceta sin marco.
  const [framedFacetUrls, setFramedFacetUrls] = useState<string[] | null>(null);

  useEffect(() => {
    if (!facetsMode || !facetUrls) return;
    if ((!enableFrame || !frameSrc) && !brandingLogoSrc && !brandingFooterText) {
      setFramedFacetUrls(facetUrls);
      return;
    }
    let cancelled = false;
    void Promise.all(
      facetUrls.map((src) =>
        composeFramedImageDataUrl({
          aiUrl: src,
          frameSrc,
          enableFrame,
          brandingLogoSrc,
          brandingFooterText,
          width: pixelDims.width,
          height: pixelDims.height,
        }).catch((err) => {
          console.error("Error composing facet frame:", err);
          return src;
        })
      )
    ).then((urls) => {
      if (!cancelled) setFramedFacetUrls(urls);
    });
    return () => {
      cancelled = true;
    };
  }, [facetsMode, facetUrls, frameSrc, enableFrame, brandingLogoSrc, brandingFooterText, pixelDims.width, pixelDims.height]);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem("photoBoothStyle");
      if (cached) {
        const parsed = JSON.parse(cached);
        setStyle(parsed);
        console.log("[ResultStep] loaded cached style:", parsed?.id || parsed);
      }

      const cachedEvent = sessionStorage.getItem("currentEvent");
      if (cachedEvent) {
        const parsedEvent = JSON.parse(cachedEvent);
        setEvent(parsedEvent);
        console.log(
          "[ResultStep] loaded cached event:",
          parsedEvent?.slug || parsedEvent?.id,
        );
      }
    } catch (e) {
      console.warn("[ResultStep] error reading sessionStorage", e);
    }
  }, []);

  // Calcular tamaño del QR expandido (ocupa toda la caja de la foto al
  // tocarlo) — acotado también por el alto de pantalla, para no desbordar en
  // pantallas bajas y anchas.
  useEffect(() => {
    const updateQrSize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const size = Math.min(Math.max(280, vw * 0.38), vh * 0.36, 480);
      setQrSize(size);
    };

    updateQrSize();
    window.addEventListener("resize", updateQrSize);
    return () => window.removeEventListener("resize", updateQrSize);
  }, []);

  // QR ampliado: ocupa casi toda la tarjeta de la foto (lo más grande que
  // entra), descontando el padding del botón (p-4 = 16px por lado), el mate
  // (4px por lado) y el renglón de la leyenda (~32px con su separación). Sin
  // medidas todavía, cae al cálculo por viewport.
  const expandedQrSize = cardDims
    ? Math.max(160, Math.floor(Math.min(cardDims.width - 40, cardDims.height - 40 - 32)))
    : qrSize;

  // === Descargar imagen o video ===
  const handleDownload = async () => {
    // Si hay video, descargarlo directamente
    if (videoUrl) {
      // Usar proxy para forzar "Content-Disposition: attachment" en iOS/Safari
      const downloadApiUrl = `/api/storage/download?url=${encodeURIComponent(videoUrl)}&filename=${encodeURIComponent(`video-ia-${taskId}.mp4`)}`;
      const a = document.createElement("a");
      a.href = downloadApiUrl;
      a.download = `video-ia-${taskId}.mp4`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    try {
      // Un panel de la cuadrícula tiene la proporción de su celda (W/cols ×
      // H/rows), no la de la foto completa: con el mismo ancho, el alto es
      // H·cols/rows (en 2x2, igual). Así el "cover" no le recorta nada.
      const isPiece = piece >= 0;
      const canvas = await composeFramedCanvas({
        aiUrl: activeUrl,
        frameSrc,
        enableFrame: enableFrame && !gridPieceFrameSrc,
        cellFrame: gridPieceFrameSrc
          ? { src: gridPieceFrameSrc, cols: isPiece ? 1 : gridCols, rows: isPiece ? 1 : gridRows }
          : null,
        brandingLogoSrc,
        brandingFooterText,
        width: pixelDims.width,
        height: isPiece ? Math.round((pixelDims.height * gridCols) / gridRows) : pixelDims.height,
      });

      // Exportar como blob
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("No se pudo generar la imagen final");

      // Descargar
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = singleIndex >= 0 ? `foto-ia-${taskId}-${singleIndex + 1}.png` : `foto-ia-${taskId}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Error generando la descarga:", err);
      alert("No se pudo generar la imagen con el marco. Inténtalo nuevamente.");
    }
  };

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center px-1 overflow-hidden"
    >
      {/* Sin scroll: la foto encoge (useFitAspectBox) para que foto + botones
          quepan siempre en el alto disponible, incluso con relaciones de
          aspecto más altas que el cuadrado original (3:4). */}
      <main className="flex-1 min-h-0 w-full flex flex-col items-center gap-2 sm:gap-3 py-2 sm:py-4">
        {/* Imagen/Video IA, con el QR como sello en la esquina — tocarlo lo
            agranda a toda la caja (mismo lugar, sin salto de layout). Mat +
            sombra en capas, mismo tratamiento que el resto del wizard. */}
        <div
          ref={containerRef}
          className="relative flex-1 min-h-0 w-full flex items-center justify-center"
          style={resultImageOffsetStyle(resultImageOffsetPct ?? event?.resultImageOffsetPct)}
        >
          {/* Facetas: el carrusel ocupa todo el ancho (para que se vean las
              vecinas) y la caja de abajo queda encima de la tarjeta activa,
              transparente al arrastre, solo para el QR. */}
          {facetsMode && cardDims && (
            <FacetCarousel3D
              items={framedFacetUrls ?? facetUrls!}
              index={facetIndex}
              onIndexChange={(i) => onFacetIndexChange?.(i)}
              cardWidth={cardDims.width}
              cardHeight={cardDims.height}
              className="absolute inset-0"
              hint="Desliza para ver todas tus facetas"
            />
          )}
          <div
            className={`relative ${facetsMode ? "z-10 pointer-events-none" : ""}`}
            style={
              cardDims
                ? { width: cardDims.width, height: cardDims.height }
                : { maxWidth: "100%", maxHeight: "100%" }
            }
          >
            {/* Recorte flotando: debajo de la tarjeta (z-0), que al aparecer
                el recorte se vuelve transparente — queda solo el QR encima. */}
            {spaceFloat && cutoutUrl && (
              <SpaceFloatCutout
                src={cutoutUrl}
                shown={cutoutShown}
                onLoad={onCutoutLoad}
                className="absolute inset-0 z-0"
              />
            )}

            {/* PixelateImage renderiza la foto en su propio canvas WebGL (efecto
                de partículas + bloom sobre la explosión). Sin marco ni halo:
                la foto en reposo se ve limpia. */}
            <div className={`relative z-10 w-full h-full ${floatCard ? "result-space-float" : ""}`}>
              <div
                className={`relative w-full h-full p-1 rounded-2xl transition-all duration-[1200ms] ${
                  showMat
                    ? "bg-gradient-to-br from-white/20 to-white/5 ring-1 ring-white/25 shadow-[0_10px_14px_-6px_rgba(0,0,0,0.45),0_35px_60px_-15px_rgba(0,0,0,0.6)]"
                    : ""
                }`}
              >
                <div
                  className={`relative w-full h-full overflow-hidden rounded-xl transition-colors duration-[1200ms] ${
                    showMat ? "bg-black/5" : ""
                  }`}
                >
                  {!facetsMode && (
                  <div
                    className="absolute inset-0 transition-opacity duration-[1200ms] ease-out"
                    style={{ opacity: hideOriginal ? 0 : 1 }}
                  >
                    {cutoutReadyAtMount ? null : videoUrl ? (
                      <video
                        src={videoUrl}
                        className="absolute inset-0 w-full h-full object-contain"
                        autoPlay
                        loop
                        muted
                        playsInline
                      />
                    ) : gridAssemble ? (
                      // Se corta la imagen SIN marco (las uniones caen justo
                      // en los paneles que generó la IA) y al final se funde
                      // con la versión con marco, cuando ya está compuesta.
                      <GridAssembleImage
                        src={aiUrl}
                        finalSrc={framedImageUrl || undefined}
                        layout={resultGridLayout ?? event?.resultGridLayout}
                        className="absolute inset-0"
                        cellFrameSrc={gridPieceFrameSrc}
                        onAssembled={() => setGridAssembled(true)}
                      />
                    ) : framedImageUrl ? (
                      // Explosión/rearmado en partículas UNA sola vez, al
                      // aparecer el resultado: la nube de puntos converge desde
                      // la explosión, arma la foto y se queda nítida y quieta
                      // (sin `loop`, no se vuelve a disolver ni a estallar) —
                      // ver PixelateImage. Respeta prefers-reduced-motion por su
                      // cuenta (queda nítida y quieta).
                      //
                      // Se monta recién cuando `framedImageUrl` está listo (no
                      // con `aiUrl` de fallback): así el efecto corre una sola
                      // vez, ya sobre la imagen final compuesta con marco, y no
                      // se vuelve a disparar cuando termina de componerse (el
                      // cambio de `src` remonta el canvas y reinicia la
                      // animación).
                      <PixelateImage
                        src={framedImageUrl}
                        alt="Imagen generada por IA"
                        className="absolute inset-0 w-full h-full object-contain select-none"
                        gridCols={80}
                        reassembleMs={1800}
                      />
                    ) : (
                      // Ventana corta mientras se compone el marco: foto estática
                      // sin efecto, para no mostrar negro ni arrancar la
                      // animación dos veces.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={aiUrl}
                        alt="Imagen generada por IA"
                        className="absolute inset-0 w-full h-full object-contain select-none"
                      />
                    )}
                  </div>
                  )}

                  {/* Cuadrícula ya armada: tocar un panel lo agranda y el QR
                      / la descarga pasan a ser solo ese. */}
                  {canPick && gridSpec && pieces && (
                    <GridPiecePicker
                      src={aiUrl}
                      pieces={pieces}
                      cols={gridSpec.cols}
                      rows={gridSpec.rows}
                      selected={piece}
                      onSelect={setSelectedPiece}
                      frameSrc={gridPieceFrameSrc}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => onShowQrChange(!showQr)}
                    aria-label={showQr ? "Volver a la foto" : "Mostrar código QR para descargar la foto"}
                    className={`absolute z-20 pointer-events-auto rounded-xl transition-all duration-300 ease-out ${
                      showQr
                        ? "inset-0 bg-white flex flex-col items-center justify-center gap-2 p-4"
                        : "bottom-2 right-2 sm:bottom-3 sm:right-3 bg-white p-1.5 sm:p-2 shadow-lg ring-1 ring-black/10 active:scale-95"
                    } ${hideQrSeal ? "opacity-0 pointer-events-none" : ""}`}
                  >
                    <QrTag
                      value={surveyAI}
                      size={showQr ? expandedQrSize : Math.max(64, Math.min(150, (cardDims?.width ?? 240) * 0.3))}
                      label={
                        showQr
                          ? sharing
                            ? piece >= 0
                              ? `Escanea para compartir la foto ${piece + 1} en tus redes`
                              : "Escanea para compartir tu foto en tus redes"
                            : piece >= 0
                            ? `Escanea para descargar la foto ${piece + 1} en tu celular`
                            : "Escanea para descargar tu foto en tu celular"
                          : undefined
                      }
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Botones: nueva foto / descargar (compartir va flotante, abajo a la
            derecha — ver más abajo). El padding es el aire para la
            sombra de ButtonPrimary: `overflow-x-auto` fuerza overflow-y a
            `auto` y sin él la fila la recortaba (ver PreviewStep). */}
        <div
          className="relative z-20 flex-shrink-0 w-full flex flex-row items-center justify-center gap-2 sm:gap-3 overflow-x-auto whitespace-nowrap px-4 pt-1 pb-6"
          style={buttonsLiftStyle(buttonsLiftPct ?? event?.buttonsLiftPct)}
        >
          <ButtonPrimary
            onClick={onAgain}
            label="NUEVA FOTO"
            imageSrc={buttonImage}
            colorFrom={event?.splashButtonColorFrom}
            colorTo={event?.splashButtonColorTo}
            width="clamp(96px, 30vw, 310px)"
            height="clamp(40px, 8vh, 60px)"
            className="flex-1 basis-0 min-w-0"
            maxWidth={310}
            scale={buttonScale}
            textScale={buttonTextScale}
            clickEffect={buttonClickEffect}
          />
          <ButtonPrimary
            onClick={handleDownload}
            label="DESCARGAR"
            imageSrc={buttonImage}
            colorFrom={event?.splashButtonColorFrom}
            colorTo={event?.splashButtonColorTo}
            width="clamp(96px, 30vw, 310px)"
            height="clamp(40px, 8vh, 60px)"
            className="flex-1 basis-0 min-w-0"
            maxWidth={310}
            scale={buttonScale}
            textScale={buttonTextScale}
            clickEffect={buttonClickEffect}
          />
        </div>
      </main>

      {/* COMPARTIR: botón flotante abajo a la derecha, a la altura de la fila
          de botones (sigue "Subir los botones" y "Tamaño de los botones").
          Abre el QR de compartir; con ese QR abierto, lo cierra. */}
      {canShare && (
        <button
          type="button"
          onClick={openShareQr}
          aria-label={sharing && showQr ? "Cerrar el código QR para compartir" : "Compartir en redes"}
          aria-pressed={sharing && showQr}
          className="absolute right-3 sm:right-5 z-30 flex flex-col items-center gap-1 active:scale-95 transition-transform"
          style={{ bottom: `calc(${clampButtonsLift(buttonsLiftPct ?? event?.buttonsLiftPct)}dvh + 1.25rem)` }}
        >
          <span
            className="flex items-center justify-center rounded-full text-white shadow-[0_8px_20px_-4px_rgba(0,0,0,0.55)] ring-2 ring-white/70"
            style={{
              width: shareFabSize,
              height: shareFabSize,
              background: `linear-gradient(180deg, ${event?.splashButtonColorFrom || "#F2143C"}, ${event?.splashButtonColorTo || "#C40024"})`,
            }}
          >
            {sharing && showQr ? (
              <svg viewBox="0 0 24 24" width="45%" height="45%" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="50%" height="50%" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
              </svg>
            )}
          </span>
          <span
            className="font-bold uppercase tracking-wide text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.8)]"
            style={{ fontSize: `${0.75 * buttonScale * buttonTextScale}rem` }}
          >
            Compartir
          </span>
        </button>
      )}
    </div>
  );
}