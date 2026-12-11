// filepath: sae-frontend/components/equipment/equipment-versions-editor.tsx
"use client";

import * as React from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toaster";
import { useEquipmentVersions } from "@/lib/hooks/useEquipments";
import type { EquipmentVersion } from "@/lib/types/domain/equipment";

const MAX_NAME = 60;

/** Mensaje del backend, sin el prefijo "Servicio.método:" que agrega ApiErrorHandler. */
export function errorMessage(e: unknown): string {
  const error = e as Error | undefined;
  const cause = error?.cause as Error | undefined;
  return cause?.message || error?.message || "Intentá nuevamente.";
}

/**
 * Alta, edición y baja de las versiones de un modelo (ej. Hilux "4x2 CS",
 * "4x4 DC SRV"). Cada cambio se guarda al momento.
 */
export function EquipmentVersionsEditor({ modelId }: { modelId: number }) {
  const { toast } = useToast();
  const { useGetByModel, useCreate, useUpdate, useDelete } =
    useEquipmentVersions();
  const { data: versions = [], isPending } = useGetByModel(modelId);
  const createVersion = useCreate();
  const updateVersion = useUpdate();
  const deleteVersion = useDelete();

  const [newName, setNewName] = React.useState("");
  const [editingId, setEditingId] = React.useState<number | null>(null);
  const [editingName, setEditingName] = React.useState("");

  const showError = (title: string) => (e: unknown) =>
    toast({
      title,
      description: errorMessage(e),
      variant: "error",
    });

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    createVersion.mutate(
      { modelId, name },
      {
        onSuccess: () => setNewName(""),
        onError: showError("No se pudo agregar la versión"),
      },
    );
  };

  const startEdit = (version: EquipmentVersion) => {
    setEditingId(version.id);
    setEditingName(version.name);
  };

  const saveEdit = () => {
    const name = editingName.trim();
    if (!editingId || !name) return;
    updateVersion.mutate(
      { id: editingId, dto: { name } },
      {
        onSuccess: () => setEditingId(null),
        onError: showError("No se pudo renombrar la versión"),
      },
    );
  };

  const remove = (version: EquipmentVersion) => {
    deleteVersion.mutate(version.id, {
      onSuccess: () =>
        toast({
          title: "Versión eliminada",
          description: `"${version.name}" eliminada.`,
          variant: "success",
        }),
      onError: showError("No se pudo eliminar la versión"),
    });
  };

  return (
    <section className="space-y-3" aria-labelledby="versions-title">
      <div>
        <h3 id="versions-title" className="text-sm font-medium">
          Versiones
        </h3>
        <p className="text-xs text-muted-foreground">
          Opcional. Variantes del modelo, por ejemplo 4x2 CS o 4x4 DC. El año
          se carga en cada equipo.
        </p>
      </div>

      {isPending ? (
        <p className="text-sm text-muted-foreground">Cargando versiones…</p>
      ) : versions.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Este modelo no tiene versiones.
        </p>
      ) : (
        <ul className="divide-y rounded-md border">
          {versions.map((version) => {
            const inUse = version._count?.equipment ?? 0;
            const isEditing = editingId === version.id;
            return (
              <li
                key={version.id}
                className="flex items-center gap-2 px-3 py-1.5 text-sm"
              >
                {isEditing ? (
                  <Input
                    value={editingName}
                    maxLength={MAX_NAME}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        saveEdit();
                      }
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    aria-label="Nombre de la versión"
                    className="h-8"
                    autoFocus
                  />
                ) : (
                  <span className="flex-1 font-medium">{version.name}</span>
                )}
                {!isEditing && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {inUse} {inUse === 1 ? "equipo" : "equipos"}
                  </span>
                )}
                {isEditing ? (
                  <>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      onClick={saveEdit}
                      disabled={updateVersion.isPending || !editingName.trim()}
                      aria-label="Guardar versión"
                    >
                      <Check className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancelar edición"
                    >
                      <X className="size-4" />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      onClick={() => startEdit(version)}
                      aria-label={`Renombrar ${version.name}`}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8 text-destructive"
                      onClick={() => remove(version)}
                      disabled={inUse > 0 || deleteVersion.isPending}
                      title={
                        inUse > 0
                          ? "Está asignada a equipos: cambiales la versión antes de borrarla"
                          : undefined
                      }
                      aria-label={`Eliminar ${version.name}`}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={handleCreate} className="flex gap-2">
        <Input
          value={newName}
          maxLength={MAX_NAME}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nueva versión, ej. 4x4 DC SRV"
          aria-label="Nombre de la nueva versión"
          className="h-9"
        />
        <Button
          type="submit"
          variant="outline"
          disabled={createVersion.isPending || !newName.trim()}
        >
          <Plus className="size-4" />
          Agregar
        </Button>
      </form>
    </section>
  );
}
