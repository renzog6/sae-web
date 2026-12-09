// filepath: sae-frontend/components/data-table/simple-table.tsx
"use client";

import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SimpleTableHeader =
  | string
  | {
      label: ReactNode;
      align?: "left" | "center" | "right";
      className?: string;
      /** Nombre para lectores de pantalla cuando `label` está vacío. */
      srLabel?: string;
    };

const ALIGN = {
  left: "text-left",
  center: "text-center",
  right: "text-right",
} as const;

interface SimpleTableProps {
  headers: SimpleTableHeader[];
  /** Filas (`<SimpleRow>` o `<tr>`) con celdas `<SimpleCell>`. */
  children: ReactNode;
  /** Filas de totales, debajo del cuerpo. */
  footer?: ReactNode;
  /** Alto máximo con encabezado fijo, p. ej. "60vh". */
  maxHeight?: string;
  /** Ancho mínimo antes de pasar a scroll horizontal. */
  minWidth?: number;
  className?: string;
  /** Tamaño de letra: `sm` (por defecto) o `xs` para tablas densas en diálogos. */
  size?: "sm" | "xs";
}

/**
 * Tabla sin estado con el mismo aspecto que `DataTable`, para vistas con
 * totales, saldos acumulados, agrupaciones o edición en línea, donde ordenar o
 * paginar no tiene sentido. Los listados usan `DataTable`.
 */
export function SimpleTable({
  headers,
  children,
  footer,
  maxHeight,
  minWidth = 640,
  className,
  size = "sm",
}: SimpleTableProps) {
  return (
    <div
      className={cn("relative overflow-auto rounded-md border bg-card", className)}
      style={maxHeight ? { maxHeight } : undefined}
    >
      <table
        className={cn(
          "w-full caption-bottom",
          size === "xs" ? "text-xs" : "text-sm",
          "[&_tbody_tr]:border-b [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-muted/50 [&_tbody_tr:last-child]:border-0",
        )}
        style={{ minWidth }}
      >
        <thead className="sticky top-0 z-10 bg-muted/60 backdrop-blur supports-[backdrop-filter]:bg-muted/60">
          <tr className="border-b">
            {headers.map((header, index) => {
              const spec = typeof header === "string" ? { label: header } : header;
              return (
                <th
                  key={index}
                  scope="col"
                  className={cn(
                    "h-10 whitespace-nowrap px-3 text-left align-middle text-xs font-medium text-muted-foreground",
                    spec.align && ALIGN[spec.align],
                    spec.className,
                  )}
                >
                  {spec.label}
                  {spec.srLabel && <span className="sr-only">{spec.srLabel}</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>{children}</tbody>
        {footer && (
          <tfoot className="border-t bg-muted/40 font-medium">{footer}</tfoot>
        )}
      </table>
    </div>
  );
}

export function SimpleRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={className} {...props} />;
}

export function SimpleCell({
  className,
  align,
  ...props
}: ComponentProps<"td"> & { align?: "left" | "center" | "right" }) {
  return (
    <td
      className={cn(
        "px-3 py-2 align-middle",
        align && ALIGN[align],
        align === "right" && "tabular-nums",
        className,
      )}
      {...props}
    />
  );
}
