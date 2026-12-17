// filepath: sae-frontend/app/equipments/[id]/edit/page.tsx
"use client";

import { useParams, useRouter } from "next/navigation";
import { useEquipments } from "@/lib/hooks/useEquipments";
import { EquipmentForm } from "@/components/forms/equipment-form";
import { EntityFormLayout } from "@/components/entities/entity-form-layout";
import { FuelType } from "@/lib/types/shared/enums";

export default function EquipmentEditPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { useGetById } = useEquipments();
  // El layout muestra la carga y el "no encontrado"; acá el dato ya está en caché.
  const { data: equipment } = useGetById(Number(params?.id));
  if (!equipment) return null;

  const detailHref = `/equipments/${equipment.id}`;

  const defaultValues = {
    id: equipment.id,
    internalCode: equipment.internalCode || "",
    name: equipment.name || "",
    description: equipment.description || "",
    observation: equipment.observation || "",
    year: equipment.year || undefined,
    licensePlate: equipment.licensePlate || "",
    chassis: equipment.chassis || "",
    engine: equipment.engine || "",
    color: equipment.color || "",
    fuelType: equipment.fuelType || FuelType.NONE,
    status: equipment.status,
    // Antes caía siempre en 1 (company no venía en la respuesta) y movía el
    // equipo de empresa al guardar.
    companyId: equipment.companyId ?? equipment.company?.id ?? undefined,
    categoryId: equipment.category?.id,
    typeId: equipment.type?.id,
    modelId: equipment.model?.id,
    versionId: equipment.versionId ?? undefined,
  };

  return (
    <EntityFormLayout
      title="Editar equipo"
      description="Modificá la información del equipo."
      backHref={detailHref}
    >
      {/* EquipmentForm guarda y avisa por su cuenta: acá sólo se navega. */}
      <EquipmentForm
        defaultValues={defaultValues}
        isEdit
        currentCompanyName={equipment.company?.name}
        onSuccess={() => router.push(detailHref)}
        onCancel={() => router.push(detailHref)}
      />
    </EntityFormLayout>
  );
}
