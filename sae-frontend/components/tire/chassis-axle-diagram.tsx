// filepath: sae-frontend/components/tire/chassis-axle-diagram.tsx
"use client";

import React, { useMemo } from "react";
import { ChevronUp, LifeBuoy, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { axleTypeLabels } from "@/lib/constants/tire.constants";
import { AxleType } from "@/lib/types/shared/enums";
import {
  isSpareAxle,
  isSparePositionKey,
  slotShortLabel,
  slotSideOf,
  sortSlots,
} from "@/lib/utils/axle-layout";
import type { EquipmentAxle } from "@/lib/types/domain/equipment";
import type { TirePositionConfig } from "@/lib/types/domain/tire";
import type { AxleTemplate } from "@/lib/types/domain/axle-template";

// ───────────────────────── Modelo de entrada ─────────────────────────

export interface ChassisSlot {
  /** Identificador estable (id de TirePositionConfig o de la plantilla) */
  id: number | string;
  positionKey: string;
  positionNumber?: number | null;
  side: string;
  isDual: boolean;
}

export interface ChassisAxle {
  id: number | string;
  order: number;
  axleType: AxleType | string;
  description?: string | null;
  /** Medida de neumático del eje (p. ej. "265/65R17") */
  tireSize?: string | null;
  slots: ChassisSlot[];
}

/** Estado operativo de una posición (vista de asignaciones). */
export interface ChassisSlotState {
  mounted: boolean;
  /** Texto bajo la rueda (p. ej. serialNumber) */
  label?: string;
  /** Líneas del tooltip (medida, marca, km…) */
  details?: string[];
  /** Color de la franja inferior: ok (verde), warn (ámbar), bad (rojo) */
  health?: "ok" | "warn" | "bad";
}

/** Adapta ejes + posiciones de un equipo al modelo del diagrama. */
export function chassisFromEquipment(
  axles: EquipmentAxle[],
  positions: TirePositionConfig[]
): ChassisAxle[] {
  return [...axles]
    .sort((a, b) => a.order - b.order || a.id - b.id)
    .map((axle) => ({
      id: axle.id,
      order: axle.order,
      axleType: axle.axleType,
      description: axle.description,
      tireSize: axle.tireSize?.mainCode ?? null,
      slots: positions
        .filter((p) => p.axleId === axle.id)
        .map((p) => ({
          id: p.id,
          positionKey: p.positionKey,
          positionNumber: p.positionNumber,
          side: p.side,
          isDual: p.isDual,
        })),
    }));
}

/** Adapta una plantilla al modelo del diagrama. */
export function chassisFromTemplate(
  template: Pick<AxleTemplate, "axles">
): ChassisAxle[] {
  return [...template.axles]
    .sort((a, b) => a.order - b.order)
    .map((axle) => ({
      id: `t-${axle.id ?? axle.order}`,
      order: axle.order,
      axleType: axle.axleType,
      description: axle.description,
      tireSize: axle.tireSize?.mainCode ?? null,
      slots: axle.positions.map((p, i) => ({
        id: `t-${axle.order}-${p.id ?? i}`,
        positionKey: p.positionKey,
        positionNumber: p.positionNumber,
        side: p.side,
        isDual: p.isDual,
      })),
    }));
}

// ───────────────────────── Estilos por tipo de eje ─────────────────────────

const AXLE_STYLES: Record<string, { bar: string; badge: string }> = {
  [AxleType.FRONT]: {
    bar: "bg-amber-400",
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  [AxleType.DRIVE]: {
    bar: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  [AxleType.TRAILER]: {
    bar: "bg-sky-500",
    badge: "bg-sky-50 text-sky-700 ring-sky-200",
  },
  [AxleType.TAG]: {
    bar: "bg-slate-400",
    badge: "bg-slate-50 text-slate-700 ring-slate-200",
  },
  [AxleType.SPARE]: {
    bar: "bg-violet-400",
    badge: "bg-violet-50 text-violet-700 ring-violet-200",
  },
};

const HEALTH_STRIPE = {
  ok: "fill-emerald-500",
  warn: "fill-amber-400",
  bad: "fill-red-500",
} as const;

const SIZES = {
  sm: { w: 14, h: 26, gap: "gap-0.5", hub: "w-6", row: "py-1.5", text: false },
  md: { w: 30, h: 56, gap: "gap-1", hub: "w-16", row: "py-3", text: true },
} as const;

// ───────────────────────── Rueda (SVG top-down) ─────────────────────────

interface WheelProps {
  slot: ChassisSlot;
  size: keyof typeof SIZES;
  state?: ChassisSlotState;
  operational: boolean;
  selected: boolean;
  tilt: number;
  onClick?: () => void;
}

const Wheel: React.FC<WheelProps> = ({
  slot,
  size,
  state,
  operational,
  selected,
  tilt,
  onClick,
}) => {
  const { w, h, text } = SIZES[size];
  const empty = operational && !state?.mounted;
  const spare = isSparePositionKey(slot.positionKey);
  const number =
    spare || slot.positionNumber != null ? slotShortLabel(slot) : undefined;
  const stripe = state?.mounted
    ? HEALTH_STRIPE[state.health ?? "ok"]
    : operational
      ? "fill-transparent"
      : "fill-gray-500";
  const grooves = 5;

  const svg = (
    <svg
      width={w}
      height={h}
      viewBox="0 0 30 56"
      aria-hidden
      style={{ transform: tilt ? `rotate(${tilt}deg)` : undefined }}
      className="transition-transform"
    >
      <rect
        x="1"
        y="1"
        width="28"
        height="54"
        rx="7"
        className={cn(
          empty
            ? "fill-gray-50 stroke-gray-300"
            : "fill-gray-800 stroke-gray-900"
        )}
        strokeWidth="1.5"
        strokeDasharray={empty ? "4 3" : undefined}
      />
      {!empty &&
        Array.from({ length: grooves }).map((_, i) => {
          const y = 8 + i * 8.5;
          return (
            <path
              key={i}
              d={`M5 ${y} l5 3 l5 -3 l5 3 l5 -3`}
              className="stroke-gray-600"
              strokeWidth="1.4"
              fill="none"
            />
          );
        })}
      <rect x="4" y="49" width="22" height="4" rx="2" className={stripe} />
      {text && number !== undefined && (
        <text
          x="15"
          y="30"
          textAnchor="middle"
          dominantBaseline="middle"
          className={cn(
            "font-semibold",
            empty ? "fill-gray-400" : "fill-white"
          )}
          style={{ fontSize: spare ? 10 : 12 }}
        >
          {number}
        </text>
      )}
    </svg>
  );

  const caption = text ? (
    <span
      className={cn(
        "mt-1 max-w-[4.5rem] truncate text-center leading-tight",
        state?.mounted
          ? "font-mono text-[11px] font-semibold text-gray-800"
          : "text-[10px] text-gray-400"
      )}
    >
      {state?.mounted ? state.label : slot.positionKey}
    </span>
  ) : null;

  const content = (
    <span className="flex flex-col items-center">
      <span
        className={cn(
          "rounded-lg p-0.5",
          selected && "ring-2 ring-emerald-600 ring-offset-2"
        )}
      >
        {svg}
      </span>
      {caption}
    </span>
  );

  if (!onClick) {
    return (
      <span title={`${number ?? ""} ${slot.positionKey}`.trim()}>
        {content}
      </span>
    );
  }

  const tooltipLines = [
    spare
      ? `Auxilio ${number} · ${slot.positionKey}`
      : `Pos. ${number ?? "-"} · ${slot.positionKey}${slot.isDual ? " (dual)" : ""}`,
    ...(state?.mounted ? state.details ?? [] : ["Sin asignar"]),
  ];

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-pressed={selected}
          aria-label={tooltipLines.join(", ")}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 hover:opacity-90"
        >
          {content}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">
        <div className="space-y-0.5 text-xs">
          {tooltipLines.map((line, i) => (
            <div key={i} className={i === 0 ? "font-semibold" : undefined}>
              {line}
            </div>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  );
};

// ───────────────────────── Diagrama ─────────────────────────

interface Props {
  axles: ChassisAxle[];
  /** "preview": plantilla/configuración; "operational": neumáticos montados */
  mode?: "preview" | "operational";
  size?: keyof typeof SIZES;
  selectedSlotId?: number | string | null;
  onSelectSlot?: (slotId: number | string) => void;
  getSlotState?: (slot: ChassisSlot) => ChassisSlotState | undefined;
  showLabels?: boolean;
  isLoading?: boolean;
  emptyMessage?: string;
  className?: string;
}

export const ChassisAxleDiagram: React.FC<Props> = ({
  axles,
  mode = "preview",
  size = "md",
  selectedSlotId = null,
  onSelectSlot,
  getSlotState,
  showLabels = size === "md",
  isLoading = false,
  emptyMessage = "No hay ejes configurados",
  className,
}) => {
  // Los auxilios no van sobre el chasis: se dibujan aparte, detrás
  const spareSlots = useMemo(
    () =>
      sortSlots(
        axles.filter((a) => isSpareAxle(a.axleType)).flatMap((a) => a.slots)
      ),
    [axles]
  );
  const spareAxle = axles.find((a) => isSpareAxle(a.axleType));

  const rows = useMemo(
    () =>
      axles.filter((a) => !isSpareAxle(a.axleType)).map((axle) => {
        const sorted = sortSlots(axle.slots);
        return {
          axle,
          left: sorted.filter((s) => slotSideOf(s) === "LEFT"),
          right: sorted.filter((s) => slotSideOf(s) === "RIGHT"),
        };
      }),
    [axles]
  );

  const totalWheels = useMemo(
    () => rows.reduce((acc, r) => acc + r.axle.slots.length, 0),
    [rows]
  );

  if (isLoading) {
    return (
      <div className={cn("rounded-xl border p-6", className)}>
        <div className="mx-auto h-72 w-48 animate-pulse rounded-lg bg-gray-100" />
      </div>
    );
  }

  if (axles.length === 0) {
    return (
      <div
        className={cn(
          "rounded-xl border border-dashed py-10 text-center text-muted-foreground",
          className
        )}
      >
        <Settings className="mx-auto mb-3 h-10 w-10 opacity-50" />
        <p className="text-sm">{emptyMessage}</p>
      </div>
    );
  }

  const sz = SIZES[size];
  const operational = mode === "operational";

  return (
    <TooltipProvider delayDuration={150}>
      <div
        className={cn(
          size === "md" &&
            "rounded-xl border border-gray-200 bg-white p-6 shadow-sm",
          className
        )}
        role="group"
        aria-label={`Diagrama de chasis: ${rows.length} ejes, ${totalWheels} ruedas${
          spareSlots.length ? `, ${spareSlots.length} auxilio(s)` : ""
        }`}
      >
        {size === "md" && (
          <div className="mb-2 flex flex-col items-center text-[10px] font-semibold uppercase tracking-widest text-gray-400">
            <ChevronUp className="h-4 w-4" />
            Frente
          </div>
        )}

        <div className="relative">
          {/* Larguero / chasis central */}
          <div
            className={cn(
              "absolute left-1/2 -translate-x-1/2 rounded-full border-gray-300 bg-gray-100",
              size === "md" ? "top-3 bottom-3 w-3.5 border-2" : "top-1 bottom-1 w-1.5 border"
            )}
          />

          <div className={cn("relative", size === "md" ? "space-y-4" : "space-y-1")}>
            {rows.map(({ axle, left, right }) => {
              const style = AXLE_STYLES[axle.axleType] ?? AXLE_STYLES[AxleType.TAG];
              const tilt = axle.axleType === AxleType.FRONT ? 6 : 0;
              const label = `Eje ${axle.order} · ${
                axleTypeLabels[axle.axleType as AxleType] ?? axle.axleType
              }${left.some((s) => s.isDual) ? " dual" : ""}`;

              const renderSide = (slots: ChassisSlot[], side: "L" | "R") => (
                <div
                  className={cn(
                    "flex items-start",
                    sz.gap,
                    side === "L" ? "justify-end" : "justify-start"
                  )}
                >
                  {slots.map((slot) => (
                    <Wheel
                      key={slot.id}
                      slot={slot}
                      size={size}
                      operational={operational}
                      state={getSlotState?.(slot)}
                      selected={selectedSlotId === slot.id}
                      tilt={side === "L" ? -tilt : tilt}
                      onClick={
                        onSelectSlot ? () => onSelectSlot(slot.id) : undefined
                      }
                    />
                  ))}
                </div>
              );

              return (
                <div key={axle.id} className={cn("relative", sz.row)}>
                  {showLabels && (
                    <div className="mb-1 flex justify-center">
                      <span
                        className={cn(
                          "relative z-10 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1",
                          style.badge
                        )}
                      >
                        {label}
                        {axle.tireSize && (
                          <span className="ml-1 font-mono font-semibold">
                            · {axle.tireSize}
                          </span>
                        )}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-center">
                  <div className="relative inline-grid grid-cols-[auto_auto_auto] items-start">
                    {/* Barra del eje, detrás de las ruedas */}
                    <div
                      className={cn(
                        "absolute left-2 right-2 rounded-full",
                        style.bar,
                        size === "md" ? "h-1.5" : "h-1"
                      )}
                      style={{ top: sz.h / 2 + 2 - (size === "md" ? 3 : 2) }}
                    />
                    <div className="relative">{renderSide(left, "L")}</div>
                    <div className={sz.hub} />
                    <div className="relative">{renderSide(right, "R")}</div>
                  </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {spareSlots.length > 0 && (
          <div
            className={cn(
              "mx-auto flex w-fit flex-col items-center rounded-lg border border-dashed border-violet-300 bg-violet-50/40",
              size === "md" ? "mt-4 px-4 pb-2 pt-1.5" : "mt-1 px-1.5 py-1"
            )}
          >
            {showLabels && (
              <span className="mb-1 flex items-center gap-1 text-[10px] font-medium text-violet-700">
                <LifeBuoy className="h-3 w-3" />
                Auxilio{spareSlots.length > 1 ? "s" : ""}
                {spareAxle?.tireSize && (
                  <span className="font-mono font-semibold">
                    · {spareAxle.tireSize}
                  </span>
                )}
              </span>
            )}
            <div className={cn("flex items-start", sz.gap, size === "md" && "gap-3")}>
              {spareSlots.map((slot) => (
                <Wheel
                  key={slot.id}
                  slot={slot}
                  size={size}
                  operational={operational}
                  state={getSlotState?.(slot)}
                  selected={selectedSlotId === slot.id}
                  tilt={0}
                  onClick={
                    onSelectSlot ? () => onSelectSlot(slot.id) : undefined
                  }
                />
              ))}
            </div>
          </div>
        )}

        {size === "md" && operational && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[11px] text-gray-500">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-4 rounded-sm bg-emerald-500" />
              Montado
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm border border-dashed border-gray-400" />
              Libre
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm ring-2 ring-emerald-600" />
              Seleccionado
            </span>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
};
