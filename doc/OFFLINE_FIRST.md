# Morecedont — Plan de implementación Offline-First

> **Documento operativo.** Está escrito para que Claude Code lo lea y ejecute fase por fase.
> Ubicación sugerida en el repo: `docs/OFFLINE_FIRST.md`

---

## 0. Cómo usar este documento

**Para el humano (Luis):** las órdenes se dan por fase.

```
Leé docs/OFFLINE_FIRST.md y ejecutá la Fase 0. No avances a la Fase 1.
```

**Para Claude Code — reglas de ejecución:**

1. **Ejecutá una sola fase por vez.** Nunca empieces la siguiente sin orden explícita.
2. **Antes de escribir código en cualquier fase**, releé §2 (Invariantes). Son restricciones de diseño, no sugerencias. Si una implementación las viola, está mal aunque funcione.
3. Al terminar una fase, corré su checklist de **Criterios de aceptación** y reportá el resultado de cada punto. No declares una fase terminada si un criterio no pasa.
4. Las rutas de archivo marcadas con **⚠️** son inferidas de un análisis previo del repo y **deben verificarse** antes de usarlas. Si no coinciden, buscá el equivalente real y reportá la diferencia, no adivines.
5. Si una fase te obliga a violar una regla de `CLAUDE.md`, **parate y consultá**. No la violes en silencio.
6. Al terminar cada fase, actualizá la sección §10 (Bitácora) de este mismo archivo con qué se hizo y qué quedó pendiente.

---

## 1. Contexto y restricciones confirmadas

### El problema

La doctora principal atiende en consultorios **sin ninguna conectividad**: no hay WiFi y los datos móviles son nulos. Hoy no puede usar el producto ahí. Necesita poder **crear y editar historias clínicas completas sin red**, y que eso se sincronice solo al volver a tener conexión.

### Datos del entorno real (confirmados con el usuario)

| Dato | Valor | Consecuencia de diseño |
|---|---|---|
| Dispositivos | Notebook Windows + tablet Android. **Nada Apple.** | Solo Chromium. Cuota de IndexedDB generosa, `storage.persist()` disponible, Background Sync API disponible, PWA instalable real. El riesgo de eviction de Safari/ITP **no aplica**. |
| Conectividad | Cero señal, **binaria** (no intermitente) | El prefetch debe ser confiable y visible ANTES de salir. No hace falta detección fina de red. |
| Volumen | ≤ 10 pacientes/día, 1 escritor | Sin concurrencia real. Last-write-wins es correcto, no un atajo. Motor de sync casero es proporcionado — **no** usar PowerSync/ElectricSQL. |
| Multi-dispositivo | Posible (notebook Y tablet) | No hay conflicto de edición real, pero **sí** riesgo de alta duplicada del mismo paciente. Se resuelve en el sync (Fase 4), no con CRDTs. |

### Stack actual — VERIFICADO contra el repo (2026-08-19)

- **Next.js 16.2.1** · React / React-DOM 19.2.4 · Prisma / `@prisma/client` ^6.19.2
- Supabase (auth + Postgres + Storage) — `src/lib/supabase/client.ts` usa `createBrowserClient` de `@supabase/ssr` sin config adicional
- Mutaciones vía **Server Actions** (`"use server"`) — `CLAUDE.md` §7 regla 7
- Páginas de lectura como **Server Components** async con fetch directo en el body
- `middleware.ts` (raíz): `getClaims()` valida el JWT localmente (sin round-trip) + `SELECT status FROM profiles` en cada request. Sin sesión permite `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/confirm`. El matcher excluye `api`, `_next/static`, `_next/image`, `favicon.ico`
- `src/lib/actions/patients.ts`: `searchDoctors`, `transferPatient`, `createMedicalHistory`, `updateLatestHistoryClinic`, `checkDuplicatePatient`, `createPatient`, `saveMedicalBackground`, `saveDentalExam`, `saveEndodontics`, `updatePatient`, `saveTreatmentPlan`, `confirmMedicalHistory`, `discardDraftHistory`, `cleanupOrphanedDrafts`
- `scheduleNewPatient` vive en `src/lib/actions/appointments.ts` (feature Agenda), **no** en `patients.ts`
- Wizard de alta: `src/app/(dashboard)/patients/new/steps/Step1PersonalData` … `Step6TreatmentPlan` (6 pasos)
- `SyncStatusIndicator` en `src/app/(dashboard)/agenda/components/`, `"use client"`, **puramente presentacional**: recibe `status: SyncIndicatorStatus` (`synced|pending|error|not_connected`) ya mapeado. El mapeo desde el enum de DB `GcalSyncStatus` (`pending|synced|error|offline_queued`) ocurre en `AgendaClient.tsx`
- **No existe** ningún service worker ni manifest. Se parte de cero.

### Rutas relevantes (verificadas)

| Ruta | Archivo | Offline-crítica |
|---|---|---|
| Lista de pacientes | `patients/page.tsx` | ✅ |
| Detalle de paciente | `patients/[id]/page.tsx` | ✅ |
| Alta de paciente | `patients/new/page.tsx` + `NewPatientWizard` | ✅ |
| Crear historia | `patients/[id]/history/new/page.tsx` → redirige | ✅ (se rediseña, ver Fase 2) |
| Ver historia | `patients/[id]/history/[historyId]/page.tsx` | ✅ |
| Editar historia | `patients/[id]/history/[historyId]/edit/page.tsx` | ✅ |
| Listado de historias | `patients/[id]/history/page.tsx` | ✅ |
| Editar paciente | `patients/[id]/edit/page.tsx` | ✅ |
| Archivos del paciente | `patients/[id]/files/page.tsx` | ❌ (Fase 5) |
| Agenda | `agenda/*` | ❌ (fuera de v1) |

### Por qué esto no es "agregar cache"

Hoy no hay ninguna capa de datos en el navegador. Toda lectura pasa por SSR y toda escritura es un RPC al servidor. Sin red, el navegador **no puede ni iniciar** el request. Se está introduciendo, por primera vez, una fuente de verdad local. Es una pieza nueva de arquitectura.

---

## 2. Invariantes (no negociables)

Estas seis reglas son el corazón del diseño. Todo el resto es implementación.

### I1 — La UI nunca espera a la red

Ninguna interacción del usuario `await`ea una llamada al servidor. Ni cuando hay conexión perfecta.

**Prohibido** el patrón "si hay red llamo al servidor, si no encolo". Eso deja dos caminos de código, dos conjuntos de bugs, y una zona gris irresoluble (la request salió, el servidor la procesó, se cortó la red antes de la respuesta → ¿encolás y duplicás, o no encolás y perdés?).

**Correcto:** un solo camino. Escribir a Dexie → marcar `dirty` → devolver. Un loop en segundo plano empuja lo sucio. La conectividad es un dato que solo mira el motor de sync, nunca la UI.

### I2 — Toda lectura de una ruta offline-crítica sale de Dexie

Las rutas offline-críticas no leen del servidor en render. Leen de Dexie con `useLiveQuery`. El servidor solo alimenta a Dexie, en segundo plano.

### I3 — Los IDs los genera el cliente

`crypto.randomUUID()` en el navegador, en el momento en que la doctora aprieta guardar. Se pasa explícito a Prisma (`data: { id: clientId, ... }`). `gen_random_uuid()` sigue existiendo como default de Postgres, pero deja de usarse en estos caminos.

Esto elimina el encadenamiento de Server Actions que espera el `medicalHistoryId` del paso anterior.

### I4 — El sync es de documento, no de operaciones

El outbox **no** guarda "aplicá la operación N". Guarda "sincronizá la entidad `medical_history:<uuid>`". El sync hace un **upsert idempotente del documento completo**.

Consecuencias, todas buenas:
- 12 ediciones offline de la misma historia → **1** push, no 12 (el outbox coalesce por clave).
- Reintentar es gratis: es idempotente por construcción.
- No hace falta exactly-once, ni compensación de fallos parciales, ni orden dentro del documento.
- El único orden que importa es `paciente → historia`.

### I5 — Nunca borrar dato local sin confirmación de sync

Un registro local solo se puede marcar `synced` (y eventualmente podar) cuando el servidor confirmó por respuesta. Ante cualquier duda, el dato local se conserva.

### I6 — Purga total al cerrar sesión

Son historias clínicas: datos sensibles de salud en el disco de una notebook y una tablet. Al hacer logout, `db.delete()` completo. Además, el prefetch es **acotado** (§ Fase 1), nunca la cartera entera.

---

## 3. Arquitectura objetivo

```
┌──────────────────────────────────────────────────────────┐
│ UI (React, "use client")                                 │
│   lee: useLiveQuery(dexie)      escribe: repo.save(doc)  │
└───────────────┬──────────────────────────────────────────┘
                │  (síncrono, local, siempre)
┌───────────────▼──────────────────────────────────────────┐
│ Dexie / IndexedDB   [fuente de verdad del cliente]       │
│   clinics · patients · medicalHistories · outbox · meta  │
└───────────────┬──────────────────────────────────────────┘
                │  (asíncrono, background, best-effort)
┌───────────────▼──────────────────────────────────────────┐
│ Sync engine                                              │
│   pull: getOfflineBundle()                               │
│   push: upsertPatient() / upsertMedicalHistoryDocument() │
└───────────────┬──────────────────────────────────────────┘
                │
┌───────────────▼──────────────────────────────────────────┐
│ Server Actions → Prisma → Supabase Postgres              │
└──────────────────────────────────────────────────────────┘
```

**Service Worker (Serwist):** precachea el shell estático de las rutas offline-críticas y responde navegaciones cuando no hay red. Además hospeda el Background Sync.

> Usar **Serwist**, no `next-pwa`. `next-pwa` está sin mantenimiento; Serwist es el sucesor y soporta App Router.

---

## 4. Alcance

### Dentro de v1 (Fases 0–4)

- Ver y buscar la lista de pacientes y de clínicas sin red
- Crear un paciente nuevo sin red
- Crear y editar una historia clínica completa sin red: antecedentes, examen dental, endodoncia, plan de tratamiento
- Confirmar la historia (`draft` → `active`) sin red
- Sincronización automática al reconectar, con estado visible

### Fuera de v1 — y por qué

| Queda afuera | Motivo |
|---|---|
| Adjuntos / radiografías (⚠️ `FileUploader`, `storage.ts`) | Blobs grandes en IndexedDB compiten con la cola de datos. Va a Fase 5 (stretch). En v1: se permite crear la historia, la carga de archivos queda marcada "pendiente de subir". |
| Pagos (⚠️ `addPayment`) | Baja urgencia clínica en el momento del consultorio; reconciliación de dinero complica el sync. |
| Compartir paciente (⚠️ `doctor_patients`, `SharePatientModal`) | Multi-actor. No es necesario sin red. |
| Google Calendar sync | Ya es asíncrono y best-effort. No requiere cambios. |
| Resolución de conflictos tipo CRDT | Sobreingeniería para 1 escritor / 10 pacientes por día. Last-write-wins. |

---

## FASE 0 — Cimientos offline

**Objetivo:** que la app **abra** sin conexión y tenga una base de datos local persistente. Sin esto, todo lo demás es teoría: hoy sin red el navegador muestra la pantalla de error, no la app.

**Esta fase no toca ninguna mutación ni ningún dato de negocio.**

### Paso 0 — Verificación de supuestos (obligatorio, antes de tocar nada)

Reportá al usuario, en una tabla, el valor real de cada uno de estos puntos:

1. Versión exacta de Next.js, React y Prisma (`package.json`)
2. Ruta real del middleware y qué hace exactamente en cada request
3. Ruta real del archivo de acciones de pacientes/historias y la lista de funciones exportadas
4. Rutas reales de las páginas: lista de pacientes, detalle de paciente, wizard de historia clínica
5. Cuáles de esas páginas son Server Components y qué datos fetchean en render
6. Componentes del wizard: nombres y ubicación de cada paso
7. Dónde vive `SyncStatusIndicator` y cómo consume `gcal_sync_status`
8. Cómo se inicializa el cliente de Supabase en el navegador y qué pasa con la sesión si falla el refresh del token
9. Si ya existe algún service worker o manifest

**Parate acá y esperá confirmación antes del Paso 1.**

### Paso 1 — PWA instalable

- Instalar y configurar **Serwist** para App Router.
- Crear `app/manifest.ts` (o `public/manifest.json`): nombre, íconos 192/512 maskable, `display: "standalone"`, `start_url`, theme color.
- Service worker con:
  - Precache de los assets de build.
  - Handler de **navegación**: `NetworkFirst` con timeout de ~3s y fallback al shell precacheado.
  - Runtime cache para fuentes/imágenes estáticas.
- Verificar que la app se instala como aplicación en Chrome/Windows y en Chrome/Android.

### Paso 2 — Shell estático de las rutas offline-críticas

Este es el paso más caro de la fase y el que suele subestimarse.

Las rutas offline-críticas hoy son Server Components y **un service worker no puede renderizar RSC sin servidor**. Hay que convertirlas en shells estáticos que hidratan del lado del cliente.

Para cada ruta offline-crítica de la tabla de §1:

- La página del servidor pasa a ser un wrapper delgado **sin fetch de datos ni side-effects en render**.
- Que exista un HTML estático precacheable. **Antes de elegir el mecanismo, verificá `next.config`:**
  - Si `experimental.cacheComponents` está **desactivado** → `export const dynamic = 'force-static'`.
  - Si está **activado** → `dynamic` es incompatible y Next 16 tira error de build. Usá la directiva `'use cache'` en su lugar.
  - Reportá cuál de los dos caminos aplica antes de implementar.
- Todo el contenido pasa a un componente `"use client"` que en Fase 1 leerá de Dexie.
- El service worker precachea ese HTML.

#### 2a — Sacar los side-effects del render (bloqueante)

La verificación encontró dos páginas que **mutan durante el render**. Ninguna puede ser un shell estático hasta que se corrija:

| Página | Side-effect | Qué hacer |
|---|---|---|
| `patients/[id]/page.tsx` | Llama `cleanupOrphanedDrafts()` en render | Sacarlo del render. Moverlo al pull de `getOfflineBundle()` (Fase 1) o a un job programado del lado del servidor. **Nunca** por navegación. |
| `patients/[id]/history/new/page.tsx` | Llama `createMedicalHistory()` (mutación) y redirige | Rediseño completo — ver Fase 2, Paso 4b. Se convierte en client component sin servidor. |

> **Hipótesis a validar:** que `cleanupOrphanedDrafts` exista es probablemente un *síntoma* del patrón create-in-render de `/history/new` — Next prefetchea links y puede disparar la creación de borradores que nadie abrió. Si es así, el rediseño de Fase 2 (IDs de cliente) **elimina la causa raíz** y `cleanupOrphanedDrafts` queda como red de seguridad, no como mecanismo necesario. Verificalo antes de invertir en preservarlo.

#### 2b — Detalles del service worker

- **Excluir `/sw.js` (y el manifest) del matcher del middleware.** Hoy el matcher solo excluye `api`, `_next/static`, `_next/image`, `favicon.ico`. Si el middleware intercepta la request del service worker puede redirigirla y romper el registro. Agregarlos explícitamente.
- El handler de navegación con fallback al shell **solo aplica a rutas offline-críticas**. `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/confirm` **necesitan servidor**: sin red deben mostrar un mensaje claro de "necesitás conexión para esto", no el shell de la app.

> **Nota sobre `middleware.ts`:** cuando no hay red, el service worker responde la navegación y el middleware nunca corre — no hay nada que "arreglar" ahí para el caso offline. Pero dejá anotado que el `SELECT status FROM profiles` en cada request es un costo de latencia también online; mover ese estado a los claims del JWT o a una cookie es una mejora aparte, **fuera del alcance de este plan**.

### Paso 3 — Base de datos local

Instalar `dexie` y `dexie-react-hooks`. Crear `src/lib/offline/db.ts`:

```ts
import Dexie, { type Table } from 'dexie'

export type SyncState = 'synced' | 'dirty' | 'syncing' | 'error'

export interface LocalClinic {
  id: string
  name: string
  // ...campos que consume ClinicSelector
  updatedAt: string
}

export interface LocalPatient {
  id: string
  doctorId: string
  documentId: string | null   // DNI/cédula — clave de deduplicación
  firstName: string
  lastName: string
  phone: string | null
  email: string | null
  syncState: SyncState
  createdLocally: boolean
  updatedAt: string
}

export interface LocalMedicalHistory {
  id: string
  patientId: string
  clinicId: string | null
  status: 'draft' | 'active'
  /** Documento completo: backgrounds + dentalExam + endodontics + treatmentItems */
  doc: MedicalHistoryDocument
  syncState: SyncState
  createdLocally: boolean
  updatedAt: string          // reloj del cliente, ISO
  syncedAt: string | null
}

export interface OutboxEntry {
  /** `${entityType}:${entityId}` — clave primaria: re-encolar COALESCE, no duplica */
  entityKey: string
  entityType: 'patient' | 'medical_history'
  entityId: string
  attempts: number
  nextAttemptAt: string
  lastError: string | null
  state: 'pending' | 'in_flight' | 'failed'
  createdAt: string
}

class MorecedontDB extends Dexie {
  clinics!: Table<LocalClinic, string>
  patients!: Table<LocalPatient, string>
  medicalHistories!: Table<LocalMedicalHistory, string>
  outbox!: Table<OutboxEntry, string>
  meta!: Table<{ key: string; value: unknown }, string>

  constructor() {
    super('morecedont')
    this.version(1).stores({
      clinics:          'id, name, updatedAt',
      patients:         'id, doctorId, documentId, lastName, syncState, updatedAt',
      medicalHistories: 'id, patientId, status, syncState, updatedAt',
      outbox:           'entityKey, entityType, state, nextAttemptAt',
      meta:             'key',
    })
  }
}

export const db = new MorecedontDB()
```

> **Por qué `entityKey` es la primary key del outbox:** un `put()` sobre la misma entidad sobreescribe la entrada en vez de agregar otra. Ahí es donde el invariante I4 se paga solo — la coalescencia es gratis.

### Paso 4 — Almacenamiento persistente

Al iniciar la app (una sola vez, tras el login):

```ts
if (navigator.storage?.persist) {
  const persisted = await navigator.storage.persisted()
  if (!persisted) await navigator.storage.persist()
}
```

Chrome concede el permiso automáticamente si la PWA está instalada. **Esto es obligatorio**, no opcional: es la diferencia entre "el navegador puede borrar las historias bajo presión de disco" y "no puede". Guardar el resultado en `meta` y exponerlo en la UI de diagnóstico (Fase 1).

### Paso 5 — Estado de conectividad y purga

- `src/lib/offline/useOnline.ts`: hook sobre los eventos `online`/`offline`. Simple: la conectividad acá es binaria, no hace falta ping.
- Banner global discreto cuando no hay red: *"Sin conexión — tus cambios se guardan en este dispositivo"*. No debe bloquear nada.
- En el flujo de logout, **antes** de limpiar la sesión de Supabase: `await db.delete()`. Cubre I6.

### Criterios de aceptación (Fase 0)

- [ ] La app se instala como aplicación en Chrome/Windows y Chrome/Android.
- [ ] Con la app instalada y **modo avión activado**, abrirla muestra el shell de la app (header, navegación), no la pantalla de error del navegador.
- [ ] En DevTools → Application → Storage, el origen figura como **persistente**.
- [ ] `db` existe en IndexedDB con las cinco tablas.
- [ ] El banner de "sin conexión" aparece y desaparece al togglear modo avión.
- [ ] Hacer logout borra la base local (verificar en DevTools que la DB desaparece).
- [ ] **Nada de la funcionalidad online existente cambió de comportamiento.**

---

## FASE 1 — Prefetch y lectura offline

**Objetivo:** que sin red la doctora pueda ver sus clínicas y buscar sus pacientes. Todavía no se escribe nada.

### Paso 1 — Server Action de prefetch

Crear `getOfflineBundle()` que devuelve, en una sola llamada, lo que la doctora necesita para trabajar una jornada:

```ts
// "use server"
export async function getOfflineBundle(): Promise<{
  serverTime: string
  clinics: LocalClinic[]
  patients: LocalPatient[]
  histories: LocalMedicalHistory[]
}>
```

**Alcance del prefetch — esto es una decisión de privacidad, no de performance:**

- `clinics`: todas las del doctor (propias + asociadas). Son pocas y no son sensibles.
- `patients`: **NO la cartera entera.** Solo:
  - pacientes con turno en los próximos 7 días, y
  - pacientes tocados en los últimos 30 días,
  - con un tope duro (ej. 300) por si algo sale mal.
- `histories`: solo las historias de esos pacientes, en estado `draft` o la más reciente `active`.

> Con ≤10 pacientes/día el volumen es trivial. El límite existe para que no haya un espejo completo de la base de historias clínicas en el disco de la tablet.

### Paso 2 — Loop de prefetch

`src/lib/offline/prefetch.ts`:

- Corre al montar la app con red, y cada N minutos mientras haya red.
- Escribe a Dexie con `bulkPut` dentro de una transacción.
- **Nunca pisa registros locales `dirty` o `syncing`.** El dato local en curso siempre gana sobre el pull del servidor.
- Guarda en `meta`: `lastPrefetchAt`, `lastPrefetchOk`, `counts`.

### Paso 3 — Semáforo "Listo para trabajar sin conexión"

Este componente es la diferencia entre una feature que técnicamente funciona y una en la que ella confía.

Con conectividad binaria, si sale de casa con el cache frío **el día está perdido y se entera en el consultorio, con la paciente sentada enfrente**. Ese fracaso es silencioso y es el peor del producto.

Componente visible en el dashboard:

- Verde: *"Listo para trabajar sin conexión — actualizado hace 12 min · 8 pacientes, 3 clínicas"*
- Ámbar: *"Datos de hace más de 12 horas"* + botón **Actualizar ahora**
- Rojo: *"Sin datos descargados — no vas a poder trabajar sin conexión"*

No es un switch de "activar modo offline". Es un semáforo de confianza que ella mira antes de salir.

### Paso 4 — Migrar las lecturas a Dexie

> **Absorbe Fase 0 §Paso 2 (decisión 2026-08-19):** este paso ahora también convierte cada ruta offline-crítica de Server Component (fetch con `cookies()`) a `force-static` + client component, al mismo tiempo que la fuente de datos pasa a `useLiveQuery(Dexie)`. Se salta así el puente temporal de una Server Action de lectura llamada por `useEffect`. Dos rutas siguen bloqueadas por side-effects en render y requieren su propio rediseño primero: `patients/[id]/page.tsx` (`cleanupOrphanedDrafts`) y `patients/[id]/history/new/page.tsx` (create-in-render, resuelto en Fase 2 §Paso 4b con IDs de cliente).

- ⚠️ `ClinicSelector`: pasa a `useLiveQuery(() => db.clinics.toArray())`.
- Lista/búsqueda de pacientes: `useLiveQuery` con filtro sobre `db.patients`.
- Detalle de paciente e historia: leen de Dexie.

Cumple I2. Con red el resultado es idéntico, porque el prefetch mantiene Dexie fresco.

### Criterios de aceptación (Fase 1)

- [ ] Con red, entrar al dashboard llena Dexie (verificable en DevTools) y el semáforo se pone verde.
- [ ] **Modo avión:** la lista de pacientes se ve, se puede buscar, y el selector de clínicas se despliega con las clínicas correctas.
- [ ] **Modo avión:** abrir el detalle de un paciente prefetcheado muestra su historia.
- [ ] El semáforo pasa a ámbar si se fuerza `lastPrefetchAt` a hace 13 horas.
- [ ] El prefetch respeta el alcance definido (verificar que NO baja la cartera entera).
- [ ] Con red, la experiencia es indistinguible de la actual (sin regresiones ni parpadeos).

---

## FASE 2 — IDs de cliente y escritura local

**Objetivo:** que se pueda crear un paciente y crear/editar una historia clínica completa sin red, y que sobreviva a recargar la página. **Todavía no hay sync** — esta fase termina con datos correctos guardados localmente y marcados `dirty`.

Separar esto del sync es deliberado: si algo falla, quiero saber si falló el guardado local o el empuje al servidor.

### Paso 1 — El documento de historia clínica

Definir en `src/lib/offline/types.ts` el tipo canónico que viaja entero:

```ts
export interface MedicalHistoryDocument {
  id: string
  patientId: string
  clinicId: string | null
  doctorId: string
  status: 'draft' | 'active'
  medicalBackground: MedicalBackgroundData | null
  dentalExam: DentalExamData | null
  endodontics: EndodonticsData | null
  treatmentItems: TreatmentItemData[]
  clientUpdatedAt: string   // ISO, reloj del cliente
  schemaVersion: 1
}
```

Cada sub-entidad lleva su propio `id` generado por el cliente.

`schemaVersion` existe para que el servidor pueda rechazar con un mensaje claro un documento generado por una versión vieja de la PWA que quedó cacheada en la tablet. **No lo omitas.**

### Paso 2 — IDs de cliente

- `newId()` → `crypto.randomUUID()` en `src/lib/offline/ids.ts`.
- Refactorizar las funciones de creación en `src/lib/actions/patients.ts` para que **acepten el `id` como parámetro obligatorio** y lo pasen a Prisma: `prisma.patients.create({ data: { id, ...rest } })`.
- Afecta a `createPatient`, `createMedicalHistory`, `saveMedicalBackground`, `saveDentalExam`, `saveEndodontics`, `saveTreatmentPlan`. Es mecánico pero toca varias firmas — hacelo en un commit propio, sin mezclarlo con lógica.
- **`scheduleNewPatient` NO se toca.** Vive en `src/lib/actions/appointments.ts` y pertenece a la Agenda, que está fuera de v1 (§4). El alta de paciente offline pasa por el wizard `patients/new`. Si más adelante hace falta dar de alta desde la Agenda sin red, es una fase aparte.

### Paso 3 — Repositorio local

`src/lib/offline/repo.ts` — la única vía de escritura de la UI:

```ts
export async function savePatientLocal(p: LocalPatient): Promise<void>
export async function saveMedicalHistoryLocal(doc: MedicalHistoryDocument): Promise<void>
export async function confirmMedicalHistoryLocal(id: string): Promise<void>
```

Cada una, en una transacción de Dexie:
1. `put` de la entidad con `syncState: 'dirty'` y `updatedAt: now`
2. `put` en `outbox` con `entityKey` (coalesce automático por I4)

**Sin ninguna rama `if (isOnline)`.** Ese es el punto de I1. Si aparece un `navigator.onLine` en este archivo, la implementación está mal.

### Paso 4b — Rediseñar `/patients/[id]/history/new` (bloqueante)

Hoy esa página crea la historia en el servidor durante el render y redirige al `historyId` que devolvió Postgres. Sin red eso es imposible: no hay servidor, no hay ID, no hay redirect.

Con IDs de cliente (I3) la solución es **más simple que lo que hay hoy**, no más compleja:

1. La página pasa a ser un componente `"use client"` sin nada del servidor.
2. Genera `const id = newId()`.
3. Crea el borrador local en Dexie con `saveMedicalHistoryLocal({ id, status: 'draft', ... })`.
4. `router.replace(\`/patients/${patientId}/history/${id}/edit\`)`.

Cero round-trips, funciona igual con y sin red, y **elimina la causa raíz de los borradores huérfanos**: el servidor ya no crea una historia hasta que tenga contenido real y llegue por sync. Verificá esta hipótesis (§Fase 0, 2a) y reportá si se confirma.

### Paso 4 — Conectar el wizard

- Los pasos del wizard (`Step1PersonalData` … `Step6TreatmentPlan`) dejan de llamar Server Actions y llaman a `repo`.
- El wizard mantiene el documento en memoria y persiste a Dexie en cada paso (y con debounce en cambios de formulario, para que un cierre accidental no pierda trabajo).
- Ya son `"use client"` con `useTransition`, así que el cambio de UI es chico: desaparece la espera.
- **Duplicados:** ⚠️ `checkDuplicatePatient` hoy corre 100% server-side. Sin red solo se puede chequear contra lo que hay en Dexie. Implementá el chequeo débil local por `documentId` y mostrá un aviso honesto: *"Verificación parcial sin conexión — se completa al sincronizar"*. La detección real va en Fase 4.

### Criterios de aceptación (Fase 2)

- [ ] **Modo avión:** crear un paciente nuevo funciona y aparece en la lista al instante.
- [ ] **Modo avión:** completar el wizard entero (4 tabs) y confirmar la historia funciona sin ningún error.
- [ ] **Modo avión:** recargar la página (F5) conserva todo, incluido un wizard a medio llenar.
- [ ] En DevTools, las entidades nuevas figuran con `syncState: 'dirty'` y hay entradas en `outbox`.
- [ ] Editar la misma historia 5 veces genera **una sola** entrada en `outbox` (prueba de I4).
- [ ] No existe ninguna referencia a `navigator.onLine` ni a estado de red en `repo.ts` ni en los componentes del wizard (prueba de I1).
- [ ] Con red, el comportamiento es idéntico: la UI tampoco espera (todo sigue yendo primero a Dexie).

---

## FASE 3 — Motor de sincronización

**Objetivo:** cerrar el ciclo. Lo que se guardó local llega a Supabase solo, y la doctora ve el estado sin tener que preguntar.

### Paso 1 — Server Actions de upsert idempotente

```ts
// "use server"
export async function upsertPatientRemote(p: PatientDocument): Promise<UpsertResult>
export async function upsertMedicalHistoryDocument(doc: MedicalHistoryDocument): Promise<UpsertResult>

type UpsertResult =
  | { ok: true; serverUpdatedAt: string }
  | { ok: false; kind: 'business'; code: string; message: string }
```

Requisitos:
- **Una transacción de Prisma** por documento. Upsert del padre y de cada sub-entidad usando los IDs del cliente. Borrar los `treatmentItems` que ya no están en el documento.
- **Idempotente:** llamarla dos veces con el mismo documento produce exactamente el mismo estado.
- **Autorización:** verificar que el `doctorId` de la sesión puede tocar ese paciente. No confiar en el documento.
- **Validar `schemaVersion`.** Si no coincide, devolver `business` con un código específico → la UI pide actualizar la app.
- Distinguir siempre **error de negocio** (no autorizado, validación, versión) de **error de red/servidor**. El motor los trata distinto y esto es la fuente de bugs más común en esta clase de sistemas.

### Paso 2 — Procesador del outbox

`src/lib/offline/sync.ts`:

1. Se dispara al: volver la conexión (`online`), montar la app, terminar un guardado, y por timer.
2. Toma las entradas `pending` con `nextAttemptAt <= now`, **ordenadas: pacientes antes que historias**.
3. Marca `in_flight` y `syncState: 'syncing'`.
4. Llama la Server Action correspondiente.
5. Según el resultado:
   - **ok** → `syncState: 'synced'`, `syncedAt`, borra la entrada del outbox.
   - **error de red** → `attempts++`, backoff exponencial con jitter (1s, 2s, 4s… tope 5 min), vuelve a `pending`. **Reintentos infinitos** — es lo correcto, el dato no se pierde.
   - **error de negocio** → `state: 'failed'`, `syncState: 'error'`, `lastError`. **No reintenta.** Visible para el usuario con acción manual.
6. **Cuidado con el reingreso:** si el usuario edita una entidad mientras está `in_flight`, la entrada del outbox se vuelve a marcar `pending` y **no** se borra al volver la respuesta ok. Chequealo comparando `updatedAt` antes y después.

### Paso 3 — Background Sync

Chromium lo soporta y es exactamente tu caso: cierra la tapa en el consultorio, llega a casa, y la cola se empuja **aunque la app esté cerrada**.

- Registrar `sync` tag `'morecedont-outbox'` al encolar.
- El service worker despierta y dispara el procesamiento.
- **Complemento, no base:** es best-effort. El loop en foreground sigue siendo el camino principal. Si el navegador no lo soporta, todo tiene que seguir funcionando igual.

### Paso 4 — UI de estado

Buena noticia de la verificación: `SyncStatusIndicator` (`agenda/components/`) es **puramente presentacional** — recibe `status: SyncIndicatorStatus` ya mapeado. Se reutiliza tal cual, sin tocarlo, pasándole el estado mapeado desde Dexie:

| `syncState` (Dexie) | → `SyncIndicatorStatus` |
|---|---|
| `synced` | `synced` |
| `dirty` | `pending` |
| `syncing` | `pending` |
| `error` | `error` |

Si el componente vive muy acoplado a Agenda, moverlo a un `components/` compartido — no duplicarlo.

> **Revisar antes:** el enum de DB `GcalSyncStatus` ya incluye un cuarto estado `offline_queued` que nadie documentó. Averiguá si hay lógica o intención previa reutilizable ahí, o si es código muerto. **No** reutilices el enum en sí para historias clínicas — es otro dominio; solo la semántica visual.

- Badge **"Pendiente de sincronizar"** en la tarjeta del paciente/historia con `syncState !== 'synced'`.
- Contador global en el header: *"3 cambios sin sincronizar"*, que desaparece al vaciarse la cola.
- Para `syncState: 'error'`: badge rojo, mensaje del servidor legible y botón **Reintentar**.
- Al reconectar: un toast discreto *"Sincronizando 3 cambios…"* → *"Todo sincronizado"*.

### Criterios de aceptación (Fase 3)

- [ ] **Modo avión:** crear 1 paciente + 3 historias. Volver a tener red. Todo aparece en Supabase sin intervención.
- [ ] Los datos en Postgres son correctos: relaciones bien, IDs = los generados en el cliente, sin duplicados.
- [ ] Correr el sync **dos veces** con el mismo documento no duplica ni corrompe nada (prueba de idempotencia).
- [ ] Un error de negocio simulado (ej. 403) deja el badge rojo y **no** reintenta en loop.
- [ ] Un error de red simulado reintenta con backoff creciente y termina sincronizando.
- [ ] Editar una historia mientras se está sincronizando no pierde la edición.
- [ ] Cerrar la app con la cola llena y reabrirla con red vacía la cola.
- [ ] Los badges de estado son consistentes con el contenido real del outbox en todo momento.

---

## FASE 4 — Endurecimiento

**Objetivo:** que aguante el uso real. Esta fase no agrega funcionalidad; evita que la feature se caiga en el consultorio.

### 4.1 — Deduplicación de pacientes al sincronizar

Escenario real: crea el mismo paciente en la notebook y en la tablet, ambas sin señal.

- En `upsertPatientRemote`, si llega un paciente nuevo con un `documentId` que ya existe con otro `id`, **no** fusionar automáticamente. Devolver un `business` específico (`DUPLICATE_DOCUMENT_ID`) con el ID del existente.
- La UI muestra: *"Este paciente ya existe en el sistema"* con opción de fusionar o mantener separados. **La decisión es de la doctora**, no del código: fusionar historias clínicas automáticamente es inaceptable.

### 4.2 — Sesión y token

- ⚠️ Verificar qué hace el cliente de Supabase cuando falla el refresh del token sin red: **no debe destruir la sesión local ni redirigir al login**. Si lo hace, interceptarlo.
- **No extender el JWT expiry globalmente.** Debilita la seguridad de toda la app para resolver un caso puntual.
- Diseño correcto: la app funciona local con token vencido (el gate es local, los datos ya están en el dispositivo). Solo el **sync** exige token válido. Si está vencido: *"Reconectá tu sesión para sincronizar 3 cambios"* — los cambios siguen intactos.

### 4.3 — Cuota y salud del almacenamiento

- Consultar `navigator.storage.estimate()` periódicamente.
- Si el uso supera ~80% de la cuota, avisar y ofrecer podar entidades `synced` viejas. **Nunca** podar algo que no esté `synced` (I5).
- Pantalla de diagnóstico (accesible desde ajustes): estado de persistencia, uso/cuota, último prefetch, contenido del outbox, versión del service worker. Esto es lo que te va a salvar cuando ella reporte "no me anduvo" por teléfono.

### 4.4 — Migraciones

- Documentar el procedimiento: cada cambio de schema de Prisma que toque las entidades espejadas requiere bump de versión de Dexie + upgrade function + posible bump de `schemaVersion` del documento.
- **Este es el impuesto permanente de la feature.** Cada campo nuevo en la historia clínica se toca ahora en tres lugares: Prisma, schema de Dexie, mapper de sync. Dejalo escrito en `CLAUDE.md` para que no se olvide.

### 4.5 — Prueba en dispositivo real

No dar la feature por terminada sin esto:

- [ ] Instalar la PWA en la notebook Windows real y en la tablet Android real.
- [ ] Simular una jornada completa sin señal: 10 pacientes, historias completas.
- [ ] Cerrar la app y la tapa a mitad de la jornada; reabrir; verificar que no se perdió nada.
- [ ] Reconectar y verificar que la sincronización completa es correcta.
- [ ] Repetir con la tablet, y con ambos dispositivos en la misma jornada.

---

## FASE 5 (stretch) — Adjuntos offline

**Solo después de que las fases 0–4 estén probadas en consultorio real.** Deliberadamente al final: los blobs compiten por cuota con la cola de datos clínicos, y perder una historia por culpa de una radiografía sería el peor intercambio posible.

- Tabla `attachmentQueue` en Dexie: `{ id, historyId, blob, filename, mimeType, syncState }`.
- Límite duro de tamaño y de cantidad en cola. Rechazar con mensaje claro al superarlo.
- Sync sube a Supabase Storage y recién ahí borra el blob local.
- Badge propio "adjunto pendiente de subir", separado del de la historia.
- **Los datos clínicos tienen prioridad absoluta sobre los blobs en la cola de sync.**

---

## 9. Referencia rápida de estados

| Estado | Significado | Visible como |
|---|---|---|
| `synced` | Confirmado por el servidor | (sin badge) |
| `dirty` | Cambio local pendiente de empujar | "Pendiente de sincronizar" |
| `syncing` | En vuelo hacia el servidor | Spinner discreto |
| `error` | Rechazado por error de negocio | Badge rojo + Reintentar |

| Semáforo de prefetch | Condición |
|---|---|
| Verde | Último prefetch OK < 12 h |
| Ámbar | Último prefetch OK > 12 h |
| Rojo | Nunca se prefetcheó, o falló y no hay datos |

---

## 10. Bitácora de ejecución

> Claude Code: actualizá esta tabla al terminar cada fase.

| Fase | Estado | Fecha | Notas / desvíos del plan |
|---|---|---|---|
| 0 — Cimientos | ✅ Cerrada (Pasos 1, 3, 4, 5; Paso 2 diferido a Fase 1 por decisión) | 2026-08-19 | Ver §12. Turbopack (default en Next 16) no soporta plugins de webpack — `@serwist/next`'s `withSerwistInit` no sirve; se usó en cambio `@serwist/next/config` + `@serwist/cli` (`serwist build`) como paso post-`next build`, agnóstico al bundler. Paso 2 (shells estáticos de las rutas reales) se fusiona con Fase 1 §Paso 4 — decisión tomada con el usuario para no construir un puente de datos temporal. |
| 1 — Prefetch y lectura | ⬜ Pendiente | | |
| 2 — Escritura local | ⬜ Pendiente | | |
| 3 — Motor de sync | ⬜ Pendiente | | |
| 4 — Endurecimiento | ⬜ Pendiente | | |
| 5 — Adjuntos (stretch) | ⬜ Pendiente | | |

---

## 11. Decisiones ya tomadas — no reabrir sin motivo nuevo

| Decisión | Alternativa descartada | Motivo |
|---|---|---|
| Motor de sync propio con Dexie | PowerSync / ElectricSQL / Replicache | 1 escritor, ≤10 pacientes/día, sin conflictos reales. Costo mensual y vendor lock-in desproporcionados. |
| Sync de documento completo | Log de operaciones replicable | Idempotencia gratis, coalescencia gratis, sin exactly-once. |
| Escritura siempre local (I1) | Wrapper `callOrQueue` online-first | Un solo camino de código; elimina la zona gris de "el servidor procesó pero se perdió la respuesta". |
| Last-write-wins | CRDT / merge de tres vías | Un doctor por paciente. Sobreingeniería. |
| Semáforo explícito de prefetch | Cache oportunista silencioso | Conectividad binaria: salir con cache frío arruina la jornada y no hay forma de enterarse a tiempo. |
| Serwist | next-pwa | next-pwa sin mantenimiento; Serwist soporta App Router. |
| No extender el JWT expiry | JWT de 12–24 h | Debilita la seguridad de toda la app por un caso puntual. |
| Prefetch acotado + purga al logout | Espejo completo de la cartera | Datos sensibles de salud en disco de notebook y tablet. |
| Agenda y `scheduleNewPatient` fuera de v1 | Alta de paciente offline desde Agenda | El alta offline pasa por el wizard. Menos superficie, mismo resultado clínico. |
| `/history/new` como client component con ID de cliente | Mantener create-in-render + redirect | Imposible sin red, y elimina la causa raíz de los borradores huérfanos. |

---

## 12. Bitácora de verificación

**Paso 0 — Fase 0 · completado 2026-08-19.** Los 9 puntos verificados están incorporados en §1. Desvíos que ya se reflejan en el plan: `scheduleNewPatient` en `appointments.ts` (fuera de v1); side-effects en render en `patients/[id]/page.tsx` y `history/new/page.tsx` (Fase 0 §2a y Fase 2 §4b); rutas de recuperación de contraseña en el middleware (Fase 0 §2b); `offline_queued` preexistente en `GcalSyncStatus` (Fase 3 §4).

**Pendiente de verificación empírica:** comportamiento de `@supabase/ssr` ante fallo de refresh de token sin red (Fase 4.2). No es determinable por análisis estático — requiere prueba en navegador con modo avión.

**Pasos 1–5 de Fase 0 — ejecutado 2026-08-19.**

**Preguntas previas:**
- `experimental.cacheComponents`: **no está activado** (`next.config.ts` está vacío, sin bloque `experimental`). Por lo tanto Paso 2 debe usar `export const dynamic = 'force-static'`, no `'use cache'`.
- `offline_queued` en `GcalSyncStatus`: **código muerto en la práctica.** Existe en el enum de Prisma y en el tipo TS, y aparece en un filtro de lectura defensivo (`syncPendingAppointments`, `gcal_sync_status: { in: ["pending", "error", "offline_queued"] }`), pero **ningún código lo escribe** — no hay ningún `gcal_sync_status: "offline_queued"` en el repo. Es un valor reservado para una feature de cola offline de Agenda que nunca se implementó. Conclusión para Fase 3 §4: no hay lógica previa reutilizable ahí; usar solo la semántica visual de `SyncStatusIndicator`, como ya decía el plan.

**Hallazgo bloqueante no anticipado por el plan — Turbopack:**
Next 16 usa **Turbopack por defecto** en `dev` y `build` (`package.json` no tiene `--webpack`). Turbopack **no soporta plugins de webpack** (confirmado en `node_modules/next/dist/docs/.../08-turbopack.md`). `@serwist/next`'s integración estándar (`withSerwistInit`, usada en el `next.config` de la mayoría de los tutoriales) es exactamente un plugin de webpack (`InjectManifest` de `@serwist/webpack-plugin`) — con Turbopack **no hace nada, sin error**, así que `sw.js` nunca se generaría y esto habría fallado en silencio. Solución aplicada: se usó la integración alternativa de `@serwist/next/config` (`serwist.withNextConfig`) + `@serwist/cli`, que corre como paso de build independiente del bundler (`serwist build`) después de `next build`, leyendo el HTML/assets ya generados. `package.json#scripts.build` ahora es `prisma generate && next build && serwist build serwist.config.mjs`.

**Hecho (Paso 1 — PWA instalable):**
- `serwist`, `@serwist/next`, `@serwist/cli` (dev), `esbuild` (dev) instalados.
- `src/app/manifest.ts`: nombre, `start_url: "/dashboard"`, `display: "standalone"`, `theme_color` del token `--color-primary`, 4 íconos (192/512, normal + maskable) generados con `sharp` a partir de `public/morecedont-logo.svg` → `public/icons/`.
- `src/app/sw.ts`: precache manifest (`self.__SW_MANIFEST`) + `defaultCache` de `@serwist/next/worker` + regla propia de navegación (`NetworkFirst`, `networkTimeoutSeconds: 3`) + `fallbacks.entries` apuntando a `/offline`.
- `serwist.config.mjs`: config para `serwist build`, `swSrc: src/app/sw.ts`, `swDest: public/sw.js`.
- `src/app/layout.tsx`: envuelve `children` en `<SerwistProvider swUrl="/sw.js">` (registra el SW automáticamente).
- `middleware.ts`: el `matcher` ahora excluye `sw.js`, `manifest.webmanifest`, `manifest.json` e `icons/` — sin esto, un visitante no autenticado recibía un 307 a `/login` al pedir el manifest/SW/íconos, lo cual rompe la instalabilidad desde la landing pública. **Verificado con `next start` + `curl`:** las 3 rutas devuelven 200 sin sesión.
- `public/sw.js` se agregó a `.gitignore` (es artefacto de build, se regenera en cada `npm run build`).
- Verificado: `npx tsc --noEmit`, `npx eslint`, `next build` (Turbopack) y `serwist build` corren limpios. El SW resultante precachea 62 URLs (5.24 MB), incluidos los 4 íconos y `/offline`.
- **No verificado en navegador real** (instalación en Chrome/Windows y Android, prompt de instalación, `navigator.storage.persisted()` real) — requiere sesión de doctor logueada, que no tengo. Pendiente de que lo confirmes vos.

**Hecho, con alcance reducido (Paso 2 — shell estático):**
No se migró ninguna de las rutas reales de la tabla de §1 (lista de pacientes, detalle, wizard, etc.) a shell estático + client component. Esas rutas siguen siendo Server Components dinámicos (usan `cookies()` vía `getProfile()`), así que **no están precacheadas** y **no van a abrir sin red todavía** — eso sigue pendiente.

Lo que sí se hizo: una página nueva y autocontenida, `src/app/offline/page.tsx` (`force-static`, sin fetch, sin `cookies()`), que el Service Worker sirve como fallback de navegación cuando el request de red falla y no hay nada mejor cacheado. Esto cumple la letra mínima del criterio de aceptación "no debe verse la pantalla de error del navegador" — ahora se ve una pantalla propia de "Sin conexión" — pero **no** es el shell real de la app (header + Sidebar + TopBar) que pide el criterio, ni prueba que ninguna ruta de negocio funcione offline. Es un placeholder deliberado, no el resultado de Paso 2.

**Por qué no se completó Paso 2 como está escrito — necesito una decisión antes de seguir:**

Convertir las rutas reales a `force-static` obliga a sacar **toda** lectura server-side de la página (`getProfile()` lee cookies, que es una API dinámica incompatible con `force-static`). Eso significa que el contenido con datos tiene que pasar a un client component — pero en Fase 0 todavía no existe Dexie poblado (eso es Fase 1) ni IDs de cliente (Fase 2), así que ese client component necesita *alguna* forma de traer datos reales para no romper el criterio "nada de la funcionalidad online cambió". La única opción que no inventa arquitectura no especificada es que el client component llame, en un `useEffect`, a una Server Action de lectura (nueva o adaptada de las queries Prisma que hoy están inline en cada `page.tsx`) — un puente temporal que Fase 1 reemplaza por `useLiveQuery(Dexie)`.

Esto no es mecánico: toca ~8 rutas, dos de las cuales (`patients/[id]/page.tsx` con `cleanupOrphanedDrafts()`, `patients/[id]/history/new/page.tsx` con `createMedicalHistory()` en render) el propio plan ya marca como bloqueadas hasta Fase 1/Fase 2 (§2a). Y varias de esas páginas hacen chequeos de autorización específicos por recurso (ownership de paciente, `doctor_id === profile.id`) que hay que preservar exactamente al mover la lectura al cliente — es superficie sensible para improvisar sin confirmación.

Prefiero preguntarte el enfoque antes de tocar 8 rutas de producción con lógica de autorización en el medio, en vez de decidirlo en silencio.

**Decisión (2026-08-19):** fusionar Paso 2 en Fase 1. La migración a shell estático + client component de las rutas offline-críticas se hace junto con `getOfflineBundle` y `useLiveQuery(Dexie)`, no antes — así se evita construir un puente temporal (Server Action leída por `useEffect`) que Fase 1 tiraría a la semana. Fase 0 queda cerrada con este alcance: Pasos 1, 3, 4, 5 completos; Paso 2 diferido y absorbido por Fase 1 §Paso 4 (que ya se llamaba "Migrar las lecturas a Dexie" — ahora también migra el mecanismo de fetch, no solo la fuente de datos).