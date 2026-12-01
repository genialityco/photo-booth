// Compone una imagen base (foto IA) + marco PNG opcional en un canvas.
// Usado tanto por ResultStep (preview/descarga/impresión) como por RevealStep
// (imagen a revelar), para que ambas pantallas muestren exactamente el mismo
// resultado. El tamaño es configurable (por defecto cuadrado 1024x1024, el
// comportamiento original) para soportar relaciones de aspecto no cuadradas
// (ver photoAspectRatio.ts) — el recorte "cover" normaliza cualquier imagen
// de entrada al tamaño pedido, sin importar su forma original.

export const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // permite dibujar imágenes remotas
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

/** Dibuja un logo de auspiciante en la esquina superior izquierda —
 * ver EventProfile.brandingLogoUrl. Tamaño proporcional al canvas,
 * preservando la relación de aspecto original del logo. */
async function drawBrandingLogo(ctx: CanvasRenderingContext2D, src: string, w: number) {
  const logoImg = await loadImage(src);
  const lw0 = logoImg.naturalWidth || logoImg.width;
  const lh0 = logoImg.naturalHeight || logoImg.height;
  if (!lw0 || !lh0) return;

  const margin = w * 0.04;
  const maxLogoW = w * 0.22;
  const logoScale = Math.min(1, maxLogoW / lw0);
  ctx.drawImage(logoImg, margin, margin, lw0 * logoScale, lh0 * logoScale);
}

/** Dibuja texto centrado (multilínea con "\n") pegado al borde inferior,
 * sobre una barra semi-transparente para que se lea sobre cualquier fondo —
 * ver EventProfile.brandingFooterText. */
function drawBrandingFooterText(ctx: CanvasRenderingContext2D, text: string, w: number, h: number) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return;

  const fontSize = Math.round(h * 0.026);
  const lineHeight = Math.round(fontSize * 1.35);
  const paddingV = Math.round(fontSize * 0.6);
  const barHeight = lines.length * lineHeight + paddingV * 2;

  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(0, h - barHeight, w, barHeight);

  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  let y = h - barHeight + paddingV + lineHeight / 2;
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += lineHeight;
  }
  ctx.restore();
}

/** URL http(s) de Storage pasada por el proxy propio (/api/storage/download):
 * mismo origen, así el canvas no queda "tainted" aunque el bucket no mande
 * cabeceras CORS. data:/blob:/rutas relativas quedan igual. */
export function sameOriginImageUrl(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url;
  if (typeof window !== "undefined" && url.startsWith(window.location.origin)) return url;
  return `/api/storage/download?url=${encodeURIComponent(url)}&filename=img`;
}

/** Estira `frameImg` sobre cada celda de una cuadrícula cols×rows que ocupa
 * todo el canvas (bordes redondeados al píxel para que no queden costuras). */
export function drawCellFrames(
  ctx: CanvasRenderingContext2D,
  frameImg: HTMLImageElement,
  w: number,
  h: number,
  cols: number,
  rows: number
) {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = Math.round((c * w) / cols);
      const x1 = Math.round(((c + 1) * w) / cols);
      const y0 = Math.round((r * h) / rows);
      const y1 = Math.round(((r + 1) * h) / rows);
      ctx.drawImage(frameImg, x0, y0, x1 - x0, y1 - y0);
    }
  }
}

/**
 * Imagen (en su tamaño real) con el marco de cada foto encima de cada celda
 * — ver `event.gridPieceFrameImage`. Para la descarga de un panel suelto o de
 * la cuadrícula completa donde no hay que recortar a otra proporción (multi-
 * prompt en la tablet, /survey en el celular). Devuelve un PNG.
 */
export async function composeCellFramedBlob(
  src: string,
  frameSrc: string,
  cols = 1,
  rows = 1
): Promise<Blob> {
  const [baseImg, frameImg] = await Promise.all([
    loadImage(sameOriginImageUrl(src)),
    loadImage(sameOriginImageUrl(frameSrc)),
  ]);
  const w = baseImg.naturalWidth || baseImg.width;
  const h = baseImg.naturalHeight || baseImg.height;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(baseImg, 0, 0, w, h);
  drawCellFrames(ctx, frameImg, w, h, Math.max(1, cols), Math.max(1, rows));
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("No se pudo generar la imagen con marco.");
  return blob;
}

export async function composeFramedCanvas({
  aiUrl,
  frameSrc,
  enableFrame,
  size = 1024,
  width,
  height,
  brandingLogoSrc,
  brandingFooterText,
  cellFrame,
}: {
  aiUrl: string;
  frameSrc?: string | null;
  enableFrame?: boolean;
  /** Marco por celda de una imagen en cuadrícula (`event.gridPieceFrameImage`):
   * se estira sobre cada una de las cols×rows celdas, después del marco
   * general y antes del branding. Para un panel suelto, cols = rows = 1. */
  cellFrame?: { src: string; cols: number; rows: number } | null;
  /** Compatibilidad: si no se pasan width/height, el canvas es size x size (cuadrado). */
  size?: number;
  width?: number;
  height?: number;
  /** Logo de auspiciante, esquina superior izquierda — ver EventProfile.brandingLogoUrl. */
  brandingLogoSrc?: string | null;
  /** Texto (multilínea con "\n") centrado abajo — ver EventProfile.brandingFooterText. */
  brandingFooterText?: string | null;
}): Promise<HTMLCanvasElement> {
  const w = width ?? size;
  const h = height ?? size;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const baseImg = await loadImage(aiUrl);

  // Dibuja imagen base "cover" (centrada y recortada)
  const iw = baseImg.naturalWidth || baseImg.width;
  const ih = baseImg.naturalHeight || baseImg.height;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (w - dw) / 2;
  const dy = (h - dh) / 2;
  ctx.drawImage(baseImg, dx, dy, dw, dh);

  if (enableFrame && frameSrc) {
    const frameImg = await loadImage(frameSrc);
    ctx.drawImage(frameImg, 0, 0, w, h);
  }

  if (cellFrame?.src) {
    drawCellFrames(ctx, await loadImage(cellFrame.src), w, h, cellFrame.cols, cellFrame.rows);
  }

  if (brandingLogoSrc) {
    await drawBrandingLogo(ctx, brandingLogoSrc, w);
  }

  if (brandingFooterText) {
    drawBrandingFooterText(ctx, brandingFooterText, w, h);
  }

  return canvas;
}

export async function composeFramedImageDataUrl(opts: {
  aiUrl: string;
  frameSrc?: string | null;
  enableFrame?: boolean;
  size?: number;
  width?: number;
  height?: number;
  brandingLogoSrc?: string | null;
  brandingFooterText?: string | null;
  cellFrame?: { src: string; cols: number; rows: number } | null;
}): Promise<string> {
  const canvas = await composeFramedCanvas(opts);
  return canvas.toDataURL("image/png");
}
