//filepath: sae-frontend/app/tires/assignments/page.tsx
"use client";

import { Suspense } from "react";
import { TireAssignmentsContainer } from "./TireAssignmentsContainer";

export default function TireAssignmentsPage() {
  return (
    <div className="w-full space-y-4 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">
          Asignaciones de neumáticos
        </h1>
        <p className="text-sm text-muted-foreground">
          Montá, rotá y desmontá neumáticos equipo por equipo.
        </p>
      </header>

      <Suspense fallback={null}>
        <TireAssignmentsContainer />
      </Suspense>
    </div>
  );
}
