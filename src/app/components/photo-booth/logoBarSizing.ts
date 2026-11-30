import type { CSSProperties } from "react";

/**
 * Tamaño de las barras de logos (header/footer del wizard y los dos logos de
 * la pantalla de carga).
 *
 * Los logos se dimensionan por ALTO, no por ancho: antes usaban `w-[50vw]` sin
 * ninguna restricción de alto, así que el alto salía de la relación de aspecto
 * de cada archivo — un logo vertical se comía la pantalla, uno apaisado
 * quedaba como una franja fina, y header y footer nunca coincidían entre sí.
 * Con alto fijo + `width:auto` + `object-contain`, cada logo conserva su
 * proporción real y todos ocupan la misma franja vertical.
 */

/** Alto base de los logos del header/footer del wizard.
 *
 * El clamp mezcla vh y vw a propósito: vh es el eje que importa para una barra
 * horizontal (en móvil apaisado hay poco alto y los logos deben encogerse), y
 * el `min(..., 14vw)` evita que en pantallas muy angostas queden
 * desproporcionados respecto al ancho disponible. */
export const LOGO_BAR_HEIGHT = "clamp(1.5rem, min(7vh, 14vw), 4.25rem)";

/** Aire alrededor de las barras de logos. También escalado: valores fijos se
 * comen el alto útil en móvil apaisado y pantallas bajas. */
export const LOGO_BAR_PADDING = "clamp(0.35rem, 1.6vh, 1.25rem)";

/** Alto base de los logos de LoaderStep. Es mayor que el del wizard porque ahí
 * los dos logos van juntos arriba (layout propio de pantalla completa), no uno
 * arriba y otro abajo. */
export const LOADER_LOGO_HEIGHT = "clamp(2.9rem, 8vh, 4.6rem)";

/** Alto/ancho de los logos de LoaderStep en modo `wide` (pantalla gigante) —
 * mismo tratamiento "ancho" que TopLogosBar en modo wide (ancho fijo +
 * object-fill, en vez de solo un tope de ancho con object-contain), para que
 * la pantalla de carga se vea con la misma identidad que la de selección de
 * filtro en vez de quedar angosta en comparación. */
export const LOADER_LOGO_WIDE_HEIGHT = "clamp(4.5rem, 14vh, 8rem)";
export const LOADER_LOGO_WIDE_WIDTH = "24vw";

/** Tope de ancho base del logo superior (uno solo, normalmente la marca). */
export const LOGO_BAR_TOP_MAX_WIDTH = "min(70vw, 300px)";

/** Tope de ancho base del logo inferior. Más holgado que el de arriba porque
 * suele ser una tira con varios logos; al compartir el mismo alto se sigue
 * leyendo como un par con el de arriba en vez de dominarlo. */
export const LOGO_BAR_BOTTOM_MAX_WIDTH = "min(88vw, 420px)";

/** Variante ~1.5x de las tres medidas de arriba para el paso de preview
 * (REPETIR / CONFIRMAR). Ahí la pantalla solo tiene la foto y dos botones, así
 * que sobra alto para darle más presencia a la marca; en el resto del wizard
 * (resultado, revelado) se mantienen las medidas base. Mismo criterio de
 * clamp vh/vw que LOGO_BAR_HEIGHT. */
export const PREVIEW_LOGO_BAR_HEIGHT = "clamp(2.25rem, min(10.5vh, 21vw), 6.5rem)";
export const PREVIEW_LOGO_BAR_TOP_MAX_WIDTH = "min(80vw, 450px)";
export const PREVIEW_LOGO_BAR_BOTTOM_MAX_WIDTH = "min(92vw, 630px)";

/** Rango permitido para la escala configurable por evento (`logoTopScalePct` /
 * `logoBottomScalePct`). Acotado para que un valor mal tipeado en el admin no
 * deje un logo invisible ni uno que tape toda la pantalla. */
export const LOGO_SCALE_MIN = 50;
export const LOGO_SCALE_MAX = 250;
export const LOGO_SCALE_DEFAULT = 100;

/** Normaliza la escala configurada. Los eventos sin el campo (o con basura)
 * caen en 100 = el tamaño base de siempre. */
export function clampLogoScale(scalePct?: number | null): number {
  if (typeof scalePct !== "number" || !Number.isFinite(scalePct)) {
    return LOGO_SCALE_DEFAULT;
  }
  return Math.min(LOGO_SCALE_MAX, Math.max(LOGO_SCALE_MIN, scalePct));
}

/**
 * Estilo del `<img>` de un logo: alto base por la escala del evento, con el
 * tope de ancho escalado en la misma proporción.
 *
 * Escalar también el ancho es lo que hace que "agrandar" funcione de verdad:
 * si el `max-width` se quedara en su valor base, `object-contain` frenaría el
 * logo en el ancho viejo y lo dejaría con franjas vacías arriba y abajo en vez
 * de crecer. `viewportMaxWidth` es la red de seguridad para que, por más que
 * se suba la escala, el logo nunca se salga de la pantalla.
 */
export function scaledLogoStyle({
  baseHeight,
  baseMaxWidth,
  scalePct,
  viewportMaxWidth = "92vw",
}: {
  baseHeight: string;
  baseMaxWidth: string;
  scalePct?: number;
  viewportMaxWidth?: string;
}): CSSProperties {
  const k = clampRenderScale(scalePct) / 100;
  // El tope de ancho al 100% nunca pasa de LOGO_GROW_HEADROOM × el tope de
  // pantalla. En celulares `baseMaxWidth` (p. ej. 44vw) solía ser igual o casi
  // igual a `viewportMaxWidth`, así que un logo apaisado ya llegaba al tope al
  // 100% y subir el % en el admin no lo agrandaba (crecía el alto, pero
  // object-contain lo frenaba en el mismo ancho). En pantallas grandes mandan
  // los topes en px de `baseMaxWidth` y esto no cambia nada.
  const base = `min(${baseMaxWidth}, calc(${viewportMaxWidth} * ${LOGO_GROW_HEADROOM}))`;
  return {
    height: `calc(${baseHeight} * ${k})`,
    maxWidth: `min(${viewportMaxWidth}, calc(${base} * ${k}))`,
  };
}

/** Fracción del tope de pantalla que puede ocupar un logo al 100%: deja margen
 * para que el tamaño del admin pueda agrandarlo (hasta ~133%) también en
 * pantallas angostas. Ver `scaledLogoStyle`. */
export const LOGO_GROW_HEADROOM = 0.75;

/** Alto/ancho de los logos de TopLogosBar (pantalla de selección de filtro y
 * pantalla espejo) en modo normal — el modo `wide` reusa los `LOADER_LOGO_WIDE_*`
 * de arriba, que ya son exactamente los mismos valores. */
export const TOP_BAR_LOGO_HEIGHT = "clamp(3rem, 11vh, 6rem)";
export const TOP_BAR_LOGO_MAX_WIDTH = "42vw";

/** Alto de los logos del header de CaptureStep. El `50%` es relativo a la
 * banda reservada arriba (CAPTURE_HEADER_RESERVE), por eso va acá como string
 * y no como rem fijo. */
export const CAPTURE_LOGO_HEIGHT = "clamp(3.5rem, 62%, 6.25rem)";
export const CAPTURE_LOGO_MAX_WIDTH = "42vw";

/** Alto de los logos de ImageCustomizeStep (los dos juntos arriba). */
export const CUSTOMIZE_LOGO_HEIGHT = "clamp(3.4rem, 10vh, 5.5rem)";
export const CUSTOMIZE_LOGO_MAX_WIDTH = "42vw";

/**
 * Estilo del `<img>` de un logo en las pantallas "wide" (pantalla gigante),
 * donde el logo se estira a un ancho fijo con `object-fill` en vez de
 * limitarse con `object-contain`. Alto y ancho escalan juntos para que el
 * logo no se deforme al cambiar el tamaño configurado en el admin.
 */
export function scaledWideLogoStyle({
  baseHeight = LOADER_LOGO_WIDE_HEIGHT,
  baseWidth = LOADER_LOGO_WIDE_WIDTH,
  scalePct,
}: {
  baseHeight?: string;
  baseWidth?: string;
  scalePct?: number;
} = {}): CSSProperties {
  const k = clampRenderScale(scalePct) / 100;
  return {
    height: `calc(${baseHeight} * ${k})`,
    width: `calc(${baseWidth} * ${k})`,
  };
}

/** Aumento fijo del logo inferior (`logoBottom`) respecto del superior, en
 * todas las pantallas que lo dibujan: suele ser una tira con varios logos de
 * auspiciantes que, al mismo alto que el de arriba, quedaba chica. Se aplica
 * ENCIMA de la escala del admin (`logoBottomScalePct`). */
export const BOTTOM_LOGO_BOOST = 1.2;

/** Escala efectiva del logo inferior: la del admin × BOTTOM_LOGO_BOOST. Usar
 * esto (y no `event.logoBottomScalePct` directo) en cada lugar que dibuje el
 * logo inferior. */
export function bottomLogoScalePct(scalePct?: number | null): number {
  return Math.round(clampLogoScale(scalePct) * BOTTOM_LOGO_BOOST);
}

/** Como clampLogoScale, pero con techo LOGO_SCALE_MAX × BOTTOM_LOGO_BOOST:
 * las funciones de estilo reciben escalas ya aumentadas (logo inferior), y con
 * el techo normal el aumento se perdía cuando el admin ponía el máximo. */
function clampRenderScale(scalePct?: number | null): number {
  if (typeof scalePct !== "number" || !Number.isFinite(scalePct)) {
    return LOGO_SCALE_DEFAULT;
  }
  return Math.min(LOGO_SCALE_MAX * BOTTOM_LOGO_BOOST, Math.max(LOGO_SCALE_MIN, scalePct));
}

/** Un logo ya resuelto para dibujar: archivo + escala efectiva (con el
 * aumento del logo inferior ya aplicado cuando corresponde). */
export type PlacedLogo = { src: string; scalePct: number };

/** Posición horizontal del logo inferior (`event.logoBottomAlign`). */
export type LogoBottomAlign = "CENTER" | "LEFT" | "RIGHT";

/** `logoBottomAlign` normalizado; sin valor (o desconocido) = "CENTER". */
export function resolveLogoBottomAlign(value: unknown): LogoBottomAlign {
  return value === "LEFT" || value === "RIGHT" ? value : "CENTER";
}

/** Clase de Tailwind (`justify-*`) para el contenedor flex del logo inferior. */
export function bottomLogoJustifyClass(align?: LogoBottomAlign | null): string {
  return align === "LEFT" ? "justify-start" : align === "RIGHT" ? "justify-end" : "justify-center";
}

/**
 * Layout "de esquinas" de los logos del evento: `logoTopLeft` arriba a la
 * izquierda, `logoTop` arriba a la derecha y `logoBottom` abajo (centrado, o
 * a la izquierda/derecha según `logoBottomAlign`).
 *
 * Se activa cuando el evento tiene `logoTopLeft` o `logoBottom`: el "Logo
 * Inferior" va SIEMPRE abajo. Antes, sin `logoTopLeft`, varias pantallas
 * (selección de filtro, cámara, personalización, carga, espejo) lo ponían
 * arriba a la derecha junto a `logoTop`. Sin `logoTopLeft`, `topLeft` es null
 * y `logoTop` queda solo (centrado) arriba. Sin ninguno de los dos devuelve
 * null y cada pantalla sigue con su layout de siempre. Todas las pantallas del booth
 * (header/footer del wizard, cámara, carga, personalización, TopLogosBar y la
 * pantalla espejo) preguntan acá en vez de decidirlo cada una — la splash no,
 * que tiene su propio editor de posiciones (SplashLayoutEditor).
 */
export function cornerLogoLayout(
  event:
    | {
        logoTopLeft?: string;
        logoTop?: string;
        logoBottom?: string;
        logoTopLeftScalePct?: number;
        logoTopScalePct?: number;
        logoBottomScalePct?: number;
        logoBottomAlign?: LogoBottomAlign;
      }
    | null
    | undefined,
): {
  topLeft: PlacedLogo | null;
  topRight: PlacedLogo | null;
  bottom: PlacedLogo | null;
  /** Dónde va `bottom`: centrado (por defecto), a la izquierda o a la derecha. */
  bottomAlign: LogoBottomAlign;
} | null {
  const left = event?.logoTopLeft?.trim();
  const bottom = event?.logoBottom?.trim();
  if (!event || (!left && !bottom)) return null;
  return {
    topLeft: left ? { src: left, scalePct: clampLogoScale(event.logoTopLeftScalePct) } : null,
    topRight: event.logoTop
      ? { src: event.logoTop, scalePct: clampLogoScale(event.logoTopScalePct) }
      : null,
    bottom: event.logoBottom
      ? { src: event.logoBottom, scalePct: bottomLogoScalePct(event.logoBottomScalePct) }
      : null,
    bottomAlign: resolveLogoBottomAlign(event.logoBottomAlign),
  };
}

/*
 * Medidas ÚNICAS del layout de esquinas. Cada pantalla tenía las suyas (header
 * del wizard chico o "preview", banda de la cámara, loader…), así que el mismo
 * logo cambiaba de tamaño y de altura al pasar de una pantalla a otra. En el
 * layout de esquinas todas usan estas, para que los logos queden quietos.
 *
 * - Arriba: el alto "grande" de preview/resultado, con tope de ancho por logo
 *   (son dos lado a lado).
 * - Abajo: el tamaño del logo inferior de la pantalla de carga, despegado
 *   del borde inferior.
 */
export const CORNER_TOP_LOGO_HEIGHT = PREVIEW_LOGO_BAR_HEIGHT;
export const CORNER_TOP_LOGO_MAX_WIDTH = "44vw";
export const CORNER_BOTTOM_LOGO_HEIGHT = LOADER_LOGO_HEIGHT;
export const CORNER_BOTTOM_LOGO_MAX_WIDTH = "min(88vw, 520px)";
/** Distancia de los logos de arriba al borde superior. Única para todas las
 * pantallas del booth que dibujan los logos superiores (con o sin layout de
 * esquinas: selección de marca, cámara, personalización, carga, wizard y
 * pantalla espejo), para que no "salten" de altura entre pantallas. */
export const CORNER_PAD_TOP = "max(0.5rem, env(safe-area-inset-top))";
/** Distancia del logo inferior al borde inferior. */
export const CORNER_PAD_BOTTOM = "max(clamp(2rem, 3.5vh, 4rem), env(safe-area-inset-bottom))";
/** Margen lateral de los logos de arriba. */
export const CORNER_PAD_X = "1.5rem";
/** Alto total que ocupa la franja del logo inferior (logo + aire hasta el
 * borde), para que una pantalla pueda reservarlo — p. ej. la cámara, que centra
 * el disparador en lo que queda entre el cuadro y este logo. `scalePct` es la
 * escala efectiva del logo (la de `cornerLogoLayout`). */
export function cornerBottomReserve(scalePct?: number): string {
  const k = clampRenderScale(scalePct) / 100;
  return `calc(${CORNER_BOTTOM_LOGO_HEIGHT} * ${k} + clamp(2rem, 3.5vh, 4rem) + 0.75rem)`;
}

/** Tope de pantalla de un logo de arriba cuando está SOLO en la fila (sin
 * `logoTopLeft`, o sin `logoTop`): tiene todo el ancho para crecer, no la mitad. */
export const CORNER_TOP_LOGO_ALONE_MAX_WIDTH = "88vw";

/** `alone`: el logo está solo en la fila de arriba, así que puede crecer más
 * allá de la mitad de la pantalla. */
export function cornerTopLogoStyle(scalePct?: number, alone = false): CSSProperties {
  return scaledLogoStyle({
    baseHeight: CORNER_TOP_LOGO_HEIGHT,
    baseMaxWidth: CORNER_TOP_LOGO_MAX_WIDTH,
    scalePct,
    viewportMaxWidth: alone ? CORNER_TOP_LOGO_ALONE_MAX_WIDTH : CORNER_TOP_LOGO_MAX_WIDTH,
  });
}

export function cornerBottomLogoStyle(scalePct?: number): CSSProperties {
  return scaledLogoStyle({
    baseHeight: CORNER_BOTTOM_LOGO_HEIGHT,
    baseMaxWidth: CORNER_BOTTOM_LOGO_MAX_WIDTH,
    scalePct,
  });
}
