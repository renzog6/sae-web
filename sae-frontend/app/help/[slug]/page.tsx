// filepath: sae-frontend/app/help/[slug]/page.tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { HelpMarkdown } from "@/components/help/help-markdown";
import { HelpBreadcrumbLabel } from "@/components/help/help-breadcrumb-label";
import { getAllGuides, getGuide } from "@/lib/help/guides";
import { helpModules } from "@/lib/help/modules";

// Las guías se generan al compilar; un slug desconocido es 404
export const dynamicParams = false;

export function generateStaticParams() {
  return getAllGuides().map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = getGuide(slug);
  return { title: guide ? `SAE | Ayuda | ${guide.title}` : "SAE | Ayuda" };
}

export default async function HelpGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();

  const moduleTitle = helpModules.find((m) => m.id === guide.module)?.title;
  const related = getAllGuides().filter(
    (g) => g.module === guide.module && g.slug !== guide.slug,
  );

  return (
    <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,1fr)_15rem]">
      <HelpBreadcrumbLabel href={`/help/${guide.slug}`} label={guide.title} />

      <article className="min-w-0 rounded-xl border bg-card p-5 sm:p-8">
        <Link
          href="/help"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Todas las guías
        </Link>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-emerald-700">
          {moduleTitle}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-zinc-900">{guide.title}</h1>
        {guide.description && (
          <p className="mt-2 text-muted-foreground">{guide.description}</p>
        )}
        <HelpMarkdown source={guide.body} className="mt-6" />
      </article>

      {related.length > 0 && (
        <aside className="lg:sticky lg:top-0 lg:self-start">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Más sobre {moduleTitle}
          </h2>
          <ul className="space-y-1">
            {related.map((g) => (
              <li key={g.slug}>
                <Link
                  href={`/help/${g.slug}`}
                  className="block rounded-md px-2 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900"
                >
                  {g.title}
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
