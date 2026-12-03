# Morecedont — EMR Frontend

## 1. Descripción del proyecto

**Morecedont** ("Sonrisas Inteligentes") es una plataforma SaaS de **historias clínicas odontológicas** dirigida a doctores y clínicas dentales. Permite gestionar pacientes, levantar historias clínicas estructuradas (antecedentes médicos, examen dental, endodoncia, plan de tratamiento, pagos), transferir pacientes entre doctores, agendar citas sincronizadas con Google Calendar y adjuntar archivos clínicos (radiografías, PDFs, DICOM).

El producto está en español y la audiencia principal es Latinoamérica (los enums de moneda incluyen `USD`, `VES`, `EUR`).

Este repositorio es el **frontend** (Next.js App Router) — la base de datos vive en Supabase (PostgreSQL gestionado), incluyendo Auth y Storage. No hay un backend separado: las mutaciones se hacen con **Server Actions** de Next.js que usan Prisma directamente contra Supabase Postgres.

## 2. Stack tecnológico

| Capa | Tecnología | Versión |
|---|---|---|
| Framework | Next.js (App Router) | `16.2.1` |
| Runtime React | React + React DOM | `19.2.4` |
| Lenguaje | TypeScript (strict) | `^5` |
| Estilos | Tailwind CSS v4 (`@tailwindcss/postcss`) | `^4` |
| ORM | Prisma | `^6.19.2` |
| Auth + Storage + DB | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | ssr `^0.10.0`, js `^2.101.0` |
| Fechas | `date-fns` (con locale `es`) | `^3.6.0` |
| Iconos | Material Symbols Outlined (Google Fonts CDN) | — |
| Tipografía | Inter (body), Manrope (headlines) — `next/font/google` | — |
| Lint | ESLint 9 + `eslint-config-next` | — |
| Email | Resend (`resend`) | `^6.12.4` |
| Google Calendar | `googleapis` (OAuth + Calendar API) | `^171.4.0` |

> **Importante:** esta versión de Next.js puede tener cambios incompatibles con lo que tu modelo conoce de entrenamiento. Antes de escribir código, leé la guía relevante en `node_modules/next/dist/docs/`. Atendé los avisos de deprecación.

## 3. Estructura del proyecto

```
morecedont-emr-frontend/
├── .claude/
│   ├── mae-proyecto.md             # Config que leen las skills de MAE Labs (cierre, ClickUp, gates)
│   ├── skills/
│   │   ├── design-system/          # Tokens, botones, badges, forms, cards + gate de diseño
│   │   ├── responsive-mobile-first/ # Reglas mobile-first + patrones.md (auto-cargada al editar tsx/jsx)
│   │   ├── morecedont-ux-writing/  # Voz y copy (tuteo)
│   │   ├── morecedont-skeleton/    # Convención de loading.tsx
│   │   └── feature-*/              # Diagnóstico, prompt e implementación de features
│   ├── hooks/
│   │   ├── post-write.sh           # Entrypoint del hook PostToolUse (Write|Edit)
│   │   └── responsive-check.sh     # Valida responsive-mobile-first (BLOQUEA en error)
│   ├── settings.json               # Configura el hook PostToolUse
│   ├── design-reference/           # design-system.html / .png renderizados
│   ├── auth_solve.md               # Notas históricas
│   ├── bugfix_prompts/             # Prompts de fixes pasados
│   └── implementations_prompts/    # Prompts originales de cada feature
├── CLAUDE.md                       # Este archivo
├── DESIGN.md                       # Design system "Clinical Curator"
├── README.md                       # Boilerplate de create-next-app
├── doc/
│   ├── schema.sql                  # DDL canónico (Postgres / Supabase): tablas, enums, RLS, policies, buckets
│   ├── deploy-handoff.md           # Estado del deploy en Vercel (MAE Labs) y plan staging/prod
│   ├── performance.md              # Diagnóstico de rendimiento y caché (contexto histórico)
│   ├── home_content.md             # Copy de la landing
│   └── morecedont-design-system.html
├── design/                         # Mockups de Stitch
├── emails/welcome_email.html       # Plantilla del email de bienvenida
├── scripts/bench/                  # Benchmarks de latencia DB (referencia, no producción ni tests)
├── prisma/
│   ├── schema.prisma               # ÚNICO source-of-truth para tipos del cliente Prisma
│   └── seed.ts                     # No-op: los usuarios se crean vía Supabase Auth
├── prisma.config.ts                # Apunta a prisma/migrations (carpeta no existe)
├── public/                         # Assets estáticos (logos, hero-section-dental.jpg)
├── types/supabase.d.ts             # Tipo Profile mínimo (legacy; preferir tipos de Prisma)
├── src/
│   ├── app/
│   │   ├── layout.tsx              # Root layout: fuentes Inter + Manrope, Material Symbols
│   │   ├── page.tsx                # Landing pública en `/`
│   │   ├── globals.css             # Design system (Tailwind v4 + @theme inline)
│   │   ├── (home)/components/      # Secciones de la landing
│   │   ├── (auth)/
│   │   │   ├── login/              # /login
│   │   │   ├── register/           # /register, /register/pending, /register/rejected
│   │   │   ├── forgot-password/    # Pide el email de recuperación
│   │   │   ├── reset-password/     # Nueva contraseña (con sesión de recuperación)
│   │   │   └── auth/confirm/       # Callback del link de recuperación de Supabase
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx          # Carga el perfil y monta DashboardShell; redirige a /login
│   │   │   ├── components/         # DashboardShell, Sidebar, TopBar
│   │   │   ├── dashboard/          # /dashboard: stats + recientes + timeline (loading.tsx)
│   │   │   ├── agenda/             # /agenda: citas + sincronización con Google Calendar
│   │   │   ├── solicitudes/        # /solicitudes: aprobar/rechazar doctores (solo admin)
│   │   │   ├── patients/
│   │   │   │   ├── page.tsx        # Listado paginado con filtros y búsqueda (loading.tsx)
│   │   │   │   ├── components/     # PatientsTable, PatientsFilters, BottomStatsCards, TransferPatientModal, Pagination
│   │   │   │   ├── new/            # Wizard de alta (NewPatientWizard + steps/Step1..Step6)
│   │   │   │   └── [id]/
│   │   │   │       ├── page.tsx    # Vista de paciente (loading.tsx)
│   │   │   │       ├── edit/       # PatientEditForm
│   │   │   │       ├── files/      # Galería de archivos agrupada por historia (loading.tsx)
│   │   │   │       └── history/
│   │   │   │           ├── new/
│   │   │   │           └── [historyId]/   # Detalle (HistoryHeader + HistoryTabs) y edit/ (EditHistoryWizard)
│   │   │   ├── clinics/            # Stub (oculto en Sidebar)
│   │   │   └── settings/           # Stub (oculto en Sidebar)
│   │   └── api/google/
│   │       ├── auth/route.ts       # Inicia OAuth de Google Calendar
│   │       └── callback/route.ts   # Callback OAuth: verifica state, cifra y guarda tokens
│   ├── components/shared/          # Componentes compartidos entre rutas (ver §6)
│   └── lib/
│       ├── prisma.ts               # Singleton de PrismaClient
│       ├── session.ts              # getSession(), getProfile() y requireActiveProfile() (perfil cacheado 5 min, ver §5)
│       ├── storage.ts              # Wrappers server-only de Supabase Storage (signed URLs, delete)
│       ├── storage-utils.ts        # Utils puras (path, categoría MIME, formato bytes)
│       ├── resend.ts               # sendWelcomeEmail (Resend)
│       ├── supabase/               # client.ts / server.ts / middleware.ts
│       ├── google/
│       │   ├── oauth.ts            # Cliente OAuth, scopes, signState/verifyState
│       │   ├── crypto.ts           # encryptToken/decryptToken con AUTH_SECRET
│       │   └── calendar.ts         # Conexión y CRUD de eventos de Google Calendar
│       ├── data/                   # Lecturas cacheadas con unstable_cache (dashboard, clínicas)
│       ├── actions/                # Server Actions (mutaciones)
│       │   ├── auth.ts             # signIn, signUp, signOut, requestPasswordReset, updatePassword
│       │   ├── admin.ts            # approveDoctor (+ email de bienvenida), rejectDoctor
│       │   ├── appointments.ts     # CRUD de citas, scheduleNewPatient, syncPendingAppointments
│       │   ├── google.ts           # disconnectGoogle
│       │   ├── attachments.ts      # save/get/delete archivos
│       │   ├── clinics.ts          # search/create/associate clínicas
│       │   ├── patients.ts         # CRUD paciente, transferencia, historia (draft/confirmar), antecedentes, examen, endo, plan…
│       │   └── payments.ts         # addPayment
│       └── constants/endodontics.ts # FILE_SIZES (limas), CANAL_CODES, CanalEntry type
├── middleware.ts                   # Protege todo excepto landing, auth y recuperación de contraseña
├── next.config.ts                  # Config vacía (default Next 16)
├── vercel.json                     # Región pdx1
├── eslint.config.mjs               # Flat config con next/core-web-vitals + next/typescript
├── postcss.config.mjs              # Solo @tailwindcss/postcss
├── tsconfig.json                   # alias `@/*` → `./src/*`
└── .env                            # Variables de §9 (gitignored, nunca leer ni commitear)
```

### Route groups

- `(home)` — landing pública en `/` (no es un segment, solo organiza los componentes).
- `(auth)` — `/login`, `/register`, `/register/pending`, `/register/rejected`, `/forgot-password`, `/reset-password`, `/auth/confirm`.
- `(dashboard)` — área autenticada (`/dashboard`, `/agenda`, `/patients`, `/solicitudes`…) con `layout.tsx` que requiere perfil.
- `api/google/*` — únicos route handlers: el flujo OAuth de Google Calendar.

## 4. Base de datos

### Convenciones generales

- **PostgreSQL en Supabase**, dos schemas: `auth` (gestionado por Supabase) y `public` (modelo de negocio).
- **PKs UUID** (`@db.Uuid` con `gen_random_uuid()`) en todas las tablas de negocio.
- **Timestamps:** `created_at` / `updated_at` siempre `Timestamptz(6)` con default `now()`.
- **Naming snake_case** para columnas y tablas (mapeado tal cual desde el modelo Prisma → DB).
- **Cascading deletes** activos: borrar un `medical_history` borra exámenes, endodoncias, attachments, etc.
- **Decimal money:** `Decimal(12,2)` para `cost`/`payment`/`balance`; `Decimal(5,2)` para mediciones (longitud de canal, % NaOCl).
- **`balance` en `treatment_payments`** es columna generada (`cost - payment`) — no escribir directamente.

### Modelo de dominio (schema `public`)

| Tabla | Rol |
|---|---|
| `profiles` | Extiende `auth.users` 1:1. Campos: `full_name`, `email`, `phone`, `role` (`doctor`/`admin`), `status` (`pending`/`active`/`rejected`, String con default `'pending'`), `license_number`, `specialty`, `rejection_reason`. |
| `clinics` | Clínicas creadas por doctores (`created_by` → `profiles.id`). |
| `doctor_clinics` | M:N doctor↔clínica (PK compuesta). |
| `patients` | Paciente. `created_by` = quien lo creó; **`current_doctor_id` = doctor dueño actual: es el control de acceso al paciente.** `status` (`patient_status`), `approximate_age`, `referred_by`, `occupation`. |
| `patient_transfers` | Historial de transferencias de un paciente entre doctores (`from_doctor_id`, `to_doctor_id`, `transferred_at`, `notes`). Transferir = cambiar `patients.current_doctor_id` + insertar aquí, en una transacción (`transferPatient`). |
| `medical_histories` | Historia clínica. FK `patient_id`, `doctor_id` (creador), `clinic_id?`, `currency`. `status` String: `'draft'` hasta `confirmMedicalHistory`; solo los borradores se pueden descartar. Agrupa todo el resto. |
| `medical_backgrounds` | 1:1 con `medical_histories`. Decenas de `Boolean?` por sistema (cardio_*, resp_*, endo_*, neuro_*, gastro_*, renal_*, immun_*, blood_*, female_*, family_*). |
| `dental_exams` | 1:1 con `medical_histories`. Problemas (ATM, gingivitis…, texto libre "otro"), `eruption_status`, diagnóstico, observaciones. |
| `tooth_records` | N por `dental_exams`. `tooth_number` + `vestibular_status` + `lingual_status` (enum `tooth_status`). UNIQUE `(dental_exam_id, tooth_number)`. |
| `endodontics` | N por `medical_histories`. Una entrada por diente tratado (dolor, percusión, palpación, movilidad, pulpa, instrumentación, obturación, cemento sellador, limas). |
| `endodontic_canals` | N por `endodontics`. Detalle de cada conducto (`canal_code`, `canal_label`, `reference`, `length_mm`). |
| `endodontic_sessions` | N por `endodontics`. Sesiones (`activity` enum: opening, biopulpectomy, …, distance_control). |
| `treatment_items` | Plan de tratamiento (item_number + description + cost). |
| `treatment_payments` | Pagos del tratamiento (date, tooth_unit, clinical_activity, cost, payment, balance generado). |
| `attachments` | N por `medical_histories`. `file_url` guarda la **path en el bucket** (no URL pública) + `file_type` + `description`. |
| `appointments` | Citas de la agenda: `doctor_id`, `patient_id`, `clinic_id`, `scheduled_at`, `duration_minutes`, `status` (`appointment_status`), `gcal_event_id`, `gcal_sync_status`, `gcal_sync_enabled`. |
| `doctor_google_tokens` | 1:1 con el doctor. `access_token`/`refresh_token` **cifrados con `AUTH_SECRET`**, `token_expiry`, `calendar_id`, `google_email`. |
| `appointment_sync_log` | Log de cada operación de sincronización con Google Calendar (operation, direction, status, error_message). |

> **No existe `doctor_patients`.** Versiones viejas de este archivo y de prompts en `.claude/` la mencionan: el modelo actual es dueño único (`current_doctor_id`) + transferencias.

### Enums clave

- `user_role`: `doctor`, `admin`
- `patient_status`: `pending_first_visit`, `active`
- `appointment_status`: `scheduled`, `confirmed`, `cancelled`, `completed`, `no_show`
- `gcal_sync_status`: estado de sincronización de la cita con Google Calendar (ver `schema.prisma`)
- `currency_type`: `USD`, `VES`, `EUR`
- `tooth_status`: `healthy`, `decayed`, `extracted`, `restored`, `crowned`, `implant`, `missing`, `endodontic`
- `eruption_status`: `erupted`, `semi`, `not_erupted`
- `pain_type`, `pain_quality`, `pain_relief`, `percussion_result`, `mobility_grade`, `pulp_chamber_status`, `canal_status`, `periapical_status`, `instrumentation_type`, `obturation_type`, `endodontic_activity` (ver `prisma/schema.prisma` para valores).
- **Desvío conocido:** en producción `pain_relief` tiene el valor `sweet`, que `schema.prisma` no incluye (`doc/schema.sql` sí). Agregarlo a Prisma antes de usarlo.

### Migraciones — REGLA CRÍTICA

- **No existe carpeta `prisma/migrations/`** y `prisma/seed.ts` es un no-op.
- **El DDL canónico vive en `doc/schema.sql`** y se aplica manualmente en Supabase (SQL Editor) cuando se modifica.
- `prisma.config.ts` apunta a `prisma/migrations` para futuro uso, pero **hoy las migraciones se gestionan manualmente**.
- `npm run build` ejecuta `prisma generate && next build` — sólo regenera el cliente, **no aplica DDL**.
- **NUNCA correr `prisma migrate dev`, `prisma migrate deploy`, `prisma db push` ni `prisma db pull` automáticamente.** Si necesitás un cambio de schema: editá `prisma/schema.prisma`, escribí el SQL equivalente, y pedí confirmación al usuario antes de tocar la base.

### Quirks Prisma ↔ Supabase

- `schema.prisma` declara `schemas = ["auth", "public"]` y modela todo el namespace `auth` (users, sessions, MFA, oauth, etc.). **No tocar las tablas de `auth`** — las administra Supabase Auth.
- `DATABASE_URL` usa el pooler (`pgbouncer=true`, puerto 6543) y `DIRECT_URL` el puerto 5432 (necesario para introspección/migraciones).
- Varias tablas tienen RLS activo en producción. Si una query Prisma server-side falla con "permission denied", probablemente sea RLS — usar el `service_role` o ajustar la policy, no deshabilitar RLS.

## 5. Autenticación

Stack: **Supabase Auth** (cookies via `@supabase/ssr`) + tabla `profiles` con flag `status`.

### Clientes Supabase (3 variantes)

| Archivo | Cuándo usar |
|---|---|
| `src/lib/supabase/client.ts` → `createClient()` | Client Components (browser). Usa `createBrowserClient`. |
| `src/lib/supabase/server.ts` → `createClient()` (async) | Server Components y Server Actions. Lee/escribe cookies vía `next/headers`. |
| `src/lib/supabase/middleware.ts` → `createMiddlewareClient(req)` | Sólo desde el `middleware.ts` raíz. |

Todos consumen `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

### Flujo de registro de doctor

1. `RegisterForm` (client) → server action `signUp({ fullName, email, phone, password, licenseNumber, specialty })` (`src/lib/actions/auth.ts`).
2. `supabase.auth.signUp({ email, password })` crea el `auth.users` row.
3. Inmediatamente se crea `profiles` vía Prisma con `status: "pending"` y `role: "doctor"`.
4. `redirect("/register/pending")`.

Estados posibles del perfil:
- `pending` → middleware fuerza la URL a `/register/pending`.
- `rejected` → middleware fuerza `/register/rejected` (con `rejection_reason` opcional).
- `active` (cualquier otro valor) → acceso normal al dashboard.

> El paso pending → active/rejected lo hace un **admin desde `/solicitudes`** (`approveDoctor` / `rejectDoctor` en `src/lib/actions/admin.ts`, ambos verifican `profile.role === "admin"`). Al aprobar se manda el email de bienvenida con Resend (`sendWelcomeEmail`, remitente `noreply@morecedont.online`); si el email falla, la aprobación no se revierte. Rechazar no manda email.

### Recuperación de contraseña

`/forgot-password` → `requestPasswordReset` → `supabase.auth.resetPasswordForEmail` con `redirectTo` `${NEXT_PUBLIC_SITE_URL}/auth/confirm` → `/reset-password` → `updatePassword`. Las tres rutas son públicas en el middleware.

### Login / Logout

- `signIn(email, password)` → `signInWithPassword` → `redirect("/dashboard")`.
- `signOut()` → `redirect("/login")`.

### Protección de rutas (`middleware.ts` raíz)

`matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"]` — el middleware corre sobre todas las páginas.

Lógica:
0. Identifica al usuario con `supabase.auth.getClaims()` (valida el JWT localmente, sin round-trip) y lee `profiles.status` con el cliente de Supabase. Sin fila de perfil → se trata como `pending`.
1. Sin sesión → permite `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/confirm`. Cualquier otra ruta redirige a `/login` (incluidas `/register/pending` y `/register/rejected`, que requieren sesión).
2. Con sesión y `status=pending` → fuerza `/register/pending`.
3. Con sesión y `status=rejected` → fuerza `/register/rejected`.
4. Con sesión y status activo → si está en `/login` o `/register`, redirige a `/dashboard`.

Adicionalmente, el layout `(dashboard)/layout.tsx` revalida con `requireActiveProfile()` y redirige a `/login` si no hay perfil. Las páginas server-side individuales hacen su propia verificación de **acceso al recurso** (p. ej. `patients.current_doctor_id === profile.id` antes de servir un paciente; ver §7).

### Helpers de sesión (`src/lib/session.ts`)

- `getSession()` → devuelve la session de Supabase.
- `getProfile()` → devuelve el `profiles` row (vía Prisma) con cualquier `status`, o `null`. Solo para `/register/pending`. Valida el usuario con `getUser()` por request y **cachea el perfil 5 min** con `unstable_cache` (tag `profile-<id>`). Cualquier cambio de `status`, `role` o datos del perfil tiene que llamar `updateTag(`profile-<id>`)` desde la Server Action (o `revalidateTag(`profile-<id>`, { expire: 0 })` fuera de una action). Con `revalidateTag(..., "max")` la primera lectura devuelve el perfil viejo y el layout puede mandar a `/login` a una cuenta recién aprobada.
- `requireActiveProfile()` → el perfil solo si `status === "active"`; si no, `null`. **Es el helper canónico** para Server Actions, páginas del dashboard y route handlers: una cuenta `pending` o `rejected` no puede llamar actions aunque haga el POST directo. Usar `getProfile()` en su lugar es un bug.

## 6. Componentes clave

### Compartidos — `src/components/shared/`

| Componente | Props relevantes | Propósito |
|---|---|---|
| `FileUploader` | `medicalHistoryId`, `patientId`, `doctorId`, `onUploadComplete(att)` | Drop-zone + `<input type=file multiple>`. Sube directo al bucket `clinical-records` desde el browser, luego llama a `saveAttachment` server action. Valida MIME (jpeg/png/webp/pdf/dicom/.dcm) y tamaño máx **150 MB**. |
| `AttachmentViewer` | `attachments: AttachmentRecord[]`, `patientId`, `canDelete`, `onDelete(id)` | Grid responsivo de tarjetas (imagen/PDF/DICOM/otro). Click en "Ver" abre `FilePreviewModal`. "Bajar" descarga via signed URL. "Eliminar" pide confirmación. |
| `FilePreviewModal` | `isOpen`, `file`, `allFiles`, `onClose`, `onNavigate` | Modal full-screen con navegación prev/next entre archivos previewables. |
| `PatientFilesGallery` (en `patients/[id]/files/`) | `patient`, `attachments: PatientAttachmentRecord[]`, `patientId` | Galería de **todos** los archivos del paciente, agrupados por historia, con filtros (Todos / Imágenes / PDFs / DICOM). |
| `CanalRow` | `canal: CanalEntry`, `index`, `onChange`, `onRemove`, `readOnly?` | Fila para editar un conducto endodóntico (código, label custom, referencia, longitud, notas). Layout dual: stacked en mobile, horizontal en `md+`. |
| `FileInstrumentation` | `instrumentationType`, `fileInitial`, `fileFinal`, `fileLength`, `fileNotes` + handlers, `readOnly?` | Selector de tipo (manual/rotatoria) + secuencia de limas (calcula la secuencia desde `FILE_SIZES`). |
| `ClinicSelector` | `value: SelectedClinic \| null`, `doctorId`, `onChange`, `placeholder?` | Combobox: busca clínicas por nombre con debounce, muestra "propias" arriba, permite crear nueva al vuelo (server actions `searchClinics` / `createClinic` / `associateClinic`). |
| `Odontogram` | `toothRecords: ToothRecord[]`, callbacks de cambio | Diagrama dental para marcar status vestibular/lingual por diente. |
| `PatientAvatar` | `fullName`, `size?`, `showStatusDot?`, `isActive?` | Iniciales coloreadas determinísticamente por hash del nombre. Tamaños: `sm`, `md`, `lg`, `xl`. |

### Pacientes — transferencia

`TransferPatientModal` (en `patients/components/`) busca doctores activos (`searchDoctors`) y llama `transferPatient`: solo el doctor actual puede transferir, el destino tiene que ser `doctor` y `active`, y el paciente deja de ser visible para el doctor anterior (salvo las historias que él creó, ver §7).

### Agenda y Google Calendar

- `/agenda` lista y gestiona citas (`appointments.ts`: `createAppointment`, `scheduleNewPatient` (registro mínimo de paciente nuevo + cita), `updateAppointment`, `cancelAppointment`, `deleteAppointment`, `syncPendingAppointments`).
- Conexión: `/api/google/auth` arma la URL con un `state` firmado (`signState`, HMAC con `AUTH_SECRET`); `/api/google/callback` exige sesión, verifica el `state` contra el doctor, intercambia el código y guarda los tokens cifrados en `doctor_google_tokens`. Errores → `/agenda?google=error`.
- Cada cita se replica como evento (`lib/google/calendar.ts`) y deja traza en `appointment_sync_log`; si la conexión está rota se muestra en la UI (`SyncStatusIndicator`) en vez de fallar en silencio.

### Dashboard shell — `src/app/(dashboard)/components/`

- `DashboardShell` — frame con `Sidebar` y `TopBar`.
- `Sidebar` — navegación: Inicio, Agenda, Pacientes, Solicitudes (`adminOnly`); Clínicas y Configuración ocultos (`hidden: true`).
- `TopBar` — header con saludo, búsqueda y menú de usuario.

### Wizard de paciente — `src/app/(dashboard)/patients/new/steps/`

`NewPatientWizard` orquesta 6 pasos: PersonalData → EmergencyContact → MedicalBackground → DentalExam → Endodontics → TreatmentPlan. El layout es controlado, todos los datos viven en estado del wizard hasta el submit final.

`EditHistoryWizard` reusa el mismo árbol de pasos pero precargado para una historia existente.

## 7. Convenciones de código

### Mutaciones: **siempre Server Actions**

- Todas las mutaciones viven en `src/lib/actions/*.ts` con `"use server"` al tope. Los únicos route handlers son `src/app/api/google/*` (OAuth, que necesita una URL de redirect).
- Forma estándar: la action devuelve `{ error?: string, ...payload }` (no lanza). El cliente la consume con `useTransition`.
- Cada action verifica autorización con `requireActiveProfile()` y luego el acceso al recurso:
  - **Paciente** (editar, transferir, archivos, citas): `patients.current_doctor_id === profile.id`.
  - **Historia clínica (lectura):** `history.doctor_id === profile.id` (creador) **o** `patients.current_doctor_id === profile.id` (doctor actual).
  - **Admin:** `profile.role === "admin"`.
- Lecturas compartidas entre requests usan `unstable_cache` en `src/lib/data/` con tags (`doctor-clinics`, `dashboard-metrics-<id>`, `profile-<id>`); la action que muta invalida su tag con `revalidateTag(tag, "max")`.
- Después de mutar, llaman `revalidatePath("/patients/...")` para invalidar el cache.

Ejemplo del patrón (de `attachments.ts`):
```ts
"use server"
const profile = await requireActiveProfile()
if (!profile) return { error: "No autorizado" }
const history = await prisma.medical_histories.findUnique({ where: { id } })
if (!history || history.doctor_id !== profile.id) return { error: "No autorizado" }
// ...mutación...
revalidatePath(`/patients/${patientId}`)
return { success: true }
```

### Fetching de datos

- **Server Components** son la norma para datos de lectura: usan `prisma` directo + `requireActiveProfile()`.
- Pasan **objetos planos serializables** a Client Components (ISO strings para fechas, números para `Decimal`, etc.).
- `searchParams` y `params` en Next 16 son **Promises** y deben `await`-earse: `const { id } = await params`.

### Manejo de errores

- Server actions: devuelven `{ error: string }`, nunca lanzan al cliente.
- Páginas server-side: `notFound()` cuando el recurso no existe o el doctor no tiene acceso, `redirect("/login")` cuando no hay sesión.
- Errores en consola con `console.error("contexto:", err)` antes de devolver mensaje genérico al usuario.

### Estilos

- Tailwind v4 con tokens de design system definidos en `src/app/globals.css` (`@theme inline`). Usar las clases tokenizadas (`bg-primary`, `text-on-surface`, `bg-surface-container-low`, `text-error`, `bg-sidebar`…).
- **No usar hex hardcoded** (el hook bloquea `bg-[#…]`, `text-[#…]`, `border-[#…]`).
- **No usar `style={{}}`** (el hook lo bloquea, salvo el caso ya existente de `font-variation-settings` para Material Symbols — preferir clases utilitarias `material-symbols-filled`).
- Iconos: `<span className="material-symbols-outlined">nombre_icono</span>`. La fuente se carga vía `<link>` en `app/layout.tsx`.

### Mobile-first (skill `responsive-mobile-first`)

Las reglas viven en `.claude/skills/responsive-mobile-first/SKILL.md` y Claude Code las carga automáticamente al editar tsx/jsx. Resumen ejecutable:
- Inputs SIEMPRE con `text-base` (anti-zoom iOS).
- Sin `w-[Npx]`, sin `<img>` nativo (usar `next/image`), sin grids que arranquen en `grid-cols-2+` sin `grid-cols-1` base.
- Botones con altura mínima `h-11` (44 px).
- Sin hex hardcoded (`bg-[#…]`) — usar tokens del design system.
- Sin `style={{}}` inline.

El hook `.claude/hooks/responsive-check.sh` (PostToolUse) valida y **bloquea** la escritura si falla alguna regla dura. Leer el skill antes de generar código evita reescritura.

### Tipado

- TS strict; alias `@/*` → `src/*`.
- Tipos del cliente Prisma se generan en `npm run build` (`prisma generate`). Importar enums con `import { Prisma } from "@prisma/client"` y usar `Prisma.QueryMode.insensitive` para búsquedas case-insensitive.
- `types/supabase.d.ts` está casi vacío y es legacy — preferir tipos de Prisma (`Profile`, `patients`, etc.).

### `"use client"` y `"use server"`

- `"use client"` solo en componentes que usan hooks/handlers/estado.
- `"use server"` al tope de cualquier archivo en `src/lib/actions/`.
- `src/lib/storage-utils.ts` es **puro** (sin directiva) — se puede importar desde ambos lados. `src/lib/storage.ts` es server-only (importa `createServerClient`).

## 8. Storage (Supabase Storage)

- **Bucket único:** `clinical-records` (constante `BUCKET` en `src/lib/storage.ts`, también `STORAGE_BUCKET` en `storage-utils.ts`).
- **Path convention:** `{doctorId}/{patientId}/{historyId}/{timestamp}_{nombre_sanitizado}`. Construido por `buildStoragePath()` (sanitiza a `[a-zA-Z0-9._-]`, lowercase).
- **Upload:** desde el client, usando `createClient()` (browser) y `supabase.storage.from("clinical-records").upload(path, file, { upsert: false })`. Luego una server action `saveAttachment` registra el row en `attachments` con `file_url = path` (NO la URL pública).
- **Lectura:** server-only via `getSignedUrl(path)` o `getSignedUrls(paths[])` en `src/lib/storage.ts`. Las signed URLs expiran en **3600 s (1 hora)**.
- **Borrado:** `deleteStorageFile(path)` + `prisma.attachments.delete()`. Solo el doctor que subió el archivo puede eliminarlo (validación en `deleteAttachment`).
- **Tipos permitidos:** `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `application/dicom`, `.dcm` (extensión).
- **Tamaño máx:** 150 MB por archivo (validado client-side en `FileUploader`).

## 9. Comandos de desarrollo

```bash
npm run dev      # next dev (http://localhost:3000)
npm run build    # prisma generate && next build
npm run start    # next start (producción)
npm run lint     # eslint
```

No hay scripts de seed, test ni typecheck dedicado. `tsc --noEmit` puede ejecutarse manualmente.

### Variables de entorno requeridas

Solo nombres; los valores viven en `.env` (local) y en Vercel. Detalle por entorno en `doc/deploy-handoff.md`.

- `DATABASE_URL` — conexión pooled (pgbouncer, puerto 6543) a Supabase.
- `DIRECT_URL` — conexión directa (puerto 5432).
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — públicas por diseño (por eso RLS).
- `NEXT_PUBLIC_SITE_URL` — origen para links de emails y redirects (aprobación, recuperación de contraseña).
- `AUTH_SECRET` — **no es legacy**: cifra los tokens de Google (`lib/google/crypto.ts`) y firma el `state` de OAuth. Cambiarlo en un entorno invalida todos los calendarios conectados.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI` — OAuth de Google Calendar.
- `RESEND_API_KEY` — envío de emails.
- `SUPABASE_SERVICE_ROLE_KEY` — presente pero **no usada** en el código.
- `AUTH_URL` — residual de NextAuth, no se usa.

Después de `npm install`, correr `npx prisma generate` (solo `build` lo hace). Entornos: producción `main` → `morecedont.vercel.app`; staging `develop` → `morecedont-staging.vercel.app` (pendiente de crear).

## 10. Reglas críticas — lo que NUNCA hay que hacer

1. **Nunca correr `prisma migrate ...` ni `prisma db push`** automáticamente. El DDL se aplica manualmente en Supabase desde `doc/schema.sql`. Cualquier cambio de schema requiere edición de `schema.prisma` + SQL escrito + confirmación del usuario.
2. **Nunca reintroducir NextAuth.** El proyecto migró a Supabase Auth. `AUTH_URL` es residual, pero **`AUTH_SECRET` no**: ver regla 14.
3. **Nunca tocar tablas del schema `auth`** desde Prisma (users, sessions, mfa_*, oauth_*…). Las administra Supabase.
4. **Nunca deshabilitar RLS** para resolver un "permission denied". Las tablas de `public` tienen RLS activo en producción. Si necesitás bypass server-side, usar el cliente `service_role` (no implementado aún) o ajustar la policy.
5. **Nunca subir archivos con URLs públicas.** El bucket `clinical-records` es privado — siempre signed URLs (1 h).
6. **Nunca guardar URLs absolutas en `attachments.file_url`** — siempre el path relativo del bucket.
7. **Nunca crear `app/api/*` route handlers para mutaciones.** Usar Server Actions en `src/lib/actions/`. Las únicas rutas API son las de OAuth de Google (`src/app/api/google/*`).
8. **Nunca asumir formato de Next.js anterior** (App Router pre-15). En Next 16:
   - `params` y `searchParams` son `Promise<...>` y deben `await`-earse.
   - `cookies()` (de `next/headers`) es `async`.
   - Si dudás, leé `node_modules/next/dist/docs/`.
9. **Nunca violar las reglas mobile-first** del skill `responsive-mobile-first` (`.claude/skills/responsive-mobile-first/SKILL.md`). El hook `.claude/hooks/responsive-check.sh` corre en `PostToolUse` (Write|Edit) y bloquea: `w-[Npx]`, inputs sin `text-base`, `style={{}}`, `<img>` nativo, hex hardcoded.
10. **Nunca cambiar el flujo de status del perfil** (`pending`/`active`/`rejected`) sin entender el middleware. El middleware redirige por status; cambiarlo del lado client puede dejar usuarios atrapados en bucles.
11. **Nunca leer, modificar ni borrar datos de un paciente sin verificar `current_doctor_id === profile.id`** en el servidor (o, para leer una historia, que sea su creador). Los archivos los gestiona el doctor actual del paciente (`attachments.ts`).
12. **Nunca crear un paciente sin `current_doctor_id` = el doctor de la sesión,** ni transferirlo fuera de `transferPatient` (que valida dueño y destino y registra en `patient_transfers` dentro de una transacción).
13. **Nunca pasar Decimals de Prisma directo a Client Components** — convertir a `number` o `string` antes (no son JSON-serializables).
14. **Nunca cambiar `AUTH_SECRET` de un entorno con calendarios conectados** ni guardar tokens de Google sin cifrar: los tokens existentes quedarían ilegibles y cada doctor tendría que reconectar.
15. **Nunca cambiar `status`, `role` ni datos de un perfil sin `updateTag(`profile-<id>`)`.** `getProfile()` cachea 5 min y el middleware/layout seguirían viendo el valor viejo.

## 11. Estado actual del proyecto

### Implementado

- Landing pública (`/`) con todas las secciones (Hero, Problem, WhatIs, Benefits, HowItWorks, ForWhom, FAQ, CTA, Footer).
- Auth completo: registro de doctor con `pending` status, login, logout, middleware de protección, páginas pending/rejected.
- Dashboard home con stats (`totalPatients`, `recentConsultations`), tabla de pacientes recientes y timeline clínico.
- Listado de pacientes con búsqueda, filtros (clínica, estado), paginación; tarjetas de stats al pie; transferencia de paciente a otro doctor (`TransferPatientModal`).
- Wizard de alta de paciente en 6 pasos (Personal → Emergency → MedicalBackground → DentalExam → Endodontics → TreatmentPlan).
- Vista de paciente (`/patients/[id]`): header, lista paginada de historias, alertas (alergia, sangrado fácil), últimos archivos, sidebar (info personal, contacto emergencia, info clínica).
- Edición de paciente (`/patients/[id]/edit`).
- Historia clínica detallada (`/patients/[id]/history/[historyId]`) con tabs: MedicalBackground, DentalExam, Endodontics, TreatmentPlan, Attachments.
- Edición de historia clínica completa (`EditHistoryWizard`) reusando los steps del wizard de alta.
- Selector de clínica (`ClinicSelector`) con búsqueda, creación al vuelo y asociación a doctor.
- Subida de archivos clínicos: client-side upload a Supabase Storage + metadata server action + signed URLs.
- Galería de archivos del paciente (`/patients/[id]/files`) agrupada por historia con filtros por tipo.
- Antecedentes familiares (familia: hipertensión, diabetes, cardio, cáncer, renal, mental, otro).
- Historias clínicas en borrador (`draft`) con confirmación explícita.
- Agenda de citas con alta rápida de paciente nuevo y sincronización con Google Calendar (OAuth, tokens cifrados, log de sync, indicador de conexión rota).
- Recuperación de contraseña por email.
- Aprobación/rechazo de doctores en `/solicitudes` (admin) con email de bienvenida al aprobar.
- Caché de perfil y métricas con `unstable_cache` + tags.

### Pendiente / stub

- `/clinics` y `/clinics/new` — solo placeholder pages.
- `/settings` — solo placeholder.
- No hay email al rechazar un doctor (sí al aprobar).
- Staging (`develop` → `morecedont-staging.vercel.app`) y su proyecto de Supabase: pendientes, ver `doc/deploy-handoff.md`.
- No hay tests ni typecheck en CI.
- `prisma/schema.prisma` no tiene el valor `sweet` de `pain_relief` (ver §4).

See DESIGN.md for the full visual design system and component rules.

## 12. Trabajo con MAE Labs

Este repo se trabaja desde `MAE-Labs/` con las skills de `MAE-Labs/.claude/skills/` (`mae-cierre` para cerrar una tarea con PR draft a `develop`, `mae-security-gate`, `pantalla-responsive`, `planificar`/`flujo`, etc.). Su configuración específica (comandos, entornos, modelo de acceso, ClickUp y Slack) está en `.claude/mae-proyecto.md`.