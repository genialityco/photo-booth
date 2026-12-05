/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState } from "react";
import ButtonPrimary from "@/app/components/common/ButtonPrimary";
import type { ButtonClickEffectId } from "@/app/components/common/click-effects";
import { shareFiles } from "@/app/components/photo-booth/shareResult";

/** Una foto que se puede compartir: `build` la arma como archivo (con su
 * marco, por el proxy de descarga, etc.). `key` identifica la imagen final. */
export type ShareItem = {
  key: string;
  thumbUrl: string;
  label: string;
  build: () => Promise<File>;
};

/**
 * Selector de fotos para COMPARTIR cuando el resultado tiene varias (flujo
 * multi-prompt: el collage y cada foto). Se marcan las que se quieran y se
 * abre UNA hoja de compartir de la tablet con todas (`navigator.share` con
 * varios archivos — WhatsApp, Instagram, Quick Share/AirDrop los aceptan).
 *
 * Al abrirse empieza a armar los archivos de todas las fotos: iOS/iPadOS
 * solo abre la hoja dentro del toque, sin un `await` largo en el medio (ver
 * usePreparedShareFile), así que al tocar COMPARTIR ya tienen que estar
 * listos. Si no lo están, se arman igual y, si el toque "venció", se pide
 * tocar otra vez.
 *
 * Siempre montado (con `open`) para conservar los archivos ya armados entre
 * una apertura y otra.
 */
export default function SharePicker({
  open,
  items,
  initialKeys,
  onClose,
  shareText,
  buttonImage,
  colorFrom,
  colorTo,
  scale,
  textScale,
  clickEffect,
}: {
  open: boolean;
  items: ShareItem[];
  /** Las que arrancan marcadas al abrir (ej. la que se está viendo). */
  initialKeys: string[];
  onClose: () => void;
  shareText?: string | null;
  buttonImage?: string;
  colorFrom?: string;
  colorTo?: string;
  scale?: number;
  textScale?: number;
  clickEffect?: ButtonClickEffectId;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [, setReadyTick] = useState(0);
  const files = useRef(new Map<string, File>());
  const pending = useRef(new Map<string, Promise<File>>());

  const ensure = (item: ShareItem): Promise<File> => {
    const ready = files.current.get(item.key);
    if (ready) return Promise.resolve(ready);
    let job = pending.current.get(item.key);
    if (!job) {
      job = item
        .build()
        .then((file) => {
          files.current.set(item.key, file);
          setReadyTick((n) => n + 1);
          return file;
        })
        .finally(() => pending.current.delete(item.key));
      pending.current.set(item.key, job);
    }
    return job;
  };

  // Al abrir: selección inicial, se descartan archivos de fotos anteriores y
  // se arman los de todas las de ahora.
  const itemsKey = items.map((i) => i.key).join("\n");
  useEffect(() => {
    if (!open) return;
    setSelected(initialKeys.filter((k) => items.some((i) => i.key === k)));
    const keys = new Set(items.map((i) => i.key));
    for (const k of [...files.current.keys()]) if (!keys.has(k)) files.current.delete(k);
    for (const item of items) {
      ensure(item).catch((e) => console.warn("[SharePicker] no se pudo preparar", item.label, e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, itemsKey]);

  if (!open) return null;

  const picked = items.filter((i) => selected.includes(i.key));
  const allPicked = picked.length === items.length;
  const allReady = picked.every((i) => files.current.has(i.key));
  const toggle = (key: string) =>
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const handleShare = async () => {
    if (!picked.length || busy) return;
    const text = shareText?.trim() || undefined;
    const ready = picked.map((i) => files.current.get(i.key));
    if (ready.every(Boolean)) {
      // Sin ningún await antes de navigator.share.
      const outcome = await shareFiles(ready as File[], text);
      if (outcome === "shared") onClose();
      else if (outcome === "failed") alert("No se pudo abrir el menú de compartir. Inténtalo nuevamente.");
      return;
    }
    setBusy(true);
    try {
      const all = await Promise.all(picked.map(ensure));
      const outcome = await shareFiles(all, text);
      if (outcome === "shared") onClose();
      // iOS rechaza el share si el toque venció mientras se armaban.
      else if (outcome === "failed") alert("Las fotos ya están listas: toca COMPARTIR otra vez.");
    } catch (e) {
      console.error("[SharePicker] no se pudieron preparar las fotos:", e);
      alert("No se pudieron preparar las fotos para compartir. Revisa la conexión e inténtalo nuevamente.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="absolute inset-0 z-40 flex flex-col gap-3 bg-black/80 backdrop-blur-sm px-4 py-4 sm:px-6 sm:py-6"
      role="dialog"
      aria-modal="true"
      aria-label="Elegir fotos para compartir"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg sm:text-2xl font-bold text-white">¿Qué fotos quieres compartir?</p>
          <p className="text-xs sm:text-sm text-white/80">Toca para marcar o desmarcar. Puedes elegir varias.</p>
        </div>
        <button
          type="button"
          onClick={() => setSelected(allPicked ? [] : items.map((i) => i.key))}
          className="shrink-0 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-xs sm:text-sm font-semibold text-white active:bg-white/20"
        >
          {allPicked ? "Quitar todas" : "Seleccionar todas"}
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {items.map((item) => {
            const on = selected.includes(item.key);
            const ready = files.current.has(item.key);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggle(item.key)}
                aria-pressed={on}
                className="flex flex-col items-center gap-1.5 text-center"
              >
                <span
                  className={`relative block w-full aspect-square overflow-hidden rounded-xl bg-black/30 transition ${
                    on ? "ring-4 ring-white" : "ring-1 ring-white/25 opacity-60"
                  }`}
                >
                  <img
                    src={item.thumbUrl}
                    alt={item.label}
                    className="absolute inset-0 h-full w-full object-contain select-none"
                    draggable={false}
                  />
                  <span
                    className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg border-2 text-sm font-bold ${
                      on ? "border-white bg-white text-black" : "border-white/80 bg-black/40 text-transparent"
                    }`}
                    aria-hidden
                  >
                    ✓
                  </span>
                  {on && !ready && (
                    <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-[11px] text-white/90">
                      Preparando…
                    </span>
                  )}
                </span>
                <span className={`text-sm ${on ? "font-bold text-white" : "text-white/80"}`}>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-shrink-0 flex items-center justify-center gap-3 pb-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-full border border-white/40 bg-white/10 px-5 py-2.5 text-sm sm:text-base font-semibold text-white active:bg-white/20"
        >
          Cancelar
        </button>
        <ButtonPrimary
          onClick={handleShare}
          label={picked.length > 1 ? `COMPARTIR (${picked.length})` : "COMPARTIR"}
          disabled={!picked.length || busy}
          imageSrc={buttonImage}
          colorFrom={colorFrom}
          colorTo={colorTo}
          width="clamp(140px, 40vw, 320px)"
          height="clamp(40px, 7vh, 56px)"
          scale={scale}
          textScale={textScale}
          clickEffect={clickEffect}
        />
      </div>
      {picked.length > 0 && !allReady && !busy && (
        <p className="-mt-2 text-center text-xs text-white/70">Preparando tus fotos…</p>
      )}
    </div>
  );
}
