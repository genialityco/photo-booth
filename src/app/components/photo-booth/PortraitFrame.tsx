"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Marco vertical para el booth en pantallas horizontales (escritorio,
 * portátil, monitor en horizontal).
 *
 * La cabina está pensada para una tablet o celular en vertical, y medio flujo
 * se mide contra la ventana: unidades `vw`/`vh`, breakpoints `sm:`/`md:`,
 * `window.innerWidth`, fondos `fixed inset-0`. Encerrarla en un `<div>`
 * angosto no basta (todo eso seguiría viendo la ventana ancha), así que en
 * horizontal la página se carga a sí misma en un iframe 9:16 centrado: ahí
 * adentro la "ventana" ES vertical y cada pantalla se acomoda sola.
 *
 * Reglas que hay que respetar:
 *  - La página de afuera NO monta el booth (ni la sesión en vivo): si lo
 *    hiciera, se quedaría con el rol de líder y el iframe quedaría de espejo.
 *    Por eso la decisión se toma una sola vez al cargar (`decideBoothFrame`)
 *    y no se cambia al redimensionar.
 *  - Si adentro la pestaña resulta ser la pantalla ESPEJO (pantalla grande,
 *    con su propio diseño horizontal), avisa con `reportBoothLayout(true)` y
 *    el iframe pasa a ocupar toda la ventana.
 *  - `?full=1` en la URL desactiva el marco (para usar a propósito una
 *    pantalla horizontal como cabina).
 *  - La pantalla completa del kiosco la pide el iframe sobre el documento de
 *    afuera (ver FullscreenManager): pedirla sobre el iframe lo expandiría.
 */

/** Ancho / alto del marco. 9:16 = celular o tótem vertical. */
export const PORTRAIT_FRAME_RATIO = 9 / 16;

const MESSAGE_TYPE = "booth:layout";

/** true si esta página corre dentro de otro documento (el marco). */
export function isEmbedded(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true; // acceso bloqueado = estamos dentro de un iframe ajeno
  }
}

/**
 * Se decide UNA vez al cargar: "frame" = mostrar el iframe vertical,
 * "direct" = montar el booth acá mismo.
 */
export function decideBoothFrame(): "frame" | "direct" {
  if (typeof window === "undefined" || isEmbedded()) return "direct";
  const params = new URLSearchParams(window.location.search);
  if (params.get("full") === "1") return "direct";
  return window.innerWidth > window.innerHeight ? "frame" : "direct";
}

/** Desde adentro del marco: pedir pantalla completa (espejo) o vertical. */
export function reportBoothLayout(full: boolean) {
  if (!isEmbedded()) return;
  try {
    window.parent.postMessage({ type: MESSAGE_TYPE, full }, window.location.origin);
  } catch {
    /* sin marco al que avisar */
  }
}

export default function PortraitFrame() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const { pathname, search, hash } = window.location;
    setSrc(`${pathname}${search}${hash}`);

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.source !== iframeRef.current?.contentWindow) return;
      if (e.data?.type !== MESSAGE_TYPE) return;
      setFull(e.data.full === true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <div className="fixed inset-0 bg-black flex items-center justify-center">
      {src && (
        <iframe
          ref={iframeRef}
          src={src}
          title="Photo booth"
          // Cámara (captura, cursor por gestos, rodillo) y pantalla completa.
          allow="camera; microphone; fullscreen; autoplay; clipboard-write"
          className="block border-0 bg-black"
          style={
            full
              ? { width: "100vw", height: "100dvh" }
              : {
                  height: "100dvh",
                  width: `min(100vw, calc(100dvh * ${PORTRAIT_FRAME_RATIO}))`,
                }
          }
        />
      )}
    </div>
  );
}
