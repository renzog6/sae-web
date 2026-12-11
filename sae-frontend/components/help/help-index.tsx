// filepath: sae-frontend/components/help/help-index.tsx
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { helpModules } from "@/lib/help/modules";
import type { HelpGuideMeta } from "@/lib/help/guides";

export interface HelpIndexEntry extends HelpGuideMeta {
  /** Texto de la guía, sin formato, para el buscador */
  text: string;
}

/** Quita tildes y pasa a minúsculas: «Neumático» encuentra «neumatico» */
function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function HelpIndex({ guides }: { guides: HelpIndexEntry[] }) {
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    if (!words.length) return guides;
    return guides.filter((g) => {
      const haystack = normalize(`${g.title} ${g.description} ${g.text}`);
      return words.every((w) => haystack.includes(w));
    });
  }, [guides, query]);

  return (
    <div className="space-y-6">
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar en la ayuda… (ej.: patente, vacaciones, rotar)"
          className="pl-9"
          aria-label="Buscar en la ayuda"
          autoFocus
        />
      </div>

      {visible.length === 0 ? (
        <p className="py-8 text-sm text-muted-foreground">
          Ninguna guía coincide con «{query}».
        </p>
      ) : (
        helpModules.map((module) => {
          const items = visible.filter((g) => g.module === module.id);
          if (!items.length) return null;
          return (
            <section key={module.id} aria-labelledby={`help-${module.id}`}>
              <h2
                id={`help-${module.id}`}
                className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500"
              >
                {module.title}
              </h2>
              <ul className="grid gap-3 md:grid-cols-2">
                {items.map((g) => (
                  <li key={g.slug}>
                    <Link
                      href={`/help/${g.slug}`}
                      className="group flex h-full items-start justify-between gap-3 rounded-lg border bg-card p-4 transition hover:border-emerald-300 hover:shadow-sm"
                    >
                      <span>
                        <span className="block font-medium text-zinc-900 group-hover:text-emerald-800">
                          {g.title}
                        </span>
                        <span className="mt-1 block text-sm text-muted-foreground">
                          {g.description}
                        </span>
                      </span>
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400 group-hover:text-emerald-700" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}
    </div>
  );
}
