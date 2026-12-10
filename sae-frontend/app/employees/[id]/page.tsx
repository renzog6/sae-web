// filepath: sae-frontend/app/employees/[id]/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Edit,
  IdCard,
  Mail,
  MapPin,
  Smartphone,
  TrendingUp,
  UserMinus,
} from "lucide-react";
import { useEmployees } from "@/lib/hooks/useEmployees";
import { useEmployeeId, useIsAdmin } from "@/lib/hooks/useEmployeeId";
import { EmployeeTerminationDialog } from "@/components/employees/employee-termination-dialog";
import { TabSkeleton } from "@/components/employees/employee-tab";
import {
  EmptyState,
  PanelCard,
  StatusBadge,
} from "@/components/treasury/treasury-ui";
import { Button } from "@/components/ui/button";
import {
  genderLabels,
  maritalLabels,
  employeeStatusLabels,
} from "@/lib/constants";
import type { Address } from "@/lib/types/shared/location";
import { formatDate, formatTenure, calcAge } from "@/lib/utils/date";
import { cn } from "@/lib/utils";

const statusTone = { ACTIVE: "success", SUSPENDED: "warning", TERMINATED: "neutral" } as const;

function formatAddress(address: Address) {
  return [
    `${address.street ?? ""} ${address.number ?? ""}`.trim(),
    address.floor && `Piso ${address.floor}`,
    address.apartment && `Depto ${address.apartment}`,
  ]
    .filter(Boolean)
    .join(", ");
}

export default function EmployeePage() {
  const id = useEmployeeId();
  const { isAdmin } = useIsAdmin();
  const [terminationDialogOpen, setTerminationDialogOpen] = useState(false);
  const { data: employee } = useEmployees().useGetById(id);

  // El layout ya muestra el error o "no encontrado"; acá sólo falta esperar los datos.
  if (!employee) return <TabSkeleton rows={6} />;

  const { person, position, category, status, hireDate, endDate } = employee;
  const address = person?.address as Address | undefined;
  const fullName = `${person?.firstName ?? ""} ${person?.lastName ?? ""}`.trim();
  const birth = person?.birthDate
    ? `${formatDate(person.birthDate)} (${calcAge(person.birthDate)} años)`
    : undefined;

  const stats = [
    { title: "Legajo", value: employee.employeeCode || `#${employee.id}`, icon: IdCard },
    { title: "Ingreso", value: formatDate(hireDate), icon: Calendar },
    {
      title: "Antigüedad",
      value: formatTenure(hireDate, status === "TERMINATED" ? endDate : undefined) || "-",
      icon: TrendingUp,
    },
  ];

  return (
    <div className="space-y-6">
      <PanelCard
        title={
          <span className="flex flex-wrap items-center gap-2 text-xl">
            {fullName}
            <StatusBadge tone={statusTone[status] ?? "neutral"}>
              {employeeStatusLabels[status] ?? status}
            </StatusBadge>
          </span>
        }
        description={position?.name ?? "Sin puesto"}
        actions={
          isAdmin && (
            <>
              <Button asChild variant="outline">
                <Link href={`/employees/${id}/edit`}>
                  <Edit className="mr-1.5 h-4 w-4" />
                  Editar
                </Link>
              </Button>
              {status !== "TERMINATED" && (
                <Button
                  variant="destructive"
                  onClick={() => setTerminationDialogOpen(true)}
                >
                  <UserMinus className="mr-1.5 h-4 w-4" />
                  Registrar baja
                </Button>
              )}
            </>
          )
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {stats.map((stat) => (
            <div key={stat.title} className="flex items-center gap-3 rounded-lg border p-4">
              <stat.icon className="h-5 w-5 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">{stat.title}</p>
                <p className="font-semibold tabular-nums">{stat.value}</p>
              </div>
            </div>
          ))}
        </div>
      </PanelCard>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <PanelCard title="Datos personales">
            <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
              <InfoField label="DNI" value={person?.dni} />
              <InfoField label="CUIL" value={person?.cuil} />
              <InfoField label="Fecha de nacimiento" value={birth} />
              <InfoField
                label="Género"
                value={person?.gender ? genderLabels[person.gender] : undefined}
              />
              <InfoField
                label="Estado civil"
                value={
                  person?.maritalStatus ? maritalLabels[person.maritalStatus] : undefined
                }
              />
            </dl>
          </PanelCard>

          <PanelCard title="Datos laborales">
            <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
              <InfoField label="Puesto" value={position?.name} />
              <InfoField label="Categoría" value={category?.name} />
              <InfoField label="Fecha de ingreso" value={formatDate(hireDate)} />
              {endDate && (
                <InfoField
                  label="Fecha de egreso"
                  value={formatDate(endDate)}
                  className="text-destructive"
                />
              )}
              <InfoField label="Legajo" value={employee.employeeCode} />
              {employee.information && (
                <InfoField
                  label="Información"
                  value={employee.information}
                  className="whitespace-pre-line"
                  wide
                />
              )}
            </dl>
          </PanelCard>
        </div>

        <div className="space-y-6">
          <PanelCard title="Contacto">
            {person?.contacts?.length ? (
              <ul className="space-y-3">
                {person.contacts.map(({ id: linkId, contact }) => {
                  const Icon = contact.type === "EMAIL" ? Mail : Smartphone;
                  return (
                    <li key={linkId} className="flex items-start gap-3">
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <p className="break-all text-sm font-medium">{contact.value}</p>
                        <p className="text-xs text-muted-foreground">
                          {contact.label || contact.type}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState>Sin datos de contacto.</EmptyState>
            )}
          </PanelCard>

          <PanelCard title="Domicilio">
            {address ? (
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">{formatAddress(address)}</p>
                  <p className="text-xs text-muted-foreground">
                    {[address.city?.name, address.city?.province?.name]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
              </div>
            ) : (
              <EmptyState>Domicilio no registrado.</EmptyState>
            )}
          </PanelCard>
        </div>
      </div>

      {isAdmin && (
        <EmployeeTerminationDialog
          open={terminationDialogOpen}
          onOpenChange={setTerminationDialogOpen}
          employeeId={employee.id}
          employeeName={fullName}
          hireDate={hireDate}
        />
      )}
    </div>
  );
}

function InfoField({
  label,
  value,
  className,
  wide,
}: {
  label: string;
  value?: string | number | null;
  className?: string;
  /** Ocupa las dos columnas */
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-sm font-medium", className)}>
        {value || <span className="font-normal text-muted-foreground">No especificado</span>}
      </dd>
    </div>
  );
}
