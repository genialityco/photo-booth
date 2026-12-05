"use client";

import { useEffect, useState } from "react";
import { clampButtonsLift } from "@/app/components/photo-booth/buttonsLift";

/**
 * Para qué es el QR ampliado de la pantalla de resultado: descargar (el sello
 * de siempre) o compartir (botón flotante COMPARTIR). Compartir se hace desde
 * el celular — en la tablet no están las cuentas del asistente —, así que es
 * el mismo QR a /survey con `share=1` (ver SurveyClient). Al cerrar el QR
 * vuelve a ser el de descarga.
 *
 * `showQr` sigue siendo el estado del wizard (se transmite a la pantalla
 * espejo); el "para qué" es local de la tablet.
 */
export function useShareQr(showQr: boolean, onShowQrChange: (value: boolean) => void, enabled: boolean) {
  const [intent, setIntent] = useState<"download" | "share">("download");
  useEffect(() => {
    if (!showQr) setIntent("download");
  }, [showQr]);
  const sharing = intent === "share" && enabled;
  /** Abre el QR de compartir; con ese QR ya abierto, lo cierra. */
  const toggleShare = () => {
    if (showQr && sharing) {
      onShowQrChange(false);
      return;
    }
    setIntent("share");
    onShowQrChange(true);
  };
  return { sharing, shareOpen: sharing && showQr, toggleShare };
}

/**
 * Botón flotante COMPARTIR, abajo a la derecha de la pantalla de resultado de
 * la tablet (ResultStep y MultiPromptResultStep). Va a la altura de la fila de
 * botones: sigue "Subir los botones" (`buttonsLiftPct`) y "Tamaño de los
 * botones"/"Tamaño del texto" (`scale`/`textScale`). El padre tiene que ser
 * `relative`.
 */
export default function ShareFab({
  open,
  onClick,
  liftPct,
  scale = 1,
  textScale = 1,
  colorFrom,
  colorTo,
  hidden = false,
}: {
  /** El QR de compartir está abierto: el ícono pasa a ser una X. */
  open: boolean;
  onClick: () => void;
  liftPct?: number;
  scale?: number;
  textScale?: number;
  colorFrom?: string;
  colorTo?: string;
  /** Oculto (sin desmontar), ej. mientras la cuadrícula se arma. */
  hidden?: boolean;
}) {
  // Diámetro: el alto de los botones de la fila con "Tamaño de los botones".
  const size = `calc(clamp(48px, 8vh, 64px) * ${scale})`;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={open ? "Cerrar el código QR para compartir" : "Compartir en redes"}
      aria-pressed={open}
      className={`absolute right-3 sm:right-5 z-30 flex flex-col items-center gap-1 active:scale-95 transition-[transform,opacity] duration-300 ${
        hidden ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{ bottom: `calc(${clampButtonsLift(liftPct)}dvh + 1.25rem)` }}
    >
      <span
        className="flex items-center justify-center rounded-full text-white shadow-[0_8px_20px_-4px_rgba(0,0,0,0.55)] ring-2 ring-white/70"
        style={{
          width: size,
          height: size,
          background: `linear-gradient(180deg, ${colorFrom || "#F2143C"}, ${colorTo || "#C40024"})`,
        }}
      >
        {open ? (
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
        style={{ fontSize: `${0.75 * scale * textScale}rem` }}
      >
        Compartir
      </span>
    </button>
  );
}
