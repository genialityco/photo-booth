/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-explicit-any */
// app/survey/SurveyClient.tsx
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import TopLogosBar, { BottomLogoBar } from "@/app/components/photo-booth/TopLogosBar";
import {
  getEventProfileById,
  type EventProfile,
} from "@/app/services/photo-booth/eventService";
import { getActiveSurvey } from "@/app/services/photo-booth/eventSurvey";
import EventSurveyCard from "./EventSurveyCard";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/firebaseConfig";
import { composeCellFramedBlob } from "@/app/components/photo-booth/composeFramedImage";

/** "foto-1-x.jpg" -> "foto-1-x.png" (las fotos con marco por foto salen en PNG). */
const asPngName = (name: string) => (/\.(jpe?g|png|webp)$/i.test(name) ? name.replace(/\.(jpe?g|png|webp)$/i, ".png") : `${name}.png`);

const asUrlList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((u): u is string => typeof u === "string" && /^https?:\/\//.test(u)) : [];
// ⬇️ Ya no guardamos en base, así que puedes comentar/retirar estos imports si no se usan
// import { createSurveyRecord, createSurveyRecordQuick } from "../services/surveyServices";

/** iPhone/iPad (el iPad con iPadOS se presenta como "MacIntel" con pantalla
 * táctil). */
function isAppleMobile() {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function triggerAnchorDownload(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Una descarga por archivo, espaciadas: varios clics seguidos en el mismo
 * instante hacen que algunos navegadores descarten todos menos el primero. */
function downloadEach(files: File[]) {
  files.forEach((file, i) => {
    window.setTimeout(() => {
      const href = URL.createObjectURL(file);
      triggerAnchorDownload(href, file.name);
      window.setTimeout(() => URL.revokeObjectURL(href), 60_000);
    }, i * 400);
  });
}

/** Botón Compartir: principal (QR de COMPARTIR) o secundario (QR de descarga). */
const SHARE_PRIMARY_CLASS =
  "px-4 py-2 rounded-xl font-semibold shadow transition bg-gradient-to-r from-fuchsia-500 to-amber-400 text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed";
const SHARE_SECONDARY_CLASS =
  "px-4 py-2 rounded-xl font-semibold transition border border-white/40 bg-white/10 text-white hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed";

type QRResponse =
  | { ok: true; dataUrl: string; kind: "raw" | "framed" }
  | { error: string };

export default function SurveyClient() {
  const sp = useSearchParams();

  const src = sp.get("src");
  const qrId = sp.get("qrId");
  const kind = (sp.get("kind") as "raw" | "framed" | "video") || undefined;
  const filenameFromQS = sp.get("filename") || undefined;
  const frameUrlFromQS = sp.get("frameUrl") || undefined;
  /** El collage del flujo multi-prompt ya trae su propio marco: nunca se le
   * aplica el marco de foto suelta (ni el cacheado del kiosco). */
  const noFrame = sp.get("noFrame") === "1";
  /** QR del botón COMPARTIR de la tablet (ResultStep): la página abre con
   * "Compartir" como acción principal. Sin él, compartir sigue disponible
   * como acción secundaria (ej. el QR de la pantalla espejo, que es el de
   * descarga). */
  const shareMode = sp.get("share") === "1";
  /** Marco de cada foto de una cuadrícula (`event.gridPieceFrameImage`), lo
   * ponen ResultStep/BoothMirror/MultiPromptResultStep. Va sobre cada panel
   * suelto y, si viene `grid` ("2x2"), sobre cada celda de la imagen
   * completa (en el multi-prompt no viene: el collage tiene su propio marco). */
  const cellFrameUrlFromQS = sp.get("cellFrameUrl") || undefined;
  const gridParam = sp.get("grid") || "";
  /** Evento que generó la foto — lo pone ResultStep/BoothMirror al armar el QR.
   * Es la única forma de saberlo acá: esta página se abre en el celular del
   * asistente, donde no existe el sessionStorage del kiosco. */
  const eventIdFromQS = sp.get("eventId") || undefined;
  /** Foto a la que pertenece este QR: solo para ligarle la respuesta de la
   * encuesta (los QR viejos no lo traen y la encuesta funciona igual). */
  const taskIdFromQS = sp.get("taskId") || undefined;
  /**
   * Fotos sueltas que se pueden bajar en vez de la imagen completa: los
   * paneles de una foto con cuadrícula (`splitUrls`, ej. los 4 de un 2x2) o,
   * en el multi-prompt de varias fotos, cada foto del collage (`multiUrls`).
   * Se leen del doc de la tarea por `taskId`, no de la URL: 4 URLs de Storage
   * con token harían el QR ilegible.
   */
  const [pieces, setPieces] = useState<string[]>([]);
  /** QR de un solo panel (tocado en la tablet/pantalla): `piece` es 1-based
   * y `src` ya es ese panel; la imagen completa sale del doc de la tarea. */
  const pieceParam = Number(sp.get("piece"));
  const pieceFromQS = Number.isInteger(pieceParam) && pieceParam >= 1 ? pieceParam - 1 : -1;
  /** Celdas a enmarcar con `cellFrameUrl` para la foto `idx` (-1 = la
   * completa); null = esa foto no lleva marco por foto. */
  const cellGridFor = useMemo(() => {
    const m = /^(\d)x(\d)$/.exec(gridParam);
    const full = m ? { cols: Math.max(1, Number(m[1])), rows: Math.max(1, Number(m[2])) } : null;
    return (idx: number) =>
      !cellFrameUrlFromQS || kind === "video" ? null : idx >= 0 ? { cols: 1, rows: 1 } : full;
  }, [cellFrameUrlFromQS, gridParam, kind]);
  /** Vistas previas con el marco por foto ya puesto, por URL original. */
  const [framedPreviews, setFramedPreviews] = useState<Record<string, string>>({});
  /** Lo mismo para la foto única (sin selector de fotos). */
  const [framedPhoto, setFramedPhoto] = useState("");
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  /** Foto en la vista previa (la última que se tocó). -1 = la imagen completa. */
  const [selectedPiece, setSelectedPiece] = useState(-1);
  /** Con fotos sueltas: las marcadas para descargar (se pueden varias).
   * -1 = la imagen completa. */
  const [picked, setPicked] = useState<number[]>([]);
  const fullSrc = fullUrl || src;
  const effectiveSrc =
    selectedPiece >= 0 && pieces[selectedPiece]
      ? pieces[selectedPiece]
      : pieceFromQS >= 0 && !pieces.length
      ? src // todavía no llegó el doc: el panel del QR
      : fullSrc;
  const effectiveFilename =
    selectedPiece >= 0 && pieces[selectedPiece]
      ? `foto-${selectedPiece + 1}-${taskIdFromQS || "ia"}.${/\.png(\?|$)/i.test(pieces[selectedPiece]) ? "png" : "jpg"}`
      : pieceFromQS >= 0 && pieces.length
      ? `collage-ia-${taskIdFromQS || "ia"}.jpg`
      : filenameFromQS;
  const [event, setEvent] = useState<EventProfile | null>(null);
  /** Encuesta opcional del evento — nunca condiciona la descarga. */
  const activeSurvey = useMemo(() => getActiveSurvey(event), [event]);
  const [photo, setPhoto] = useState<string>("");
  const [loadingPhoto, setLoadingPhoto] = useState(true);
  const [err, setErr] = useState<string>("");

  // ⬇️ Estado del formulario preservado por si luego lo reactivas (no se usa ahora)
  const [form, setForm] = useState({
    nombre: "",
    telefono: "",
    correo: "",
    cargo: "",
    empresa: "",
  });

  const [sending] = useState(false); // ya no enviamos nada
  const [saved, setSaved] = useState(false);

  const [downloadHref, setDownloadHref] = useState<string>("");
  const [downloadName, setDownloadName] = useState<string>("");
  const revokeRef = useRef<null | (() => void)>(null);
  // La imagen ya bajada como File, lista ANTES del toque: iOS solo abre la
  // hoja de compartir (navigator.share) dentro del gesto del usuario, y un
  // `await fetch` en el medio lo invalida.
  const fileRef = useRef<File | null>(null);

  // Logos del evento (los mismos `logoTop`/`logoBottom` del booth, con el
  // tamaño configurado en el admin). Por `eventId` de la URL cuando el QR es
  // nuevo; si no, se cae al evento cacheado — que solo existe si esta página
  // se abrió en el mismo dispositivo del kiosco, no al escanear el QR.
  useEffect(() => {
    let active = true;

    (async () => {
      if (eventIdFromQS) {
        try {
          const ev = await getEventProfileById(eventIdFromQS);
          if (active && ev) {
            setEvent(ev);
            return;
          }
        } catch {
          // sin evento no se muestran logos, pero la descarga sigue andando
        }
      }

      try {
        const cached = sessionStorage.getItem("currentEvent");
        if (cached && active) setEvent(JSON.parse(cached));
      } catch {
        // json inválido → ignorar silenciosamente
      }
    })();

    return () => {
      active = false;
    };
  }, [eventIdFromQS]);

  // Fotos sueltas de esta tarea (ver `pieces`). Si no hay, o la lectura
  // falla, la página sigue igual: solo la imagen completa.
  useEffect(() => {
    if (!taskIdFromQS || !src || kind === "video") return;
    let active = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, "imageTasks", taskIdFromQS));
        const data = snap.data();
        if (!active || !data) return;
        const split = asUrlList(data.splitUrls);
        const multi = asUrlList(data.multiUrls);
        const list = split.length > 1 ? split : multi.length > 1 && data.compositeUrl ? multi : [];
        const full = asUrlList([data.compositeUrl])[0] || null;
        // Un QR de panel sin imagen completa a la cual volver: solo ese panel.
        if (pieceFromQS >= 0 && !full) return;
        setFullUrl(full);
        const initial = pieceFromQS >= 0 && pieceFromQS < list.length ? pieceFromQS : -1;
        setSelectedPiece(initial);
        setPicked([initial]);
        setPieces(list);
      } catch (e) {
        console.warn("[Survey] no se pudieron leer las fotos sueltas:", e);
      }
    })();
    return () => {
      active = false;
    };
  }, [taskIdFromQS, src, kind, pieceFromQS]);

  // ── Descarga de varias fotos (solo con fotos sueltas) ──────────────────
  const multiMode = pieces.length > 0 && !!fullSrc;
  const pieceUrlFor = (idx: number) => (idx < 0 ? fullSrc || "" : pieces[idx] || "");
  const pieceNameFor = (idx: number) => {
    const t = taskIdFromQS || "ia";
    const name =
      idx < 0
        ? pieceFromQS >= 0
          ? `collage-ia-${t}.jpg`
          : filenameFromQS || `collage-ia-${t}.jpg`
        : `foto-${idx + 1}-${t}.${/\.png(\?|$)/i.test(pieces[idx] || "") ? "png" : "jpg"}`;
    return cellGridFor(idx) ? asPngName(name) : name;
  };
  /** Archivos ya bajados, por URL: iOS solo abre la hoja de compartir dentro
   * del toque, sin un `await fetch` en el medio (igual que `fileRef`). */
  const filesCache = useRef(new Map<string, File>());
  const filesLoading = useRef(new Set<string>());
  const filesFailed = useRef(new Set<string>());
  const [filesTick, setFilesTick] = useState(0);
  const [multiErr, setMultiErr] = useState("");

  useEffect(() => {
    if (!multiMode) return;
    // Con marco por foto se preparan todas (no solo las marcadas): la versión
    // con marco es también la que se ve en las miniaturas y la vista previa.
    for (const idx of cellFrameUrlFromQS ? [-1, ...pieces.map((_, i) => i)] : picked) {
      const url = pieceUrlFor(idx);
      if (
        !url ||
        filesCache.current.has(url) ||
        filesLoading.current.has(url) ||
        filesFailed.current.has(url)
      )
        continue;
      filesLoading.current.add(url);
      const name = pieceNameFor(idx);
      const cellGrid = cellGridFor(idx);
      const job = cellGrid
        ? // Con marco por foto: se compone acá (PNG) y sirve de vista previa.
          composeCellFramedBlob(url, cellFrameUrlFromQS!, cellGrid.cols, cellGrid.rows).then((blob) => {
            filesCache.current.set(url, new File([blob], name, { type: "image/png" }));
            const preview = URL.createObjectURL(blob);
            setFramedPreviews((prev) => ({ ...prev, [url]: preview }));
          })
        : // Proxy propio: Storage no deja leer el blob desde otro dominio.
          fetch(`/api/storage/download?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(name)}`).then(
            async (res) => {
              if (!res.ok) throw new Error(`download ${res.status}`);
              const blob = await res.blob();
              filesCache.current.set(url, new File([blob], name, { type: blob.type || "image/jpeg" }));
            }
          );
      job
        .catch((e) => {
          console.warn("[Survey] no se pudo preparar", name, e);
          filesFailed.current.add(url);
          setMultiErr("No se pudo preparar alguna de las fotos. Revisa tu conexión e inténtalo de nuevo.");
        })
        .finally(() => {
          filesLoading.current.delete(url);
          setFilesTick((n) => n + 1);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multiMode, picked, pieces, fullSrc, filesTick]);

  const pickedFiles = picked
    .map((idx) => filesCache.current.get(pieceUrlFor(idx)))
    .filter((f): f is File => !!f);
  const multiReady = picked.length > 0 && pickedFiles.length === picked.length;

  /** Volver a intentar las que fallaron (sin esto el efecto reintentaría en
   * bucle con la red caída). */
  const retryFailed = () => {
    filesFailed.current.clear();
    setMultiErr("");
    setFilesTick((n) => n + 1);
  };
  const togglePicked = (idx: number) => {
    if (picked.includes(idx)) {
      const next = picked.filter((p) => p !== idx);
      setPicked(next);
      if (idx === selectedPiece && next.length) setSelectedPiece(next[next.length - 1]);
    } else {
      setPicked([...picked, idx]);
      setSelectedPiece(idx);
    }
    if (filesFailed.current.size) retryFailed();
  };
  const allIdx = [-1, ...pieces.map((_, i) => i)];
  const allPicked = multiMode && allIdx.every((i) => picked.includes(i));

  // Varias fotos según lo que permite cada plataforma (ver handleDownloadClick):
  // iPhone/iPad, una hoja de compartir con todas ("Guardar N imágenes");
  // escritorio con File System Access y una sola foto, "Guardar como"; el
  // resto (Android), una descarga por foto — Chrome pide permiso una vez para
  // "descargar varios archivos".
  const handleMultiDownload = () => {
    if (!multiReady) return;
    const files = pickedFiles;
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (isAppleMobile() && nav.canShare?.({ files })) {
      nav.share({ files }).catch((err: any) => {
        if (err?.name !== "AbortError") downloadEach(files);
      });
      return;
    }
    const w = window as any;
    if (files.length === 1 && typeof w.showSaveFilePicker === "function") {
      const file = files[0];
      (async () => {
        try {
          const ext = file.name.split(".").pop() || "jpg";
          const handle = await w.showSaveFilePicker({
            suggestedName: file.name,
            types: [{ description: "Imagen", accept: { [file.type || "image/jpeg"]: [`.${ext}`] } }],
          });
          const writable = await handle.createWritable();
          await writable.write(file);
          await writable.close();
        } catch (err: any) {
          if (err?.name !== "AbortError") downloadEach([file]);
        }
      })();
      return;
    }
    downloadEach(files);
  };

  const suggestedName = useMemo(() => {
    if (effectiveFilename) return effectiveFilename;
    if (kind === "video") return `video-${new Date().toISOString().replace(/[:.]/g, "-")}.mp4`;
    const base = kind === "framed" ? "foto-con-marco" : "foto-sin-marco";
    const t = new Date().toISOString().replace(/[:.]/g, "-");
    return `${base}-${t}.png`;
  }, [effectiveFilename, kind]);

  // ⬇️ Helpers NUEVOS para componer con marco en cliente (no remuevas ni cambies tus comentarios)
  const loadImage = (url: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      // Si la imagen proviene de un bucket/CDN, esto ayuda a evitar canvas "tainted"
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });

  // Dibuja la imagen tipo "cover" dentro de un lienzo cuadrado
  const drawCover = (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    size: number,
  ) => {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const s = Math.max(size / iw, size / ih); // cover
    const dw = iw * s;
    const dh = ih * s;
    const dx = (size - dw) / 2;
    const dy = (size - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  };

  // Compone la foto + el marco y devuelve un blob URL listo para descargar
  const composeFramed = async (baseUrl: string, frameUrl?: string) => {
    const [baseImg, frameImg] = await Promise.all([
      loadImage(baseUrl),
      loadImage(frameUrl || "fenalco/capture/ChatGPT.png"),
    ]);
    const size = 1024; // coincide con el PNG del marco
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, size, size);

    // Primero la foto (cover en el cuadrado) y luego el marco encima
    drawCover(ctx, baseImg, size);
    ctx.drawImage(frameImg, 0, 0, size, size);

    const blob: Blob | null = await new Promise((res) =>
      canvas.toBlob(res, "image/png"),
    );
    if (!blob) throw new Error("No se pudo generar la imagen con marco.");
    const url = URL.createObjectURL(blob);
    return url;
  };

  // Carga de la imagen (igual que antes)
  useEffect(() => {
    let abort = false;
    (async () => {
      try {
        if (effectiveSrc) {
          const absolute =
            effectiveSrc.startsWith("/") && typeof window !== "undefined"
              ? `${window.location.origin}${effectiveSrc}`
              : effectiveSrc;
          if (!abort) setPhoto(absolute);
          return;
        }
        if (qrId) {
          const res = await fetch(`/api/qr/${qrId}`, { cache: "no-store" });
          if (!res.ok) throw new Error("QR inválido o expirado.");
          const data = (await res.json()) as QRResponse;
          if ("error" in data) throw new Error(data.error);
          if (!abort) setPhoto(data.dataUrl);
          return;
        }
        throw new Error("No se encontró 'src' ni 'qrId' en la URL.");
      } catch (e: any) {
        if (!abort) setErr(e.message || "No se pudo cargar la imagen.");
      } finally {
        if (!abort) setLoadingPhoto(false);
      }
    })();
    return () => {
      abort = true;
    };
  }, [effectiveSrc, qrId]);

  // ⬇️ NUEVO: cuando la imagen esté lista, “simulamos” el estado posterior al envío
  // y preparamos el enlace de descarga.
useEffect(() => {
  let active = true;

  (async () => {
    // Con fotos sueltas la descarga va por handleMultiDownload (filesCache):
    // preparar acá también la de la vista previa sería bajarla dos veces.
    if (loadingPhoto || !photo || multiMode) return;

    // Al cambiar de foto (completa ↔ una suelta) el enlace anterior ya no
    // corresponde: el botón queda deshabilitado hasta tener el nuevo.
    setSaved(false);
    setDownloadHref("");
    setFramedPhoto("");
    fileRef.current = null;

    // Limpieza de blob anterior si existe
    if (revokeRef.current) {
      revokeRef.current();
      revokeRef.current = null;
    }

    try {
      let frameToUse: string | undefined;

      // Prioridad 1: frame explícito en la URL (lo que pediste)
      if (frameUrlFromQS) {
        frameToUse = frameUrlFromQS;
      }
      // Prioridad 2: frame guardado en sessionStorage (comportamiento legacy)
      else if (!noFrame) {
        let data = sessionStorage.getItem("currentEvent");
        if (!data) {
          data = sessionStorage.getItem("photoBoothStyle");
        }
        if (data) {
          try {
            const parsed = JSON.parse(data);
            if (parsed?.enableFrame && parsed?.frameImage) {
              frameToUse = parsed.frameImage;
            }
          } catch {
            // json inválido → ignorar silenciosamente
          }
        }
      }

      // Si es un video, no intentar componer marco
      if (kind === "video") {
        frameToUse = undefined;
      }

      // Marco por foto de una cuadrícula: reemplaza al marco general. Un
      // panel suelto (elegido o el del QR) lleva uno; la completa, uno por
      // celda (si vino `grid`).
      const cellGrid = cellGridFor(selectedPiece >= 0 || pieceFromQS >= 0 ? 0 : -1);
      if (cellGrid) frameToUse = undefined;

      // Si hay frame → componer imagen con marco
      // Si NO hay frame → usamos la foto original directamente
      let finalUrl: string;
      let isFramed = false;
      const fName = effectiveFilename || suggestedName;

      const name = cellGrid
        ? asPngName(fName)
        : frameToUse
        ? effectiveFilename || `foto-con-marco-${new Date().toISOString().replace(/[:.]/g, "-")}.png`
        : fName;
      // Blob URLs propios, para revocarlos al salir.
      const ownedBlobUrls: string[] = [];

      if (cellGrid) {
        const blob = await composeCellFramedBlob(photo, cellFrameUrlFromQS!, cellGrid.cols, cellGrid.rows);
        finalUrl = URL.createObjectURL(blob);
        ownedBlobUrls.push(finalUrl);
        isFramed = true;
      } else if (frameToUse) {
        finalUrl = await composeFramed(photo, frameToUse);
        ownedBlobUrls.push(finalUrl);
        isFramed = true;
      } else {
        // Proxy propio (Content-Disposition: attachment). Enlazar directo a
        // la URL de Firebase Storage no descarga: `download` se ignora en
        // enlaces de otro dominio y el celular abría la imagen en el
        // navegador en vez de guardarla.
        finalUrl = `/api/storage/download?url=${encodeURIComponent(photo)}&filename=${encodeURIComponent(fName)}`;
      }

      // Imágenes: bajarlas ya como File (para la hoja de compartir de iOS /
      // el diálogo de guardar) y servir el enlace desde un blob del mismo
      // origen, donde `download` sí se respeta. El video se deja con el
      // proxy: puede pesar mucho para bajarlo entero de antemano.
      if (kind !== "video" && !photo.includes(".mp4")) {
        try {
          const res = await fetch(finalUrl);
          if (!res.ok) throw new Error(`download ${res.status}`);
          const blob = await res.blob();
          fileRef.current = new File([blob], name, { type: blob.type || "image/png" });
          if (!isFramed) {
            finalUrl = URL.createObjectURL(blob);
            ownedBlobUrls.push(finalUrl);
          }
        } catch (e) {
          // Sin el File igual queda el enlace al proxy, que descarga.
          console.warn("[Survey] no se pudo preparar el archivo:", e);
          fileRef.current = null;
        }
      }

      if (!active) {
        ownedBlobUrls.forEach((u) => URL.revokeObjectURL(u));
        return;
      }

      setDownloadHref(finalUrl);
      setDownloadName(name);
      setSaved(true);
      if (cellGrid) setFramedPhoto(finalUrl);

      revokeRef.current = () => {
        ownedBlobUrls.forEach((u) => URL.revokeObjectURL(u));
      };
    } catch (e: any) {
      console.error(e);
      setErr(e.message || "No se pudo preparar la imagen.");
    }
  })();

  return () => {
    active = false;
  };
}, [
  loadingPhoto,
  photo,
  frameUrlFromQS,          // ← importante: agregar esta dependencia
  noFrame,
  cellGridFor,
  cellFrameUrlFromQS,
  selectedPiece,
  pieceFromQS,
  effectiveFilename,
  suggestedName,
  multiMode,
]);

  const canDownload = !!downloadHref && !loadingPhoto && saved;

  // ── Compartir en redes ─────────────────────────────────────────────────
  // Hoja de compartir del sistema con la(s) foto(s) como archivo: es la única
  // forma web de llegar a Instagram/TikTok (no tienen enlace para compartir),
  // y en WhatsApp/Facebook/etc. también funciona. Necesita el File ya bajado
  // (`fileRef`/`filesCache`): un `await fetch` entre el toque y
  // `navigator.share` hace que iOS lo rechace.
  const [canShareFiles, setCanShareFiles] = useState(false);
  useEffect(() => {
    try {
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      const probe = new File([new Blob(["x"], { type: "image/png" })], "x.png", { type: "image/png" });
      setCanShareFiles(typeof nav.share === "function" && !!nav.canShare?.({ files: [probe] }));
    } catch {
      setCanShareFiles(false);
    }
  }, []);
  const isVideo = kind === "video" || !!photo?.includes(".mp4");
  const showShare = canShareFiles && !isVideo;
  const shareText = event?.shareText?.trim() || "";
  const [shareNote, setShareNote] = useState("");
  const copyShareText = () => {
    if (!shareText) return;
    navigator.clipboard?.writeText(shareText).then(
      () => setShareNote("Copiamos el texto sugerido: pégalo en tu publicación."),
      () => {}
    );
  };
  const shareFiles = (files: File[]) => {
    if (!files.length) return;
    // Solo los archivos, sin `text`: varias apps (Instagram, entre otras)
    // lo descartan o directamente no aparecen en la hoja si viene texto. El
    // texto sugerido va al portapapeles, en el mismo toque.
    copyShareText();
    navigator.share({ files }).catch((err: any) => {
      if (err?.name !== "AbortError") {
        console.warn("[Survey] no se pudo compartir:", err);
        setShareNote("No se pudo abrir el menú de compartir. Descarga la foto y súbela desde tu galería.");
      }
    });
  };
  const singleFile = canDownload ? fileRef.current : null;
  const canShareSingle = showShare && !!singleFile;

  // Guardar eligiendo dónde, según lo que permite cada plataforma (una web
  // no puede abrir el explorador de archivos del celular directamente):
  // - iPhone/iPad: hoja de compartir del sistema, con "Guardar imagen"
  //   (Fotos) y "Guardar en Archivos" (explorador para elegir carpeta).
  // - Navegadores con File System Access (Chrome/Edge de escritorio): el
  //   diálogo "Guardar como" nativo.
  // - Resto (Android): descarga normal del `<a download>`; Chrome la guarda
  //   en Descargas, o pregunta dónde si el usuario tiene activado "Preguntar
  //   dónde descargar archivos".
  const handleDownloadClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!canDownload) {
      e.preventDefault();
      return;
    }
    const file = fileRef.current;
    if (!file) return; // video o sin File: el enlace al proxy descarga solo

    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (isAppleMobile() && nav.canShare?.({ files: [file] })) {
      e.preventDefault();
      nav.share({ files: [file] }).catch((err: any) => {
        // Cancelar la hoja no es un error; cualquier otro fallo, descarga.
        if (err?.name !== "AbortError") triggerAnchorDownload(downloadHref, file.name);
      });
      return;
    }

    const w = window as any;
    if (typeof w.showSaveFilePicker === "function") {
      e.preventDefault();
      (async () => {
        try {
          const ext = file.name.split(".").pop() || "png";
          const handle = await w.showSaveFilePicker({
            suggestedName: file.name,
            types: [{ description: "Imagen", accept: { [file.type || "image/png"]: [`.${ext}`] } }],
          });
          const writable = await handle.createWritable();
          await writable.write(file);
          await writable.close();
        } catch (err: any) {
          if (err?.name !== "AbortError") triggerAnchorDownload(downloadHref, file.name);
        }
      })();
    }
    // Si no: comportamiento por defecto del <a download> (blob del mismo origen).
  };

  // ⬇️ Manejadores del formulario (comentados para uso futuro)
  /*
  const handleChange =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Lógica original de guardado con createSurveyRecord / createSurveyRecordQuick...
  };
  */

  return (
    /* `h-full overflow-y-auto` (no `min-h-screen`): el layout raíz envuelve
       todo en un contenedor `h-dvh overflow-hidden`, así que una página más
       alta que la pantalla se cortaba sin poder scrollear — en un celular eso
       dejaba el botón de descarga fuera de vista. */
    <div className="relative h-full w-full overflow-y-auto flex flex-col items-center py-8 px-4">
      {/* Fondo del evento + velo, igual que el resto del booth. Sin esto la
          página quedaba con su texto blanco sobre el fondo blanco del body. */}
      <div
        className="fixed inset-0 -z-10 bg-cover bg-center bg-neutral-900"
        style={event?.bgImage ? { backgroundImage: `url('${event.bgImage}')` } : undefined}
        aria-hidden
      />
      <div className="fixed inset-0 -z-10 bg-black/50" aria-hidden />

      <div className="w-full max-w-3xl">
        {event && <TopLogosBar event={event} className="mb-6 px-2" />}

        <header className="text-center mb-6">
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white">
            {shareMode ? "Comparte tu imagen 📲" : "Descarga tu imagen 📸"}
          </h1>
          <p className="text-white/80 mt-2 max-w-2xl mx-auto">
            {shareMode
              ? "Publícala en Instagram, WhatsApp, TikTok o donde quieras"
              : "Tu imagen se preparará automáticamente"}
          </p>
          {/* En el celular la encuesta queda debajo de la vista previa, fuera
              de pantalla: este atajo avisa que existe sin estorbar la descarga. */}
          {activeSurvey && (
            <a
              href="#encuesta"
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20"
            >
              {activeSurvey.title || "Responde nuestra encuesta"} ↓
            </a>
          )}
        </header>

        {loadingPhoto && (
          <div className="mb-4 rounded-xl border border-white/15 bg-black/70 backdrop-blur-md p-3 text-white/90">
            Preparando tu imagen…
          </div>
        )}
        {err && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-300">
            {err}
          </div>
        )}

        {/* ⬇️ FORMULARIO ORIGINAL (COMENTADO)
        {!saved && (
          <div className="rounded-2xl border border-white/15 bg-black/70 backdrop-blur-md shadow-xl p-5 md:p-6">
            <h2 className="text-xl font-bold text-white mb-1">Completa el formulario</h2>
            <p className="text-sm text-white/70 mb-4">
              Al enviar, te mostraremos tu foto y podrás descargarla.
            </p>

            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm text-white/80">Nombre</label>
                  <input
                    required
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-white/90 text-black placeholder-black/40 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.nombre}
                    onChange={handleChange("nombre")}
                    placeholder="Tu nombre"
                  />
                </div>
                <div>
                  <label className="text-sm text-white/80">Teléfono</label>
                  <input
                    required
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-white/90 text-black placeholder-black/40 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.telefono}
                    onChange={handleChange("telefono")}
                    type="tel"
                    inputMode="tel"
                    placeholder="Ej. 3001234567"
                  />
                </div>
              </div>

              <div>
                <label className="text-sm text-white/80">Correo</label>
                <input
                  required
                  className="mt-1 w-full px-3 py-2 rounded-lg bg-white/90 text-black placeholder-black/40 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.correo}
                  onChange={handleChange("correo")}
                  type="email"
                  inputMode="email"
                  placeholder="tucorreo@ejemplo.com"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm text-white/80">Cargo</label>
                  <input
                    required
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-white/90 text-black placeholder-black/40 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.cargo}
                    onChange={handleChange("cargo")}
                    placeholder="Tu cargo"
                  />
                </div>
                <div>
                  <label className="text-sm text-white/80">Empresa</label>
                  <input
                    required
                    className="mt-1 w-full px-3 py-2 rounded-lg bg-white/90 text-black placeholder-black/40 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.empresa}
                    onChange={handleChange("empresa")}
                    placeholder="Nombre de la empresa"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="mt-2 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition"
              >
                Enviar y habilitar descarga
              </button>
            </form>
          </div>
        )}
        */}

        {/* ⬇️ SOLO DESCARGA */}
        <div className="rounded-2xl border border-white/15 bg-black/70 backdrop-blur-md shadow-xl p-5 md:p-6">
          {/* Elegir qué bajar: la imagen completa y/o cualquiera de sus fotos. */}
          {multiMode && (
            <div className="mb-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-base font-bold text-white">
                    {shareMode ? "Elige qué fotos compartir" : "Elige qué fotos descargar"}
                  </p>
                  <p className="text-xs text-white/85 mb-3">Toca para marcar o desmarcar. Puedes elegir varias.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (allPicked) {
                      setPicked([selectedPiece]);
                    } else {
                      setPicked(allIdx);
                    }
                    if (filesFailed.current.size) retryFailed();
                  }}
                  className="shrink-0 rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20"
                >
                  {allPicked ? "Solo la que estoy viendo" : "Seleccionar todas"}
                </button>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-2">
                {[fullSrc!, ...pieces].map((url, n) => {
                  const idx = n - 1;
                  const on = picked.includes(idx);
                  const viewing = idx === selectedPiece;
                  return (
                    <button
                      key={`${idx}-${url}`}
                      type="button"
                      onClick={() => togglePicked(idx)}
                      aria-pressed={on}
                      className="flex flex-col items-center gap-1 text-center"
                    >
                      <span
                        className={`relative block w-full aspect-square overflow-hidden rounded-lg transition ${
                          on ? "ring-[3px] ring-white" : "ring-1 ring-white/25 opacity-60"
                        } ${viewing ? "scale-[1.04]" : ""}`}
                      >
                        <img
                          src={framedPreviews[url] || url}
                          alt={idx < 0 ? "Imagen completa" : `Foto ${idx + 1}`}
                          className="absolute inset-0 h-full w-full object-cover select-none"
                          draggable={false}
                          loading="lazy"
                        />
                        {/* Casilla siempre visible: deja claro que se marcan varias. */}
                        <span
                          className={`absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-md border-2 text-[11px] font-bold ${
                            on ? "border-white bg-white text-black" : "border-white/80 bg-black/40 text-transparent"
                          }`}
                          aria-hidden
                        >
                          ✓
                        </span>
                      </span>
                      <span className={`text-xs ${on ? "font-bold text-white" : "text-white/85"}`}>
                        {idx < 0 ? "Completa" : `Foto ${idx + 1}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {multiMode ? (
            <div className="flex flex-wrap items-center gap-3">
              {showShare && (
                <button
                  type="button"
                  onClick={() => shareFiles(pickedFiles)}
                  disabled={!multiReady}
                  className={`${shareMode ? SHARE_PRIMARY_CLASS : SHARE_SECONDARY_CLASS} ${shareMode ? "order-first" : "order-1"}`}
                >
                  {picked.length > 1 ? `Compartir ${picked.length} fotos` : "Compartir"}
                </button>
              )}
              <button
                type="button"
                onClick={handleMultiDownload}
                disabled={!multiReady}
                className="px-4 py-2 rounded-xl font-semibold shadow transition bg-white text-black hover:bg-white/90 disabled:bg-white/40 disabled:text-black/60 disabled:cursor-not-allowed"
              >
                {picked.length === 0
                  ? "Elige al menos una foto"
                  : picked.length > 1
                  ? `Descargar ${picked.length} fotos`
                  : picked[0] < 0
                  ? "Descargar imagen completa"
                  : `Descargar foto ${picked[0] + 1}`}
              </button>
              {picked.length > 0 && !multiReady && !multiErr && (
                <span className="order-2 text-xs text-white/85">Preparando tus fotos…</span>
              )}
              {multiErr && (
                <button
                  type="button"
                  onClick={retryFailed}
                  className="order-2 text-xs font-semibold text-amber-200 underline underline-offset-2"
                >
                  {multiErr} Reintentar
                </button>
              )}
            </div>
          ) : (
          <div className="flex flex-wrap items-center gap-3">
            {showShare && (
              <button
                type="button"
                onClick={() => singleFile && shareFiles([singleFile])}
                disabled={!canShareSingle}
                className={`${shareMode ? SHARE_PRIMARY_CLASS : SHARE_SECONDARY_CLASS} ${shareMode ? "order-first" : "order-1"}`}
              >
                {selectedPiece >= 0 ? `Compartir foto ${selectedPiece + 1}` : "Compartir"}
              </button>
            )}
            <a
              href={canDownload ? downloadHref : undefined}
              download={downloadName || suggestedName}
              onClick={handleDownloadClick}
              className={`px-4 py-2 rounded-xl font-semibold shadow transition
                ${
                  canDownload
                    ? "bg-white text-black hover:bg-white/90"
                    : "bg-white/40 text-black/60 cursor-not-allowed"
                }
              `}
              aria-disabled={!canDownload}
              title={
                !canDownload
                  ? "Esperando a que la imagen esté lista…"
                  : "Descargar imagen"
              }
            >
              {selectedPiece >= 0
                ? `Descargar foto ${selectedPiece + 1}`
                : pieces.length > 0
                ? "Descargar imagen completa"
                : "Descargar imagen"}
            </a>
            {canDownload && (
              <span className="order-2 text-xs text-white/60">
                Nombre sugerido:{" "}
                <code className="text-white/80">
                  {downloadName || suggestedName}
                </code>
              </span>
            )}
          </div>
          )}

          {/* Compartir: aviso si el navegador no puede, texto sugerido del
              evento (con botón para copiarlo) y resultado del último intento. */}
          {shareMode && !showShare && !isVideo && (
            <p className="mt-3 text-sm text-amber-200">
              Este navegador no permite compartir directo. Descarga la foto y súbela desde tu galería.
            </p>
          )}
          {showShare && shareText && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/15 bg-white/5 p-3">
              <p className="flex-1 whitespace-pre-line text-sm text-white/90">{shareText}</p>
              <button
                type="button"
                onClick={copyShareText}
                className="shrink-0 rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/20"
              >
                Copiar texto
              </button>
            </div>
          )}
          {shareNote && <p className="mt-2 text-xs text-white/85">{shareNote}</p>}

          {/* Vista previa opcional (déjala comentada si quieres SOLO el botón) */}

          {/* Con `photo` y no `canDownload`: al cambiar de foto la vista previa
              no desaparece mientras se prepara el nuevo archivo. */}
          {!!photo && !loadingPhoto && (
            <div className="mt-4 w-full bg-white/5 rounded-xl p-3 border border-white/10 relative aspect-square overflow-hidden flex items-center justify-center">
              {/* Imagen o video base */}
              {kind === "video" || photo.includes(".mp4") ? (
                <video
                  src={photo}
                  className="absolute inset-0 w-full h-full object-contain rounded-lg"
                  autoPlay
                  loop
                  muted
                  playsInline
                />
              ) : (
                <img
                  src={(multiMode ? framedPreviews[effectiveSrc || ""] : framedPhoto) || photo}
                  alt="Tu imagen"
                  className="absolute inset-0 w-full h-full object-contain rounded-lg select-none"
                  draggable={false}
                />
              )}
            </div>
          )}
        </div>

        {/* Encuesta opcional del evento (admin → "Encuesta en la descarga"). */}
        {activeSurvey && event?.id && (
          <EventSurveyCard
            id="encuesta"
            eventId={event.id}
            taskId={taskIdFromQS}
            survey={activeSurvey}
          />
        )}

        {/* Layout de esquinas (`logoTopLeft`): `logoBottom` va abajo. */}
        {event && <BottomLogoBar event={event} className="mt-8 px-2" />}
      </div>
    </div>
  );
}
