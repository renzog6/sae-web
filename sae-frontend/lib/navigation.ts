// filepath: sae-frontend/lib/navigation.ts

import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Building2,
  Calendar,
  CircleDot,
  FileText,
  HandCoins,
  LifeBuoy,
  LayoutDashboard,
  Settings,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { routes } from "./routes";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Roles que ven el ítem; sin roles, lo ven todos */
  roles?: string[];
  /** Descripción corta para el buscador */
  description?: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const navGroups: NavGroup[] = [
  {
    title: "General",
    items: [
      {
        title: "Inicio",
        href: routes.dashboard,
        icon: LayoutDashboard,
        description: "Resumen y accesos rápidos",
      },
      {
        title: "Ayuda",
        href: routes.help.root,
        icon: LifeBuoy,
        description: "Guías de uso del sistema",
      },
    ],
  },
  {
    title: "Personal",
    items: [
      { title: "Empleados", href: routes.employees.root, icon: Users },
      { title: "Vacaciones", href: routes.employees.vacation, icon: Calendar },
      {
        title: "Sueldos",
        href: routes.payroll.root,
        icon: HandCoins,
        roles: ["ADMIN"],
        description: "Liquidación del mes y depósitos",
      },
    ],
  },
  {
    title: "Flota",
    items: [
      { title: "Equipos", href: routes.equipments.root, icon: Wrench },
      {
        title: "Transacciones",
        href: routes.equipments.transactions.root,
        icon: FileText,
        description: "Compras y ventas de equipos",
      },
      { title: "Neumáticos", href: routes.tires.root, icon: CircleDot },
      {
        title: "Reportes",
        href: routes.reports.root,
        icon: BarChart3,
        description: "Reportes de neumáticos",
      },
    ],
  },
  {
    title: "Finanzas",
    items: [
      {
        title: "Tesorería",
        href: routes.treasury.root,
        icon: Wallet,
        roles: ["ADMIN", "USER"],
        description: "Cajas, pagos y rendiciones",
      },
    ],
  },
  {
    title: "Administración",
    items: [
      { title: "Empresas", href: routes.companies.root, icon: Building2 },
      { title: "Configuración", href: routes.settings.root, icon: Settings },
    ],
  },
];

/** Grupos con los ítems que puede ver el rol; omite los grupos vacíos */
export function visibleNavGroups(role?: string | null): NavGroup[] {
  return navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.roles || item.roles.includes(role ?? "")),
    }))
    .filter((group) => group.items.length > 0);
}

/** Todos los ítems, en orden (para el buscador) */
export const mainMenu: NavItem[] = navGroups.flatMap((group) => group.items);

/**
 * Ítem activo para la ruta: el de prefijo más largo, así `/tires/reports`
 * marca «Reportes» y no «Neumáticos».
 */
export function activeNavHref(pathname: string, items: NavItem[]): string | undefined {
  let best: string | undefined;
  for (const item of items) {
    const matches = pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (matches && (!best || item.href.length > best.length)) best = item.href;
  }
  return best;
}
