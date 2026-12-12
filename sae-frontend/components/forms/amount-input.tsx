"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";

type AmountInputProps = Omit<
  ComponentProps<typeof Input>,
  "value" | "onChange" | "type" | "inputMode"
> & {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  /** Cantidad máxima de decimales (por defecto 2). */
  decimals?: number;
};

const groupThousands = (digits: string) =>
  digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Formato es-AR: punto para miles y coma decimal. */
function formatNumber(value: number, decimals: number): string {
  return new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}

/** Dígitos enteros admitidos: la columna es Decimal(15, 2). */
const MAX_INT_DIGITS = 13;

/** Limpia lo tecleado y lo devuelve con separador de miles. */
function normalize(raw: string, decimals: number): string {
  const cleaned = raw.replace(/[^\d,]/g, "");
  const commaAt = cleaned.indexOf(",");
  const intPart = (commaAt === -1 ? cleaned : cleaned.slice(0, commaAt))
    .replace(/^0+(?=\d)/, "")
    .slice(0, MAX_INT_DIGITS);
  if (commaAt === -1 || decimals === 0) return groupThousands(intPart);
  const decPart = cleaned.slice(commaAt + 1).replace(/,/g, "").slice(0, decimals);
  return `${groupThousands(intPart || "0")},${decPart}`;
}

/**
 * Texto pegado a formato es-AR. Acepta «1.234,56», «1,234.56» y «1234.56»:
 * el último separador es el decimal, salvo un único punto seguido de
 * exactamente tres dígitos («1.234»), que se toma como miles.
 */
function fromPasted(pasted: string): string {
  const text = pasted.replace(/[^\d.,]/g, "");
  const lastDot = text.lastIndexOf(".");
  const lastComma = text.lastIndexOf(",");
  // «1,234,567»: varias comas sin punto son separadores de miles (en-US).
  if (lastDot === -1 && text.split(",").length > 2) return text.replace(/,/g, "");
  if (lastDot === -1 || lastDot < lastComma) return text.replace(/\./g, "");
  const dots = text.split(".").length - 1;
  const afterDot = text.slice(lastDot + 1);
  const dotIsDecimal =
    lastComma !== -1 || (dots === 1 && afterDot.length !== 3);
  if (!dotIsDecimal) return text.replace(/[.,]/g, "");
  return `${text.slice(0, lastDot).replace(/[.,]/g, "")},${afterDot}`;
}

function parse(text: string): number | null {
  if (!text) return null;
  const n = Number(text.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * Campo numérico para importes: muestra el separador de miles mientras se
 * escribe (1.250.000,50) y entrega el número. La coma es el separador
 * decimal; el punto tecleado también la escribe.
 */
export function AmountInput({
  value,
  onChange,
  decimals = 2,
  onBlur,
  onKeyDown,
  ...props
}: AmountInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(() =>
    value == null ? "" : formatNumber(value, decimals),
  );

  // Valor cambiado desde afuera (reset del formulario, otra moneda…).
  useEffect(() => {
    if (parse(text) !== (value ?? null)) {
      setText(value == null ? "" : formatNumber(value, decimals));
    }
    // Sólo reacciona al valor externo; `text` es estado propio.
  }, [value, decimals]);

  const insertText = (el: HTMLInputElement, insert: string) => {
    el.setRangeText(insert, el.selectionStart ?? 0, el.selectionEnd ?? 0, "end");
    handleChange(el);
  };

  const handleChange = (input: HTMLInputElement) => {
    const caret = input.selectionStart ?? input.value.length;
    // Dígitos/comas que hay después del cursor: se cuenta desde el final
    // porque al principio se pueden agregar o quitar ceros.
    const significantAfter = input.value
      .slice(caret)
      .replace(/[^\d,]/g, "").length;
    const next = normalize(input.value, decimals);
    setText(next);
    onChange(parse(next));

    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el || document.activeElement !== el) return;
      let pos = next.length;
      let seen = 0;
      while (pos > 0 && seen < significantAfter) {
        pos--;
        if (/[\d,]/.test(next[pos])) seen++;
      }
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <Input
      {...props}
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={text}
      onChange={(e) => handleChange(e.target)}
      onKeyDown={(e) => {
        // El punto (teclado principal o numérico) escribe la coma decimal.
        if ((e.key === "." || e.code === "NumpadDecimal") && decimals > 0) {
          e.preventDefault();
          insertText(e.currentTarget, ",");
        }
        onKeyDown?.(e);
      }}
      onPaste={(e) => {
        e.preventDefault();
        insertText(e.currentTarget, fromPasted(e.clipboardData.getData("text")));
      }}
      onBlur={(e) => {
        // Al salir, quita una coma final suelta: «1.000,» → «1.000».
        if (text.endsWith(",")) setText(text.slice(0, -1));
        onBlur?.(e);
      }}
    />
  );
}
