// filepath: sae-frontend/components/forms/employee-edit-form.tsx
"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, SquarePen } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { OwnCompanySelect } from "@/components/forms/own-company-select";
import { EmptyState, PanelCard } from "@/components/treasury/treasury-ui";
import { AddressDialog } from "@/components/addresses/address-dialog";
import { ContactDialog } from "@/components/contacts/contact-dialog";

import {
  invalidateEmployeeDetail,
  useUpdateEmployeeApplication,
} from "@/lib/hooks/useEmployees";
import {
  type Employee,
  EmployeeStatus,
  Gender,
  MaritalStatus,
} from "@/lib/types/domain/employee";
import { employeeStatusLabels, genderLabels, maritalLabels } from "@/lib/constants";
import {
  employeeToUpdateForm,
  updateEmployeeSchema,
  type UpdateEmployeeFormData,
  type UpdateEmployeeFormInput,
} from "@/lib/validations/employee";
import {
  personToUpdateForm,
  updatePersonSchema,
  type UpdatePersonFormInput,
  type UpdatePersonFormData,
} from "@/lib/validations/person";
import type { AddressFormData } from "@/lib/validations/location";
import type { ContactFormData } from "@/lib/validations/contact";
import { useAddresses } from "@/lib/hooks/useLocations";
import { useContacts } from "@/lib/hooks/useContacts";
import type { Address } from "@/lib/types/shared/location";
import type { Contact } from "@/lib/types/domain/contact";
import { toDateInput } from "@/lib/utils/date";

interface EmployeeEditFormProps {
  employee: Employee;
  categories: { id: number; name: string }[];
  positions: { id: number; name: string }[];
}

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Intentá nuevamente.";

/** "YYYY-MM-DD" del input de fecha a ISO; undefined si se borró. */
const dateInputToIso = (value: string) =>
  value ? new Date(value).toISOString() : undefined;

function formatAddress(addr: Address) {
  return [
    addr.reference && `${addr.reference}:`,
    `${addr.street ?? ""} ${addr.number ?? ""}`.trim(),
    addr.floor && `piso ${addr.floor}`,
    addr.apartment && `depto ${addr.apartment}`,
    addr.city?.name &&
      `— ${addr.city.name}${addr.city.postalCode ? ` (${addr.city.postalCode})` : ""}`,
    addr.city?.province?.name && `, ${addr.city.province.name}`,
  ]
    .filter(Boolean)
    .join(" ");
}

export function EmployeeEditForm({
  employee,
  categories,
  positions,
}: EmployeeEditFormProps) {
  const queryClient = useQueryClient();
  const employeeId = employee.id;
  const personId = employee.personId;
  // Una mutación por formulario, para que cada botón muestre su propio estado.
  const updatePerson = useUpdateEmployeeApplication();
  const updateEmployee = useUpdateEmployeeApplication();

  // ─── Direcciones y contactos ────────────────────────────────────────────
  const addresses = useAddresses();
  const { data: personAddresses } = addresses.useByPerson(personId ?? 0);
  const createAddress = addresses.useCreate();
  const updateAddress = addresses.useUpdate();
  const deleteAddress = addresses.useDelete();
  const [addressOpen, setAddressOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | undefined>();

  const contacts = useContacts();
  const { data: personContacts } = contacts.useByPerson(personId);
  const createContact = contacts.useCreate();
  const updateContact = contacts.useUpdate();
  const deleteContact = contacts.useDelete();
  const [contactOpen, setContactOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | undefined>();

  const displayAddresses: Address[] =
    personAddresses ?? (employee.person?.address ? [employee.person.address] : []);

  /** Callbacks de las mutaciones de dirección y contacto: refrescan la persona y el detalle. */
  const relatedCallbacks = (kind: "addresses" | "contacts", success: string) => ({
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [kind, "byPerson", personId] });
      invalidateEmployeeDetail(queryClient, employeeId);
      toast.success(success);
    },
    onError: (error: unknown) =>
      toast.error("No se pudieron guardar los cambios", {
        description: errorMessage(error),
      }),
  });

  // ─── Datos laborales ────────────────────────────────────────────────────
  const employeeDefaults = useMemo(() => {
    const base = employeeToUpdateForm(employee);
    return {
      companyId: base.companyId,
      employeeCode: base.employeeCode,
      information: base.information,
      status: base.status ?? EmployeeStatus.ACTIVE,
      hireDate: base.hireDate,
      categoryId: base.categoryId,
      positionId: base.positionId,
      personId: base.personId,
    } as UpdateEmployeeFormData;
  }, [employee]);

  const form = useForm<UpdateEmployeeFormInput>({
    resolver: zodResolver(updateEmployeeSchema),
    values: employeeDefaults,
  });

  function handleSubmit(data: UpdateEmployeeFormInput) {
    updateEmployee.mutate(
      {
        id: employeeId,
        data: {
          personData: {},
          employeeData: data as unknown as UpdateEmployeeFormData,
        },
      },
      {
        onSuccess: () => toast.success("Datos laborales guardados"),
        onError: (error) =>
          toast.error("No se pudieron guardar los datos laborales", {
            description: errorMessage(error),
          }),
      },
    );
  }

  // ─── Datos personales ───────────────────────────────────────────────────
  const personDefaults = useMemo(
    () => (employee.person ? personToUpdateForm(employee.person) : undefined),
    [employee.person],
  );

  const personForm = useForm<UpdatePersonFormInput>({
    resolver: zodResolver(updatePersonSchema),
    values: personDefaults,
  });

  function handlePersonSubmit(data: UpdatePersonFormInput) {
    updatePerson.mutate(
      {
        id: employeeId,
        data: {
          personData: data as unknown as UpdatePersonFormData,
          employeeData: {},
        },
      },
      {
        onSuccess: () => toast.success("Datos personales guardados"),
        onError: (error) =>
          toast.error("No se pudieron guardar los datos personales", {
            description: errorMessage(error),
          }),
      },
    );
  }

  return (
    <div className="space-y-6">
      <PanelCard title="Datos personales">
        <Form {...personForm}>
          <form
            onSubmit={personForm.handleSubmit(handlePersonSubmit)}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <FormField
                control={personForm.control}
                name="firstName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={personForm.control}
                name="lastName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Apellido</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={personForm.control}
                name="birthDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha de nacimiento</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        value={toDateInput(field.value as string | undefined)}
                        onChange={(e) => field.onChange(dateInputToIso(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={personForm.control}
                name="dni"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>DNI</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="space-y-2">
                <Label htmlFor="employee-cuil">CUIL</Label>
                <Input
                  id="employee-cuil"
                  value={employee.person?.cuil ?? ""}
                  readOnly
                  className="bg-muted"
                />
              </div>
              <FormField
                control={personForm.control}
                name="gender"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Género</FormLabel>
                    <FormControl>
                      <select
                        className={selectClass}
                        value={field.value ?? Gender.OTHER}
                        onChange={(e) => field.onChange(e.target.value as Gender)}
                      >
                        {Object.values(Gender).map((g) => (
                          <option key={g} value={g}>
                            {genderLabels[g]}
                          </option>
                        ))}
                      </select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={personForm.control}
                name="maritalStatus"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado civil</FormLabel>
                    <FormControl>
                      <select
                        className={selectClass}
                        value={field.value ?? MaritalStatus.SINGLE}
                        onChange={(e) => field.onChange(e.target.value as MaritalStatus)}
                      >
                        {Object.values(MaritalStatus).map((m) => (
                          <option key={m} value={m}>
                            {maritalLabels[m]}
                          </option>
                        ))}
                      </select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={personForm.control}
                name="information"
                render={({ field }) => (
                  <FormItem className="md:col-span-3">
                    <FormLabel>Información</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Notas" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={updatePerson.isPending}>
                {updatePerson.isPending ? "Guardando…" : "Guardar datos personales"}
              </Button>
            </div>
          </form>
        </Form>
      </PanelCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <PanelCard
          title="Domicilios"
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditingAddress(undefined);
                setAddressOpen(true);
              }}
              disabled={!personId}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Agregar
            </Button>
          }
        >
          {displayAddresses.length ? (
            <ul className="space-y-2">
              {displayAddresses.map((addr) => (
                <li
                  key={addr.id ?? `${addr.street}-${addr.number}-${addr.cityId}`}
                  className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                >
                  <span>{formatAddress(addr)}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Editar domicilio"
                    onClick={() => {
                      setEditingAddress(addr);
                      setAddressOpen(true);
                    }}
                  >
                    <SquarePen className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Sin domicilios.</EmptyState>
          )}
        </PanelCard>

        <PanelCard
          title="Contactos"
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditingContact(undefined);
                setContactOpen(true);
              }}
              disabled={!personId}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Agregar
            </Button>
          }
        >
          {personContacts?.length ? (
            <ul className="space-y-2">
              {personContacts.map((c: Contact) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="break-all font-medium">{c.value}</p>
                    <p className="text-xs text-muted-foreground">
                      {[c.label ?? c.type, c.information].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Editar contacto"
                    onClick={() => {
                      setEditingContact(c);
                      setContactOpen(true);
                    }}
                  >
                    <SquarePen className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState>Sin contactos.</EmptyState>
          )}
        </PanelCard>
      </div>

      <PanelCard title="Datos laborales">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <FormField
                control={form.control}
                name="companyId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Empresa</FormLabel>
                    <FormControl>
                      <OwnCompanySelect
                        value={field.value}
                        onChange={field.onChange}
                        currentCompany={employee.company ?? null}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="employeeCode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Legajo</FormLabel>
                    <FormControl>
                      <Input placeholder="Legajo interno" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado</FormLabel>
                    <FormControl>
                      <select
                        className={selectClass}
                        value={field.value ?? EmployeeStatus.ACTIVE}
                        onChange={(e) => field.onChange(e.target.value as EmployeeStatus)}
                      >
                        {/* La baja se registra desde Detalle, no desde acá. */}
                        {(field.value === EmployeeStatus.TERMINATED
                          ? [EmployeeStatus.TERMINATED]
                          : [EmployeeStatus.ACTIVE, EmployeeStatus.SUSPENDED]
                        ).map((status) => (
                          <option key={status} value={status}>
                            {employeeStatusLabels[status]}
                          </option>
                        ))}
                      </select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="hireDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha de ingreso</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        value={toDateInput(field.value)}
                        onChange={(e) => field.onChange(dateInputToIso(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoría</FormLabel>
                    <FormControl>
                      <select
                        className={selectClass}
                        value={field.value ?? ""}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : undefined)
                        }
                      >
                        <option value="">Seleccione</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="positionId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Puesto</FormLabel>
                    <FormControl>
                      <select
                        className={selectClass}
                        value={field.value ?? ""}
                        onChange={(e) =>
                          field.onChange(e.target.value ? Number(e.target.value) : undefined)
                        }
                      >
                        <option value="">Seleccione</option>
                        {positions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="information"
                render={({ field }) => (
                  <FormItem className="md:col-span-3">
                    <FormLabel>Información</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Notas opcionales…" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={updateEmployee.isPending}>
                {updateEmployee.isPending ? "Guardando…" : "Guardar datos laborales"}
              </Button>
            </div>
          </form>
        </Form>
      </PanelCard>

      <AddressDialog
        open={addressOpen}
        onOpenChange={(v) => {
          if (!v) setEditingAddress(undefined);
          setAddressOpen(v);
        }}
        initial={
          editingAddress
            ? {
                street: editingAddress.street,
                number: editingAddress.number,
                floor: editingAddress.floor,
                apartment: editingAddress.apartment,
                neighborhood: editingAddress.neighborhood,
                reference: editingAddress.reference,
                cityId: editingAddress.cityId,
                personId: editingAddress.personId ?? personId,
              }
            : personId
              ? { cityId: 1, personId }
              : undefined
        }
        onDelete={
          editingAddress?.id
            ? () =>
                deleteAddress.mutate(
                  editingAddress.id!,
                  relatedCallbacks("addresses", "Domicilio eliminado"),
                )
            : undefined
        }
        onSave={(data: AddressFormData) => {
          if (!personId) return;
          if (editingAddress?.id) {
            updateAddress.mutate(
              { id: editingAddress.id, dto: data },
              relatedCallbacks("addresses", "Domicilio actualizado"),
            );
          } else {
            createAddress.mutate(
              { ...data, personId },
              relatedCallbacks("addresses", "Domicilio agregado"),
            );
          }
        }}
      />

      <ContactDialog
        open={contactOpen}
        onOpenChange={(v) => {
          if (!v) setEditingContact(undefined);
          setContactOpen(v);
        }}
        initial={
          editingContact
            ? {
                type: editingContact.type,
                value: editingContact.value,
                label: editingContact.label ?? undefined,
                information: editingContact.information ?? undefined,
              }
            : undefined
        }
        onDelete={
          editingContact?.id
            ? () =>
                deleteContact.mutate(
                  editingContact.id,
                  relatedCallbacks("contacts", "Contacto eliminado"),
                )
            : undefined
        }
        onSave={(data: ContactFormData) => {
          if (editingContact?.id) {
            updateContact.mutate(
              { id: editingContact.id, dto: data },
              relatedCallbacks("contacts", "Contacto actualizado"),
            );
          } else if (personId) {
            createContact.mutate(
              { ...data, personId },
              relatedCallbacks("contacts", "Contacto agregado"),
            );
          }
        }}
      />
    </div>
  );
}
