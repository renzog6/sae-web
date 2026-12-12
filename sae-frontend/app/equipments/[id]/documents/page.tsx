// filepath: sae-frontend/app/equipments/[id]/documents/page.tsx
"use client";

import { useParams } from "next/navigation";
import {
  EQUIPMENT_DOCUMENT_CATEGORIES,
  EntityDocuments,
} from "@/components/documents/entity-documents";

export default function EquipmentDocumentsPage() {
  const params = useParams<{ id: string }>();
  const equipmentId = Number(params?.id);

  return (
    <EntityDocuments
      entityType="EQUIPMENT"
      entityId={equipmentId}
      description="Título, facturas de compra y venta, fotos, seguro, VTV y otros archivos del equipo."
      emptyText="Todavía no hay documentos del equipo."
      categories={EQUIPMENT_DOCUMENT_CATEGORIES}
      defaultCategory="OTHER"
      descriptionPlaceholder="Por ejemplo: Factura 0001-00012345"
      photoGallery
    />
  );
}
