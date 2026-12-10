// filepath: sae-frontend/components/layouts/breadcrumb-labels.tsx
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type Labels = Record<string, string>;

interface BreadcrumbLabelsContextValue {
  labels: Labels;
  setLabel: (href: string, label: string | null) => void;
}

const BreadcrumbLabelsContext =
  createContext<BreadcrumbLabelsContextValue | null>(null);

/**
 * Etiquetas dinámicas del breadcrumb por ruta (p. ej. `/equipments/20` →
 * "CA02"). Las páginas las registran con `useBreadcrumbLabel`.
 */
export function BreadcrumbLabelsProvider({ children }: { children: ReactNode }) {
  const [labels, setLabels] = useState<Labels>({});
  // Estable: si cambiara con `labels`, el efecto de useBreadcrumbLabel se
  // volvería a ejecutar en bucle (limpia → registra → limpia…).
  const setLabel = useCallback((href: string, label: string | null) => {
    setLabels((prev) => {
      if (label === null) {
        if (!(href in prev)) return prev;
        const next = { ...prev };
        delete next[href];
        return next;
      }
      return prev[href] === label ? prev : { ...prev, [href]: label };
    });
  }, []);
  const value = useMemo(() => ({ labels, setLabel }), [labels, setLabel]);
  return (
    <BreadcrumbLabelsContext.Provider value={value}>
      {children}
    </BreadcrumbLabelsContext.Provider>
  );
}

export function useBreadcrumbLabels(): Labels {
  return useContext(BreadcrumbLabelsContext)?.labels ?? {};
}

/** Muestra `label` en el breadcrumb para `href` mientras el componente esté montado. */
export function useBreadcrumbLabel(href: string, label: string | undefined) {
  const setLabel = useContext(BreadcrumbLabelsContext)?.setLabel;
  useEffect(() => {
    if (!setLabel || !label) return;
    setLabel(href, label);
    return () => setLabel(href, null);
  }, [setLabel, href, label]);
}
