/* eslint-disable @next/next/no-img-element */
"use client";

import React from "react";

/**
 * Marco de cada foto de una cuadrícula (`event.gridPieceFrameImage`), en
 * pantalla: una copia del PNG estirada sobre cada una de las cols×rows celdas.
 * Ocupa toda la caja del padre (absolute inset-0), que debe ser el rectángulo
 * exacto de la imagen — en GridAssembleImage / GridPiecePicker, el mismo
 * `rectStyle` de container query que ubica las piezas. Para un panel suelto,
 * cols = rows = 1.
 *
 * Las descargas lo "queman" en el archivo con `drawCellFrames`
 * (composeFramedImage.ts), con la misma geometría.
 */
export default function GridCellFrames({
  src,
  cols = 1,
  rows = 1,
  className = "",
  style,
}: {
  src: string;
  cols?: number;
  rows?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`absolute inset-0 pointer-events-none ${className}`} style={style} aria-hidden>
      {Array.from({ length: cols * rows }, (_, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        return (
          <img
            key={i}
            src={src}
            alt=""
            draggable={false}
            className="absolute select-none"
            style={{
              left: `${(c / cols) * 100}%`,
              top: `${(r / rows) * 100}%`,
              width: `${100 / cols}%`,
              height: `${100 / rows}%`,
              objectFit: "fill",
            }}
          />
        );
      })}
    </div>
  );
}
