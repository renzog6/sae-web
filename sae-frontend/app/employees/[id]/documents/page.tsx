// filepath: sae-frontend/app/employees/[id]/documents/page.tsx
"use client";

import { EntityDocuments } from "@/components/documents/entity-documents";
import { useEmployeeId } from "@/lib/hooks/useEmployeeId";

export default function EmployeeDocumentsPage() {
  const id = useEmployeeId();

  return (
    <EntityDocuments
      entityType="EMPLOYEE"
      entityId={id}
      description="Archivos del legajo del empleado."
      emptyText="Todavía no hay documentos en el legajo."
      descriptionPlaceholder="Por ejemplo: DNI frente y dorso"
    />
  );
}
