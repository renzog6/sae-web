// filepath: sae-frontend/app/login/login-form.tsx
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { loginSchema, type LoginFormData } from "@/lib/validations/auth";

const DEFAULT_REDIRECT = "/dashboard";

/**
 * Evita redirecciones abiertas: de `callbackUrl` sólo se usa la ruta, nunca el
 * origen. NextAuth la manda absoluta con el host de NEXTAUTH_URL, que puede no
 * coincidir con el que abrió el navegador (IP de la LAN, otro puerto).
 */
function safeRedirect(callbackUrl: string | undefined): string {
  if (!callbackUrl) return DEFAULT_REDIRECT;
  try {
    const url = new URL(callbackUrl, window.location.origin);
    if (url.protocol !== "http:" && url.protocol !== "https:")
      return DEFAULT_REDIRECT;
    const path = `${url.pathname}${url.search}${url.hash}`;
    // "//host" o "/\host" el navegador los toma como otro sitio
    if (!path.startsWith("/") || /^\/[/\\]/.test(path)) return DEFAULT_REDIRECT;
    return path === "/" || path.startsWith("/login") ? DEFAULT_REDIRECT : path;
  } catch {
    return DEFAULT_REDIRECT;
  }
}

function signInErrorMessage(error: string, status: number): string {
  if (
    status >= 500 ||
    /fetch|network|timeout|tiempo|ECONNREFUSED|conectar/i.test(error)
  ) {
    return "No pudimos conectar con el servidor. Probá de nuevo en unos minutos.";
  }
  // Mensaje genérico: no revelar si el email existe.
  return "El email o la contraseña no son correctos.";
}

type LoginFormProps = {
  callbackUrl?: string;
  initialError?: string | null;
};

export function LoginForm({ callbackUrl, initialError = null }: LoginFormProps) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(initialError);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  const {
    register,
    handleSubmit,
    resetField,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const busy = isSubmitting || redirecting;

  const onSubmit = async (data: LoginFormData) => {
    setFormError(null);
    try {
      const result = await signIn("credentials", {
        email: data.email,
        password: data.password,
        redirect: false,
      });

      if (!result || result.error) {
        setFormError(
          signInErrorMessage(result?.error ?? "", result?.status ?? 0)
        );
        resetField("password");
        setFocus("password");
        return;
      }

      setRedirecting(true);
      router.replace(safeRedirect(callbackUrl));
      router.refresh();
    } catch {
      setFormError(
        "No pudimos conectar con el servidor. Probá de nuevo en unos minutos."
      );
    }
  };

  const updateCapsLock = (event: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(event.getModifierState("CapsLock"));
  };

  const emailRegister = register("email");
  const passwordRegister = register("password");

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      aria-busy={busy}
      className="grid gap-5"
    >
      {formError && (
        <Alert variant="destructive" role="alert">
          <AlertCircle />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="nombre@empresa.com"
            className="h-10"
            readOnly={busy}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? "email-error" : undefined}
            {...emailRegister}
          />
          {errors.email && (
            <p id="email-error" className="text-sm text-destructive">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="password">Contraseña</Label>
          <InputGroup className="h-10">
            <InputGroupInput
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              readOnly={busy}
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={!!errors.password}
              aria-describedby={
                [
                  errors.password && "password-error",
                  capsLock && "password-capslock",
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              onKeyDown={updateCapsLock}
              onKeyUp={updateCapsLock}
              {...passwordRegister}
              onBlur={(event) => {
                setCapsLock(false);
                return passwordRegister.onBlur(event);
              }}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={
                  showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                }
                aria-pressed={showPassword}
                aria-controls="password"
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          {errors.password && (
            <p id="password-error" className="text-sm text-destructive">
              {errors.password.message}
            </p>
          )}
          {capsLock && (
            <p
              id="password-capslock"
              className="text-sm text-amber-600 dark:text-amber-400"
            >
              Bloq Mayús está activado.
            </p>
          )}
        </div>
      </div>

      <Button type="submit" size="lg" className="h-10 w-full" disabled={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
        {redirecting
          ? "Ingresando…"
          : isSubmitting
            ? "Verificando…"
            : "Iniciar sesión"}
      </Button>
    </form>
  );
}
