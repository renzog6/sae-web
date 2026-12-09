#!/usr/bin/env python3
"""Genera references/endpoints.md a partir de sae-backend/openapi.json.

Uso (desde la raíz del monorepo):
  python integrations/hermes/sae-api/scripts/build_reference.py sae-backend/openapi.json

Correrlo después de `npm run openapi:export` y volver a copiar la skill a Hermes.
"""

import json
import os
import sys

BINARY_HINTS = ("/export", "/pdf", "/download", "/receipt", "-report")
# Rutas que en el backend exigen rol ADMIN aunque sean GET.
ADMIN_PREFIXES = (
    "/api/users",
    "/api/payroll",
    "/api/employee-accounts",
    "/api/treasury/custodians",
    "/api/treasury/transfers",
    "/api/treasury/payment-orders",
)


def is_admin(path):
    if path.startswith(ADMIN_PREFIXES):
        return True
    return path.startswith("/api/employees/{employeeId}/")


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else "sae-backend/openapi.json"
    with open(src, encoding="utf-8") as f:
        spec = json.load(f)

    groups = {}
    for path, methods in spec["paths"].items():
        op = methods.get("get")
        if not op or path.startswith("/api/auth"):
            continue
        tag = (op.get("tags") or ["otros"])[0]
        query = [p["name"] for p in op.get("parameters", []) if p.get("in") == "query"]
        flags = []
        if any(h in path for h in BINARY_HINTS):
            flags.append("binario: usar --out")
        if is_admin(path):
            flags.append("ADMIN")
        groups.setdefault(tag, []).append((path[4:], op.get("summary", ""), query, flags))

    lines = [
        "# Endpoints GET de la API de SAE",
        "",
        "Generado desde `sae-backend/openapi.json` por `scripts/build_reference.py`.",
        "Las rutas son relativas a `SAE_API_URL` (que ya incluye `/api`).",
        "`ADMIN` = requiere rol ADMIN; con el usuario de servicio (USER) devuelve 403.",
        "",
    ]
    for tag in sorted(groups):
        lines.append("## " + tag)
        lines.append("")
        for path, summary, query, flags in sorted(groups[tag]):
            line = "- `GET {}`".format(path)
            if summary:
                line += " — " + summary
            if query:
                line += ". Filtros: " + ", ".join("`{}`".format(q) for q in query)
            if flags:
                line += " _({})_".format("; ".join(flags))
            lines.append(line)
        lines.append("")

    out = os.path.join(os.path.dirname(__file__), "..", "references", "endpoints.md")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))
    print("Escrito " + os.path.normpath(out))


if __name__ == "__main__":
    main()
