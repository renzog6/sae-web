// filepath: sae-frontend/components/layouts/app-sidebar.tsx
"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Leaf, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { activeNavHref, visibleNavGroups } from "@/lib/navigation";

interface AppSidebarProps {
  /** Escritorio: sólo íconos */
  collapsed: boolean;
  onToggleCollapsed: () => void;
  /** Celular y tablet: cajón abierto */
  mobileOpen: boolean;
  onMobileClose: () => void;
}

const roleLabels: Record<string, string> = {
  ADMIN: "Administrador",
  USER: "Usuario",
};

/**
 * Menú lateral. En escritorio (lg) queda fijo y se puede contraer a íconos;
 * en pantallas chicas es un cajón que se abre desde el encabezado.
 */
export function AppSidebar({
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onMobileClose,
}: AppSidebarProps) {
  const pathname = usePathname() ?? "/";

  // El cajón se cierra al navegar y con Escape
  useEffect(() => {
    onMobileClose();
  }, [pathname, onMobileClose]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onMobileClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, onMobileClose]);

  return (
    <>
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-zinc-800 bg-zinc-900 text-zinc-100 transition-[width] duration-200 lg:flex",
          collapsed ? "w-[4.25rem]" : "w-64",
        )}
        aria-label="Menú principal"
      >
        <SidebarContent
          pathname={pathname}
          collapsed={collapsed}
          footer={
            <Button
              variant="ghost"
              size="sm"
              onClick={onToggleCollapsed}
              className={cn(
                "w-full text-zinc-400 hover:bg-zinc-800 hover:text-white",
                collapsed ? "justify-center px-0" : "justify-start",
              )}
              title={collapsed ? "Expandir menú" : "Contraer menú"}
              aria-label={collapsed ? "Expandir menú" : "Contraer menú"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <>
                  <PanelLeftClose className="mr-2 h-4 w-4" />
                  Contraer
                </>
              )}
            </Button>
          }
        />
      </aside>

      {/* Cajón para pantallas chicas */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onMobileClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-zinc-900 text-zinc-100 shadow-xl transition-transform duration-300 ease-in-out lg:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
        aria-label="Menú principal"
        aria-hidden={!mobileOpen}
        inert={!mobileOpen}
      >
        <SidebarContent
          pathname={pathname}
          collapsed={false}
          headerAction={
            <Button
              variant="ghost"
              size="icon"
              className="text-zinc-400 hover:bg-zinc-800 hover:text-white"
              onClick={onMobileClose}
              aria-label="Cerrar menú"
            >
              <X className="h-5 w-5" />
            </Button>
          }
        />
      </aside>
    </>
  );
}

function SidebarContent({
  pathname,
  collapsed,
  headerAction,
  footer,
}: {
  pathname: string;
  collapsed: boolean;
  headerAction?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const groups = visibleNavGroups(role);
  const active = activeNavHref(
    pathname,
    groups.flatMap((g) => g.items),
  );
  const userName = session?.user?.name || session?.user?.username || "";
  const initials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <>
      <div
        className={cn(
          "flex h-16 shrink-0 items-center border-b border-zinc-800",
          collapsed ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600/20 text-emerald-400">
            <Leaf className="h-5 w-5" />
          </span>
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block text-base font-semibold">SAE</span>
              <span className="block truncate text-xs text-zinc-400">
                Administración de empresas
              </span>
            </span>
          )}
        </Link>
        {headerAction}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.title}>
            {collapsed ? (
              <div className="mx-2 mb-2 border-t border-zinc-800 first:hidden" />
            ) : (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                {group.title}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = item.href === active;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.title : undefined}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group flex items-center rounded-md text-sm transition-colors",
                        collapsed ? "h-10 justify-center" : "gap-3 px-3 py-2",
                        isActive
                          ? "bg-emerald-600/15 font-medium text-white"
                          : "text-zinc-300 hover:bg-zinc-800 hover:text-white",
                      )}
                    >
                      <item.icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0",
                          isActive ? "text-emerald-400" : "text-zinc-400 group-hover:text-zinc-200",
                        )}
                      />
                      {!collapsed && <span className="truncate">{item.title}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-zinc-800 p-3">
        {userName && (
          <div
            className={cn("flex items-center gap-2.5", collapsed && "justify-center")}
            title={collapsed ? userName : undefined}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-xs font-semibold">
              {initials || "?"}
            </span>
            {!collapsed && (
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm">{userName}</span>
                <span className="block text-xs text-zinc-400">
                  {roleLabels[role ?? ""] ?? role}
                </span>
              </span>
            )}
          </div>
        )}
        {footer}
      </div>
    </>
  );
}
