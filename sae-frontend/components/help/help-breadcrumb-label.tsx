// filepath: sae-frontend/components/help/help-breadcrumb-label.tsx
"use client";

import { useBreadcrumbLabel } from "@/components/layouts/breadcrumb-labels";

/** Muestra el título de la guía en el breadcrumb en lugar del slug */
export function HelpBreadcrumbLabel({ href, label }: { href: string; label: string }) {
  useBreadcrumbLabel(href, label);
  return null;
}
