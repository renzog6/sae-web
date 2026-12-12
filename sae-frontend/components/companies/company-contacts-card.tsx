// filepath: sae-frontend/components/companies/company-contacts-card.tsx
"use client";

import { useMemo, useState, type ComponentType } from "react";
import {
  AtSign,
  Facebook,
  Globe,
  Linkedin,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Smartphone,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toaster";
import { ContactDialog } from "@/components/contacts/contact-dialog";
import { useContacts } from "@/lib/hooks/useContacts";
import { ContactType, type Contact } from "@/lib/types/domain/contact";

const contactIcons: Record<
  ContactType,
  ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  [ContactType.EMAIL]: Mail,
  [ContactType.PHONE]: Phone,
  [ContactType.WHATSAPP]: MessageCircle,
  [ContactType.MOBILE]: Smartphone,
  [ContactType.WEBSITE]: Globe,
  [ContactType.FACEBOOK]: Facebook,
  [ContactType.INSTAGRAM]: AtSign,
  [ContactType.LINKEDIN]: Linkedin,
  [ContactType.OTHER]: Globe,
};

// Etiquetas del enum de dominio (el de `contactTypeLabels` no coincide con el de la API).
const typeLabels: Record<ContactType, string> = {
  [ContactType.EMAIL]: "Email",
  [ContactType.PHONE]: "Teléfono",
  [ContactType.MOBILE]: "Celular",
  [ContactType.WEBSITE]: "Sitio web",
  [ContactType.FACEBOOK]: "Facebook",
  [ContactType.INSTAGRAM]: "Instagram",
  [ContactType.LINKEDIN]: "LinkedIn",
  [ContactType.WHATSAPP]: "WhatsApp",
  [ContactType.OTHER]: "Otro",
};

function contactHref(c: Contact): string | undefined {
  if (c.type === ContactType.EMAIL) return `mailto:${c.value}`;
  if (
    c.type === ContactType.PHONE ||
    c.type === ContactType.MOBILE ||
    c.type === ContactType.WHATSAPP
  ) {
    return `tel:${c.value.replace(/[^\d+]/g, "")}`;
  }
  return undefined;
}

/** Contactos de la empresa: listado, alta, edición y baja. */
export function CompanyContactsCard({ companyId }: { companyId: number }) {
  const { toast } = useToast();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const queryClient = useQueryClient();
  const hooks = useContacts();
  const { data: contacts = [], isLoading } = hooks.useByCompany(companyId);
  const createMut = hooks.useCreate();
  const updateMut = hooks.useUpdate();
  const deleteMut = hooks.useDelete();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | undefined>(undefined);

  const options = (title: string) => ({
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["contacts", "byCompany", companyId],
      });
      setOpen(false);
      toast({ title, variant: "success" as const });
    },
    onError: (e: any) =>
      toast({
        title: "No se pudo guardar el contacto",
        description: e?.message || "Intentá nuevamente.",
        variant: "error" as const,
      }),
  });

  const initial = useMemo(
    () =>
      editing
        ? {
            type: editing.type,
            value: editing.value,
            label: editing.label ?? undefined,
            information: editing.information ?? undefined,
          }
        : undefined,
    [editing],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Contactos</CardTitle>
        <CardAction>
          {isAdmin && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditing(undefined);
              setOpen(true);
            }}
          >
            <Plus aria-hidden />
            Agregar
          </Button>
          )}
        </CardAction>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-12 w-full" />
        ) : contacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin contactos.</p>
        ) : (
          <ul className="divide-y">
            {contacts.map((c) => {
              const Icon = contactIcons[c.type] ?? Globe;
              const href = contactHref(c);
              return (
                <li
                  key={c.id}
                  className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <Icon
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="text-muted-foreground">
                      {typeLabels[c.type] ?? c.type}
                      {c.label ? ` · ${c.label}` : ""}
                    </p>
                    {href ? (
                      <a
                        href={href}
                        className="break-all font-medium hover:underline"
                      >
                        {c.value}
                      </a>
                    ) : (
                      <p className="break-all font-medium">{c.value}</p>
                    )}
                    {c.information && (
                      <p className="text-muted-foreground">{c.information}</p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Editar contacto"
                    onClick={() => {
                      setEditing(c);
                      setOpen(true);
                    }}
                  >
                    <Pencil aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <ContactDialog
        open={open}
        onOpenChange={(v) => {
          if (!v) setEditing(undefined);
          setOpen(v);
        }}
        initial={initial}
        onDelete={
          editing?.id
            ? () => deleteMut.mutate(editing.id, options("Contacto eliminado"))
            : undefined
        }
        onSave={(data) => {
          if (editing?.id) {
            updateMut.mutate(
              { id: editing.id, dto: data },
              options("Contacto actualizado"),
            );
          } else {
            createMut.mutate(
              { ...data, companyId },
              options("Contacto agregado"),
            );
          }
        }}
      />
    </Card>
  );
}
