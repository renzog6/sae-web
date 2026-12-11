// filepath: sae-frontend/components/help/help-markdown.tsx
import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/**
 * Cuerpo de una guía. El Markdown viene de `content/help/` (lo escribe el
 * equipo, no los usuarios), sin HTML crudo. Los enlaces que empiezan con `/`
 * navegan dentro de la app; las citas (`>`) se muestran como recuadro de aviso.
 */
const components: Components = {
  h2: ({ children }) => (
    <h2 className="mt-8 scroll-mt-20 border-b pb-1.5 text-lg font-semibold text-zinc-900 first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-6 text-base font-semibold text-zinc-900">{children}</h3>
  ),
  p: ({ children }) => <p className="mt-3 leading-7 text-zinc-700">{children}</p>,
  ul: ({ children }) => (
    <ul className="mt-3 list-disc space-y-1.5 pl-6 text-zinc-700 marker:text-zinc-400">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mt-3 list-decimal space-y-1.5 pl-6 text-zinc-700 marker:font-medium marker:text-emerald-700">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-1 leading-7">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-zinc-900">{children}</strong>
  ),
  code: ({ children }) => (
    <code className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[0.85em] text-zinc-800">
      {children}
    </code>
  ),
  blockquote: ({ children }) => (
    <aside className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-1 pb-3 text-emerald-950 [&_p]:text-emerald-950">
      {children}
    </aside>
  ),
  table: ({ children }) => (
    <div className="mt-4 overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-zinc-50 text-left">{children}</thead>,
  th: ({ children }) => (
    <th className="border-b px-3 py-2 font-medium text-zinc-900">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border-b px-3 py-2 align-top text-zinc-700">{children}</td>
  ),
  hr: () => <hr className="my-8 border-zinc-200" />,
  a: ({ href = "", children }) => {
    const className = "font-medium text-emerald-700 underline-offset-2 hover:underline";
    if (href.startsWith("/")) {
      return (
        <Link href={href} className={className}>
          {children}
        </Link>
      );
    }
    return (
      <a href={href} className={className} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => (
    // Capturas de pantalla en public/help/: tamaño desconocido de antemano
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={typeof src === "string" ? src : undefined}
      alt={alt ?? ""}
      className="mt-4 rounded-lg border shadow-sm"
    />
  ),
};

export function HelpMarkdown({ source, className }: { source: string; className?: string }) {
  return (
    <div className={cn("text-[15px]", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {source}
      </ReactMarkdown>
    </div>
  );
}
