// filepath: sae-frontend/app/equipments/[id]/page.tsx
"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useIsAdmin } from "@/lib/hooks/useEmployeeId";
import { EquipmentOwnershipCard } from "@/components/equipment/equipment-ownership-card";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useEquipments } from "@/lib/hooks/useEquipments";
import { fuelTypeLabels } from "@/lib/constants";
import { formatDate } from "@/lib/utils/date";
import { formatText } from "@/lib/utils/format";
import { isSpareAxle } from "@/lib/utils/axle-layout";
import { cn } from "@/lib/utils";

/** Par etiqueta/valor; muestra "—" si no hay valor, así la grilla no salta. */
function Field({
  label,
  children,
  mono,
}: {
  label: string;
  children?: ReactNode;
  mono?: boolean;
}) {
  const empty =
    children === null ||
    children === undefined ||
    (typeof children === "string" && children.trim() === "");
  return (
    <div className="space-y-1">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "text-sm break-words",
          mono && "font-mono",
          empty && "text-muted-foreground"
        )}
      >
        {empty ? formatText(null) : children}
      </dd>
    </div>
  );
}

function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">{children}</dl>
      </CardContent>
    </Card>
  );
}

export default function EquipmentDetailPage() {
  const params = useParams<{ id: string }>();
  const { useGetById } = useEquipments();
  // El layout ya cargó el equipo: esto sale de la caché de TanStack Query.
  const { data: equipment } = useGetById(Number(params?.id));
  const { isAdmin } = useIsAdmin();
  if (!equipment) return null;

  const axles = equipment.EquipmentAxle ?? [];
  const rollingAxles = axles.filter((a) => !isSpareAxle(a.axleType));
  const wheelCount = rollingAxles.reduce(
    (n, a) => n + (a.tirePositions?.length ?? a.wheelCount ?? 0),
    0
  );
  const spareCount = axles
    .filter((a) => isSpareAxle(a.axleType))
    .reduce((n, a) => n + (a.tirePositions?.length ?? a.wheelCount ?? 0), 0);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Section title="General">
        <Field label="Código interno" mono>
          {equipment.internalCode}
        </Field>
        <Field label="Nombre">{equipment.name}</Field>
        <Field label="Año">{equipment.year}</Field>
        <Field label="Color">{equipment.color}</Field>
        <Field label="Combustible">
          {equipment.fuelType ? fuelTypeLabels[equipment.fuelType] : null}
        </Field>
        <Field label="Titular">{equipment.company?.name}</Field>
      </Section>

      <Section title="Clasificación">
        <Field label="Categoría">{equipment.category?.name}</Field>
        <Field label="Tipo">{equipment.type?.name}</Field>
        <Field label="Marca">{equipment.model?.brand?.name}</Field>
        <Field label="Modelo">{equipment.model?.name}</Field>
        <Field label="Versión">{equipment.version?.name}</Field>
      </Section>

      <Section title="Identificación">
        <Field label="Patente" mono>
          {equipment.licensePlate}
        </Field>
        <Field label="Chasis" mono>
          {equipment.chassis}
        </Field>
        <Field label="Motor" mono>
          {equipment.engine}
        </Field>
      </Section>

      <Section
        title="Ejes y ruedas"
        action={
          <Button asChild variant="ghost" size="sm">
            <Link href={`/equipments/${equipment.id}/axle-configurator`}>
              Configurar
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        }
      >
        <Field label="Ejes">
          {rollingAxles.length ? String(rollingAxles.length) : null}
        </Field>
        <Field label="Ruedas">{wheelCount ? String(wheelCount) : null}</Field>
        <Field label="Auxilios">{spareCount ? String(spareCount) : null}</Field>
        <Field label="Plantilla">{equipment.axleTemplate?.name}</Field>
      </Section>

      <EquipmentOwnershipCard
        equipmentId={equipment.id}
        currentCompanyId={equipment.companyId}
        isAdmin={isAdmin}
      />

      <Section title="Notas" className="lg:col-span-2">
        <Field label="Descripción">
          {equipment.description && (
            <span className="whitespace-pre-line">{equipment.description}</span>
          )}
        </Field>
        <Field label="Observaciones">
          {equipment.observation && (
            <span className="whitespace-pre-line">{equipment.observation}</span>
          )}
        </Field>
        <Field label="Alta">{formatDate(equipment.createdAt)}</Field>
        <Field label="Última modificación">
          {formatDate(equipment.updatedAt)}
        </Field>
      </Section>
    </div>
  );
}
