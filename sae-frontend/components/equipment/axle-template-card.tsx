// filepath: sae-frontend/components/equipment/axle-template-card.tsx
"use client";

import React, { useMemo } from "react";
import { CheckCircle2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  ChassisAxleDiagram,
  chassisFromTemplate,
} from "@/components/tire/chassis-axle-diagram";
import type { AxleTemplate } from "@/lib/types/domain/axle-template";
import { isSpareAxle } from "@/lib/utils/axle-layout";

/** Ruedas de la plantilla, sin contar los auxilios. */
export function templateWheelCount(template: Pick<AxleTemplate, "axles">) {
  return template.axles
    .filter((a) => !isSpareAxle(a.axleType))
    .reduce((acc, a) => acc + a.positions.length, 0);
}

export function templateSpareCount(template: Pick<AxleTemplate, "axles">) {
  return template.axles
    .filter((a) => isSpareAxle(a.axleType))
    .reduce((acc, a) => acc + a.positions.length, 0);
}

interface Props {
  template: AxleTemplate;
  selected?: boolean;
  suggested?: boolean;
  onSelect?: () => void;
  /** Acciones (botones) al pie de la tarjeta */
  actions?: React.ReactNode;
}

export const AxleTemplateCard: React.FC<Props> = ({
  template,
  selected = false,
  suggested = false,
  onSelect,
  actions,
}) => {
  const chassis = useMemo(() => chassisFromTemplate(template), [template]);
  const wheels = templateWheelCount(template);
  const spares = templateSpareCount(template);
  const axleCount = template.axles.filter((a) => !isSpareAxle(a.axleType)).length;
  const inactive = !template.isActive || !!template.deletedAt;

  const body = (
    <>
      <div className="flex h-36 items-center justify-center rounded-lg bg-gray-50 px-3">
        <ChassisAxleDiagram axles={chassis} size="sm" />
      </div>
      <div className="mt-3 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold leading-snug text-gray-900">
            {template.name}
          </h3>
          {selected && (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary" className="text-[11px]">
            {axleCount} ejes · {wheels} ruedas
            {spares > 0 && ` · ${spares} aux.`}
          </Badge>
          {template.equipmentType && (
            <Badge variant="outline" className="text-[11px]">
              {template.equipmentType.name}
            </Badge>
          )}
          {suggested && (
            <Badge className="gap-1 bg-emerald-600 text-[11px] text-white hover:bg-emerald-600">
              <Sparkles className="h-3 w-3" />
              Sugerida
            </Badge>
          )}
          {inactive && (
            <Badge variant="outline" className="text-[11px] text-gray-500">
              {template.deletedAt ? "Eliminada" : "Inactiva"}
            </Badge>
          )}
        </div>
        {template.code && (
          <p className="font-mono text-[11px] text-gray-400">{template.code}</p>
        )}
      </div>
    </>
  );

  const cardClass = cn(
    "flex flex-col rounded-xl border bg-white p-3 text-left shadow-sm transition",
    selected
      ? "border-emerald-500 ring-2 ring-emerald-500/30"
      : "border-gray-200",
    inactive && "opacity-60"
  );

  if (onSelect) {
    return (
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className={cn(
          cardClass,
          "hover:border-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        )}
      >
        {body}
      </button>
    );
  }

  return (
    <div className={cardClass}>
      {body}
      {actions && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t pt-3">
          {actions}
        </div>
      )}
    </div>
  );
};
