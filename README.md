# SAE - Sistema de Administración de Empresas

Aplicación web para la gestión de empresas, personas, empleados, equipos,
mantenimiento y tesorería.

## Stack y puertos

| Servicio      | Versión / imagen                         | Puerto local |
| ------------- | ---------------------------------------- | -----------: |
| Frontend      | Next.js 16.5.1, React 19.3.1, Node.js 26 |         3303 |
| Backend       | NestJS 12.3.2, Prisma 7.10.1, Node.js 26 |         3305 |
| Base de datos | MySQL 9.7 LTS                            |         3307 |

El frontend se conecta al backend desde el navegador mediante `NEXT_PUBLIC_API_URL`
y desde el contenedor mediante `API_URL=http://sae-backend:3005/api`. El backend
espera MySQL en la red privada de Compose y aplica las migraciones versionadas con
`prisma migrate deploy` al arrancar.

La baja laboral de un empleado se registra desde su perfil. El motivo, el último
día laboral y el usuario que ejecutó la operación quedan asociados al legajo y a
su historial; no se elimina ni se marca el legajo como borrado lógico.

## Módulo de tesorería

La ruta autenticada `/treasury` permite operar cajas de efectivo, registrar
ingresos y egresos, gestionar pagos a empresas/empleados, transferencias,
adelantos y rendiciones. ADMIN administra y aprueba las operaciones financieras;
USER opera sólo las cajas asignadas y presenta rendiciones.

Los ingresos, egresos y ajustes generan recibos PDF internos numerados (hoja A4 con
el recibo en la mitad superior), generados desde la plantilla
`sae-backend/assets/template_recibo_caja.pdf` cada vez que se piden, que se ven
dentro de la app y se descargan desde el historial; se pueden seleccionar
varios movimientos y bajar sus recibos en un solo PDF. Los movimientos de una
caja se exportan a Excel por rango de fechas, con saldo corrido. No son
comprobantes fiscales ni liquidaciones de sueldo; los comprobantes separados de
transferencias quedan fuera de esta fase. El estado, las reglas y los pasos
pendientes están en [PLAN-TESORERIA-CAJAS.md](./PLAN-TESORERIA-CAJAS.md).

## Cuentas corrientes de empleados

Desde la ficha del empleado, la pestaña "Cuenta corriente" (sólo ADMIN) registra
el sueldo acordado, con historial por fecha de vigencia, y una cuenta corriente
con debe, haber y saldo corrido: haberes del mes, depósitos (caja de ahorro o
judicial), pagos en efectivo, adelantos, descuentos y ajustes. Los movimientos no
se editan ni se borran: se corrigen con una reversa. El estado de cuenta se
exporta a Excel. En la misma pestaña se cargan la cuenta sueldo (banco, CBU y
alias) y si el empleado tiene retención alimentaria.

La pantalla **Sueldos** (`/payroll`, sólo ADMIN) arma la liquidación del mes por
empresa: haberes, neto del recibo del estudio contable, retención alimentaria
(sólo para los marcados) y efectivo sugerido. Al confirmarla se acreditan los
haberes; al registrar los depósitos se debitan la caja de ahorro y la cuenta
judicial. Tiene reporte de depósitos en PDF y Excel, y un Excel de retenciones
alimentarias. «Pagos en efectivo» genera una orden de pago de Tesorería por
empleado; al pagarla el cajero, se debita en la cuenta corriente. Los adelantos
de sueldo en efectivo también se emiten como órdenes de Tesorería desde la cuenta
del empleado. La pestaña «Saldos» muestra el saldo de cada empleado a una fecha,
lo exporta a Excel y carga el saldo inicial leyendo la planilla histórica, con
vista previa antes de guardar. «Importar netos (PDF)» lee el «Resumen de
Sueldos» del estudio contable y completa el neto del recibo de cada empleado. Lo
que quedó para más adelante está en [ESTADO-ACTUAL.md](./ESTADO-ACTUAL.md).

## Catálogo de equipos

Cada equipo se clasifica en categoría → tipo → marca → modelo → versión.
El modelo (Hilux, G410, 8345R) pertenece a una marca y a un tipo, y no lleva
año. La versión es opcional (Hilux "4x4 DC", Scania G410 "A6X2") y se administra
desde el diálogo de edición del modelo en `/equipments/models`. El año de
fabricación, la patente, el chasis y el motor son datos de cada equipo. Al
elegir el modelo de un equipo, el tipo y la categoría tienen que coincidir con
los del modelo.

## Ejes y neumáticos

Las configuraciones de ejes se administran como plantillas reutilizables en
`/equipments/axle-templates` (camión, camioneta, acoplado, semirremolque,
tractor) y se aplican a un equipo en un paso desde
`/equipments/[id]/axle-configurator`; el ajuste manual por eje sigue disponible.
Las posiciones se numeran en orden físico y `/tires/assignments` muestra el
chasis con el neumático montado en cada rueda para montar, inspeccionar, rotar y
desmontar.

En `/tires/assignments`, una columna lateral que se puede ocultar lista los
equipos con ejes. Tiene búsqueda, filtros por tipo y por estado (libres,
completos, sin medida) y la ocupación de cada equipo. La URL guarda el equipo
elegido.

Un equipo puede llevar 1 o 2 auxilios: se agregan desde el configurador y se
montan, rotan y desmontan como cualquier rueda, pero no se numeran con las
ruedas ni suman km mientras están de auxilio.

Cada eje puede tener definida la medida de neumático que usa, por ejemplo una
adelante y otra atrás. La medida se carga en el configurador o se copia de otro
equipo del mismo modelo. Al asignar se ofrece sólo el stock de esa medida, y
montar otra medida es posible, pero genera un aviso.

`/tires/stock` compara el stock de cada medida con lo que pide la flota según
la medida de sus ejes: cuánto hay en depósito y en taller, cuántas posiciones
libres hay y dónde falta.

Para acceder desde otra máquina o en producción, `NEXT_PUBLIC_API_URL` debe usar
una dirección del backend alcanzable desde el navegador (nunca `localhost` salvo
que el navegador esté en el mismo servidor). Configurá también `CORS_ORIGINS` en
el backend con el origen exacto del frontend, incluyendo esquema y puerto, por
ejemplo `http://192.168.88.91:3003`. En producción usá las URLs públicas reales
con HTTPS y reconstruí el frontend después de cambiar `NEXT_PUBLIC_API_URL`.

## Repositorio

Es un monorepo: backend (`sae-backend/`) y frontend (`sae-frontend/`) viven en
este mismo repositorio Git, y un cambio que toca a los dos va en un solo commit.
Hasta diciembre de 2026 fueron submódulos con repositorios propios
(`renzog6/sae-backend` y `renzog6/sae-frontend`). Su historial de `main` se
importó completo bajo cada carpeta (`git log -- sae-backend/`) y sus tags se
conservan con prefijo (`backend/v1.2.0`, `frontend/v1.2.0`). Las ramas que no se
importaron siguen en esos repositorios.

```sh
git clone https://github.com/renzog6/sae-web.git
```

## Requisitos

Node.js 26.15.0 (ver `.nvmrc` de cada app) y npm 12.2.3. npm 12 bloquea los
scripts de instalación de las dependencias que no figuran en `allowScripts` del
`package.json`. Si una dependencia nueva los necesita, revisala con
`npm install-scripts ls` y aprobala con `npm install-scripts approve <paquete>`.

## Arranque local con Docker

1. Copiá `.env.example` a `.env` y completá las dos contraseñas y los dos secretos
   con valores aleatorios distintos de al menos 32 caracteres. Podés generarlos con
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
   No subas `.env` a Git.
2. Desde esta carpeta, ejecutá:

   ```sh
   docker compose config
   docker compose up --build -d
   docker compose ps
   ```

3. Abrí `http://localhost:3303`. La API queda disponible en `http://localhost:3305/api`.

Para levantar solo backend y base de datos:

```sh
docker compose -f docker-compose.backend.yml up --build -d
```

Para agregar el frontend a ese conjunto:

```sh
docker compose -f docker-compose.backend.yml -f docker-compose.frontend.yml up --build -d
```

Para base de datos y servicio de backup:

```sh
docker compose -f docker-compose.mysql-backup.yml up --build -d
```

La base nueva se crea desde las migraciones Prisma del backend. Los SQL legados
`sae-data/mysql/archive/legacy-schema-2025.sql` y `legacy-dump-2025-09.sql` están
archivados solo como referencia: no se importan porque sus tablas no coinciden con
el esquema actual de Prisma. MySQL guarda sus datos en `sae-data/mysql-data-97`
(`sae-data/mysql-data` queda con los datos de 8.0 hasta cerrar la migración a 9.7,
ver `PLAN-MYSQL-9.7.md`). Los
volúmenes `mysql-data`, `backend-data` y `backup-data` persisten los datos entre
reinicios. Para detener los servicios sin borrar datos, ejecutá `docker compose down`
(no agregues `-v`).
