// filepath: sae-frontend/components/forms/equipment-transaction-form.tsx
"use client";

import {
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useForm, useWatch, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { format, parse } from "date-fns";
import {
  Check,
  ChevronsUpDown,
  ShoppingBag,
  ShoppingCart,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { AmountInput } from "@/components/forms/amount-input";
import { cn } from "@/lib/utils";
import {
  equipmentLabelLines,
  type EquipmentLabelSource,
} from "@/lib/utils/equipment-display";
import { TransactionTypeBadge } from "@/components/equipment/transaction-type-badge";
import {
  canTransact,
  equipmentTransactionUtils,
} from "@/lib/utils/equipment-transaction";
import {
  Currency,
  EquipmentTransactionType,
  type Company,
  type EquipmentTransaction,
} from "@/lib/types";
import type { Equipment } from "@/lib/types/domain/equipment";

const formSchema = z
  .object({
    type: z.nativeEnum(EquipmentTransactionType),
    date: z.date({ message: "Indicá la fecha" }),
    equipmentId: z.number().min(1, "Seleccioná un equipo"),
    companyId: z.number().min(1, "Seleccioná una empresa"),
    amount: z
      .number({ message: "Indicá el importe" })
      .min(0.01, "El importe debe ser mayor a 0"),
    currency: z.nativeEnum(Currency),
    exchangeRate: z.number().nullable(),
    observation: z.string().nullable(),
  })
  .refine(
    (v) => v.currency === Currency.ARS || (v.exchangeRate ?? 0) > 0,
    { path: ["exchangeRate"], message: "Indicá el tipo de cambio" },
  );

export type EquipmentTransactionFormValues = z.infer<typeof formSchema>;

const TYPE_OPTIONS: {
  value: EquipmentTransactionType;
  label: string;
  description: string;
  icon: LucideIcon;
  iconClass: string;
}[] = [
  {
    value: EquipmentTransactionType.PURCHASE,
    label: "Compra",
    description: "Ingreso de un equipo que todavía no tiene compra registrada.",
    icon: ShoppingCart,
    iconClass: "text-blue-600 dark:text-blue-400",
  },
  {
    value: EquipmentTransactionType.SALE,
    label: "Venta",
    description: "Salida de un equipo que todavía no tiene venta registrada.",
    icon: ShoppingBag,
    iconClass: "text-emerald-600 dark:text-emerald-400",
  },
];

interface EquipmentTransactionFormProps {
  defaultType?: EquipmentTransactionType;
  defaultEquipmentId?: number;
  equipments: Equipment[];
  /** Operaciones ya registradas: un equipo admite una compra y una venta. */
  registeredTransactions?: Pick<EquipmentTransaction, "equipmentId" | "type">[];
  companies: Company[];
  isLoadingOptions?: boolean;
  isPending: boolean;
  onSubmit: (data: EquipmentTransactionFormValues) => Promise<void>;
  onCancel: () => void;
  /** Al editar: la operación y el equipo quedan fijos. */
  transaction?: EquipmentTransaction;
  /** Acciones a la izquierda del pie (p. ej. Borrar). */
  footerStart?: ReactNode;
}

const EMPTY_TRANSACTIONS: Pick<EquipmentTransaction, "equipmentId" | "type">[] = [];

function equipmentSearchValue(equipment: Equipment): string {
  return [
    equipment.id,
    equipment.name,
    equipment.internalCode,
    equipment.licensePlate,
    equipment.year,
    equipment.type?.name,
    equipment.model?.brand?.name,
    equipment.model?.name,
  ]
    .filter(Boolean)
    .join(" ");
}

export function EquipmentTransactionForm({
  defaultType = EquipmentTransactionType.PURCHASE,
  defaultEquipmentId,
  equipments,
  registeredTransactions = EMPTY_TRANSACTIONS,
  companies,
  isLoadingOptions = false,
  isPending,
  onSubmit,
  onCancel,
  transaction,
  footerStart,
}: EquipmentTransactionFormProps) {
  const [openEquipments, setOpenEquipments] = useState(false);
  const [openCompanies, setOpenCompanies] = useState(false);

  const form = useForm<EquipmentTransactionFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: transaction
      ? {
          type: transaction.type,
          date: new Date(transaction.transactionDate),
          currency: transaction.currency,
          amount: transaction.amount,
          equipmentId: transaction.equipmentId,
          companyId: transaction.companyId,
          exchangeRate:
            transaction.currency === Currency.ARS ? 1 : (transaction.exchangeRate ?? null),
          observation: transaction.observation ?? "",
        }
      : {
          type: defaultType,
          date: new Date(),
          currency: Currency.ARS,
          amount: undefined,
          equipmentId: defaultEquipmentId ?? 0,
          companyId: 0,
          exchangeRate: 1,
          observation: "",
        },
  });

  const [type, currency, amount, exchangeRate, equipmentId, companyId] = useWatch({
    control: form.control,
    name: ["type", "currency", "amount", "exchangeRate", "equipmentId", "companyId"],
  });

  const availableEquipments = useMemo(
    () => equipments.filter((e) => canTransact(e.id, type, registeredTransactions)),
    [equipments, type, registeredTransactions],
  );
  const selectedEquipment = equipments.find((e) => e.id === equipmentId);
  const selectedCompany = companies.find((c) => c.id === companyId);
  const isARS = currency === Currency.ARS;
  const amountARS =
    !isARS && amount && exchangeRate ? amount * exchangeRate : null;

  // Equipo que llegó por URL pero no admite la operación (o no existe):
  // se descarta cuando la lista ya cargó, para no fallar recién al guardar.
  useEffect(() => {
    if (transaction || isLoadingOptions || !equipmentId) return;
    if (!availableEquipments.some((e) => e.id === equipmentId)) {
      form.setValue("equipmentId", 0);
    }
  }, [transaction, isLoadingOptions, equipmentId, availableEquipments, form]);

  // Radiogroup: las flechas cambian la operación (patrón WAI-ARIA).
  const onTypeKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const index = TYPE_OPTIONS.findIndex((o) => o.value === type);
    const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
    const next = TYPE_OPTIONS[(index + step + TYPE_OPTIONS.length) % TYPE_OPTIONS.length];
    changeType(next.value);
    e.currentTarget
      .querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)
      ?.focus();
  };

  const changeType = (next: EquipmentTransactionType) => {
    form.setValue("type", next);
    // Si el equipo elegido no admite la nueva operación, se descarta.
    if (selectedEquipment && !canTransact(selectedEquipment.id, next, registeredTransactions)) {
      form.setValue("equipmentId", 0);
    }
  };

  const changeCurrency = (next: Currency) => {
    form.setValue("currency", next);
    form.setValue("exchangeRate", next === Currency.ARS ? 1 : null);
    form.clearErrors("exchangeRate");
  };

  const handleSubmit: SubmitHandler<EquipmentTransactionFormValues> = async (data) => {
    await onSubmit(data);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-6">
        {transaction ? (
          <LockedTransactionSummary transaction={transaction} />
        ) : (
          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem>
                <span id="transaction-type-label" className="text-sm font-medium">
                  Operación
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby="transaction-type-label"
                  onKeyDown={onTypeKeyDown}
                  className="grid gap-3 sm:grid-cols-2"
                >
                  {TYPE_OPTIONS.map((option) => {
                    const selected = field.value === option.value;
                    const Icon = option.icon;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        tabIndex={selected ? 0 : -1}
                        data-value={option.value}
                        onClick={() => changeType(option.value)}
                        className={cn(
                          "flex items-start gap-3 rounded-lg border p-4 text-left transition-colors",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          selected
                            ? "border-primary bg-primary/5 ring-1 ring-primary"
                            : "hover:bg-muted/50",
                        )}
                      >
                        <Icon className={cn("mt-0.5 size-5 shrink-0", option.iconClass)} aria-hidden />
                        <span className="space-y-0.5">
                          <span className="block font-medium">{option.label}</span>
                          <span className="block text-sm text-muted-foreground">
                            {option.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </FormItem>
            )}
          />
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {!transaction && (
            <FormField
              control={form.control}
              name="equipmentId"
              render={({ field }) => (
                <FormItem className="flex flex-col">
                  <FormLabel>Equipo</FormLabel>
                  <Popover open={openEquipments} onOpenChange={setOpenEquipments}>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={openEquipments}
                          className={cn(
                            "h-auto min-h-9 w-full justify-between py-1.5 font-normal",
                            !field.value && "text-muted-foreground",
                          )}
                        >
                          {selectedEquipment ? (
                            <EquipmentOption equipment={selectedEquipment} />
                          ) : isLoadingOptions ? (
                            "Cargando equipos…"
                          ) : (
                            "Seleccioná un equipo"
                          )}
                          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent
                      className="w-(--radix-popover-trigger-width) min-w-80 p-0"
                      align="start"
                    >
                      <Command>
                        <CommandInput placeholder="Buscar por tipo, marca, modelo o patente…" />
                        <CommandList>
                          <CommandEmpty>
                            {type === EquipmentTransactionType.PURCHASE
                              ? "No hay equipos sin compra registrada que coincidan."
                              : "No hay equipos sin venta registrada que coincidan."}
                          </CommandEmpty>
                          <CommandGroup>
                            {availableEquipments.map((equipment) => (
                              <CommandItem
                                value={equipmentSearchValue(equipment)}
                                key={equipment.id}
                                onSelect={() => {
                                  form.setValue("equipmentId", equipment.id, {
                                    shouldValidate: true,
                                  });
                                  setOpenEquipments(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "size-4 shrink-0",
                                    equipment.id === field.value ? "opacity-100" : "opacity-0",
                                  )}
                                />
                                <EquipmentOption equipment={equipment} />
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                  <FormDescription>
                    {type === EquipmentTransactionType.PURCHASE
                      ? "Sólo equipos sin compra registrada."
                      : "Sólo equipos sin venta registrada."}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}

          <FormField
            control={form.control}
            name="companyId"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>
                  {type === EquipmentTransactionType.PURCHASE ? "Proveedor" : "Cliente"}
                </FormLabel>
                <Popover open={openCompanies} onOpenChange={setOpenCompanies}>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={openCompanies}
                        className={cn(
                          "w-full justify-between font-normal",
                          !field.value && "text-muted-foreground",
                        )}
                      >
                        <span className="truncate">
                          {selectedCompany?.name ??
                            (isLoadingOptions ? "Cargando empresas…" : "Seleccioná una empresa")}
                        </span>
                        <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-(--radix-popover-trigger-width) min-w-80 p-0"
                    align="start"
                  >
                    <Command>
                      <CommandInput placeholder="Buscar por nombre o CUIT…" />
                      <CommandList>
                        <CommandEmpty>No se encontraron empresas.</CommandEmpty>
                        <CommandGroup>
                          {companies.map((company) => (
                            <CommandItem
                              value={`${company.id} ${company.name} ${company.businessName ?? ""} ${company.cuit ?? ""}`}
                              key={company.id}
                              onSelect={() => {
                                form.setValue("companyId", company.id, {
                                  shouldValidate: true,
                                });
                                setOpenCompanies(false);
                              }}
                            >
                              <Check
                                className={cn(
                                  "size-4 shrink-0",
                                  company.id === field.value ? "opacity-100" : "opacity-0",
                                )}
                              />
                              <span className="flex min-w-0 flex-col">
                                <span className="truncate">{company.name}</span>
                                {company.cuit && (
                                  <span className="text-xs text-muted-foreground">
                                    CUIT {company.cuit}
                                  </span>
                                )}
                              </span>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_minmax(0,7rem)_minmax(0,10rem)]">
          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Fecha</FormLabel>
                <FormControl>
                  <Input
                    type="date"
                    value={field.value ? format(field.value, "yyyy-MM-dd") : ""}
                    onChange={(e) => {
                      // Fecha local: `new Date("2026-12-12")` sería UTC y
                      // en Argentina mostraría el día anterior.
                      const date = parse(e.target.value, "yyyy-MM-dd", new Date());
                      if (!isNaN(date.getTime())) field.onChange(date);
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Importe</FormLabel>
                <FormControl>
                  <AmountInput
                    value={field.value}
                    onChange={(v) => field.onChange(v ?? undefined)}
                    onBlur={field.onBlur}
                    placeholder="0,00"
                    className="text-right tabular-nums"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="currency"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Moneda</FormLabel>
                <Select
                  onValueChange={(val) => changeCurrency(val as Currency)}
                  value={field.value}
                >
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Moneda" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value={Currency.ARS}>ARS</SelectItem>
                    <SelectItem value={Currency.USD}>USD</SelectItem>
                    <SelectItem value={Currency.EUR}>EUR</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="exchangeRate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo de cambio</FormLabel>
                <FormControl>
                  <AmountInput
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    decimals={6}
                    disabled={isARS}
                    placeholder={isARS ? "1" : "0,00"}
                    className="text-right tabular-nums"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {amountARS != null && (
          <p className="-mt-3 text-sm text-muted-foreground">
            Equivale a{" "}
            <span className="font-medium text-foreground tabular-nums">
              {equipmentTransactionUtils.formatAmount(amountARS, Currency.ARS)}
            </span>
          </p>
        )}

        <FormField
          control={form.control}
          name="observation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Observación</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Factura, condiciones de pago, detalles del estado del equipo…"
                  className="min-h-20 resize-none"
                  value={field.value ?? ""}
                  onChange={field.onChange}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <div>{footerStart}</div>
          <div className="flex gap-2">
            <Button variant="outline" type="button" onClick={onCancel}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Guardando…"
                : transaction
                  ? "Guardar cambios"
                  : type === EquipmentTransactionType.PURCHASE
                    ? "Registrar compra"
                    : "Registrar venta"}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );
}

/** Al editar: operación y equipo, que no se pueden cambiar. */
function LockedTransactionSummary({ transaction }: { transaction: EquipmentTransaction }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <TransactionTypeBadge type={transaction.type} />
        {transaction.equipment ? (
          <EquipmentOption equipment={transaction.equipment} />
        ) : (
          <span className="text-sm text-muted-foreground">Equipo #{transaction.equipmentId}</span>
        )}
      </div>
      <p className="text-xs text-muted-foreground sm:max-w-xs sm:text-right">
        La operación y el equipo no se cambian. Para eso, borrala y registrá otra.
      </p>
    </div>
  );
}

function EquipmentOption({ equipment }: { equipment: EquipmentLabelSource }) {
  const { title, detail } = equipmentLabelLines(equipment);
  return (
    <span className="flex min-w-0 flex-col text-left">
      <span className="truncate">{title}</span>
      {detail && (
        <span className="truncate text-xs text-muted-foreground">{detail}</span>
      )}
    </span>
  );
}
