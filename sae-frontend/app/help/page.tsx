// filepath: sae-frontend/app/help/page.tsx
import { LifeBuoy } from "lucide-react";
import { HelpIndex } from "@/components/help/help-index";
import { getAllGuides, getGuide } from "@/lib/help/guides";

/** Texto plano de una guía para el buscador (sin marcas de Markdown) */
function plainText(markdown: string) {
  return markdown
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_|-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default function HelpPage() {
  const guides = getAllGuides().map((meta) => ({
    ...meta,
    text: plainText(getGuide(meta.slug)?.body ?? ""),
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-emerald-100 p-2 text-emerald-700">
          <LifeBuoy className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-zinc-900">Ayuda</h1>
          <p className="text-sm text-muted-foreground">
            Guías paso a paso para usar el sistema. Desde cualquier pantalla, el
            botón <strong>?</strong> del encabezado abre la guía de esa pantalla.
          </p>
        </div>
      </div>

      <HelpIndex guides={guides} />
    </div>
  );
}
