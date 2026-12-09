#!/usr/bin/env python3
"""Cliente de sólo lectura para la API REST de SAE.

Uso:
  sae_api.py health
  sae_api.py whoami
  sae_api.py get <ruta> [clave=valor ...] [--max-chars N] [--out ARCHIVO]

Ejemplos:
  sae_api.py get /equipments q=scania limit=20
  sae_api.py get /tires/stock/summary
  sae_api.py get /tires/reports/export/brand-ranking --out /tmp/ranking.xlsx

Variables de entorno:
  SAE_API_URL       Base de la API, con el prefijo /api. Ej.: http://sae-backend:3000/api
  SAE_API_EMAIL     Usuario de servicio (rol USER recomendado).
  SAE_API_PASSWORD  Contraseña del usuario de servicio.
  SAE_TOKEN_CACHE   Opcional. Archivo de caché del token (default ~/.cache/sae-api/token.json).

Sólo hace GET (más POST /auth/login y /auth/refresh para autenticarse).
No depende de paquetes externos: sólo la biblioteca estándar de Python 3.8+.
"""

import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

DEFAULT_MAX_CHARS = 30000
TIMEOUT = 30


def fail(msg, code=1):
    print("ERROR: " + msg, file=sys.stderr)
    sys.exit(code)


def base_url():
    url = os.environ.get("SAE_API_URL", "").rstrip("/")
    if not url:
        fail("Falta SAE_API_URL (ej.: http://sae-backend:3000/api).")
    return url


def cache_path():
    return os.environ.get(
        "SAE_TOKEN_CACHE",
        os.path.join(os.path.expanduser("~"), ".cache", "sae-api", "token.json"),
    )


def read_cache():
    try:
        with open(cache_path(), "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def write_cache(tokens):
    path = cache_path()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "accessToken": tokens.get("accessToken"),
                "refreshToken": tokens.get("refreshToken"),
            },
            f,
        )
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def http(method, path, token=None, body=None, params=None):
    url = base_url() + urllib.parse.quote(path, safe="/-_.~")
    if params:
        url += "?" + urllib.parse.urlencode(params)
    data = None
    headers = {"Accept": "application/json"}
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
            return resp.status, resp.headers.get("Content-Type", ""), resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Content-Type", ""), e.read()
    except urllib.error.URLError as e:
        fail("No se pudo conectar con {}: {}".format(base_url(), e.reason))


def login():
    email = os.environ.get("SAE_API_EMAIL")
    password = os.environ.get("SAE_API_PASSWORD")
    if not email or not password:
        fail("Faltan SAE_API_EMAIL o SAE_API_PASSWORD.")
    status, _, raw = http("POST", "/auth/login", body={"email": email, "password": password})
    if status in (400, 401):
        fail("Login rechazado (HTTP {}). Revisar SAE_API_EMAIL y SAE_API_PASSWORD.".format(status))
    if status != 200:
        fail(
            "El backend falló al iniciar sesión (HTTP {}): {}".format(
                status, raw[:300].decode("utf-8", "replace")
            )
        )
    tokens = json.loads(raw)
    write_cache(tokens)
    return tokens["accessToken"]


def refresh(refresh_token):
    if not refresh_token:
        return None
    status, _, raw = http("POST", "/auth/refresh", body={"refreshToken": refresh_token})
    if status != 200:
        return None
    tokens = json.loads(raw)
    write_cache(tokens)
    return tokens.get("accessToken")


def authed_get(path, params=None):
    cache = read_cache()
    token = cache.get("accessToken") or login()
    status, ctype, raw = http("GET", path, token=token, params=params)
    if status == 401:
        token = refresh(cache.get("refreshToken")) or login()
        status, ctype, raw = http("GET", path, token=token, params=params)
    return status, ctype, raw


def parse_args(argv):
    path = None
    params = []
    max_chars = DEFAULT_MAX_CHARS
    out = None
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--max-chars":
            i += 1
            max_chars = int(argv[i])
        elif a == "--out":
            i += 1
            out = argv[i]
        elif path is None:
            path = a
        elif "=" in a:
            k, v = a.split("=", 1)
            params.append((k, v))
        else:
            fail("Argumento no reconocido: {} (los filtros van como clave=valor)".format(a))
        i += 1
    if not path:
        fail("Falta la ruta. Ej.: sae_api.py get /equipments q=scania")
    if not path.startswith("/"):
        path = "/" + path
    if path.startswith("/api/"):
        path = path[4:]
    if path.startswith("/auth/") and path != "/auth/profile":
        fail("Ruta no permitida.")
    return path, params, max_chars, out


def print_body(status, ctype, raw, max_chars, out):
    if out:
        with open(out, "wb") as f:
            f.write(raw)
        print("HTTP {} | {} | {} bytes guardados en {}".format(status, ctype, len(raw), out))
        return
    if "json" not in ctype:
        if ctype.startswith("text/"):
            text = raw.decode("utf-8", "replace")
        else:
            print(
                "HTTP {} | respuesta binaria ({}, {} bytes). "
                "Repetir con --out <archivo> para guardarla.".format(status, ctype, len(raw))
            )
            return
    else:
        try:
            text = json.dumps(json.loads(raw), ensure_ascii=False, indent=1)
        except ValueError:
            text = raw.decode("utf-8", "replace")
    print("HTTP {}".format(status))
    if len(text) > max_chars:
        print(text[:max_chars])
        print(
            "\n[...] Respuesta truncada: {} de {} caracteres. "
            "Afinar con filtros (q=, limit=, page=) o subir --max-chars.".format(max_chars, len(text))
        )
    else:
        print(text)


def main():
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help"):
        print(__doc__)
        return
    cmd, rest = sys.argv[1], sys.argv[2:]
    if cmd == "health":
        status, ctype, raw = http("GET", "/health")
        print_body(status, ctype, raw, DEFAULT_MAX_CHARS, None)
    elif cmd == "whoami":
        status, ctype, raw = authed_get("/auth/profile")
        print_body(status, ctype, raw, DEFAULT_MAX_CHARS, None)
    elif cmd == "get":
        path, params, max_chars, out = parse_args(rest)
        status, ctype, raw = authed_get(path, params)
        print_body(status, ctype, raw, max_chars, out)
        if status >= 400:
            sys.exit(2)
    else:
        fail("Comando desconocido: {}. Usar health, whoami o get.".format(cmd))


if __name__ == "__main__":
    main()
