// filepath: sae-frontend/components/companies/business-category-multi-select.tsx
"use client";

import { Check, ChevronsUpDown, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useBusinessCategories } from "@/lib/hooks/useCompanies";

interface BusinessCategoryMultiSelectProps {
  value: number[];
  onChange: (ids: number[]) => void;
  disabled?: boolean;
  /** Id del elemento que rotula el combobox. */
  ariaLabelledBy?: string;
}

/** Selección múltiple de rubros con búsqueda. */
export function BusinessCategoryMultiSelect({
  value,
  onChange,
  disabled,
  ariaLabelledBy,
}: BusinessCategoryMultiSelectProps) {
  const query = useBusinessCategories();
  const options = (query.data?.data ?? []) as Array<{
    id: number;
    name: string;
  }>;
  const selected = new Set(value);

  const toggle = (id: number) => {
    onChange(
      selected.has(id) ? value.filter((v) => v !== id) : [...value, id],
    );
  };

  return (
    <div className="space-y-2">
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-label={ariaLabelledBy ? undefined : "Rubros"}
            aria-labelledby={ariaLabelledBy}
            disabled={disabled}
            className="w-full justify-between font-normal"
          >
            {value.length ? `${value.length} elegido(s)` : "Elegí los rubros"}
            <ChevronsUpDown className="opacity-50" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-(--radix-popover-trigger-width) min-w-64 p-0"
          align="start"
        >
          <Command>
            <CommandInput placeholder="Buscar rubro" />
            <CommandList>
              <CommandEmpty>Sin resultados.</CommandEmpty>
              <CommandGroup>
                {options.map((o) => (
                  <CommandItem
                    key={o.id}
                    value={o.name}
                    onSelect={() => toggle(o.id)}
                  >
                    <Check
                      className={selected.has(o.id) ? "opacity-100" : "opacity-0"}
                      aria-hidden
                    />
                    <span className="truncate">{o.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((id) => {
            const name = options.find((o) => o.id === id)?.name ?? `#${id}`;
            return (
              <Badge key={id} variant="secondary" className="gap-1">
                {name}
                {!disabled && (
                  <button
                    type="button"
                    aria-label={`Quitar ${name}`}
                    onClick={() => toggle(id)}
                  >
                    <X className="size-3" aria-hidden />
                  </button>
                )}
              </Badge>
            );
          })}
        </div>
      )}
    </div>
  );
}
