// filepath: sae-frontend/components/layouts/dashboard-layout.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { AppSidebar } from "@/components/layouts/app-sidebar";
import { Header } from "@/components/layouts/header";
import { BreadcrumbLabelsProvider } from "@/components/layouts/breadcrumb-labels";
import { Skeleton } from "@/components/ui/skeleton";

const COLLAPSED_KEY = "sae.sidebar.collapsed";
const DESKTOP_QUERY = "(min-width: 1024px)";

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const { status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  // Preferencia del menú contraído (sólo escritorio)
  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSED_KEY) === "1");
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      localStorage.setItem(COLLAPSED_KEY, prev ? "0" : "1");
      return !prev;
    });
  }, []);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  const onMenuClick = useCallback(() => {
    if (window.matchMedia(DESKTOP_QUERY).matches) toggleCollapsed();
    else setMobileOpen(true);
  }, [toggleCollapsed]);

  const ready = status === "authenticated";

  return (
    <div className="flex h-screen overflow-hidden bg-zinc-50">
      <AppSidebar
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileOpen}
        onMobileClose={closeMobile}
      />

      <BreadcrumbLabelsProvider>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Header onMenuClick={onMenuClick} />
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            {ready ? children : <ContentSkeleton />}
          </main>
        </div>
      </BreadcrumbLabelsProvider>
    </div>
  );
}

/** Mientras se valida la sesión se muestra la estructura, no una pantalla en blanco */
function ContentSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
