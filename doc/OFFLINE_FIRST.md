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

### I6 — Purga al cerrar sesión, nunca sobre datos sin sincronizar

Son historias clínicas: datos sensibles en el disco de una notebook y una tablet. Al hacer logout se borra la base local completa (`db.delete()`), **pero solo si el outbox está vacío**. I5 tiene prioridad sobre I6: ningún camino de código puede destruir un registro que el servidor nunca confirmó.

- **Logout con outbox vacío** → purga completa, sin fricción.
- **Logout con outbox lleno y con red** → sincronizar primero, después purgar. Mostrar el progreso.
- **Logout con outbox lleno y sin red** → **bloquear el logout.** *"Tenés 6 cambios sin sincronizar. Necesitás conexión para cerrar sesión sin perderlos."* Ofrecer exportar un respaldo local como escape.
- **Expiración de sesión / fallo de refresh de token** → **nunca dispara purga.** Es la ruta de fallo más peligrosa del diseño: la sesión se cae sola y se lleva la jornada puesta. La expiración degrada a modo solo-local, no a logout.

Auditar todos los caminos que llaman `db.delete()` y verificar que ninguno pueda ejecutarse con el outbox no vacío, salvo confirmación explícita de la doctora sobre una advertencia que nombre la cantidad exacta de cambios que se pierden.

Además, el prefetch es **acotado** (§ Fase 1), nunca la cartera entera.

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
- El handler de navegación con fallback al shell **solo aplica a rutas offline-críticas**. `/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/confirm` **quedan precacheadas** (no se sacan del precache) **y pasan a estar conscientes del estado de red** — ver addendum v4 bloque G, tarea propia en Fase 1b. ~~deben mostrar un mensaje claro de "necesitás conexión para esto", no el shell de la app~~ — corregido: sacarlas del precache sería peor (cae al error del navegador y pierde la chance de decirle que sus datos están a salvo).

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

> **Addendum v4, bloque F:** implementado en Fase 0 sin la protección de I6 (`db.delete()` corre incondicionalmente, sin chequear el outbox). Hoy es inofensivo porque todavía no existe escritura local — no hay nada `dirty` que perder. **Corregir en Fase 2**, cuando exista el outbox, antes de que exista dato `dirty` real que un logout pueda destruir.

### Criterios de aceptación (Fase 0)

- [ ] La app se instala como aplicación en Chrome/Windows y Chrome/Android.
- [ ] Con la app instalada y **modo avión activado**, abrirla muestra el shell de la app (header, navegación), no la pantalla de error del navegador.
- [ ] En DevTools → Application → Storage, el origen figura como **persistente**.
- [ ] `db` existe en IndexedDB con las cinco tablas.
- [ ] El banner de "sin conexión" aparece y desaparece al togglear modo avión.
- [ ] Hacer logout borra la base local (verificar en DevTools que la DB desaparece).
- [ ] **Nada de la funcionalidad online existente cambió de comportamiento.**

### Checklist de verificación manual — HACER ANTES DE FASE 1a

Todo lo de Fase 0 pasó typecheck, lint, `next build`, `serwist build` y `curl`. **Nada se vio nunca en un navegador.** Fase 1 es la fase grande; empezarla sobre cimientos no verificados es construir sobre arena.

Esto lo hace Luis, con sesión de doctora real, contra `npm run preview` o el deploy. 20 minutos:

- [ ] **Instalación** — Chrome/Windows ofrece instalar la app. Instalarla. Abre en ventana propia.
- [ ] **Service Worker** — DevTools → Application → Service Workers: estado `activated and is running`. Sin errores en consola.
- [ ] **Precache** — Application → Cache Storage: existe el cache de Serwist con las URLs esperadas. Revisar por arriba que no haya basura (source maps, chunks de servidor) — ver lista en §12.
- [ ] **Persistencia** — En consola: `await navigator.storage.persisted()` → **debe devolver `true`**. Si devuelve `false`, **pará y reportá**: Chrome lo concede por heurística (PWA instalada, engagement) y si no lo concede, todo el modelo de riesgo del plan cambia. Correr también `await navigator.storage.estimate()` y anotar la cuota real.
- [ ] **IndexedDB** — Application → IndexedDB: existe `morecedont` con las 5 tablas.
- [ ] **Offline** — Modo avión (o DevTools → Network → Offline) + recargar: se ve la página `/offline`, no el error del navegador. *(Es el placeholder, no el shell real — eso llega en 1b.)*
- [ ] **Banner** — Togglear la red: el banner "sin conexión" aparece y desaparece.
- [ ] **Purga** — Logout: la base `morecedont` desaparece de IndexedDB.
- [ ] **Android** — Repetir instalación + persistencia + offline en la tablet real. Es el dispositivo del que menos sabemos.
- [ ] **Sin regresiones** — Recorrer el flujo normal online (crear paciente, wizard completo) y confirmar que nada cambió.

**Si `navigator.storage.persisted()` devuelve `false` en cualquiera de los dos dispositivos, eso es bloqueante para Fase 1a** y hay que resolverlo antes de seguir.

---

## FASE 1a — Prefetch y Dexie poblado

**Objetivo:** que Dexie se llene con los datos correctos y acotados. **Ninguna ruta cambia todavía.** La app sigue funcionando 100% como hoy, online.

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

### Criterios de aceptación (Fase 1a)

- [ ] Con red, entrar al dashboard llena Dexie y el semáforo se pone verde.
- [ ] El prefetch respeta el alcance acotado — verificar en DevTools que **NO** baja la cartera entera.
- [ ] El prefetch no pisa registros `dirty` ni `syncing` (probar seteando uno a mano).
- [ ] El semáforo pasa a ámbar si se fuerza `lastPrefetchAt` a hace 13 horas.
- [ ] **Cero cambios de comportamiento en la app.** Ninguna ruta se tocó. Esta fase es puramente aditiva.

---

## FASE 1b — Conversión de rutas a shell estático + Dexie

**Objetivo:** el objetivo original de Fase 0. Que la app **abra y funcione** sin conexión. Esta es la fase más cara del proyecto (ver §10, nota de honestidad) — la fusión del antiguo Paso 2 de Fase 0 con la migración de lecturas a Dexie, decidida el 2026-08-19 para no construir un puente temporal (Server Action leída por `useEffect`) que se tiraría a la semana. **Primero la fuente de datos, después los consumidores:** cuando se voltea la primera ruta a `useLiveQuery`, Dexie ya tiene que estar poblado por Fase 1a — así no hace falta ningún puente en ningún momento.

Se hace **ruta por ruta**, en este orden, verificando cada una antes de seguir:

| # | Ruta | Por qué en este orden |
|---|---|---|
| 0 | `dashboard/page.tsx` | `start_url` del manifest y hogar del semáforo (Fase 1a §Paso 3). Es lo primero que se ve al abrir la PWA — sin esto, 1b no puede cumplir su criterio principal. |
| 1 | `ClinicSelector` (componente, no ruta) | Sin `params`, sin autorización por recurso. Es el hola-mundo del patrón. |
| 2 | `patients/page.tsx` (lista) | Autorización simple (solo el doctor de la sesión). Valida el patrón completo. |
| 3 | `patients/[id]/history/[historyId]/page.tsx` y `/edit` | El corazón clínico. |
| 4 | `patients/[id]/history/page.tsx` (listado) | Igual patrón que la lista. |
| 5 | `patients/[id]/edit/page.tsx` | Formulario simple. |
| 6 | `patients/[id]/page.tsx` | **Bloqueada** hasta sacar `cleanupOrphanedDrafts()` del render (§Fase 0 2a). |
| 7 | `patients/[id]/history/new/page.tsx` | **Bloqueada** hasta Fase 2 §4b (IDs de cliente). Se puede dejar para el final. |

Para cada ruta: `export const dynamic = 'force-static'` (confirmado: `cacheComponents` está desactivado), sacar todo fetch y `cookies()` del render, mover el contenido a un client component que lee con `useLiveQuery`, y precachear el HTML resultante.

> **Regla para el handler de navegación del SW (addendum v4, bloque H):** una vez que haya shells reales precacheados, el fallback deja de ser único. Debe ser: *ruta offline-crítica → su propio shell precacheado; cualquier otra cosa → `/offline`.* Hoy todo cae a `/offline` porque no hay nada mejor; en 1b eso deja de ser correcto y hay que hacerlo explícito en `src/app/sw.ts`, o las rutas ya convertidas van a seguir mostrando la pantalla de "sin conexión" aunque tengan su shell disponible.

### G — Páginas de auth conscientes del estado de red

`/login` precacheado no es una inconsistencia inofensiva (como quedó anotado en §12) — es una trampa. Es el paso central de la peor cadena de fallo del diseño: la doctora trabaja offline toda la mañana con historias `dirty` en Dexie, el token vence, la app la manda a `/login`, que carga perfecto porque está precacheado — un formulario normal, como cualquier otro día — pero no puede autenticar sin red, y no dice nada sobre que sus datos están a salvo. Si además el logout/expiración disparara `db.delete()` sin el guard de I6 (§Paso 3b), la mañana entera desaparecería en ese mismo momento.

**La solución no es sacar estas rutas del precache.** Sin precache, offline muestra el error del navegador — también confuso, y pierde la oportunidad de decir lo único que importa: que sus datos están a salvo.

**Páginas de auth conscientes del estado de red.** `/login`, `/register`, `/forgot-password`, `/reset-password` se quedan precacheadas, y detectan offline al montar (`useOnline`):

> **Sin conexión**
> No podés iniciar sesión sin internet.
> **Tus datos guardados en este dispositivo están intactos** y se van a sincronizar cuando vuelvas a tener señal.
> *(Si el outbox tiene entradas: "Tenés 6 cambios esperando sincronizar.")*

El formulario se deshabilita, **no se oculta**. Esa última línea — el conteo del outbox en la pantalla de login — es lo que convierte "perdí la mañana" en "está todo bien, sincronizo cuando llegue".

**Criterios de aceptación (G):**

- [ ] Offline, `/login` carga (desde precache) y muestra el aviso de sin conexión con el conteo real del outbox, no un formulario mudo.
- [ ] El formulario de login está deshabilitado, visible pero no interactivo, mientras no hay red.
- [ ] Igual comportamiento en `/register`, `/forgot-password`, `/reset-password`.
- [ ] Con red, estas páginas son indistinguibles de hoy.

### C — Autorización en un mundo offline

Convertir las rutas a shells estáticos **cambia la forma del modelo de autorización**, y hay un agujero que el plan no cubría.

#### C.1 — La autorización por recurso se mueve, y eso está bien

Hoy cada `page.tsx` verifica ownership en el render (`doctor_id === profile.id`). Con shells estáticos eso deja de correr por navegación. La verificación se mueve a `getOfflineBundle()`: el servidor decide **una vez** qué entra al bundle, y el cliente solo puede mostrar lo que está en Dexie.

Bien hecho, esto es **más fuerte** que el modelo actual, no más débil. Pero solo si se cumplen las tres condiciones:

1. `getOfflineBundle()` es la **única** puerta de entrada de datos a Dexie. Ninguna otra Server Action de lectura alimenta la base local.
2. `getOfflineBundle()` aplica exactamente los mismos chequeos de ownership que hoy están inline en cada página. **Portarlos textualmente, no reinterpretarlos.**
3. El cliente, ante un `id` que no está en Dexie, muestra "no disponible sin conexión". **Nunca** cae a un fetch alternativo ni renderiza parcialmente.

Escribir estos tres puntos como comentario en el encabezado de `getOfflineBundle()`.

#### C.2 — El agujero: `profiles.status` deja de evaluarse offline

**Esto no estaba en el plan y es el riesgo de seguridad más serio de la feature.**

Hoy `middleware.ts` hace `SELECT status FROM profiles` en cada request y bloquea a los doctores `pending` o `rejected`. Cuando el service worker sirve la navegación desde cache, **el middleware nunca corre**. Consecuencia: un doctor cuya cuenta se suspende o se rechaza conserva acceso completo a todas las historias clínicas cacheadas, en un dispositivo que puede no reconectarse en días. Para un producto médico con pacientes compartidos entre doctores (`doctor_patients`, `transferPatient`), es un agujero real, no teórico.

La ventana de revocación pasa a ser tan larga como la ventana offline. Mitigación en tres partes:

**1. Verificar el estado en cada arranque con red, antes que nada.**
Antes del prefetch y antes de renderizar contenido: chequear `profiles.status`. Si no está activo → `db.delete()` + logout inmediato.

**2. Chequeo server-side en todas las Server Actions de sync.**
`getOfflineBundle`, `upsertPatientRemote` y `upsertMedicalHistoryDocument` verifican `status` antes de hacer nada (ver también Fase 3 §Paso 1 y Fase 4 §4.2, que referencian este apartado). Si es `rejected`, devolver un código específico (`ACCOUNT_REVOKED`) que el cliente traduce en purga local + logout.

**3. Acotar la ventana offline (requiere decisión de producto).**
Guardar `lastStatusCheckAt` en `meta`. Si pasaron más de **7 días** sin verificación exitosa contra el servidor, bloquear la lectura local y exigir reconexión.

> **Trade-off explícito, decidir antes de implementar:** una ventana offline sin límite significa una ventana de revocación sin límite. Un límite duro protege los datos pero puede dejarla sin poder trabajar si estuvo más de 7 días sin conectarse. Dado que vuelve a casa todos los días, 7 días es holgado — pero es una decisión de producto, no de código. **Si se elige no poner límite, dejarlo escrito acá como riesgo aceptado, no como olvido.**

**Criterios de aceptación de C (verificar en Fase 1b y de nuevo en Fase 4):**

- [ ] Marcar el perfil como `rejected` en la base, abrir la app con red → purga local + logout.
- [ ] Marcar como `rejected` estando offline → al reconectar, el sync devuelve `ACCOUNT_REVOKED` y purga.
- [ ] Forzar `lastStatusCheckAt` a hace 8 días → la app exige reconexión (si se adoptó el límite).

### Criterios de aceptación (Fase 1b)

- [ ] **Modo avión:** abrir la PWA muestra el shell real de la app (header, Sidebar, TopBar) — no `/offline`, no la pantalla del navegador. *(Este es el criterio que Fase 0 no alcanzó.)*
- [ ] **Modo avión:** la lista de pacientes se ve y se puede buscar.
- [ ] **Modo avión:** el selector de clínicas despliega las clínicas correctas.
- [ ] **Modo avión:** abrir un paciente prefetcheado muestra su historia.
- [ ] **Modo avión:** navegar a un `patientId` que NO está en Dexie muestra *"No disponible sin conexión"* — nunca un error crudo, nunca datos de otro paciente.
- [ ] Todas las verificaciones de autorización de §C siguen en pie.
- [ ] Con red, la experiencia es indistinguible de la actual: sin regresiones, sin parpadeo de contenido vacío antes de que hidrate Dexie.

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

### Paso 3b — Logout seguro (I5/I6, addendum v4 bloque F, bloqueante)

`db.delete()` en logout se implementó en Fase 0 §Paso 5 **sin guard** porque en ese momento no existía outbox — no había nada que perder. Ahora sí lo hay. Corregir antes de cerrar Fase 2, no después: es la fase donde nace el primer dato `dirty` real.

Guardar el flujo de logout (`handleLogout` en `TopBar.tsx` u homólogo) para que:

- **Outbox vacío** → purga completa, sin fricción (comportamiento actual, sin cambios).
- **Outbox lleno y con red** → dispara el sync primero, muestra progreso, purga solo al vaciarse.
- **Outbox lleno y sin red** → **bloquea el logout** con un mensaje que nombre la cantidad exacta de cambios pendientes, y ofrece exportar un respaldo local como escape.
- **Expiración de sesión / fallo de refresh de token** → **nunca** dispara `db.delete()`. Degrada a modo solo-local, no a logout. (Cruza con Fase 4 §4.2 — ver también §Fase 1b C.2 para la revocación de `profiles.status`, que es un caso distinto y sí debe purgar.)

**Criterios de aceptación (Paso 3b):**

- [ ] Logout con outbox vacío → purga limpia.
- [ ] Logout offline con outbox lleno → bloqueado, mensaje con el número exacto de cambios pendientes.
- [ ] Forzar expiración de token estando offline → **no** se purga nada; la app sigue mostrando los datos locales.
- [ ] Buscar `db.delete()` en todo el repo: cada llamada tiene el guard o está justificada por escrito.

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
- **Autorización:** verificar que el `doctorId` de la sesión puede tocar ese paciente. No confiar en el documento. Verificar también `profiles.status` — ver §Fase 1b C.2 (`ACCOUNT_REVOKED`).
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

> Ver también §Fase 1b C.2 — la revocación de `profiles.status` (`pending`/`rejected`) es un riesgo distinto del vencimiento de token que sigue: acá abajo es sesión expirada de un doctor activo; C.2 es un doctor al que le suspendieron la cuenta y que sigue teniendo acceso local a historias clínicas mientras no reconecte.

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
| 0 — Cimientos | ⚠️ **Cimientos completos · objetivo NO alcanzado** | 2026-08-19 | Pasos 1, 3, 4, 5 hechos. **Paso 2 diferido a Fase 1b.** La app todavía **no abre sin conexión**: sin red se ve `/offline`, no el shell real. El objetivo de Fase 0 se traslada a Fase 1b y **no debe darse por cumplido hasta ahí**. Hallazgo: Turbopack (default en Next 16) no ejecuta plugins de webpack → `withSerwistInit` habría fallado en silencio. Ver §12, bloque D. |
| 1a — Prefetch y Dexie poblado | ⬜ Pendiente | | |
| 1b — Shell estático + Dexie | ⬜ Pendiente | | |
| 2 — Escritura local | ⬜ Pendiente | | |
| 3 — Motor de sync | ⬜ Pendiente | | |
| 4 — Endurecimiento | ⬜ Pendiente | | |
| 5 — Adjuntos (stretch) | ⬜ Pendiente | | |

> **Nota de honestidad sobre el estado.** Lo más caro y riesgoso del proyecto (convertir las rutas reales a shells estáticos) sigue sin empezar. Fase 1b absorbe ese trabajo y por eso pasa a ser **la fase más grande y más riesgosa del plan**, no la segunda más chica. Cualquier estimación de "vamos 1 de 5 fases" es engañosa.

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
| `@serwist/cli` post-build → `sw.js` estático | `@serwist/turbopack` + route handler | SW estático por CDN es más robusto que uno detrás de un route handler; el middleware ya está resuelto. Costo aceptado: no hay SW en `next dev` → verificar siempre con `npm run preview`. |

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

**Bloque D — matiz sobre la decisión anterior (addendum v3):** existe un camino oficial para Turbopack que no se evaluó antes: Serwist documenta una guía específica de Turbopack con el paquete `@serwist/turbopack` (`withSerwist()` en `next.config` + un route handler en `app/serwist/[path]/route.ts` que genera el SW con esbuild). No es un workaround — es la vía documentada para este caso. Comparación:

| | CLI post-build (implementado) | `@serwist/turbopack` (documentado) |
|---|---|---|
| `sw.js` | Archivo estático en `public/` | Servido por un route handler dinámico |
| Runtime | Ninguno — lo sirve el CDN | Invocación de servidor por cada fetch del SW |
| Middleware | Ya resuelto (matcher excluye `sw.js`) | Habría que excluir `/serwist/*` y dejarlo sin auth |
| `next dev` | **No genera SW** — offline solo testeable con build de producción | Funciona en dev |
| Mantenimiento | Un paso de build propio, config de globs que puede driftear | Camino oficial, sigue upstream |

**Decisión: se mantiene el CLI** (ver fila nueva en §11). Un `sw.js` estático servido por CDN es más robusto en producción que uno detrás de un route handler, el trabajo ya está hecho y verificado, y la exclusión del middleware ya está resuelta. Registrado como decisión evaluada, no como workaround forzado — si el paso de build da problemas más adelante, `@serwist/turbopack` es la salida conocida.

**Costo aceptado — no hay SW en `next dev`.** Que el service worker no se genere en `next dev` es un impuesto sobre las Fases 1b, 2, 3 y 4, que son enteramente sobre comportamiento offline. Se agregó `"preview": "npm run build && next start"` a `package.json`. **Regla operativa: todo lo offline se verifica contra `npm run preview`, nunca contra `npm run dev`.** Es el error que se va a cometer al menos una vez si no queda escrito acá.

**Chequeo de las 62 URLs precacheadas — hecho 2026-08-19.** Sin source maps ni chunks de servidor (esa parte del riesgo no se materializó). Sí había basura real: `public/logos/files(1).zip` (841 KB, ~16% del presupuesto, sin ninguna referencia en `src/`) y los 5 SVGs de boilerplate de `create-next-app` (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`, tampoco referenciados). Se excluyeron vía `globIgnores` en `serwist.config.mjs` — no se tocaron los archivos en sí, por si se usan fuera de `src/`. Precache bajó de 62 URLs / 5.24 MB a **56 URLs / 4.39 MB**. `/login`, `/register`, `/forgot-password`, `/reset-password` quedan precacheados porque `precachePrerendered: true` los agarra automáticamente al ser rutas estáticas. **Corrección (addendum v4, bloque G): esto no es una inconsistencia inofensiva, es una trampa real** — ver §Fase 1b "G — Páginas de auth conscientes del estado de red". Se combina con la contradicción I5/I6 (bloque F, mismo addendum) en la peor cadena de fallo del diseño: token vence offline → cae a `/login`, que carga normal por estar precacheado → no puede autenticar sin red y no avisa nada → si el logout/expiración purgara sin guard, la jornada entera desaparecería en ese momento. La solución no es sacar estas rutas del precache (offline mostraría el error del navegador, peor todavía); es hacerlas conscientes del estado de red. Queda como tarea propia de Fase 1b, no como nota al pie.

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

**Addendum v4 (bloques F, G, H) — aplicado 2026-08-19, solo documento, sin código.**

- **F (crítico):** I6 contradecía a I5 — `db.delete()` en logout destruía historias `dirty` que el servidor nunca vio. I6 reescrita en §2 con guard (purga solo si el outbox está vacío; bloquear logout offline con outbox lleno; expiración de token nunca purga). Nota agregada en §Fase 0 Paso 5 marcando que la purga actual no tiene el guard todavía — es inofensiva hoy (no existe escritura local) pero **bloqueante para Fase 2**, donde se agregó el nuevo Paso 3b con los criterios de aceptación del fix.
- **G:** corregido §Fase 0 2b — `/login`/`/register`/`/forgot-password`/`/reset-password` no se sacan del precache (eso sería peor: error crudo del navegador). Se quedan precacheadas y pasan a ser conscientes del estado de red, con aviso explícito de que los datos locales están a salvo y el conteo del outbox. Nueva tarea propia en Fase 1b (`### G`), y corregida la nota de §12 que decía "no rompe nada hoy" — sí rompe: es el paso 3 de la cadena de fallo que describe F.
- **H:** agregada fila 0 (`dashboard/page.tsx`) a la tabla de rutas de Fase 1b — es el `start_url` del manifest y el hogar del semáforo; sin convertirla, el criterio principal de 1b ("abrir la PWA muestra el shell real") no se puede cumplir. Agregada la regla de fallback diferenciado por ruta para el SW (hoy todo cae a `/offline`; en 1b cada ruta convertida necesita su propio shell como fallback, no el genérico).

No se tocó ningún archivo de código — solo `doc/OFFLINE_FIRST.md`, por instrucción explícita del usuario. Sigue en pie: verificar a mano el checklist del bloque E antes de arrancar Fase 1a.