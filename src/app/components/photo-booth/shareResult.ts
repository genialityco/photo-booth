"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Botón COMPARTIR de la pantalla de resultado de la tablet (ResultStep y
 * MultiPromptResultStep): abre la hoja de compartir del PROPIO dispositivo
 * (`navigator.share` con la foto como archivo) — Instagram, WhatsApp,
 * AirDrop/Quick Share, etc., con las cuentas que tenga la tablet.
 *
 * Si el dispositivo no puede compartir archivos (ej. navegador de escritorio
 * sin soporte), cae al QR de compartir: el mismo QR de /survey con
 * `share=1`, para compartir desde el celular del asistente (ver
 * SurveyClient).
 */

/** ¿Este navegador abre la hoja de compartir con archivos? */
export function canShareFiles(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  try {
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    const probe = new File([new Blob(["x"], { type: "image/png" })], "x.png", { type: "image/png" });
    return !!nav.canShare?.({ files: [probe] });
  } catch {
    return false;
  }
}

export type ShareOutcome = "shared" | "cancelled" | "failed";

/**
 * Abre la hoja de compartir con `files`. Solo archivos, sin `text`: varias
 * apps (Instagram, entre otras) lo descartan o no aparecen en la hoja si
 * viene texto; el texto sugerido del evento va al portapapeles, en el mismo
 * toque, para pegarlo en la publicación.
 */
export async function shareFiles(files: File[], text?: string): Promise<ShareOutcome> {
  if (text) navigator.clipboard?.writeText(text).catch(() => {});
  try {
    await navigator.share({ files });
    return "shared";
  } catch (err) {
    if ((err as { name?: string } | null)?.name === "AbortError") return "cancelled";
    console.warn("[share] no se pudo compartir:", err);
    return "failed";
  }
}

/**
 * Arma de antemano el archivo a compartir (`build`) cada vez que cambia
 * `key` (la foto/faceta/panel que se compartiría): iOS/iPadOS solo abre la
 * hoja de compartir dentro del toque, sin un `await` largo en el medio, así
 * que al tocar COMPARTIR el archivo ya tiene que estar listo. Con `key` null
 * no prepara nada.
 *
 * `get()` devuelve el archivo listo (sincrónico) o null; `build()` lo arma
 * ahora y lo deja guardado (el segundo toque ya lo encuentra listo).
 */
export function usePreparedShareFile(key: string | null, build: () => Promise<File>) {
  const cache = useRef<{ key: string; file: File } | null>(null);
  const buildRef = useRef(build);
  useEffect(() => {
    buildRef.current = build;
  });

  const [supported, setSupported] = useState(false);
  useEffect(() => {
    setSupported(canShareFiles());
  }, []);

  useEffect(() => {
    if (!key || !supported) return;
    if (cache.current?.key === key) return;
    let cancelled = false;
    buildRef.current()
      .then((file) => {
        if (!cancelled) cache.current = { key, file };
      })
      .catch((e) => console.warn("[share] no se pudo preparar el archivo:", e));
    return () => {
      cancelled = true;
    };
  }, [key, supported]);

  const get = useCallback(() => (key && cache.current?.key === key ? cache.current.file : null), [key]);
  const buildNow = useCallback(async () => {
    const file = await buildRef.current();
    if (key) cache.current = { key, file };
    return file;
  }, [key]);

  return { supported, get, build: buildNow };
}

/**
 * Respaldo sin `navigator.share`: para qué es el QR ampliado — descargar (el
 * sello de siempre) o compartir (`share=1`). `showQr` sigue siendo el estado
 * del wizard (se transmite a la pantalla espejo); el "para qué" es local. Al
 * cerrar el QR vuelve a ser el de descarga.
 */
export function useShareQr(showQr: boolean, onShowQrChange: (value: boolean) => void, enabled: boolean) {
  const [intent, setIntent] = useState<"download" | "share">("download");
  useEffect(() => {
    if (!showQr) setIntent("download");
  }, [showQr]);
  const sharing = intent === "share" && enabled;
  const openShareQr = () => {
    setIntent("share");
    onShowQrChange(true);
  };
  return { sharing, openShareQr };
}

/**
 * El handler del botón COMPARTIR: hoja de compartir del dispositivo con el
 * archivo preparado; sin soporte, el QR de compartir.
 */
export function useShareAction({
  enabled,
  fileKey,
  buildFile,
  shareText,
  showQr,
  onShowQrChange,
}: {
  enabled: boolean;
  fileKey: string | null;
  buildFile: () => Promise<File>;
  shareText?: string | null;
  showQr: boolean;
  onShowQrChange: (value: boolean) => void;
}) {
  const prepared = usePreparedShareFile(enabled ? fileKey : null, buildFile);
  const { sharing, openShareQr } = useShareQr(showQr, onShowQrChange, enabled);
  const [busy, setBusy] = useState(false);

  const share = async () => {
    if (!enabled || busy) return;
    if (!prepared.supported) {
      openShareQr();
      return;
    }
    const text = shareText?.trim() || undefined;
    const ready = prepared.get();
    if (ready) {
      // Sin ningún await antes de navigator.share (ver usePreparedShareFile).
      const outcome = await shareFiles([ready], text);
      if (outcome === "failed") alert("No se pudo abrir el menú de compartir. Inténtalo nuevamente.");
      return;
    }
    setBusy(true);
    try {
      const file = await prepared.build();
      const outcome = await shareFiles([file], text);
      // iOS rechaza el share si el toque "venció" mientras se armaba el
      // archivo; ya quedó guardado, así que el próximo toque abre la hoja.
      if (outcome === "failed") alert("La foto ya está lista: toca COMPARTIR otra vez.");
    } catch (e) {
      console.error("[share] no se pudo preparar la imagen:", e);
      alert("No se pudo preparar la imagen para compartir. Inténtalo nuevamente.");
    } finally {
      setBusy(false);
    }
  };

  return { share, busy, sharing, supported: prepared.supported, openShareQr };
}
