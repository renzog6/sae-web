// filepath: sae-frontend/app/login/page.tsx
import type { Metadata } from "next";
import {
  CircleDot,
  Landmark,
  ShieldCheck,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Iniciar sesión · SAE",
  description: "Acceso al Sistema de Administración de Empresas",
  robots: { index: false, follow: false },
};

// Errores con los que NextAuth puede redirigir a /login (?error=...).
const AUTH_ERRORS: Record<string, string> = {
  CredentialsSignin: "El email o la contraseña no son correctos.",
  SessionRequired: "Tu sesión terminó. Ingresá de nuevo para continuar.",
};
const DEFAULT_AUTH_ERROR = "No pudimos iniciar la sesión. Probá de nuevo.";

const MODULES: { icon: LucideIcon; label: string }[] = [
  { icon: Truck, label: "Equipos y mantenimiento" },
  { icon: CircleDot, label: "Neumáticos y rotaciones" },
  { icon: Users, label: "Personal y liquidaciones" },
  { icon: Landmark, label: "Tesorería" },
];

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const callbackUrl = firstParam(params.callbackUrl);
  const errorCode = firstParam(params.error);
  const initialError = errorCode
    ? (AUTH_ERRORS[errorCode] ?? DEFAULT_AUTH_ERROR)
    : null;

  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-2">
      {/* Panel de marca: decorativo, sólo en pantallas grandes */}
      <aside
        aria-hidden="true"
        className="relative hidden overflow-hidden bg-zinc-950 p-10 text-zinc-50 lg:flex lg:flex-col"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,oklch(0.55_0.12_160/0.45),transparent_60%),radial-gradient(ellipse_at_bottom_right,oklch(0.45_0.1_190/0.35),transparent_55%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(255_255_255/0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.05)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_80%)]" />

        <div className="relative flex items-center gap-2 text-lg font-semibold">
          <ShieldCheck className="size-6 text-emerald-400" />
          SAE
        </div>

        <div className="relative mt-auto max-w-md space-y-8">
          <div className="space-y-3">
            <h2 className="text-3xl font-semibold tracking-tight text-balance">
              Toda la operación de la empresa en un solo lugar.
            </h2>
            <p className="text-zinc-400 text-pretty">
              Sistema de Administración de Empresas.
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-3 text-sm">
            {MODULES.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 backdrop-blur-sm"
              >
                <Icon className="size-4 shrink-0 text-emerald-400" />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Formulario */}
      <div className="flex flex-col px-6 py-10 sm:px-10">
        <div className="flex items-center gap-2 text-lg font-semibold lg:hidden">
          <ShieldCheck className="size-6 text-primary" aria-hidden="true" />
          SAE
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 py-10">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Iniciar sesión
            </h1>
            <p className="text-sm text-muted-foreground">
              Ingresá con tu email y contraseña.
            </p>
          </div>

          <LoginForm callbackUrl={callbackUrl} initialError={initialError} />

          <p className="text-sm text-muted-foreground">
            ¿No podés ingresar? Pedile a un administrador que restablezca tu
            contraseña.
          </p>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} SAE · Sistema de Administración de
          Empresas
        </p>
      </div>
    </main>
  );
}
