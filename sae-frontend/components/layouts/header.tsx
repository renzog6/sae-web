// filepath: sae-frontend/components/layouts/header.tsx
"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Menu, Bell, User, Settings, LogOut, CircleHelp } from "lucide-react";

import { GlobalSearch } from "@/components/ui/global-search";
import { CompanySwitcher } from "@/components/layouts/company-switcher";
import { useBreadcrumbLabels } from "@/components/layouts/breadcrumb-labels";
import { useDashboardSummary } from "@/lib/hooks/useDashboard";
import { helpSlugFor } from "@/lib/help/modules";

interface HeaderProps {
  onMenuClick: () => void;
}

export function Header({ onMenuClick }: HeaderProps) {
  const { data: session } = useSession();
  const router = useRouter();

  const pathname = usePathname();
  const dynamicLabels = useBreadcrumbLabels();

  const LABEL_MAP: Record<string, string> = {
    dashboard: "Dashboard",
    companies: "Empresas",
    employees: "Empleados",
    users: "Usuarios",
    reports: "Reportes",
    settings: "Configuración",
    profile: "Perfil",
    tires: "Neumáticos",
    treasury: "Tesorería",
    account: "Cuenta corriente",
    payroll: "Sueldos",
    equipments: "Equipos",
    transactions: "Transacciones",
    vacations: "Vacaciones",
    new: "Nuevo",
    edit: "Editar",
    history: "Historial",
    documents: "Documentos",
    "axle-configurator": "Ejes",
    "axle-templates": "Plantillas de ejes",
    help: "Ayuda",
  };

  const segments = (pathname || "/")
    .split("?")[0]
    .split("#")[0]
    .split("/")
    .filter(Boolean)
    // «Inicio» ya enlaza al tablero
    .filter((seg, idx) => !(idx === 0 && seg === "dashboard"));

  const crumbs = segments.map((seg, idx) => {
    const href = "/" + segments.slice(0, idx + 1).join("/");
    const label =
      dynamicLabels[href] ||
      LABEL_MAP[seg] ||
      seg.replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
    const isLast = idx === segments.length - 1;
    return { href, label, isLast };
  });

  const handleLogout = async () => {
    try {
      await signOut({ redirect: false, callbackUrl: "/login" });
      router.push("/login");
      router.refresh();
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
    }
  };

  const handleSettings = () => router.push("/settings");
  const handleProfile = () => router.push("/profile");

  return (
    <header className="flex items-center justify-between p-4 bg-card border-b border-border">
      <div className="flex items-center">
        {/* Botón del menú hamburguesa - IMPORTANTE: fuera del DropdownMenu */}
        <Button
          variant="ghost"
          size="icon"
          className="mr-4 text-laurel-700"
          onClick={onMenuClick}
          aria-label="Mostrar u ocultar el menú"
          title="Menú"
        >
          <Menu className="w-5 h-5" />
        </Button>
        {/*MODIFICAR*/}
        <div className="flex flex-col">
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <Link
                  href="/dashboard"
                  className="text-laurel-700 hover:text-foreground"
                >
                  Inicio
                </Link>
              </BreadcrumbItem>
              {crumbs.length > 0 && <BreadcrumbSeparator />}
              {crumbs.map((c, i) => (
                <React.Fragment key={c.href}>
                  {!c.isLast ? (
                    <BreadcrumbItem>
                      <Link
                        href={c.href}
                        className="text-laurel-700 hover:text-foreground"
                      >
                        {c.label}
                      </Link>
                    </BreadcrumbItem>
                  ) : (
                    <BreadcrumbItem>
                      <BreadcrumbPage>{c.label}</BreadcrumbPage>
                    </BreadcrumbItem>
                  )}
                  {i < crumbs.length - 1 && <BreadcrumbSeparator />}
                </React.Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
          {/* Fuerza re-render cuando cambia la sesión */}
          <span className="sr-only">{session?.user?.email ?? ""}</span>
        </div>
        {/* Cierre del contenedor izquierdo */}
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <CompanySwitcher />

        <div className="relative hidden md:block">
          <GlobalSearch />
        </div>

        <HelpButton pathname={pathname || "/"} />

        <PendingBell isAdmin={session?.user?.role === "ADMIN"} />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="text-laurel-700">
              <div className="flex items-center justify-center w-8 h-8 rounded-full bg-laurel-600">
                <User className="w-5 h-5" />
              </div>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-48 border-laurel-200 bg-zinc-100"
          >
            <DropdownMenuLabel className="flex flex-col">
              <span className="font-medium">{session?.user.username}</span>
              <span className="text-xs font-normal text-laurel-600">
                {session?.user.email}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-laurel-100" />
            <DropdownMenuItem
              onClick={handleSettings}
              className="flex items-center cursor-pointer text-laurel-700 focus:bg-laurel-50"
            >
              <Settings className="w-4 h-4 mr-2" />
              Configuración
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-laurel-100" />
            <DropdownMenuItem
              onClick={handleLogout}
              className="flex items-center text-destructive cursor-pointer focus:bg-destructive/10"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

/** Abre la guía de la pantalla actual, o el índice de ayuda si no hay una */
function HelpButton({ pathname }: { pathname: string }) {
  if (pathname === "/help" || pathname.startsWith("/help/")) return null;
  const slug = helpSlugFor(pathname);
  const href = slug ? `/help/${slug}` : "/help";
  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className="text-laurel-600"
      title={slug ? "Ayuda de esta pantalla" : "Ayuda"}
    >
      <Link href={href} aria-label={slug ? "Ayuda de esta pantalla" : "Ayuda"}>
        <CircleHelp className="w-5 h-5" />
      </Link>
    </Button>
  );
}

/** Campana con las tareas pendientes de tesorería y sueldos (sólo ADMIN) */
function PendingBell({ isAdmin }: { isAdmin: boolean }) {
  const summary = useDashboardSummary(isAdmin);
  if (!isAdmin) return null;
  const admin = summary.data?.admin;
  const payrollPending = admin
    ? admin.payroll.runs.length === 0 ||
      admin.payroll.runs.some((r) => r.status === "DRAFT" || !r.depositsRegistered)
    : false;
  const count = admin
    ? admin.treasury.pendingPaymentOrders +
      admin.treasury.submittedRenditions +
      (payrollPending ? 1 : 0)
    : 0;
  return (
    <Button
      asChild
      variant="ghost"
      size="icon"
      className="relative text-laurel-600"
      title={count ? `${count} tareas pendientes` : "Sin tareas pendientes"}
    >
      <Link href="/dashboard" aria-label={`Pendientes: ${count}`}>
        <Bell className="w-5 h-5" />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </Link>
    </Button>
  );
}
