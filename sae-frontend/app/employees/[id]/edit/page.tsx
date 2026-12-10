// filepath: sae-frontend/app/employees/[id]/edit/page.tsx
"use client";

import { EmployeeEditForm } from "@/components/forms/employee-edit-form";
import { AdminOnlyState, TabSkeleton } from "@/components/employees/employee-tab";
import {
  useEmployees,
  useEmployeeCategories,
  useEmployeePositions,
} from "@/lib/hooks/useEmployees";
import { useEmployeeId, useIsAdmin } from "@/lib/hooks/useEmployeeId";

export default function EmployeeEditPage() {
  const id = useEmployeeId();
  const { isAdmin, isLoading: sessionLoading } = useIsAdmin();
  const { data: employee } = useEmployees().useGetById(id);
  const { data: categoriesData } = useEmployeeCategories().useGetAllNoLimit();
  const { data: positionsData } = useEmployeePositions().useGetAllNoLimit();

  if (sessionLoading || !employee) return <TabSkeleton rows={6} />;
  if (!isAdmin) return <AdminOnlyState what="La edición del empleado" />;

  return (
    <EmployeeEditForm
      employee={employee}
      categories={categoriesData?.data ?? []}
      positions={positionsData?.data ?? []}
    />
  );
}
