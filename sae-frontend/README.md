# SAE Frontend

A comprehensive enterprise web application built with **Next.js 16 (App Router)**, **TypeScript 5.x**, and **Tailwind CSS 4.0**. Modern, responsive, and accessible interface integrating JWT authentication, user management, companies, employees, equipment, tires, contacts, and locations.

## 📋 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Architecture](#-architecture)
- [Tech Stack](#-tech-stack)
- [Prerequisites](#-prerequisites)
- [Installation](#-installation)
- [Environment Variables](#-environment-variables)
- [Development](#-development)
- [Production Build](#-production-build)
- [Docker](#-docker)
- [Backend Integration](#-backend-integration)
- [Authentication](#-authentication)
- [API Integration](#-api-integration)
- [Data Tables](#-data-tables)
- [Project Structure](#-project-structure)
- [Documentation](#-documentation)
- [Contributing](#-contributing)
- [License](#-license)

## 🚀 Overview

SAE Frontend is a Next.js 16 App Router application using TypeScript 5.x, Tailwind CSS 4, NextAuth.js credentials authentication, Zod forms, and TanStack Query for server data.

### 📊 Project Statistics

- **Version**: 1.1.0
- **License**: MIT
- **Framework**: Next.js 16.5.1 (App Router)
- **Language**: TypeScript 5.x (strict mode)
- **UI Framework**: Tailwind CSS 4 + shadcn/ui

## ✨ Features

### 🔐 Enterprise Authentication & Security

- **NextAuth.js**: JWT authentication with the credentials provider
- **Route Protection**: Protected application routes and role checks in `proxy.ts`
- **Session Management**: Access/refresh tokens with automatic expiration
- **Role Checks**: Role-aware navigation and protected application routes
- **Dynamic Navigation**: Menu filtered by user roles
- **CSRF Protection**: Configured for additional security

### 📊 Complete Data Management

- **👥 Users**: Full CRUD with roles and permissions (USER, ADMIN)
- **🏢 Companies**: Complete management with multi-select business categories (rubros).
  Own companies (`isOwn`, group companies) are told apart from third parties:
  list filter "Propias / Terceros", badge on the list and detail, and the
  company selectors of equipment, treasury cash boxes and payroll only offer own
  companies. The equipment detail has a **Titulares** card with the ownership
  history, **Cambiar titular** and **Deshacer último cambio** (ADMIN)
- **🏢 Active company**: selector in the top bar (enabled own companies +
  "Todas las empresas"). The choice is saved in the user preferences and sent
  as the `X-Company-Id` header (`lib/api/active-company.ts`); switching it
  invalidates every query. The employee, equipment (with a "Titular" column
  under "Todas"), equipment transaction, payroll, treasury and dashboard views
  show only the active company; new employees, equipment and cash boxes preload
  it (or the user default company with "Todas") and let you change it among own
  companies. A 403 "No tenés acceso a esa empresa" resets the selection to
  "Todas" and retries once. The user detail has an **Empresas habilitadas** card
  (ADMIN) and the user form picks the default company among own companies
- **📎 Documents**: shared `EntityDocuments` component (employees and
  equipment) with document types, dates, expiry badges, photo gallery, inline
  image/PDF preview and ADMIN-only soft delete.
- **👷 Employees**: HR with categories, positions, vacations, and documents.
  Administrators can register a termination from the employee profile with a
  reason and effective date, preserving the employee file and showing the event
  in its history.
- **🧾 Employee accounts**: ADMIN-only "Cuenta corriente" tab in the employee
  profile with the agreed salary history, a running-balance ledger (salary,
  bank/judicial deposits, cash payments, advances, deductions, adjustments),
  reversals instead of edits, Excel export, and the payroll data (bank account
  and the food-support withholding flag).
- **🧮 Payroll**: ADMIN-only `/payroll` screen for the monthly run per company:
  editable draft, confirm (credits salaries), register deposits, cash payments
  as Treasury payment orders, void, deposits report (PDF/Excel) and a
  food-support withholdings Excel. Salary advances in cash are issued from the
  employee account and debited when Treasury pays them. The «Saldos» tab lists
  every employee balance at a date, exports it to Excel and imports opening
  balances from the legacy spreadsheet with a reviewable preview. «Importar
  netos (PDF)» fills each line net from the accountant payroll summary PDF.
- **❓ Help**: `/help` lists step-by-step guides by module, with search. Guides
  are Markdown files in `content/help/` (frontmatter: `title`, `description`,
  `module`, `order`), rendered with `react-markdown` and generated as static
  pages at build time. The header **?** button opens the guide for the current
  screen (`lib/help/modules.ts`).
- **🏠 Dashboard and navigation**: the home dashboard shows live figures from
  `/dashboard/summary` and pending tasks; the sidebar is grouped by area, stays
  fixed on desktop and collapses to icons.
- **💵 Treasury**: The authenticated `/treasury` workspace supports cash boxes,
  balances, income/expense movements, company/employee payments, transfers,
  advances, and employee expense renditions. ADMIN manages financial approvals;
  USER can operate assigned boxes and submit renditions. Creating a box, income,
  expense, adjustment, closing, reversals, transfers, payment orders and
  renditions each open their own dialog. Receipts (A4 sheet, receipt on the top half) are
  previewed in the app right after recording a movement and can be downloaded
  from the movement history. Several movements can be selected to download
  their receipts as one PDF, and a box's movements export to Excel for a
  chosen date range; transfer receipts are outside this phase.
- **📞 Contacts**: Polymorphic system for companies and people (email, phone, WhatsApp, etc.)
- **👤 People & Families**: Physical person management with family relationships
- **📍 Locations**: Complete geographic system (countries, provinces, cities, addresses)
- **🏷️ Catalogs**: Brands, units, equipment, categories, and types
- **🛞 Tires**: Specialized lifecycle management with assignments, rotations, recaps, and inspections.
  `/tires/assignments` shows the equipment as a top-down chassis diagram (serial,
  size, and km under each wheel). A collapsible fleet sidebar lists equipment
  with axles, with search, type and status filters (free positions, complete,
  missing sizes), an occupancy bar per equipment, and ↑/↓ navigation. The
  selected equipment is kept in `?equipmentId=`. Mounting warns, without blocking, when the two tires of a dual pair
  have different sizes; rotations close the current assignment and open a new one
  at the target position, in the same or another equipment.
- **🗂️ Equipment Catalog**: equipment is classified as category → type →
  brand → model → version. `/equipments/models` lists models with their
  versions and equipment count; versions (e.g. Hilux "4x4 DC") are added,
  renamed and removed from the model's edit dialog. The model has no year:
  the manufacturing year belongs to each equipment. The equipment form picks
  the version after the model, and the list has a filterable Versión column.
- **🚛 Axle Templates**: `/equipments/axle-templates` manages reusable axle
  configurations (create, edit with live preview, duplicate, delete, restore;
  ADMIN only). `/equipments/[id]/axle-configurator` applies a template to an
  equipment in one step, suggesting the ones matching its type, and keeps manual
  per-axle adjustment as a secondary tab.
- **🛟 Spare Tires**: the axle configurator adds 1 or 2 spare positions (a
  `SPARE` axle with `SP1`/`SP2`). The chassis diagram shows them as A1/A2 behind
  the chassis; the assignments screen counts them apart from the wheels and
  filters equipment with an empty spare.
- **📏 Tire Sizes per Axle**: the axle configurator lets ADMIN set the tire size
  each axle uses (e.g. one size on the front and another on the rear) or copy them
  from another equipment, listing same-model equipment first. When mounting, the
  dialog offers only in-stock tires of the axle's size; "Mostrar otras medidas"
  allows exceptions, which show a warning after mounting.
- **📦 Tire Stock** (`/tires/stock`): stock vs. fleet demand per size. KPIs
  (in stock, in the shop, free positions, sizes short), search, coverage filter
  (Faltante, Justo, Cubierto, Sin demanda) and an expandable row per size with
  models, the tires in stock and the equipment with free positions.
- **📋 History**: Incidents, maintenance, events, and complete auditing

### 🎨 Enterprise Professional UI

- **🎯 Accessible UI**: shadcn/ui and Radix UI components
- **🌓 Dynamic Enterprise Theme**: Light/dark/professional with next-themes, automatic persistence, and branding
- **📝 Advanced Forms**: Real-time validation with Zod + React Hook Form + contextual visual feedback
- **📊 Interactive Enterprise Tables**: TanStack Table with multi-column sorting, advanced filters, intelligent pagination, and export
- **🔔 Professional Notifications**: Toast system with Framer Motion, fluid animations, and success/warning/error/info categories
- **📱 Complete Responsive Design**: Adaptive layout with optimized breakpoints for desktop/tablet/mobile/printing
- **🧭 Intelligent Sidebar**: Contextual navigation with automatic collapse, dynamic breadcrumbs, and persistent state
- **🔍 Enterprise Global Search**: Command palette with fuzzy search, quick navigation, and keyboard shortcuts
- **📈 Executive Dashboard**: Overview with key metrics, interactive charts, and quick access to critical modules
- **🛞 Chassis Axle Diagram**: `ChassisAxleDiagram` (`components/tire/chassis-axle-diagram.tsx`) draws the chassis top-down with numbered wheels in physical order; it is used for template previews, the axle configurator, and the operational assignment view
- **⚡ Visual Performance**: Lazy loading, skeleton states, optimized loading states, and fluid transitions

### 🏗️ Advanced Enterprise Technical Architecture

- **🚀 Next.js 16 App Router**: Modern routing with nested layouts, loading states, and error boundaries
- **📝 TypeScript**: Strong typing with strict mode
- **💾 TanStack Query Enterprise**: Optimized server/client state management with intelligent caching, background refetching, and optimistic updates
- **🌐 API Client**: Shared native `fetch` client with JWT handling, one token-refresh retry on 401, and request timeouts
- **🧩 Modular Components**: Reusable UI organized by business domain
- **🎣 Enterprise Custom Hooks**: Business logic separated, testable, and reusable with advanced composition
- **✅ Robust Enterprise Validations**: Zod schemas for complete type safety with complex business validations
- **🏷️ Centralized Constants**: Enums, labels, configurations, and metadata organized by domain
- **🔄 State Management**: TanStack Query for server data and React state for local UI state
- **🛡️ Error Boundaries**: Granular error handling with automatic recovery and structured logging
- **📊 Business Logic Layer**: Clear separation between UI, business logic, and API services

## 🏗️ Architecture

### Modular Application Architecture

The project separates route rendering, reusable UI, API access, server-data hooks, and validation into focused areas:

#### **🏗️ Domain-Driven Structure**

- **🗂️ App Router Enterprise**: Routes organized by nested directories with layouts, loading states, and error boundaries
- **🧩 Components by Module**: UI components grouped by business functionality with advanced composition
- **🔀 Enterprise Concerns Separation**: API, hooks, validations, constants, and business logic in specialized layers
- **📝 Enterprise Type Safety**: Shared types, centralized enums, and business validations
- **💾 State Management**: TanStack Query for server data and React state for local UI state

#### **🔄 Optimized Enterprise Data Flow**

1. **🔐 Authentication**: NextAuth.js manages credentials and JWT sessions
2. **📡 API Calls**: `ApiClient` uses native `fetch`, attaches the session token, and refreshes it after a 401
3. **💾 Intelligent State Management**: TanStack Query with intelligent cache, background refetching, and optimistic updates
4. **🔄 Reactive UI Updates**: Custom React hooks with composition for complex business logic
5. **✅ Enterprise Validations**: Zod schemas with business validations, complete type safety, and contextual feedback

#### **🛡️ Enterprise-Level Security**

- **🚧 Route Protection**: `proxy.ts` protects configured routes and applies role checks
- **🔑 JWT Sessions**: NextAuth JWT sessions with refresh attempts after API 401 responses
- **👥 Role Checks**: Admin-only application routes are checked in `proxy.ts`; backend authorization remains authoritative
- **🔍 Dual Input Validation**: Client/server synchronized validations with real-time visual feedback
- **🛡️ XSS/CSRF Protection**: Automatic sanitization, security headers, and strict input validations
- **📊 Audit Trail**: Complete logging of critical actions with traceability and accountability

## 🛠 Tech Stack

### 🚀 Core Enterprise Framework

- **Next.js** 16.5.1 - React framework with App Router
- **React** 19.3.1
- **TypeScript** 5.x - Strict static typing

### 🎨 Professional UI & Styling

- **Tailwind CSS** 4.1.17 - Cutting-edge utility-first CSS framework
- **shadcn/ui** - Customizable and accessible UI components (200+ components)
- **Radix UI** - Headless primitives for maximum accessibility
- **Lucide React** 0.560.0 - Consistent and modern iconography
- **Framer Motion** 12.23.26 - Fluid and professional animations
- **next-themes** 0.4.6 - Theme management with automatic persistence

### 📊 Advanced State & Data Management

- **TanStack Query** 5.90.12 - Intelligent server/client state management
- **Native Fetch** - HTTP transport used by the shared `ApiClient`
- **@tanstack/react-table** 8.21.3 - Data tables with virtualization and filters

### 📝 Forms & Validation

- **React Hook Form** 7.68.0 - Performant form management
- **@hookform/resolvers** 5.2.1 - Zod integration with RHF
- **Zod** 4.1.13 - Schema validation with type inference

### 🔐 Enterprise Authentication

- **NextAuth.js** 4.24.13 - Credentials provider with JWT sessions
- **JWT Management**: Access/refresh tokens with automatic renewal
- **Session Handling**: Session persistence and management

### 🛠️ Utilities & Tools

- **class-variance-authority** 0.7.1 - Dynamic CSS variant system
- **clsx** 2.1.1 - Optimized conditional class utilities
- **tailwind-merge** 3.4.0 - Intelligent Tailwind class merging
- **cmdk** 1.1.1 - Command palette for global search

### 💻 Enterprise Development & Quality

- **ESLint**: Project linting through `npm run lint`
- **TypeScript**: Type checking through `npm run typecheck`
- **OpenAPI Types**: Regenerate API types with `npm run openapi:types`

## 📋 Prerequisites

- Node.js 26.15.0 (see `.nvmrc`) and npm 12.2.3
- npm
- Git
- SAE backend and its local test database for authenticated features

## 🚀 Installation

```bash
# Clone the SAE monorepo; the frontend lives in sae-frontend/
git clone https://github.com/renzog6/sae-web.git
cd sae-web/sae-frontend

# Install dependencies from the lockfile
npm ci
```

## 🔧 Environment Variables

Create a `.env.local` file in the project root with the following variables:

```env
# Environment
NODE_ENV=development

# Backend API (NestJS)
NEXT_PUBLIC_API_URL=http://localhost:3305/api
API_URL=http://localhost:3305/api

# NextAuth
NEXTAUTH_URL=http://localhost:3003
# Generate a unique local secret; do not commit it.
NEXTAUTH_SECRET=<generated-secret>


# Optional: Additional configuration
# NEXT_PUBLIC_APP_NAME=SAE Frontend
# NEXT_PUBLIC_APP_VERSION=1.1.0
```

### Environment Variables Explanation

- `NEXT_PUBLIC_API_URL`: Public URL for the SAE backend API (used in browser)
- `API_URL`: Backend URL for server-side calls
- `NEXTAUTH_URL`: Complete URL where the app is running
- `NEXTAUTH_SECRET`: Local secret for NextAuth (generate a random value)

## 💻 Development

```bash
# Start the frontend development server
npm run dev

# Server will be available at http://localhost:3003
```

### Development Scripts

```bash
npm run dev          # Development server (port 3003)
npm run build        # Production build
npm run start        # Production server (port 3003)
npm run lint         # Code linting with ESLint
npm run typecheck    # TypeScript type check
npm run openapi:types # Regenerate OpenAPI types
```

## 🏗️ Production Build

```bash
# Build for production
npm run build

# Start production server
npm run start
```

Next.js produces the production bundle with the configured project build.

## 🐳 Docker

The repository includes a `Dockerfile` for container packaging. It is not part
of local development: run the frontend and backend with their npm scripts and
use the existing local test database. Production container deployment is not
documented here until a deployment target is selected.

## 🔗 Backend Integration

The frontend connects to the SAE NestJS API using `API_URL` for server-side
requests and `NEXT_PUBLIC_API_URL` in the browser. Domain services under
`lib/api/` define backend paths and response types.

## 🔐 Authentication

### NextAuth.js Configuration

The application uses NextAuth.js 4 with the credentials provider:

- **JWT Strategy**: Stateless authentication with access/refresh tokens
- **Automatic Refresh**: `ApiClient` attempts token refresh after a 401 response
- **Session Management**: Secure session handling with persistence
- **Route Checks**: `proxy.ts` protects configured routes; backend permissions are authoritative

### Authentication Flow

1. User submits credentials on login page
2. NextAuth calls backend `/auth/login` endpoint
3. Tokens are held in the NextAuth JWT session
4. `proxy.ts` checks configured protected routes
5. `ApiClient` attempts a refresh after a 401 response

## 📡 API Integration

### ApiClient Architecture

The application uses `ApiClient`, a wrapper around native `fetch`:

```typescript
// Example API call
import { CompaniesService } from "@/lib/api/companies/companies.service";

const companies = await CompaniesService.getAll({ page: 1, limit: 10 });
```

### Key Features

- Adds the NextAuth access token when available
- Attempts one refresh and request retry after a 401
- Uses a 10-second request timeout
- Supports JSON and `FormData` requests

### Custom Hooks Pattern

Services can expose TanStack Query hooks through `createApiHooks`; see
`lib/api/companies/companies.service.ts` and `lib/hooks/createApiHooks.ts`.

Catalogs used in tables and selectors must load every record: use
`useGetAllNoLimit()` or pass `{ limit: 0 }`. Without it the API returns its
default page of 10.

## 📋 Data Tables

Every table uses `@/components/data-table` (see
[PLAN-TABLAS.md](../PLAN-TABLAS.md)):

- Lists (catalogs, large lists, treasury, payroll history, balances, employee
  history) use `DataTable` with `useDataTable`.
- Views with totals, running balances, grouping or inline editing (payroll
  lines, employee account, cash movements, rendition items, tire stock,
  import previews) use `SimpleTable` and `SimpleCell`: same look, no sorting
  or paging. Pass `{ label, align: "right" }` for amount headers and totals
  through `footer`.

| Piece | Purpose |
| --- | --- |
| `useDataTable` | Builds the TanStack table. `mode: "client"` (default) for full catalogs; `mode: "server"` with `rowCount` for paginated lists. |
| `useTableState` / `useUrlTableState` | Page, page size, search, filters and sorting, in memory or in the URL. `serverParams` has them debounced for API queries. |
| `DataTable` | Table with sticky header, skeleton, error, empty and "no results" states, row click and pagination. |
| `DataTableToolbar` | Search, one filter per column with `meta.filter`, clear button, actions slot and column menu. |
| `DataTableRowActions` | Three-dot menu per row; destructive actions go last. |
| `getSelectionColumn` | Checkbox column (`enableRowSelection: true`). |
| `SimpleTable` / `SimpleCell` | Stateless table with the same look, for totals, balances and inline editing. |

Column conventions:

- A string `header` becomes a sortable header automatically.
- `meta.label` names the column in the column menu; `meta.align: "right"` for
  numbers and amounts (adds `tabular-nums`).
- `meta.filter: { variant: "select", options }` with `filterFn: inSelectionFilter`
  adds a multi-select filter with counts.
- Search ignores case and accents (`includesTextFilter`).
- Formatters live in `lib/utils/format.ts` (`formatMoney`, `formatNumber`,
  `formatKm`, `formatDate`, `formatText`). Use `toNumber` for Prisma decimals.
- Row actions: `getActionsColumn(row => actions, row => label)`. Active/inactive
  status: `getActiveStatusColumn()` (faceted "Estado" filter).
- Pass the query's `isPending` as `isLoading`: React Query pauses retries while
  the window is in the background, and `isLoading` is then `false` with no data.

```tsx
const columns: ColumnDef<City>[] = [
  { accessorKey: "name", header: "Ciudad" },
  {
    id: "province",
    accessorFn: (c) => c.province?.name ?? "—",
    header: "Provincia",
    filterFn: inSelectionFilter,
    meta: { filter: { variant: "select", options: provinceOptions } },
  },
  {
    id: "actions",
    enableHiding: false,
    cell: ({ row }) => (
      <DataTableRowActions
        label={`Acciones de ${row.original.name}`}
        actions={[{ label: "Editar", icon: Pencil, onSelect: () => edit(row.original) }]}
      />
    ),
  },
];

const { data, isPending, isFetching, error, refetch } =
  useCities().useGetAllNoLimit();
const { table } = useDataTable({
  data: data?.data ?? [],
  columns,
  state: useUrlTableState(), // optional; requires a <Suspense> ancestor
  storageKey: "cities", // remembers hidden columns
});

<DataTable
  table={table}
  isLoading={isPending}
  isFetching={isFetching}
  error={error}
  onRetry={refetch}
  onRowClick={(city) => router.push(`/settings/locations/${city.id}`)}
  toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar ciudad..." />}
/>;
```

For server mode (equipment, employees, vacations, companies, tires and
equipment transactions), create the state first, turn `state.serverParams` into
API params with `toServerQuery` and pass `mode: "server"`, `rowCount` and the
same `state` to `useDataTable`:

```tsx
// Column id → backend param. Column ids that are sortable must be in the
// service whitelist (`getSortableFields`); disable sorting on the rest.
const QUERY_MAPPING = {
  filters: { brand: "brandName", category: "categoryId" },
  sort: { fullName: "lastName" },
};

const state = useUrlTableState({
  initialSorting: [{ id: "internalCode", desc: false }],
  initialColumnFilters: [{ id: "status", value: ["ACTIVE"] }],
});
const query = toServerQuery(state.serverParams, QUERY_MAPPING);
const { data, isPending, isFetching, error, refetch } = useQuery({
  queryKey: ["equipments", "list", query],
  queryFn: () => EquipmentsService.getAll(query),
  placeholderData: keepPreviousData, // keeps the previous page while loading
});
const { table } = useDataTable({
  mode: "server",
  data: data?.data ?? [],
  rowCount: data?.meta?.total ?? 0,
  columns,
  state,
});
```

- `meta.filter: headerTextFilter()` draws a text filter under the column
  header (lists with many text filters); the toolbar keeps search and selects.
- `meta.filter: { variant: "select", options, multiple: false }` for backend
  params that take a single value (status, category).
- Removing a default filter writes `f=0` to the URL, so "all statuses"
  survives a reload.

`useUrlTableState` calls `useSearchParams`, so the component using it must sit
inside `<Suspense>` or the production build fails.

## 📁 Project Structure

```
sae-frontend/
├── app/                               # Next.js App Router
│   ├── api/
│   │   └── auth/[...nextauth]/        # NextAuth API routes
│   ├── companies/                     # Company management
│   │   ├── [id]/                      # Company detail/edit
│   │   ├── business-categories/       # Rubros (business categories)
│   │   └── list/                      # Company list
│   ├── dashboard/                     # Main dashboard
│   ├── employees/                     # Employee management
│   │   ├── [id]/                      # Employee detail
│   │   ├── categories/                # Employee categories
│   │   └── vacations/                 # Vacation management
│   ├── equipments/                    # Equipment management
│   │   ├── [id]/axle-configurator/    # Apply axle templates / manual axles
│   │   └── axle-templates/            # Axle template administration
│   ├── treasury/                      # Cash management workspace
│   ├── login/                         # Authentication page
│   ├── settings/                      # System settings
│   └── tires/                         # Tire management
│       ├── assignments/               # Tire assignments
│       ├── inspections/               # Tire inspections
│       └── stock/                     # Tire stock vs. fleet demand by size
├── components/                        # React components
│   ├── ui/                            # shadcn/ui primitives
│   ├── layouts/                       # Layout components
│   ├── treasury/                      # Cash, payment, and rendition panels
│   ├── forms/                         # Reusable forms
│   └── data-table/                    # Standard data table (import from index.ts)
├── lib/                               # Business logic & utilities
│   ├── api/                           # API services
│   │   ├── apiClient.ts               # HTTP client
│   │   ├── auth.ts                    # NextAuth configuration
│   │   ├── treasury/                  # Treasury API service
│   │   ├── server-files/              # Upload and download services
│   │   └── reports/                   # Report downloads
│   ├── hooks/                         # Custom React hooks
│   │   └── useTreasury.ts              # Treasury queries and mutations
│   ├── types/                         # TypeScript definitions
│   │   └── domain/treasury.ts          # Treasury domain types
│   ├── validations/                   # Zod schemas
│   └── utils/                         # Utility functions
├── proxy.ts                           # Protected route checks
├── next.config.ts                     # Next.js configuration
├── tailwind.config.js                 # Tailwind CSS config
├── components.json                    # shadcn/ui config
├── Dockerfile                         # Docker configuration
└── package.json                       # Dependencies & scripts
```

## 📚 Documentation

- [Documentation index](./docs/README.md)
- [Getting started](./docs/getting-started.md)
- [Architecture](./docs/architecture.md)
- [API integration](./docs/api-integration.md)
- [Treasury implementation plan](../PLAN-TESORERIA-CAJAS.md)

## 🤝 Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the repository contribution
workflow.

### Development Workflow

1. **Fork** the repository
2. **Create** a feature branch: `git checkout -b feature/your-feature`
3. **Make** your changes following the established patterns
4. **Test** your changes thoroughly
5. **Commit** with conventional commits: `git commit -m "feat: add new feature"`
6. **Push** to your branch: `git push origin feature/your-feature`
7. **Create** a Pull Request

### Code Standards

- **TypeScript**: Strict mode enabled, no `any` types
- **ESLint**: Follow all linting rules (configured for enterprise standards)
- **Formatting**: Follow the formatting already used in the touched files
- **Components**: PascalCase, `.tsx` extension
- **Hooks**: camelCase, `use` prefix
- **Utilities**: camelCase, `.ts` extension
- **Types**: All components and functions must be fully typed
- **Naming**: Use descriptive names, avoid abbreviations

### Commit Convention

This project follows [Conventional Commits](https://conventionalcommits.org/):

```
type(scope): description

Types:
- feat: New features
- fix: Bug fixes
- docs: Documentation
- style: Code style changes
- refactor: Code refactoring
- test: Testing
- chore: Maintenance
- perf: Performance improvements
- deps: Dependency updates

Scopes:
- api: API services and clients
- components: UI components
- hooks: Custom React hooks
- types: TypeScript definitions
- utils: Utility functions
- docs: Documentation
```

### Pull Request Guidelines

- Include a clear description of changes
- Reference related issues with `Fixes #issue-number`
- Run `npm run lint` and `npm run typecheck`; this frontend currently has no test script
- Update documentation if needed
- Follow the established code patterns
- Keep PRs focused on a single feature/fix

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

**Developed by**: Renzo O. Gorosito
**Version**: 1.1.0
**Last Reviewed**: 2026-12-02
