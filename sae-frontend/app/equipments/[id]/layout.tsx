// filepath: sae-frontend/app/equipments/[id]/layout.tsx
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/api/auth";
import type { Equipment } from "@/lib/types/domain/equipment";
import { equipmentDisplayName } from "@/lib/utils/equipment-display";
import { EquipmentShell } from "./equipment-shell";

const FALLBACK_TITLE = "Equipo · Equipos · SAE";

/** Título de la pestaña del navegador con el nombre del equipo. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return { title: FALLBACK_TITLE };

  try {
    const session = await getServerSession(authOptions);
    if (!session?.accessToken) return { title: FALLBACK_TITLE };
    const res = await fetch(`${process.env.API_URL}/equipments/${id}`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      cache: "no-store",
    });
    if (!res.ok) return { title: FALLBACK_TITLE };
    const { data } = (await res.json()) as { data?: Equipment };
    return {
      title: data ? `${equipmentDisplayName(data)} · Equipos · SAE` : FALLBACK_TITLE,
    };
  } catch {
    return { title: FALLBACK_TITLE };
  }
}

export default function EquipmentLayout({ children }: { children: ReactNode }) {
  return <EquipmentShell>{children}</EquipmentShell>;
}
