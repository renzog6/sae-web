// filepath: sae-frontend/app/equipments/axle-templates/page.tsx
"use client";

import { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Copy,
  Filter,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DeleteConfirmationDialog } from "@/components/ui/delete-confirmation-dialog";
import { useToast } from "@/components/ui/toaster";
import { AxleTemplateCard } from "@/components/equipment/axle-template-card";
import { AxleTemplateEditorDialog } from "@/components/equipment/axle-template-editor-dialog";
import { AxleTemplatesService } from "@/lib/api/equipments/axle-templates.service";
import {
  useAxleTemplates,
  useDeleteAxleTemplate,
  useDuplicateAxleTemplate,
} from "@/lib/hooks/useAxleTemplates";
import { useQueryClient } from "@tanstack/react-query";
import type { AxleTemplate } from "@/lib/types/domain/axle-template";

export default function AxleTemplatesPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  // "ALL", "NONE" (sin tipo) o el id del tipo de equipo
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [showDeleted, setShowDeleted] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AxleTemplate | null>(null);
  const [toDelete, setToDelete] = useState<AxleTemplate | null>(null);

  const { data: templates = [], isLoading, error } = useAxleTemplates({
    deleted: showDeleted ? "include" : "exclude",
  });
  const duplicateMutation = useDuplicateAxleTemplate();
  const deleteMutation = useDeleteAxleTemplate();

  // Tipos de equipo presentes en las plantillas, para el filtro.
  const typeOptions = useMemo(() => {
    const byId = new Map<number, string>();
    for (const t of templates)
      if (t.equipmentType) byId.set(t.equipmentType.id, t.equipmentType.name);
    return [...byId]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [templates]);
  const hasUntyped = templates.some((t) => !t.equipmentType);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (typeFilter === "NONE" && t.equipmentType) return false;
      if (
        typeFilter !== "ALL" &&
        typeFilter !== "NONE" &&
        String(t.equipmentType?.id) !== typeFilter
      )
        return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.code?.toLowerCase().includes(q) ||
        t.equipmentType?.name.toLowerCase().includes(q)
      );
    });
  }, [templates, search, typeFilter]);

  const notifyError = (title: string, err: unknown) =>
    toast({
      title,
      description: err instanceof Error ? err.message : "Intente nuevamente.",
      variant: "error",
    });

  const handleDuplicate = async (t: AxleTemplate) => {
    try {
      const copy = await duplicateMutation.mutateAsync(t.id);
      toast({
        title: "Plantilla duplicada",
        description: `Se creó «${copy.name}».`,
        variant: "success",
      });
    } catch (err) {
      notifyError("No se pudo duplicar", err);
    }
  };

  const handleRestore = async (t: AxleTemplate) => {
    try {
      await AxleTemplatesService.restore(t.id);
      await qc.invalidateQueries({ queryKey: ["axleTemplates"] });
      toast({ title: "Plantilla restaurada", variant: "success" });
    } catch (err) {
      notifyError("No se pudo restaurar", err);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteMutation.mutateAsync(toDelete.id);
      toast({ title: "Plantilla eliminada", variant: "success" });
      setToDelete(null);
    } catch (err) {
      notifyError("No se pudo eliminar", err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900">
            Plantillas de Ejes
          </h1>
          <p className="text-zinc-500">
            Configuraciones reutilizables de ejes y ruedas para aplicar a los
            equipos en un paso.
          </p>
        </div>
        {isAdmin && (
          <Button
            onClick={() => {
              setEditing(null);
              setEditorOpen(true);
            }}
          >
            <Plus className="mr-2 h-4 w-4" />
            Nueva plantilla
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, código o tipo…"
            className="pl-8"
            aria-label="Buscar plantillas"
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-56" aria-label="Filtrar por tipo">
            <Filter className="mr-2 h-4 w-4 text-gray-400" />
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Todos los tipos</SelectItem>
            {typeOptions.map((o) => (
              <SelectItem key={o.id} value={String(o.id)}>
                {o.name}
              </SelectItem>
            ))}
            {hasUntyped && <SelectItem value="NONE">Sin tipo</SelectItem>}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Checkbox
            id="show-deleted"
            checked={showDeleted}
            onCheckedChange={(v) => setShowDeleted(v === true)}
          />
          <Label htmlFor="show-deleted" className="text-sm font-normal">
            Mostrar eliminadas
          </Label>
        </div>
      </div>

      {error ? (
        <div className="rounded-md bg-destructive/10 p-4 text-red-700">
          No se pudieron cargar las plantillas.
        </div>
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-xl bg-gray-100" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">
          {search || typeFilter !== "ALL"
            ? "No hay plantillas que coincidan."
            : "Todavía no hay plantillas."}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((t) => (
            <AxleTemplateCard
              key={t.id}
              template={t}
              actions={
                isAdmin ? (
                  t.deletedAt ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRestore(t)}
                    >
                      <RotateCcw className="mr-1 h-3.5 w-3.5" />
                      Restaurar
                    </Button>
                  ) : (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(t);
                          setEditorOpen(true);
                        }}
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" />
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDuplicate(t)}
                        disabled={duplicateMutation.isPending}
                      >
                        <Copy className="mr-1 h-3.5 w-3.5" />
                        Duplicar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setToDelete(t)}
                        aria-label={`Eliminar ${t.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </>
                  )
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Usada por {t._count?.equipment ?? 0} equipo(s)
                  </span>
                )
              }
            />
          ))}
        </div>
      )}

      <AxleTemplateEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        template={editing}
      />

      <DeleteConfirmationDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Eliminar plantilla"
        description={`«${toDelete?.name ?? ""}» dejará de ofrecerse al configurar equipos. Los equipos ya configurados no cambian y podés restaurarla luego.`}
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
        confirmText="Eliminar"
      />
    </div>
  );
}
