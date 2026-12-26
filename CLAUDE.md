# Morecedont — EMR Frontend

## 1. Descripción del proyecto

**Morecedont** ("Sonrisas Inteligentes") es una plataforma SaaS de **historias clínicas odontológicas** dirigida a doctores y clínicas dentales. Permite gestionar pacientes, levantar historias clínicas estructuradas (antecedentes médicos, examen dental, endodoncia, plan de tratamiento, pagos), transferir pacientes entre doctores, agendar citas sincronizadas con Google Calendar y adjuntar archivos clínicos (radiografías, PDFs, DICOM).

El producto está en español y la audiencia principal es Latinoamérica (los enums de moneda incluyen `USD`, `VES`, `EUR`).

Este repositorio es el **frontend** (Next.js App Router). Supabase se usa solo como base de datos (PostgreSQL gestionado) y como Storage; la autenticación es **Better Auth** (cuentas y sesiones en tablas propias de `public`, 2FA obligatorio). No hay un backend separado: las mutaciones se hacen con **Server Actions** de Next.js que usan Prisma directamente contra Supabase Postgres.

## 2. Stack tecnológico

| Capa | Tecnología | Versión |
|---|---|---|
| Framework | Next.js (App Router) | `16.4.6` |
| Runtime React | React + React DOM | `19.2.4` |
| Lenguaje | TypeScript (strict) | `^5` |
| Estilos | Tailwind CSS v4 (`@tailwindcss/postcss`) | `^4` |
| ORM | Prisma | `^6.19.2` |
| Auth | Better Auth (email + contraseña, código por correo, 2FA TOTP) | `1.7.x` |
| DB + Storage | Supabase (Postgres vía Prisma; Storage con `@supabase/supabase-js` y la service role, solo en el servidor) | js `^2.101.0` |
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
│   └── seed.ts                     # No-op: las cuentas se crean con el registro (Better Auth)
├── prisma.config.ts                # Apunta a prisma/migrations (carpeta no existe)
├── scripts/
│   ├── local-db/                   # Postgres local (npm run db:local) y cuentas *@local.test (db:local:seed)
│   ├── e2e/                        # Pruebas de punta a punta de auth (npm run test:e2e, solo base local)
│   └── migrate-accounts/           # SQL para pasar las cuentas de Supabase Auth a Better Auth (lo aplica una persona)
├── public/                         # Assets estáticos (logos, hero-section-dental.jpg)
├── types/supabase.d.ts             # Tipo Profile mínimo (legacy; preferir tipos de Prisma)
├── src/
│   ├── proxy.ts                    # Filtro de navegación (Next 16): sesión, status del perfil y 2FA
│   ├── app/
│   │   ├── layout.tsx              # Root layout: fuentes Inter + Manrope, Material Symbols
│   │   ├── page.tsx                # Landing pública en `/`
│   │   ├── globals.css             # Design system (Tailwind v4 + @theme inline)
│   │   ├── (home)/components/      # Secciones de la landing
│   │   ├── (auth)/
│   │   │   ├── login/              # /login y /login/verify (código 2FA)
│   │   │   ├── register/           # /register, /register/verify (código del correo), /register/pending, /register/rejected
│   │   │   ├── configurar-2fa/     # Configuración obligatoria del 2FA (QR + códigos de respaldo)
│   │   │   ├── forgot-password/    # Pide el email de recuperación
│   │   │   └── reset-password/     # Nueva contraseña con el token del link
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx          # Carga el perfil y monta DashboardShell; redirige a /login
│   │   │   ├── components/         # DashboardShell, Sidebar, TopBar
│   │   │   ├── dashboard/          # /dashboard: stats + recientes + timeline (loading.tsx)
│   │   │   ├── agenda/             # /agenda: citas + sincronización con Google Calendar
│   │   │   ├── solicitudes/        # /solicitudes: aprobar/rechazar doctores y reiniciar el 2FA de una cuenta (solo admin)
│   │   │   ├── perfil/             # /perfil: datos, contraseña y 2FA de la cuenta
│   │   │   ├── patients/
│   │   │   │   ├── page.tsx        # Listado paginado con filtros y búsqueda (loading.tsx)
│   │   │   │   ├── components/     # PatientsList (lista + resumen), PatientsFilters, PatientPreview, StatusChip, TransferPatientModal, Pagination (historias)
│   │   │   │   ├── new/            # Alta (PatientForm); steps/Step3..Step6 los usa el editor de historias
│   │   │   │   └── [id]/
│   │   │   │       ├── page.tsx    # Vista de paciente (loading.tsx)
│   │   │   │       ├── edit/       # Editar paciente (PatientForm)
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
│       ├── auth.ts                 # Configuración de Better Auth (plugins emailOTP, twoFactor, nextCookies)
│       ├── session.ts              # getSession(), getProfile() y requireActiveProfile() (perfil cacheado 5 min, ver §5)
│       ├── rate-limit.ts           # Límite de intentos de las actions de auth (tabla rate_limit)
│       ├── audit.ts                # Registro de acciones de admin y eventos de seguridad (tabla audit_log)
│       ├── storage.ts              # Supabase Storage server-only con la service role (URLs firmadas, subida, borrado)
│       ├── storage-utils.ts        # Utils puras (path, categoría MIME, formato bytes)
│       ├── resend.ts               # sendWelcomeEmail (Resend)
│       ├── google/
│       │   ├── oauth.ts            # Cliente OAuth, scopes, signState/verifyState
│       │   ├── crypto.ts           # encryptToken/decryptToken con AUTH_SECRET
│       │   └── calendar.ts         # Conexión y CRUD de eventos de Google Calendar
│       ├── data/                   # Lecturas cacheadas con unstable_cache (dashboard, clínicas)
│       ├── actions/                # Server Actions (mutaciones)
│       │   ├── auth.ts             # signIn, verifyTwoFactorLogin, signUp, verifyEmailCode, signOut, requestPasswordReset, resetPassword
│       │   ├── two-factor.ts       # Configurar, regenerar códigos y reiniciar el 2FA de la sesión
│       │   ├── profile.ts          # updateProfile, changePassword
│       │   ├── admin.ts            # approveDoctor (+ email de bienvenida), rejectDoctor, resetTwoFactor, getPendingRequestsCount
│       │   ├── appointments.ts     # CRUD de citas, scheduleNewPatient, syncPendingAppointments
│       │   ├── google.ts           # disconnectGoogle
│       │   ├── attachments.ts      # createAttachmentUpload (URL firmada), save/get/delete archivos
│       │   ├── clinics.ts          # search/create/update/delete de las clínicas propias
│       │   ├── patients.ts         # CRUD paciente, transferencia, historia (draft/confirmar), antecedentes, examen, endo, plan…
│       │   └── payments.ts         # addPayment
│       └── constants/endodontics.ts # FILE_SIZES (limas), CANAL_CODES, CanalEntry type
├── next.config.ts                  # Headers de seguridad (CSP, HSTS, X-Frame-Options…) y logging de Server Actions apagado
├── vercel.json                     # Región pdx1
├── eslint.config.mjs               # Flat config con next/core-web-vitals + next/typescript
├── postcss.config.mjs              # Solo @tailwindcss/postcss
├── tsconfig.json                   # alias `@/*` → `./src/*`
└── .env                            # Variables de §9 (gitignored, nunca leer ni commitear)
```

### Route groups

- `(home)` — landing pública en `/` (no es un segment, solo organiza los componentes).
- `(auth)` — `/login`, `/login/verify`, `/register`, `/register/verify`, `/register/pending`, `/register/rejected`, `/configurar-2fa`, `/forgot-password`, `/reset-password`.
- `(dashboard)` — área autenticada (`/dashboard`, `/agenda`, `/patients`, `/solicitudes`…) con `layout.tsx` que requiere perfil.
- `api/google/*` — únicos route handlers: el flujo OAuth de Google Calendar. Better Auth no tiene handler HTTP (`/api/auth` no existe).

## 4. Base de datos

### Convenciones generales

- **PostgreSQL en Supabase**, dos schemas: `auth` (de Supabase Auth, ya sin uso: las cuentas están en `public`) y `public` (cuentas de Better Auth y modelo de negocio).
- **PKs UUID** (`@db.Uuid` con `gen_random_uuid()`) en todas las tablas de negocio.
- **Timestamps:** `created_at` / `updated_at` siempre `Timestamptz(6)` con default `now()`.
- **Naming snake_case** para columnas y tablas (mapeado tal cual desde el modelo Prisma → DB).
- **Cascading deletes** activos: borrar un `medical_history` borra exámenes, endodoncias, attachments, etc.
- **Decimal money:** `Decimal(12,2)` para `cost`/`payment`/`balance`; `Decimal(5,2)` para mediciones (longitud de canal, % NaOCl).
- **`balance` en `treatment_payments`** es columna generada (`cost - payment`) — no escribir directamente.

### Modelo de dominio (schema `public`)

| Tabla | Rol |
|---|---|
| `user`, `session`, `account`, `verification` | Tablas de Better Auth. `user.id` = `profiles.id` (UUID). `account.password` guarda el hash bcrypt. `user.two_factor_enabled` marca el 2FA activo. |
| `two_factor` | Secreto TOTP y códigos de respaldo **cifrados con `BETTER_AUTH_SECRET`**, más el contador de fallos y el bloqueo. |
| `rate_limit` | Límite de intentos de las actions de auth (clave con hash, contador y vencimiento). |
| `audit_log` | Acciones de admin y eventos de seguridad (`actor_id`, `action`, `target_id`, `metadata`, `ip`). Sin FK, sin datos clínicos. |
| `profiles` | Extiende `user` 1:1. Campos: `full_name`, `email`, `phone`, `role` (`doctor`/`admin`), `status` (`pending`/`active`/`rejected`/`suspended`, String con default `'pending'` y CHECK en la base), `license_number`, `specialty`, `rejection_reason` (motivo del rechazo o de la suspensión). |
| `clinics` | Clínicas de cada doctor: **`created_by` es el dueño** y solo él la ve, la elige, la edita y la elimina (no se comparten). Índice único `(created_by, lower(name))`. Reglas en `src/lib/clinic-rules.ts`; `isOwnClinic` en `src/lib/clinic-access.ts`. |
| `doctor_clinics` | Legado: una fila por clínica, la del dueño. Ya no sirve para unirse a la clínica de otro doctor (no hay `associateClinic`). |
| `patients` | Paciente. `created_by` = quien lo creó; **`current_doctor_id` = doctor dueño actual: es el control de acceso al paciente.** `status` (`patient_status`), `approximate_age`, `referred_by`, `occupation`, y el contacto de emergencia (`emergency_contact_name`, `_relation`, `_phone`; en una base anterior, `scripts/sql/2026-12-contacto-emergencia.sql` antes de deployar). `medical_histories.emergency_contact` quedó sin uso. |
| `patient_access` | Acceso compartido a un paciente: el doctor actual le da a otro doctor activo `level` `view` (lee ficha, historias y archivos) o `edit` (además edita las secciones clínicas de las historias y sube archivos). Con `edit` también escribe sus propios tratamientos y pagos. Cada monto lo ve solo quien lo escribió (`canSeeAmount`). Única por `(patient_id, doctor_id)`. Se borra al traspasar. Reglas en `src/lib/patient-access-rules.ts`. |
| `patient_transfers` | Historial de transferencias de un paciente entre doctores (`from_doctor_id`, `to_doctor_id`, `transferred_at`, `notes`). Transferir = cambiar `patients.current_doctor_id` + insertar aquí, en una transacción (`transferPatient`). |
| `medical_histories` | Historia clínica. FK `patient_id`, `doctor_id` (creador), `clinic_id?`, `currency`. `status` String: `'draft'` hasta `confirmMedicalHistory`; solo los borradores se pueden descartar. Agrupa todo el resto. |
| `medical_backgrounds` | 1:1 con `medical_histories`. Decenas de `Boolean?` por sistema (cardio_*, resp_*, endo_*, neuro_*, gastro_*, renal_*, immun_*, blood_*, female_*, family_*). |
| `dental_exams` | 1:1 con `medical_histories`. Problemas (ATM, gingivitis…, texto libre "otro"), `eruption_status`, diagnóstico, observaciones. |
| `tooth_records` | N por `dental_exams`. `tooth_number` + `vestibular_status` + `lingual_status` (enum `tooth_status`). UNIQUE `(dental_exam_id, tooth_number)`. |
| `endodontics` | N por `medical_histories`. Una entrada por diente tratado (dolor, percusión, palpación, movilidad, pulpa, instrumentación, obturación, cemento sellador, limas). |
| `endodontic_canals` | N por `endodontics`. Detalle de cada conducto (`canal_code`, `canal_label`, `reference`, `length_mm`). |
| `endodontic_sessions` | N por `endodontics`. Sesiones (`activity` enum: opening, biopulpectomy, …, distance_control). |
| `treatment_items` | Plan de tratamiento (item_number + description + cost + `created_by`, su autor). Numeración compartida en la historia, hasta 33 (`src/lib/treatment-plan-rules.ts`). |
| `treatment_payments` | Pagos del tratamiento (date, tooth_unit, clinical_activity, cost, payment, balance generado, `created_by`). |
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
- Montos por autor: en una base anterior, antes de deployar el código que filtra por `created_by`, se corre `scripts/sql/2026-12-precios-por-autor.sql` (agrega `created_by` a `treatment_items` y `treatment_payments` y lo completa; rollback en `-rollback.sql`).
- `endodontics.pain_relief` es una lista (`pain_relief[]`, no nula, vacía por defecto): el alivio del dolor admite varias opciones, incluida `sweet`. En una base anterior se convierte con `scripts/sql/2026-12-pain-relief-array.sql`.
- Clínicas individuales: en una base anterior, antes de deployar el código que usa solo `clinics.created_by`, se corre `scripts/sql/2026-12-clinicas-individuales.sql` (separa las clínicas compartidas y crea el índice único; rollback en `-rollback.sql`).

### Migraciones — REGLA CRÍTICA

- **No existe carpeta `prisma/migrations/`** y `prisma/seed.ts` es un no-op.
- **El DDL canónico vive en `doc/schema.sql`** y se aplica manualmente en Supabase (SQL Editor) cuando se modifica.
- `prisma.config.ts` apunta a `prisma/migrations` para futuro uso, pero **hoy las migraciones se gestionan manualmente**.
- **Migración de cuentas a Better Auth** (staging y producción): `scripts/migrate-accounts/` (precheck, migración en una transacción y rollback). En una base con datos se corre eso, no la sección de Better Auth de `doc/schema.sql`. Ver su README.
- `npm run build` ejecuta `prisma generate && next build` — sólo regenera el cliente, **no aplica DDL**.
- **NUNCA correr `prisma migrate dev`, `prisma migrate deploy`, `prisma db push` ni `prisma db pull` automáticamente.** Si necesitás un cambio de schema: editá `prisma/schema.prisma`, escribí el SQL equivalente, y pedí confirmación al usuario antes de tocar la base.

### Quirks Prisma ↔ Supabase

- `schema.prisma` declara `schemas = ["auth", "public"]` y modela todo el namespace `auth` (users, sessions, MFA, oauth, etc.). **No tocar las tablas de `auth`**: son de Supabase Auth, que ya no se usa.
- `DATABASE_URL` usa el pooler (`pgbouncer=true`, puerto 6543) y `DIRECT_URL` el puerto 5432 (necesario para introspección/migraciones).
- Varias tablas tienen RLS activo en producción. Si una query Prisma server-side falla con "permission denied", probablemente sea RLS — usar el `service_role` o ajustar la policy, no deshabilitar RLS.

## 5. Autenticación

Stack: **Better Auth** (`src/lib/auth.ts`) con email y contraseña, código de 6 dígitos por correo para confirmar la cuenta y **2FA obligatorio** (app de autenticación + 10 códigos de respaldo). Más la tabla `profiles` con `status`.

- **Solo desde el servidor.** No hay handler `/api/auth`: Server Actions, páginas y el proxy llaman a `auth.api.*`. Un hook `before` rechaza cualquier llamada HTTP por si algún día se monta el handler. `nextCookies()` (último plugin) escribe las cookies desde las actions.
- **Contraseñas con bcrypt** (las cuentas migradas desde Supabase Auth entran con la suya). Entre 8 y 72 caracteres.
- **Límite de intentos propio** (`src/lib/rate-limit.ts`): el limitador de Better Auth solo corre en su handler HTTP, que no existe. Ver "Límite de intentos" abajo.

### Registro

1. `RegisterForm` → `signUp({ fullName, email, phone, password, licenseNumber, specialty })` (`src/lib/actions/auth.ts`).
2. `auth.api.signUpEmail` crea `user` + `account`, y se crea `profiles` con `status: "pending"`, `role: "doctor"`. Responde igual si el correo ya existe (al dueño le llega un aviso).
3. Llega un código de 6 dígitos (plugin `emailOTP`, 10 min, 3 intentos) que se escribe en `/register/verify` (`verifyEmailCode`). Confirmado, entra a `/register/pending`.

Estados del perfil:
- `pending` → el proxy fuerza `/register/pending`.
- `rejected` → el proxy fuerza `/register/rejected` (con `rejection_reason` opcional).
- `active` → si no tiene 2FA, solo `/configurar-2fa`; con 2FA, acceso normal.
- `suspended` → el proxy fuerza `/cuenta-suspendida` (con el motivo, si hay). Lo pone un admin con `suspendDoctor(id, motivo, contraseña)` y lo quita `reactivateDoctor(id, contraseña)` (`src/lib/actions/admin.ts`): piden la contraseña del admin, suspender cierra todas las sesiones y los dispositivos de confianza de la cuenta, mandan correo y quedan en `audit_log`. Sus pacientes se quedan con él hasta que un admin los traspase. En una base anterior, antes de deployar, se corre `scripts/sql/2026-12-estado-suspendido.sql` (rollback en `-rollback.sql`). Los botones de `/solicitudes` son del rediseño.

> El paso pending → active/rejected lo hace un **admin desde `/solicitudes`** (`approveDoctor` / `rejectDoctor` en `src/lib/actions/admin.ts`, ambos verifican `profile.role === "admin"`). Al aprobar se manda el email de bienvenida con Resend (`sendWelcomeEmail`, remitente `noreply@morecedont.online`); si el email falla, la aprobación no se revierte. Al rechazar se manda `sendRejectionEmail`, con el motivo si el admin escribió uno, solo si el doctor confirmó su correo; si falla, el rechazo no se revierte, y una solicitud ya rechazada no se puede volver a rechazar. `rejectDoctor` es solo para solicitudes `pending`: una cuenta activa se suspende; `approveDoctor` no reactiva una cuenta suspendida. El sidebar muestra cuántas solicitudes esperan (`getPendingRequestsCount`).

### Login y 2FA

- `signIn(email, password)`: con 2FA activo no crea sesión; deja una cookie de desafío (10 min) y lleva a `/login/verify`. Un dispositivo de confianza entra directo.
- `verifyTwoFactorLogin({ code, method: "totp" | "backup", trustDevice })`: 5 intentos por desafío; 10 fallos seguidos bloquean la cuenta 15 min. "Confiar en este dispositivo" dura 7 días (salta solo el código, nunca la contraseña). Cada código de respaldo sirve una vez.
- **Duración de la sesión** (`src/lib/session-rules.ts`): se cierra después de **1 hora sin uso** y, aunque se use, a las **12 horas** del login. La hora sin uso la renueva `proxy.ts` (base y cookie, como mucho cada 5 minutos), porque en las páginas (RSC) no se pueden escribir cookies; el tope de 12 horas lo aplican `proxy.ts` y `getSession()`. Al vencer, el proxy manda a `/login?next=<página>` y el login vuelve ahí (`safeNextPath`: solo rutas internas).
- Sesiones abiertas: `listMySessions()` y `revokeOtherSessions(contraseña)` en `src/lib/actions/profile.ts` (cerrar las demás también olvida los dispositivos de confianza y queda en `audit_log`). La tarjeta de `/perfil` que las usa es del rediseño.
- `/configurar-2fa` (`src/lib/actions/two-factor.ts`): contraseña → QR → primer código → códigos de respaldo. Es obligatorio para toda cuenta activa.
- En `/perfil`: generar códigos de respaldo nuevos o cambiar de app/teléfono (borra la configuración y vuelve a `/configurar-2fa`). Ambas piden la contraseña.
- Si alguien pierde el teléfono y los códigos: un admin usa "Reiniciar 2FA" en `/solicitudes` (`resetTwoFactor`, pide la contraseña del admin). Borra el secreto, los dispositivos de confianza y las sesiones de esa cuenta, y le manda un correo.
- Cada cambio del 2FA manda un correo al dueño y queda en `audit_log`.
- `signOut()` → `redirect("/")`.

### Recuperación de contraseña

`/forgot-password` → `requestPasswordReset` (respuesta neutra siempre) → correo con link a `/reset-password?token=…` (1 h, un solo uso) → `resetPassword`. El token se gasta con un POST, no al abrir el link. Al cambiarla se cierran todas las sesiones. Las rutas son públicas en el proxy.

### Límite de intentos (`src/lib/rate-limit.ts` + `enforceRateLimit` en `src/lib/audit.ts`)

Tabla `rate_limit`, contador atómico por clave (la clave guarda un hash, no el correo ni la IP). La IP sale de `src/lib/client-ip.ts`, que solo confía en lo que pone el hosting (ver `TRUSTED_PROXY_HOPS` y `CLIENT_IP_HEADER` en §9). Pasado el límite la action responde "Demasiados intentos. Espera N minutos…" y la primera vez queda en `audit_log`. Si es el límite de login de un correo con cuenta, o una cuenta se bloquea por el 2FA, cada admin activo recibe un correo (`src/lib/security-alerts.ts`, como mucho uno por cuenta y tipo cada hora).

| Acción | Límite |
|---|---|
| Login | 8 por correo y 30 por IP cada 15 min (un login correcto reinicia el del correo) |
| Código 2FA del login | 20 por IP cada 15 min (más los límites propios de Better Auth) |
| Registro | 5 por IP por hora |
| Código del correo | 10 por correo y 20 por IP cada 15 min; reenviar: 5 por correo y 10 por IP por hora, y uno por minuto |
| Recuperación | 3 por correo y 10 por IP por hora (pasado el límite no sale el correo, pero la respuesta es igual) |
| Nueva contraseña con token | 10 por IP cada 15 min |
| Acciones que piden la contraseña (cambiarla, 2FA, reinicio del admin) | 5 por cuenta cada 15 min, compartido |
| Confirmar el primer código del 2FA | 10 por cuenta cada 15 min |

### Protección de rutas (`src/proxy.ts`)

`matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"]`. Corre en Node: lee la sesión con `auth.api.getSession` (solo si hay cookie) y `profiles.status` con Prisma.

1. Sin sesión → permite `/`, `/login`, `/login/verify`, `/register`, `/register/verify`, `/forgot-password`, `/reset-password`. El resto redirige a `/login`.
2. `status=pending` → `/register/pending`. `status=rejected` → `/register/rejected`. `status=suspended` → `/cuenta-suspendida`. Sin fila de perfil cuenta como `pending`.
3. Activa sin 2FA → solo `/configurar-2fa` (y la landing).
4. Activa con 2FA → las páginas de login, registro y estado redirigen a `/dashboard`.

Es un filtro de navegación. La autorización real la hacen `requireActiveProfile()` en el layout `(dashboard)/layout.tsx`, en cada página y en cada Server Action, más la verificación de **acceso al recurso** (p. ej. `patients.current_doctor_id === profile.id`; ver §7).

### Helpers de sesión (`src/lib/session.ts`)

- `getSession()` → la sesión de Better Auth (validada contra la tabla `session`), deduplicada con React `cache()`.
- `getProfile()` → el `profiles` row con cualquier `status`, o `null`. Solo para `/register/pending` y similares. **Cachea el perfil 5 min** con `unstable_cache` (tag `profile-<id>`). Cualquier cambio de `status`, `role` o datos del perfil tiene que llamar `updateTag(`profile-<id>`)` desde la Server Action (o `revalidateTag(`profile-<id>`, { expire: 0 })` fuera de una action). Con `revalidateTag(..., "max")` la primera lectura devuelve el perfil viejo y el layout puede mandar a `/login` a una cuenta recién aprobada.
- `requireActiveProfile()` → el perfil solo si `status === "active"` **y** la cuenta tiene el 2FA activo; si no, `null`. **Es el helper canónico** para Server Actions, páginas del dashboard y route handlers. Usar `getProfile()` en su lugar es un bug.
- `requireActiveProfileForTwoFactorSetup()` → cuenta activa con o sin 2FA. **Solo** para las actions que configuran el 2FA.

### Registro de auditoría (`src/lib/audit.ts`)

`audit({ action, actorId, targetId, metadata })` escribe en `audit_log` con la IP. Hoy registra: aprobar y rechazar doctores, reinicio de 2FA por un admin, 2FA activado, códigos nuevos, reinicio propio, cambio y reset de contraseña, bloqueo del 2FA y límite superado. Nunca guardar datos clínicos, contraseñas, códigos ni tokens en `metadata`. Si falla, no corta la acción. **Lecturas de pacientes:** `auditRead()` anota quién abre la ficha, una historia, la galería o un archivo (`target_id` = paciente, solo ids en `metadata`, con `after()` y sin repetir la misma lectura dentro de 10 minutos; reglas en `src/lib/read-audit-rules.ts`). Una página o action nueva que muestre datos de un paciente lo llama después de comprobar el acceso. Consultas para el admin en `doc/consultas-auditoria.md`.

## 6. Componentes clave

### Compartidos — `src/components/shared/`

| Componente | Props relevantes | Propósito |
|---|---|---|
| `FileUploader` | `medicalHistoryId`, `patientId`, `onUploadComplete(att)` | Drop-zone + `<input type=file multiple>`. Pide una URL firmada (`createAttachmentUpload`), sube el archivo a esa URL desde el navegador y lo registra con `saveAttachment`. Valida MIME (jpeg/png/webp/pdf/dicom/.dcm) y tamaño máx **150 MB** (también en el servidor). |
| `AttachmentViewer` | `attachments: AttachmentRecord[]`, `patientId`, `canDelete`, `onDelete(id)` | Grid responsivo de tarjetas (imagen/PDF/DICOM/otro). Click en "Ver" abre `FilePreviewModal`. "Bajar" descarga via signed URL. "Eliminar" pide confirmación. |
| `FilePreviewModal` | `isOpen`, `file`, `allFiles`, `onClose`, `onNavigate` | Modal full-screen con navegación prev/next entre archivos previewables. |
| `PatientFilesGallery` (en `patients/[id]/files/`) | `patient`, `attachments: PatientAttachmentRecord[]`, `patientId` | Galería de **todos** los archivos del paciente, agrupados por historia, con filtros (Todos / Imágenes / PDFs / DICOM). |
| `CanalRow` | `canal: CanalEntry`, `index`, `onChange`, `onRemove`, `readOnly?` | Fila para editar un conducto endodóntico (código, label custom, referencia, longitud, notas). Layout dual: stacked en mobile, horizontal en `md+`. |
| `FileInstrumentation` | `instrumentationType`, `fileInitial`, `fileFinal`, `fileLength`, `fileNotes` + handlers, `readOnly?` | Selector de tipo (manual/rotatoria) + secuencia de limas (calcula la secuencia desde `FILE_SIZES`). |
| `ClinicSelector` | `value: SelectedClinic \| null`, `doctorId`, `onChange`, `placeholder?` | Combobox: busca entre las clínicas del doctor con debounce y permite crear una nueva al vuelo (server actions `searchClinics` / `createClinic`). Nunca muestra clínicas de otros doctores. |
| `Odontogram` | `toothRecords: ToothRecord[]`, callbacks de cambio | Diagrama dental para marcar status vestibular/lingual por diente. |
| `PatientAvatar` | `fullName`, `size?`, `showStatusDot?`, `isActive?` | Iniciales coloreadas determinísticamente por hash del nombre. Tamaños: `sm`, `md`, `lg`, `xl`. |

### Pacientes — transferencia

`TransferPatientModal` (en `patients/components/`) busca doctores activos (`searchDoctors`) y llama `transferPatient`: solo el doctor actual puede transferir, el destino tiene que ser `doctor` y `active`, y el paciente deja de ser visible para el doctor anterior (salvo las historias que él creó, ver §7).

### Agenda y Google Calendar

- `/agenda` lista y gestiona citas (`appointments.ts`: `createAppointment`, `scheduleNewPatient` (registro mínimo de paciente nuevo + cita), `updateAppointment`, `cancelAppointment`, `deleteAppointment`, `syncPendingAppointments`).
- Conexión: `/api/google/auth` arma la URL con un `state` firmado (`signState`, HMAC con `AUTH_SECRET`); `/api/google/callback` exige sesión, verifica el `state` contra el doctor, intercambia el código y guarda los tokens cifrados en `doctor_google_tokens`. Errores → `/agenda?google=error`.
- Cada cita se replica como evento (`lib/google/calendar.ts`) con el título "Cita Morecedont · J. P." (iniciales) y un link a la agenda: **nunca el nombre completo ni el tratamiento** (`lib/calendar-event-text.ts`), porque el calendario es de un tercero y se comparte. Los eventos viejos toman el texto nuevo al editarse la cita. Cada operación deja traza en `appointment_sync_log`; si la conexión está rota se muestra en la UI (`SyncStatusIndicator`) en vez de fallar en silencio.

### Dashboard shell — `src/app/(dashboard)/components/`

- `DashboardShell` — frame con `Sidebar` y `TopBar`.
- `Sidebar` — navegación: Inicio, Agenda, Pacientes, Solicitudes (`adminOnly`); Clínicas y Configuración ocultos (`hidden: true`).
- `TopBar` — header con saludo, búsqueda y menú de usuario.

### Formulario del paciente — `src/app/(dashboard)/patients/components/PatientForm.tsx`

El mismo para Nuevo y Editar, en una página (datos personales, contacto, contacto de emergencia). Reglas en `src/lib/patient-form-rules.ts`, que las actions `createPatient` / `updatePatient` vuelven a aplicar. El alta no crea historia: el paciente queda en `pending_first_visit` y la clínica y la moneda van en la historia. Salir con cambios pregunta antes (`useUnsavedGuard`).

`EditHistoryWizard` edita una historia con los pasos `patients/new/steps/Step3..Step6`.

## 7. Convenciones de código

### Mutaciones: **siempre Server Actions**

- Todas las mutaciones viven en `src/lib/actions/*.ts` con `"use server"` al tope. Los únicos route handlers son `src/app/api/google/*` (OAuth, que necesita una URL de redirect).
- Forma estándar: la action devuelve `{ error?: string, ...payload }` (no lanza). El cliente la consume con `useTransition`.
- Cada action verifica autorización con `requireActiveProfile()` y luego el acceso al recurso:
  - Todo pasa por `src/lib/patient-access.ts` (`getPatientRole`, `getHistoryAccess`, `editableHistoryWhere`, `readablePatientsWhere`): rol `owner` (doctor actual), `edit` o `view` (acceso compartido, tabla `patient_access`) o ninguno.
  - **Solo el doctor actual** (`owner`): editar la ficha, crear historias, confirmar o descartar borradores, borrar archivos, citas, traspasar y dar o quitar accesos.
  - **Editar una historia** (antecedentes, examen, endodoncia, subir archivos): `owner` o `edit`.
  - **Montos** (costo de cada tratamiento, pagos y presupuesto): cada uno lo ve solo **su autor** (`created_by`, `canSeeAmount`), también después de un traspaso. Escriben tratamientos y pagos `owner` y `edit`; `saveTreatmentPlan` reemplaza solo los de quien guarda y `getBudget` lleva solo los suyos. Los tratamientos de otros se ven sin monto, con quién los registró.
  - **Leer el paciente y todas sus historias:** `owner`, `edit` o `view`. **Leer una historia:** además, su creador (el doctor anterior después de un traspaso).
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

- **Bucket único:** `clinical-records`, privado (constante `BUCKET` en `src/lib/storage.ts`, también `STORAGE_BUCKET` en `storage-utils.ts`).
- **Acceso solo desde el servidor con la service role** (`SUPABASE_SERVICE_ROLE_KEY`, en `src/lib/storage.ts`, que es `server-only`). Con Better Auth no hay sesión de Supabase: las políticas de `storage.objects` con `auth.uid()` ya no aplican, y el control de acceso está en cada Server Action.
- **Path convention:** `{doctorId}/{patientId}/{historyId}/{timestamp}_{nombre_sanitizado}`. La arma el servidor con `buildStoragePath()` (sanitiza a `[a-zA-Z0-9._-]`, lowercase), siempre con el doctor de la sesión.
- **Subida en dos pasos:** `createAttachmentUpload` valida que la historia sea de un paciente del doctor (`current_doctor_id`), el tipo y el tamaño, arma la ruta y devuelve una URL firmada de subida (2 h, sin pisar archivos). El navegador sube a esa URL sin claves de Supabase. Después `saveAttachment` comprueba que la ruta sea de su carpeta y que el archivo esté en el bucket, lee sus primeros bytes para saber el tipo real (`detectFileType`: JPG, PNG, WEBP, PDF o DICOM; si no coincide, lo borra del bucket y no lo registra) y registra el row en `attachments` con `file_url = path` (NO la URL pública) y el tipo detectado.
- **Lectura:** server-only via `getSignedUrl(path)` o `getSignedUrls(paths[])`. Las signed URLs expiran en **600 s (10 minutos)**. "Ver" y "Bajar" piden una nueva con `getAttachmentUrl(attachmentId)`, que vuelve a revisar el acceso: a quien le quitaron el acceso ya no le sirve.
- **Borrado:** `deleteStorageFile(path)` + `prisma.attachments.delete()`. Solo el doctor actual del paciente (validación en `deleteAttachment`).
- **Tipos permitidos:** `image/jpeg`, `image/png`, `image/webp`, `application/pdf`, `application/dicom`, `application/octet-stream`, `.dcm` (extensión). Lista en `ALLOWED_UPLOAD_TYPES` (`storage-utils.ts`).
- **Tamaño máx:** 150 MB por archivo (`MAX_UPLOAD_BYTES`; el bucket tiene el mismo límite).

## 9. Comandos de desarrollo

```bash
npm run dev      # next dev (http://localhost:3000)
npm run build    # prisma generate && next build
npm run start    # next start (producción)
npm run lint     # eslint
```

Base local y pruebas:

```bash
npm run db:local       # Postgres local en el puerto 54329 con doc/schema.sql
npm run db:local:seed  # cuentas *@local.test (admin, doctores activos, pendiente, rechazado)
npm run test:e2e       # pruebas de auth contra next dev y la base local (ver scripts/e2e/README.md)
npm run test:migrate-accounts  # prueba la migración de cuentas en una base local de prueba
npm run test:unit      # pruebas unitarias sin base ni app (scripts/unit, node --test)
```

No hay typecheck dedicado: `npx tsc --noEmit` a mano.

### Variables de entorno requeridas

Solo nombres; los valores viven en `.env` (local) y en Vercel. Detalle por entorno en `doc/deploy-handoff.md`.

- `DATABASE_URL` — conexión pooled (pgbouncer, puerto 6543) a Supabase.
- `DIRECT_URL` — conexión directa (puerto 5432).
- `BETTER_AUTH_SECRET` — firma las sesiones y **cifra el 2FA** (`two_factor`). Cambiarlo cierra todas las sesiones y obliga a todas las cuentas a configurar el 2FA de nuevo.
- `BETTER_AUTH_URL` — URL base de la app para Better Auth.
- `NEXT_PUBLIC_SUPABASE_URL` — URL del proyecto de Supabase (la usa Storage desde el servidor).
- `SUPABASE_SERVICE_ROLE_KEY` — Storage desde el servidor (`src/lib/storage.ts`). Nunca en el cliente ni con prefijo `NEXT_PUBLIC_`.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — ya no se usa en el código (era de Supabase Auth).
- `NEXT_PUBLIC_SITE_URL` — origen de los links de los correos (`siteUrl()` en `src/lib/auth.ts`). **Obligatoria en producción y con https**: sin ella los correos no salen. Nunca armar links con el header `Host`.
- `TRUSTED_PROXY_HOPS` — fuera de Vercel: cuántos proxies propios agregan su IP al final de `x-forwarded-for` (1 por defecto). En Vercel no se usa.
- `CLIENT_IP_HEADER` — opcional: header donde el hosting deja la IP real (por ejemplo `cf-connecting-ip`). Manda sobre `x-forwarded-for`.
- `AUTH_SECRET` — **no es legacy**: cifra los tokens de Google (`lib/google/crypto.ts`) y firma el `state` de OAuth. Cambiarlo en un entorno invalida todos los calendarios conectados.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI` — OAuth de Google Calendar.
- `RESEND_API_KEY` — envío de emails.
- `AUTH_URL` — residual de NextAuth, no se usa.

Después de `npm install`, correr `npx prisma generate` (solo `build` lo hace). Entornos: producción `main` → `morecedont.vercel.app`; staging `develop` → `morecedont-staging.vercel.app` (pendiente de crear).

## 10. Reglas críticas — lo que NUNCA hay que hacer

1. **Nunca correr `prisma migrate ...` ni `prisma db push`** automáticamente. El DDL se aplica manualmente en Supabase desde `doc/schema.sql`. Cualquier cambio de schema requiere edición de `schema.prisma` + SQL escrito + confirmación del usuario.
2. **Nunca reintroducir NextAuth ni Supabase Auth.** La autenticación es Better Auth (`src/lib/auth.ts`). `AUTH_URL` es residual, pero **`AUTH_SECRET` no**: ver regla 14.
3. **Nunca tocar tablas del schema `auth`** desde Prisma (users, sessions, mfa_*, oauth_*…). Son de Supabase Auth, que ya no se usa; las cuentas están en `public.user`.
4. **Nunca deshabilitar RLS** para resolver un "permission denied". Las tablas de `public` tienen RLS activo en producción. Prisma entra con el rol de la conexión; Storage, con la service role solo en `src/lib/storage.ts`.
5. **Nunca subir archivos con URLs públicas.** El bucket `clinical-records` es privado — siempre signed URLs (10 min).
6. **Nunca guardar URLs absolutas en `attachments.file_url`** — siempre el path relativo del bucket.
7. **Nunca crear `app/api/*` route handlers para mutaciones.** Usar Server Actions en `src/lib/actions/`. Las únicas rutas API son las de OAuth de Google (`src/app/api/google/*`).
8. **Nunca asumir formato de Next.js anterior** (App Router pre-15). En Next 16:
   - `params` y `searchParams` son `Promise<...>` y deben `await`-earse.
   - `cookies()` (de `next/headers`) es `async`.
   - Si dudás, leé `node_modules/next/dist/docs/`.
9. **Nunca violar las reglas mobile-first** del skill `responsive-mobile-first` (`.claude/skills/responsive-mobile-first/SKILL.md`). El hook `.claude/hooks/responsive-check.sh` corre en `PostToolUse` (Write|Edit) y bloquea: `w-[Npx]`, inputs sin `text-base`, `style={{}}`, `<img>` nativo, hex hardcoded.
10. **Nunca cambiar el flujo de status del perfil** (`pending`/`active`/`rejected`/`suspended`) sin entender el middleware. El middleware redirige por status; cambiarlo del lado client puede dejar usuarios atrapados en bucles.
11. **Nunca leer, modificar ni borrar datos de un paciente sin verificar el acceso en el servidor** con los helpers de `src/lib/patient-access.ts` (doctor actual, acceso compartido `view`/`edit`, o creador de la historia para leerla). Borrar archivos, la ficha, el traspaso y los accesos son solo del doctor actual.
12. **Nunca crear un paciente sin `current_doctor_id` = el doctor de la sesión,** ni transferirlo fuera de `transferPatient` (que valida dueño y destino y registra en `patient_transfers` dentro de una transacción).
13. **Nunca pasar Decimals de Prisma directo a Client Components** — convertir a `number` o `string` antes (no son JSON-serializables).
14. **Nunca cambiar `AUTH_SECRET` de un entorno con calendarios conectados** ni guardar tokens de Google sin cifrar: los tokens existentes quedarían ilegibles y cada doctor tendría que reconectar.
15. **Nunca cambiar `status`, `role` ni datos de un perfil sin `updateTag(`profile-<id>`)`.** `getProfile()` cachea 5 min y el middleware/layout seguirían viendo el valor viejo.
16. **Nunca cambiar `BETTER_AUTH_SECRET`** de un entorno con cuentas: cierra todas las sesiones y deja ilegible el 2FA de todas (cada cuenta tendría que configurarlo de nuevo con ayuda de un admin).
17. **Nunca saltarse el 2FA ni el límite de intentos.** Las actions usan `requireActiveProfile()` (exige 2FA) y `enforceRateLimit()` en todo lo que reciba una contraseña o un código. Una action nueva de ese tipo lleva su límite.
18. **Nunca montar el handler HTTP de Better Auth** (`/api/auth/[...all]`) sin revisar el hook `before` de `src/lib/auth.ts` ni el límite de intentos: hoy todo pasa por Server Actions.
19. **Nunca usar la service role fuera de `src/lib/storage.ts`** ni mandarla al navegador. El navegador sube solo con URLs firmadas por el servidor.
20. **Nunca abrir la CSP de `next.config.ts` con comodines** (`*`, `https:`) ni sacar `frame-ancestors 'none'`. Un script, fuente, imagen o iframe de otro dominio se agrega con su origen exacto en la directiva que corresponde. Los orígenes de Supabase salen de `NEXT_PUBLIC_SUPABASE_URL` en el momento del build, así que esa variable tiene que estar disponible al compilar. `npm run test:e2e` revisa los headers.
21. **Nunca cargar Google Analytics (ni otro tracker) fuera de la landing.** Manda a terceros la URL completa: ids de pacientes, tokens de recuperación, correos. Vive en `src/app/(home)/components/LandingAnalytics.tsx`, y los links de la landing hacia la app son `<a>`, no `<Link>`, para que no siga cargado en la app.

## 11. Estado actual del proyecto

### Implementado

- Landing pública (`/`) con todas las secciones (Hero, Problem, WhatIs, Benefits, HowItWorks, ForWhom, FAQ, CTA, Footer).
- Auth con Better Auth: registro con código por correo y `pending` status, login, logout, proxy de protección, páginas pending/rejected, 2FA obligatorio (app + códigos de respaldo, dispositivo de confianza 7 días), sesión de 1 hora sin uso con tope de 12 horas, reinicio del 2FA por un admin, límite de intentos y registro de auditoría.
- Dashboard home con stats (`totalPatients`, `recentConsultations`), tabla de pacientes recientes y timeline clínico.
- Listado de pacientes con búsqueda, filtros (clínica, estado), paginación; tarjetas de stats al pie; transferencia de paciente a otro doctor (`TransferPatientModal`).
- Alta y edición de paciente en una sola página (`PatientForm`), con contacto de emergencia en la ficha.
- Vista de paciente (`/patients/[id]`): header, lista paginada de historias, alertas (alergia, sangrado fácil), últimos archivos, sidebar (info personal, contacto emergencia, info clínica).
- Edición de paciente (`/patients/[id]/edit`).
- Historia clínica detallada (`/patients/[id]/history/[historyId]`) con tabs: MedicalBackground, DentalExam, Endodontics, TreatmentPlan, Attachments.
- Edición de historia clínica completa (`EditHistoryWizard`) con los pasos de antecedentes, examen, endodoncia y plan.
- Selector de clínica (`ClinicSelector`) con búsqueda y creación al vuelo, solo entre las clínicas del doctor.
- Subida de archivos clínicos: client-side upload a Supabase Storage + metadata server action + signed URLs.
- Galería de archivos del paciente (`/patients/[id]/files`) agrupada por historia con filtros por tipo.
- Acceso compartido a un paciente (`patient_access`): el doctor actual da acceso "ver" o "ver y editar" a otro doctor desde la ficha; el invitado lo encuentra en "Compartidos conmigo" en Pacientes.
- Antecedentes familiares (familia: hipertensión, diabetes, cardio, cáncer, renal, mental, otro).
- Historias clínicas en borrador (`draft`) con confirmación explícita.
- Agenda de citas con alta rápida de paciente nuevo y sincronización con Google Calendar (OAuth, tokens cifrados, log de sync, indicador de conexión rota).
- Recuperación de contraseña por email.
- Aprobación/rechazo de doctores en `/solicitudes` (admin) con email de bienvenida al aprobar, y contador de solicitudes en el sidebar.
- Mi perfil (`/perfil`): datos, teléfono con código de país, contraseña y 2FA.
- Caché de perfil y métricas con `unstable_cache` + tags.

### Pendiente / stub

- `/clinics` y `/clinics/new` — solo placeholder pages.
- `/settings` — solo placeholder.
- Staging (`develop` → `morecedont-staging.vercel.app`) y su proyecto de Supabase: pendientes, ver `doc/deploy-handoff.md`.
- Migrar las cuentas existentes de Supabase Auth (`auth.users`) a las tablas de Better Auth y aplicar el DDL nuevo (`user`, `session`, `account`, `verification`, `two_factor`, `rate_limit`, `audit_log`) en la base de cada entorno.
- Probar la subida y descarga de archivos contra un proyecto de Supabase real (en local no hay Storage).
- CI en GitHub Actions (`.github/workflows/ci.yml`) en cada PR y en cada push a `develop` y `main`: lint, tipos, `test:unit`, build, `test:migrate-accounts` y `test:e2e`, contra la base local del runner, sin secretos del repo. Hay pruebas de auth, de la migración de cuentas y de la IP; las pantallas clínicas (pacientes, historias, agenda) todavía no tienen pruebas.

See DESIGN.md for the full visual design system and component rules.

## 12. Trabajo con MAE Labs

Este repo se trabaja desde `MAE-Labs/` con las skills de `MAE-Labs/.claude/skills/` (`mae-cierre` para cerrar una tarea con PR draft a `develop`, `mae-security-gate`, `pantalla-responsive`, `planificar`/`flujo`, etc.). Su configuración específica (comandos, entornos, modelo de acceso, ClickUp y Slack) está en `.claude/mae-proyecto.md`.