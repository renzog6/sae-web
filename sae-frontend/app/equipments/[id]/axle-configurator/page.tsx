// filepath: sae-frontend/app/equipments/[id]/axle-configurator/page.tsx
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  CircleDot,
  LayoutTemplate,
  Search,
  Wrench,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import {
  ChassisAxleDiagram,
  chassisFromEquipment,
} from "@/components/tire/chassis-axle-diagram";
import { EquipmentAxleConfigurator } from "@/components/equipment/equipment-axle-configurator";
import { AxleTireSizesPanel } from "@/components/equipment/axle-tire-sizes-panel";
import { SpareTiresPanel } from "@/components/equipment/spare-tires-panel";
import { isSpareAxle } from "@/lib/utils/axle-layout";
import {
  AxleTemplateCard,
  templateWheelCount,
} from "@/components/equipment/axle-template-card";
import { useEquipmentAxles, useEquipments } from "@/lib/hooks/useEquipments";
import { useTirePositions } from "@/lib/hooks/useTires";
import {
  useApplyAxleTemplate,
  useAxleTemplates,
} from "@/lib/hooks/useAxleTemplates";
import type { EquipmentAxle } from "@/lib/types/domain/equipment";
import type { TirePositionConfig } from "@/lib/types/domain/tire";
import type { AxleTemplate } from "@/lib/types/domain/axle-template";

type Mode = "template" | "manual";

export default function AxleConfiguratorPage() {
  const params = useParams();
  const equipmentId = parseInt(params?.id as string);
  const { toast } = useToast();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  const [mode, setMode] = useState<Mode>("template");
  const [search, setSearch] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(
    null
  );
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Equipo, ejes y posiciones actuales
  const { useGetById } = useEquipments();
  const { data: equipment } = useGetById(equipmentId);

  const { useGetAll: useGetAxles } = useEquipmentAxles();
  const { data: axlesData, isLoading: axlesLoading } = useGetAxles({
    equipmentId,
  });
  const axles: EquipmentAxle[] = Array.isArray(axlesData)
    ? axlesData
    : ((axlesData as any)?.data ?? []);

  const { useGetByEquipment } = useTirePositions();
  const { data: positionsData, isLoading: positionsLoading } =
    useGetByEquipment(equipmentId);
  const positions: TirePositionConfig[] = Array.isArray(positionsData)
    ? positionsData
    : ((positionsData as any)?.data ?? []);

  const chassis = useMemo(
    () => chassisFromEquipment(axles, positions),
    [axles, positions]
  );

  // Plantillas
  const { data: templates = [], isLoading: templatesLoading } =
    useAxleTemplates();
  const applyMutation = useApplyAxleTemplate();

  const typeId = equipment?.typeId ?? null;
  const visibleTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates
      .filter((t) => t.isActive)
      .filter(
        (t) =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.code?.toLowerCase().includes(q) ||
          t.equipmentType?.name.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const sa = typeId && a.equipmentTypeId === typeId ? 0 : 1;
        const sb = typeId && b.equipmentTypeId === typeId ? 0 : 1;
        return sa - sb || a.name.localeCompare(b.name);
      });
  }, [templates, search, typeId]);

  const selectedTemplate: AxleTemplate | undefined = templates.find(
    (t) => t.id === selectedTemplateId
  );
  const originTemplate = templates.find(
    (t) => t.id === equipment?.axleTemplateId
  );
  const hasAxles = axles.length > 0;
  const wheelAxleCount = axles.filter((a) => !isSpareAxle(a.axleType)).length;
  const spareIds = new Set(
    axles.filter((a) => isSpareAxle(a.axleType)).map((a) => a.id)
  );
  const totalWheels = positions.filter((p) => !spareIds.has(p.axleId)).length;
  const totalSpares = positions.length - totalWheels;

  const applyTemplate = async () => {
    if (!selectedTemplate) return;
    try {
      await applyMutation.mutateAsync({
        templateId: selectedTemplate.id,
        equipmentId,
        replaceExisting: hasAxles,
      });
      toast({
        title: "Plantilla aplicada",
        description: `${selectedTemplate.name}: ${selectedTemplate.axles.length} ejes y ${templateWheelCount(selectedTemplate)} posiciones creadas.`,
        variant: "success",
      });
      setSelectedTemplateId(null);
    } catch (error) {
      toast({
        title: "No se pudo aplicar la plantilla",
        description:
          error instanceof Error ? error.message : "Intente nuevamente.",
        variant: "error",
      });
    } finally {
      setConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-6 border-t border-slate-200 pt-4">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-3">
        <div>
          <h2 className="text-2xl font-semibold">Configuración de Ejes</h2>
          <p className="text-muted-foreground">
            Elegí una plantilla para generar todos los ejes y posiciones del
            equipo en un paso, o ajustá ejes manualmente.
          </p>
        </div>
        <div className="flex gap-2">
          {hasAxles && (
            <Button asChild>
              <Link href={`/tires/assignments?equipmentId=${equipmentId}`}>
                <CircleDot className="mr-2 h-4 w-4" />
                Asignar neumáticos
              </Link>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link href={`/equipments/${equipmentId}`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Volver al equipo
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Configuración actual + medidas por eje */}
        <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              Configuración actual
              {hasAxles && (
                <Badge variant="secondary">
                  {wheelAxleCount} ejes · {totalWheels} ruedas
                  {totalSpares > 0 &&
                    ` · ${totalSpares} auxilio${totalSpares > 1 ? "s" : ""}`}
                </Badge>
              )}
            </CardTitle>
            {originTemplate && (
              <p className="text-xs text-muted-foreground">
                Generada desde la plantilla{" "}
                <span className="font-medium text-gray-700">
                  {originTemplate.name}
                </span>
              </p>
            )}
          </CardHeader>
          <CardContent>
            <ChassisAxleDiagram
              axles={chassis}
              isLoading={axlesLoading || positionsLoading}
              emptyMessage="Este equipo todavía no tiene ejes. Elegí una plantilla para empezar."
            />
          </CardContent>
        </Card>
        <AxleTireSizesPanel
          equipment={equipment}
          axles={axles}
          isAdmin={isAdmin}
        />
        <SpareTiresPanel
          equipmentId={equipmentId}
          axles={axles}
          isAdmin={isAdmin}
        />
        </div>

        {/* Plantillas / ajuste manual */}
        <Card className="lg:col-span-3">
          <CardHeader className="pb-3">
            <div
              role="tablist"
              aria-label="Modo de configuración"
              className="inline-flex w-fit rounded-lg bg-gray-100 p-1"
            >
              {(
                [
                  ["template", "Desde plantilla", LayoutTemplate],
                  ["manual", "Ajuste manual", Wrench],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  role="tab"
                  type="button"
                  aria-selected={mode === value}
                  onClick={() => setMode(value)}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition",
                    mode === value
                      ? "bg-white text-gray-900 shadow-sm"
                      : "text-gray-500 hover:text-gray-800"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent>
            {mode === "template" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative w-full max-w-xs">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar plantilla…"
                      className="pl-8"
                      aria-label="Buscar plantilla"
                    />
                  </div>
                  <Link
                    href="/equipments/axle-templates"
                    className="text-sm text-emerald-700 hover:underline"
                  >
                    Administrar plantillas
                  </Link>
                </div>

                {templatesLoading ? (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-56 animate-pulse rounded-xl bg-gray-100"
                      />
                    ))}
                  </div>
                ) : visibleTemplates.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No hay plantillas que coincidan.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {visibleTemplates.map((t) => (
                      <AxleTemplateCard
                        key={t.id}
                        template={t}
                        suggested={!!typeId && t.equipmentTypeId === typeId}
                        selected={t.id === selectedTemplateId}
                        onSelect={() =>
                          setSelectedTemplateId((prev) =>
                            prev === t.id ? null : t.id
                          )
                        }
                      />
                    ))}
                  </div>
                )}

                {selectedTemplate && (
                  <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-sm text-emerald-900">
                      <span className="font-semibold">
                        {selectedTemplate.name}
                      </span>{" "}
                      · {selectedTemplate.axles.length} ejes ·{" "}
                      {templateWheelCount(selectedTemplate)} ruedas
                      {hasAxles && " · reemplaza la configuración actual"}
                    </p>
                    <Button
                      onClick={() =>
                        hasAxles ? setConfirmOpen(true) : applyTemplate()
                      }
                      disabled={!isAdmin || applyMutation.isPending}
                      title={
                        isAdmin
                          ? undefined
                          : "Sólo un administrador puede aplicar plantillas"
                      }
                    >
                      {applyMutation.isPending
                        ? "Aplicando…"
                        : "Aplicar al equipo"}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <EquipmentAxleConfigurator
                equipmentId={equipmentId}
                onComplete={() =>
                  toast({
                    title: "Eje creado",
                    description: "El eje y sus posiciones se agregaron.",
                    variant: "success",
                  })
                }
              />
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Reemplazar la configuración actual?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán los {axles.length} ejes y {totalWheels} posiciones
              actuales y se crearán los de «{selectedTemplate?.name}». Sólo es
              posible si ninguna posición tuvo neumáticos asignados; si hay
              historial, ajustá los ejes manualmente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                applyTemplate();
              }}
              disabled={applyMutation.isPending}
            >
              Reemplazar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
