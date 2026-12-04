"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { bgDarkenStyle, getEventProfileBySlug, EventProfile } from "@/app/services/photo-booth/eventService";
import SplashScreen from "@/app/components/photo-booth/SplashScreen";
import EventPhotoBoothLanding from "@/app/components/photo-booth/EventPhotoBoothLanding";
import PhotoBoothWizard from "@/app/components/photo-booth/PhotoBoothWizard";
import LoadingScreen from "@/app/components/common/LoadingScreen";
import ScreenSaver from "@/app/components/common/ScreenSaver";
import HandCursorOverlay from "@/app/components/common/hand-cursor/HandCursorOverlay";
import BackgroundAnimation from "@/app/components/common/BackgroundAnimation";
import { useBoothLiveSession } from "@/app/components/photo-booth/useBoothLiveSession";
import type { BoothLiveState } from "@/app/components/photo-booth/useBoothLiveSession";
import BoothMirror from "@/app/components/photo-booth/BoothMirror";
import LiveSessionStatusBadge from "@/app/components/photo-booth/LiveSessionStatusBadge";
import DataSaverBadge from "@/app/components/photo-booth/DataSaverBadge";
import {
  applyLowBandwidth,
  resolveLowBandwidth,
  setLowBandwidthPreference,
} from "@/app/components/photo-booth/lowBandwidthMode";
import PortraitFrame, {
  decideBoothFrame,
  reportBoothLayout,
} from "@/app/components/photo-booth/PortraitFrame";

type BoothParams = { params: Promise<{ slug: string }> };

/**
 * En una ventana horizontal (escritorio) el booth se muestra en un marco
 * vertical 9:16 — ver PortraitFrame. Hasta saber cuál de los dos va, no se
 * monta nada: si esta página arrancara el booth y luego cediera al iframe, se
 * habría quedado con el rol de líder de la sesión en vivo.
 */
export default function EventBoothPage({ params }: BoothParams) {
  const [mode, setMode] = useState<"frame" | "direct" | null>(null);
  useEffect(() => setMode(decideBoothFrame()), []);

  if (mode === null) return <div className="fixed inset-0 bg-black" />;
  if (mode === "frame") return <PortraitFrame />;
  return <EventBoothScreen params={params} />;
}

function EventBoothScreen({ params }: BoothParams) {
  const { slug } = React.use(params);
  const searchParams = useSearchParams();
  const [event, setEvent] = useState<EventProfile | null>(null);
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"splash" | "landing" | "wizard">("landing");
  const [skipBrandSelection, setSkipBrandSelection] = useState(false);
  const [boxSize, setBoxSize] = useState("min(80vw, 80vh)");

  useEffect(() => {
    const handleResize = () => {
      setBoxSize(window.innerWidth < 640 ? "100%" : "min(80vw, 80vh)");
    };
    
    // Initial check
    handleResize();
    
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const loadEvent = async () => {
      try {
        setLoading(true);
        const eventData = await getEventProfileBySlug(slug);
        if (!eventData) {
          setError("Evento no encontrado");
          return;
        }
        setEvent(eventData);
        // El modo ahorro puede venir del evento (admin), de la URL (?lite=1)
        // o de lo que el operador haya elegido en esta pantalla — ver
        // lowBandwidthMode.ts. Se guarda en `currentEvent` la config CRUDA a
        // propósito: el modo es una decisión de esta pantalla y este enlace,
        // no del evento, y ese cache lo leen también pantallas que corren en
        // otro dispositivo.
        setLowBandwidth(resolveLowBandwidth(eventData, searchParams));
        // Store event config in sessionStorage for PhotoBoothWizard to access
        sessionStorage.setItem("currentEvent", JSON.stringify(eventData));

        // Si el evento tiene solo una brand, o si captura primero está
        // activado (la selección de filtro pasa a vivir dentro del wizard,
        // después de la foto), saltar la pantalla de selección de marca.
        const singleBrand = !!eventData.prompts && eventData.prompts.length === 1;
        if (singleBrand) {
          setSkipBrandSelection(true);
          // Guardar la única brand en sessionStorage
          sessionStorage.setItem("selectedBrand", eventData.prompts[0]);
        }
        // El flujo multi-prompt genera con TODOS los prompts del evento: no
        // hay marca que elegir.
        const skipLanding =
          singleBrand ||
          eventData.captureBeforeFilter === true ||
          eventData.boothFlow === "MULTI_PROMPT";

        setPhase(eventData.showSplashScreen ? "splash" : skipLanding ? "wizard" : "landing");
      } catch (err) {
        console.error("Error loading event:", err);
        setError("Error cargando el evento");
      } finally {
        setLoading(false);
      }
    };

    loadEvent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // Determina si este tab es la tablet interactiva ("leader") o una pantalla
  // espejo pasiva de otra tab/dispositivo con el mismo evento ya activo — ver
  // useBoothLiveSession. Se llama siempre (regla de hooks), aunque `event`
  // todavía no haya cargado: el hook queda en "pending" hasta tener un id.
  const liveSession = useBoothLiveSession(
    event?.id ?? null,
    event?.mirrorScreenEnabled !== false
  );

  // Dentro del marco vertical (PortraitFrame), la pantalla espejo conserva su
  // diseño a pantalla completa: le pide al marco que se expanda.
  useEffect(() => {
    if (liveSession.role === "mirror") reportBoothLayout(true);
    else if (liveSession.role === "leader") reportBoothLayout(false);
  }, [liveSession.role]);

  // El evento con el modo ahorro de datos ya aplicado. Es el que se pasa
  // hacia abajo (wizard, espejo, salvapantallas, fondo animado) para que todo
  // lo que ya lee `event.revealEffect` / `event.handCursorEnabled` / etc.
  // quede cubierto sin enterarse siquiera de que existe el modo — ver
  // lowBandwidthMode.ts. Memoizado porque devuelve un objeto nuevo y varios
  // hijos tienen efectos que dependen del evento.
  const effectiveEvent = useMemo(
    () => (event ? applyLowBandwidth(event, lowBandwidth) : null),
    [event, lowBandwidth]
  );

  const toggleLowBandwidth = (next: boolean) => {
    setLowBandwidthPreference(next);
    setLowBandwidth(next);
  };

  // Espeja localmente lo último transmitido por `broadcast` (que solo manda
  // el partial, no el estado completo) para poder mostrarlo en
  // LiveSessionStatusBadge — ver conversación sobre diagnóstico de espejo.
  const [transmittedState, setTransmittedState] = useState<Partial<BoothLiveState>>({});
  const trackedBroadcast = (partial: Partial<BoothLiveState>) => {
    if (liveSession.role === "leader") liveSession.broadcast(partial);
    setTransmittedState((prev) => ({ ...prev, ...partial }));
  };

  // Mantiene sincronizada la fase "splash"/"landing" de ESTA página (antes de
  // que exista un PhotoBoothWizard montado) — una vez en "wizard", el propio
  // PhotoBoothWizard transmite su paso interno con más detalle vía
  // onLiveState, así que acá no hace falta (ni se debe) pisarlo.
  useEffect(() => {
    if (liveSession.role !== "leader") return;
    if (phase === "wizard") return;
    trackedBroadcast({ phase });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, liveSession]);

  if (loading) {
    return <LoadingScreen />;
  }

  if (error || !event) {
    return (
      <div className="flex items-center justify-center h-full w-full bg-black">
        <div className="text-white text-center">
          <p className="text-xl">{error || "Evento no encontrado"}</p>
          <Link href="/" className="mt-4 inline-block px-6 py-2 bg-white/20 hover:bg-white/30 rounded-lg">
            Volver al inicio
          </Link>
        </div>
      </div>
    );
  }

  // Después del guard de arriba `event` ya no es null; `effectiveEvent` solo
  // lo era mientras el evento cargaba.
  const shownEvent = effectiveEvent ?? event;

  if (liveSession.role === "pending") {
    return <div className="fixed inset-0 bg-black" />;
  }

  if (liveSession.role === "mirror") {
    // La pantalla espejo también lleva el interruptor: es la que descarga
    // MediaPipe cuando el revelado corre acá, y suele estar en la misma red
    // mala que la tablet.
    return (
      <>
        <BoothMirror
          event={shownEvent}
          state={liveSession.state}
          isStale={liveSession.isStale}
          connected={liveSession.connected}
          reportRevealDone={liveSession.reportRevealDone}
        />
        <DataSaverBadge enabled={lowBandwidth} onChange={toggleLowBandwidth} />
      </>
    );
  }

  // "Volver a la selección" solo tiene sentido si hay una fase "landing" a la
  // que volver: no aplica con una sola brand, ni con captura primero (ahí la
  // selección de filtro vive dentro del wizard, no como fase de esta página).
  const multiPromptFlow = shownEvent.boothFlow === "MULTI_PROMPT";
  const canReturnToLanding =
    !skipBrandSelection && shownEvent.captureBeforeFilter !== true && !multiPromptFlow;
  // En multi-prompt el recorrido arranca en la splash: "Nueva foto" vuelve ahí
  // (si está habilitada) en vez de directo a la cámara.
  const handleWizardReset = canReturnToLanding
    ? () => setPhase("landing")
    : multiPromptFlow && shownEvent.showSplashScreen
      ? () => setPhase("splash")
      : undefined;

  return (
    <div className="antialiased h-full w-full relative overflow-hidden">
      {/* ScreenSaver - loop de media/splash/galería/filtros tras inactividad
          (tiempo configurable por evento, 150s por defecto). `activityKey`
          combina la fase de esta página con el paso interno del wizard
          (transmittedState.phase, actualizado vía onLiveState) para que cada
          cambio de paso — incluida la espera de generación/revelado, donde
          el usuario no toca la pantalla — cuente como actividad y reinicie
          el reloj de inactividad. */}
      <ScreenSaver
        event={shownEvent}
        activityKey={`${phase}:${transmittedState.phase ?? ""}`}
        /* Se transmite para que la pantalla espejo entre y salga junto con la
           tablet — ella no mide inactividad propia (nadie la toca). */
        onActiveChange={(active) => trackedBroadcast({ screenSaverActive: active })}
        /* El revelado tiene su botón de rescate invisible en la misma esquina
           que el botón del salvapantallas. */
        hideTrigger={transmittedState.phase === "reveal"}
      />

      {/* Cursor por gestos de mano - activo en toda la app si el evento lo habilita */}
      <HandCursorOverlay enabled={shownEvent.handCursorEnabled === true} />

      {/* Fondo persistente: evita que se vea un flash sin fondo durante las
          transiciones entre fases (todas usan su propio fondo "fixed", que se
          desmonta/monta con el AnimatePresence). */}
      <div
        className="fixed inset-0 -z-20 bg-cover bg-center"
        style={{
          backgroundImage: `url('${shownEvent.bgImage || "/images/placeholder.png"}')`,
          ...bgDarkenStyle(shownEvent.bgDarkenPct),
        }}
        aria-hidden
      />

      {/* Animación de fondo opcional (ej. esferas de colores), configurable
          por evento — sin animación por defecto. */}
      <BackgroundAnimation
        type={shownEvent.backgroundAnimation}
        logos={shownEvent.logoRainImages}
        logoCount={shownEvent.logoRainCount}
        logoSizePx={shownEvent.logoRainSizePx}
        lightsColor={shownEvent.runwayLightsColor}
      />

      <AnimatePresence mode="wait" initial={false}>
        {phase === "splash" && (
          <motion.div
            key="splash"
            className="w-full h-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
          >
            <SplashScreen
              event={shownEvent}
              onStart={() => {
                const skipLanding =
                  skipBrandSelection ||
                  shownEvent.captureBeforeFilter === true ||
                  shownEvent.boothFlow === "MULTI_PROMPT";
                setPhase(skipLanding ? "wizard" : "landing");
              }}
            />
          </motion.div>
        )}

        {phase === "landing" && (
          <motion.div
            key="landing"
            className="w-full h-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
          >
            <EventPhotoBoothLanding
              event={shownEvent}
              onStart={(brand, dataProcessingAccepted) => {
                // Guardar brand en sessionStorage para que PhotoBoothWizard lo use
                if (brand) sessionStorage.setItem("selectedBrand", brand);
                // Guardar aceptación de tratamiento de datos
                if (dataProcessingAccepted !== undefined) {
                  sessionStorage.setItem("dataProcessingAccepted", String(dataProcessingAccepted));
                }
                setPhase("wizard");
              }}
            />
          </motion.div>
        )}

        {phase === "wizard" && (
          <motion.div
            key="wizard"
            className="w-full h-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
          >
            <PhotoBoothWizard
              mirror
              boxSize={boxSize}
              eventData={shownEvent}
              onReset={handleWizardReset}
              onLiveState={trackedBroadcast}
              remoteRevealedTaskId={liveSession.role === "leader" ? liveSession.remoteRevealedTaskId : null}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <DataSaverBadge enabled={lowBandwidth} onChange={toggleLowBandwidth} />

      <LiveSessionStatusBadge
        role="leader"
        connected={liveSession.connected}
        phase={transmittedState.phase ?? null}
        brand={transmittedState.brand ?? null}
        taskId={transmittedState.taskId ?? null}
      />
    </div>
  );
}
