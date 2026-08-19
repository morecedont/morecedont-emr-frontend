# Addendum v3 — `docs/OFFLINE_FIRST.md`

> **Para Claude Code:** aplicá estos cambios sobre el `docs/OFFLINE_FIRST.md` que está en el repo. Son cinco bloques (A–E). No reescribas el documento entero; editá las secciones indicadas y conservá todo lo demás, incluida la bitácora que ya escribiste.

---

## A · Corregir el estado de Fase 0 en §10 (Bitácora)

El objetivo declarado de Fase 0 es *"que la app **abra** sin conexión"*. Eso **no se alcanzó**: hoy sin red se ve una página `/offline` autocontenida, no la app. Los cimientos (PWA, Dexie, persistencia, banner, purga) sí están, y la decisión de diferir el Paso 2 fue correcta — pero el objetivo se traslada, y el documento tiene que decirlo para que nadie asuma más adelante que "abrir sin conexión" ya está probado.

Reemplazar la fila de Fase 0 por:

| Fase | Estado | Fecha | Notas / desvíos del plan |
|---|---|---|---|
| 0 — Cimientos | ⚠️ **Cimientos completos · objetivo NO alcanzado** | 2026-08-19 | Pasos 1, 3, 4, 5 hechos. **Paso 2 diferido a Fase 1b.** La app todavía **no abre sin conexión**: sin red se ve `/offline`, no el shell real. El objetivo de Fase 0 se traslada a Fase 1b y **no debe darse por cumplido hasta ahí**. Hallazgo: Turbopack (default en Next 16) no ejecuta plugins de webpack → `withSerwistInit` habría fallado en silencio. Ver bloque D. |

Y agregar debajo de la tabla:

> **Nota de honestidad sobre el estado.** Lo más caro y riesgoso del proyecto (convertir las rutas reales a shells estáticos) sigue sin empezar. Fase 1 absorbe ese trabajo y por eso pasa a ser **la fase más grande y más riesgosa del plan**, no la segunda más chica. Cualquier estimación de "vamos 1 de 5 fases" es engañosa.

---

## B · Partir Fase 1 en 1a y 1b

La fusión del Paso 2 en Fase 1 fue la decisión correcta — construir un puente temporal (Server Action leída por `useEffect`) que Fase 1 tiraría a la semana es desperdicio. Pero deja una Fase 1 con dos trabajos de naturaleza distinta y un solo checklist. Se parte en dos, en este orden:

**Primero la fuente de datos, después los consumidores.** Cuando se voltea la primera ruta a `useLiveQuery`, Dexie ya tiene que estar poblado. Así no hace falta ningún puente en ningún momento — que es exactamente el motivo de la fusión.

### FASE 1a — Prefetch y Dexie poblado

**Objetivo:** que Dexie se llene con los datos correctos y acotados. **Ninguna ruta cambia todavía.** La app sigue funcionando 100% como hoy, online.

Contenido: los Pasos 1, 2 y 3 de la Fase 1 actual (`getOfflineBundle`, loop de prefetch, semáforo). Sin cambios respecto de lo ya escrito.

**Criterios de aceptación (1a):**

- [ ] Con red, entrar al dashboard llena Dexie y el semáforo se pone verde.
- [ ] El prefetch respeta el alcance acotado — verificar en DevTools que **NO** baja la cartera entera.
- [ ] El prefetch no pisa registros `dirty` ni `syncing` (probar seteando uno a mano).
- [ ] El semáforo pasa a ámbar si se fuerza `lastPrefetchAt` a hace 13 horas.
- [ ] **Cero cambios de comportamiento en la app.** Ninguna ruta se tocó. Esta fase es puramente aditiva.

### FASE 1b — Conversión de rutas a shell estático + Dexie

**Objetivo:** el objetivo original de Fase 0. Que la app **abra y funcione** sin conexión.

Esta es la fase más cara del proyecto. Se hace **ruta por ruta**, en este orden, verificando cada una antes de seguir:

| # | Ruta | Por qué en este orden |
|---|---|---|
| 1 | `ClinicSelector` (componente, no ruta) | Sin `params`, sin autorización por recurso. Es el hola-mundo del patrón. |
| 2 | `patients/page.tsx` (lista) | Autorización simple (solo el doctor de la sesión). Valida el patrón completo. |
| 3 | `patients/[id]/history/[historyId]/page.tsx` y `/edit` | El corazón clínico. |
| 4 | `patients/[id]/history/page.tsx` (listado) | Igual patrón que la lista. |
| 5 | `patients/[id]/edit/page.tsx` | Formulario simple. |
| 6 | `patients/[id]/page.tsx` | **Bloqueada** hasta sacar `cleanupOrphanedDrafts()` del render (§Fase 0 2a). |
| 7 | `patients/[id]/history/new/page.tsx` | **Bloqueada** hasta Fase 2 §4b (IDs de cliente). Se puede dejar para el final. |

Para cada ruta: `export const dynamic = 'force-static'` (confirmado: `cacheComponents` está desactivado), sacar todo fetch y `cookies()` del render, mover el contenido a un client component que lee con `useLiveQuery`, y precachear el HTML resultante.

**Criterios de aceptación (1b):**

- [ ] **Modo avión:** abrir la PWA muestra el shell real de la app (header, Sidebar, TopBar) — no `/offline`, no la pantalla del navegador. *(Este es el criterio que Fase 0 no alcanzó.)*
- [ ] **Modo avión:** la lista de pacientes se ve y se puede buscar.
- [ ] **Modo avión:** el selector de clínicas despliega las clínicas correctas.
- [ ] **Modo avión:** abrir un paciente prefetcheado muestra su historia.
- [ ] **Modo avión:** navegar a un `patientId` que NO está en Dexie muestra *"No disponible sin conexión"* — nunca un error crudo, nunca datos de otro paciente.
- [ ] Todas las verificaciones de autorización de §C siguen en pie.
- [ ] Con red, la experiencia es indistinguible de la actual: sin regresiones, sin parpadeo de contenido vacío antes de que hidrate Dexie.

---

## C · NUEVA sección — Autorización en un mundo offline

> Insertar como **§Fase 1b, apartado C** y referenciarla desde Fase 3 y Fase 4.

Convertir las rutas a shells estáticos **cambia la forma del modelo de autorización**, y hay un agujero que el plan no cubría.

### C.1 — La autorización por recurso se mueve, y eso está bien

Hoy cada `page.tsx` verifica ownership en el render (`doctor_id === profile.id`). Con shells estáticos eso deja de correr por navegación. La verificación se mueve a `getOfflineBundle()`: el servidor decide **una vez** qué entra al bundle, y el cliente solo puede mostrar lo que está en Dexie.

Bien hecho, esto es **más fuerte** que el modelo actual, no más débil. Pero solo si se cumplen las tres condiciones:

1. `getOfflineBundle()` es la **única** puerta de entrada de datos a Dexie. Ninguna otra Server Action de lectura alimenta la base local.
2. `getOfflineBundle()` aplica exactamente los mismos chequeos de ownership que hoy están inline en cada página. **Portarlos textualmente, no reinterpretarlos.**
3. El cliente, ante un `id` que no está en Dexie, muestra "no disponible sin conexión". **Nunca** cae a un fetch alternativo ni renderiza parcialmente.

Escribir estos tres puntos como comentario en el encabezado de `getOfflineBundle()`.

### C.2 — El agujero: `profiles.status` deja de evaluarse offline

**Esto no estaba en el plan y es el riesgo de seguridad más serio de la feature.**

Hoy `middleware.ts` hace `SELECT status FROM profiles` en cada request y bloquea a los doctores `pending` o `rejected`. Cuando el service worker sirve la navegación desde cache, **el middleware nunca corre**. Consecuencia: un doctor cuya cuenta se suspende o se rechaza conserva acceso completo a todas las historias clínicas cacheadas, en un dispositivo que puede no reconectarse en días. Para un producto médico con pacientes compartidos entre doctores (`doctor_patients`, `transferPatient`), es un agujero real, no teórico.

La ventana de revocación pasa a ser tan larga como la ventana offline. Mitigación en tres partes:

**1. Verificar el estado en cada arranque con red, antes que nada.**
Antes del prefetch y antes de renderizar contenido: chequear `profiles.status`. Si no está activo → `db.delete()` + logout inmediato.

**2. Chequeo server-side en todas las Server Actions de sync.**
`getOfflineBundle`, `upsertPatientRemote` y `upsertMedicalHistoryDocument` verifican `status` antes de hacer nada. Si es `rejected`, devolver un código específico (`ACCOUNT_REVOKED`) que el cliente traduce en purga local + logout.

**3. Acotar la ventana offline (requiere decisión de producto).**
Guardar `lastStatusCheckAt` en `meta`. Si pasaron más de **7 días** sin verificación exitosa contra el servidor, bloquear la lectura local y exigir reconexión.

> **Trade-off explícito, decidir antes de implementar:** una ventana offline sin límite significa una ventana de revocación sin límite. Un límite duro protege los datos pero puede dejarla sin poder trabajar si estuvo más de 7 días sin conectarse. Dado que vuelve a casa todos los días, 7 días es holgado — pero es una decisión de producto, no de código. **Si se elige no poner límite, dejarlo escrito acá como riesgo aceptado, no como olvido.**

**Criterios de aceptación de C (verificar en Fase 1b y de nuevo en Fase 4):**

- [ ] Marcar el perfil como `rejected` en la base, abrir la app con red → purga local + logout.
- [ ] Marcar como `rejected` estando offline → al reconectar, el sync devuelve `ACCOUNT_REVOKED` y purga.
- [ ] Forzar `lastStatusCheckAt` a hace 8 días → la app exige reconexión (si se adoptó el límite).

---

## D · Serwist / Turbopack — decisión a tomar con información completa

El hallazgo de que Turbopack no ejecuta plugins de webpack es correcto y valioso: `withSerwistInit` habría fallado en silencio, sin `sw.js` y sin error. Eso está bien detectado.

**Matiz:** existe un camino oficial para Turbopack que no se evaluó. Serwist documenta [una guía específica de Turbopack](https://serwist.pages.dev/docs/next/turbo) con el paquete `@serwist/turbopack` (`withSerwist()` en `next.config` + un route handler en `app/serwist/[path]/route.ts` que genera el SW con esbuild). No es un workaround: es la vía documentada para este caso.

O sea que la situación no es "no había alternativa", sino "hay dos caminos soportados". Comparación honesta:

| | CLI post-build (lo implementado) | `@serwist/turbopack` (documentado) |
|---|---|---|
| `sw.js` | Archivo estático en `public/` | Servido por un route handler dinámico |
| Runtime | Ninguno — lo sirve el CDN | Invocación de servidor por cada fetch del SW |
| Middleware | Ya resuelto (matcher excluye `sw.js`) | Habría que excluir `/serwist/*` y dejarlo sin auth |
| `next dev` | **No genera SW** — offline solo testeable con build de producción | Funciona en dev |
| Mantenimiento | Un paso de build propio, config de globs que puede driftear | Camino oficial, sigue upstream |

**Recomendación: quedarse con el CLI.** Un `sw.js` estático servido por CDN es más robusto en producción que uno detrás de un route handler, el trabajo ya está hecho y verificado, y la exclusión del middleware ya está resuelta. Pero registrarlo como **decisión evaluada**, no como workaround forzado — si el paso de build da problemas más adelante, `@serwist/turbopack` es la salida y hay que saber que existe.

**Compensar el costo del dev-mode.** Que el SW no se genere en `next dev` es un impuesto sobre las Fases 1b, 2, 3 y 4 — que son enteramente sobre comportamiento offline. Agregar a `package.json`:

```json
"preview": "npm run build && next start"
```

y dejar escrito en el documento: **todo lo offline se verifica contra `npm run preview`, nunca contra `npm run dev`.** Es el error que se va a cometer al menos una vez.

**Chequeo de 2 minutos, pendiente:** el precache quedó en 62 URLs / 5.24 MB. Verificar qué hay ahí adentro. Si los globs agarraron source maps o chunks de servidor, es peso muerto que se re-descarga en cada deploy sobre la conexión de la casa de la doctora. Listar las URLs precacheadas y reportar.

Agregar a §11 (Decisiones tomadas):

| Decisión | Alternativa descartada | Motivo |
|---|---|---|
| `@serwist/cli` post-build → `sw.js` estático | `@serwist/turbopack` + route handler | SW estático por CDN es más robusto que uno detrás de un route handler; el middleware ya está resuelto. Costo aceptado: no hay SW en `next dev` → verificar siempre con `npm run preview`. |

---

## E · Checklist de verificación manual — HACER ANTES DE FASE 1a

Todo lo de Fase 0 pasó typecheck, lint, `next build`, `serwist build` y `curl`. **Nada se vio nunca en un navegador.** Fase 1 es la fase grande; empezarla sobre cimientos no verificados es construir sobre arena.

Esto lo hace Luis, con sesión de doctora real, contra `npm run preview` o el deploy. 20 minutos:

- [ ] **Instalación** — Chrome/Windows ofrece instalar la app. Instalarla. Abre en ventana propia.
- [ ] **Service Worker** — DevTools → Application → Service Workers: estado `activated and is running`. Sin errores en consola.
- [ ] **Precache** — Application → Cache Storage: existe el cache de Serwist con las 62 URLs. Revisar por arriba que no haya basura (source maps, chunks de servidor).
- [ ] **Persistencia** — En consola: `await navigator.storage.persisted()` → **debe devolver `true`**. Si devuelve `false`, **pará y reportá**: Chrome lo concede por heurística (PWA instalada, engagement) y si no lo concede, todo el modelo de riesgo del plan cambia. Correr también `await navigator.storage.estimate()` y anotar la cuota real.
- [ ] **IndexedDB** — Application → IndexedDB: existe `morecedont` con las 5 tablas.
- [ ] **Offline** — Modo avión (o DevTools → Network → Offline) + recargar: se ve la página `/offline`, no el error del navegador. *(Es el placeholder, no el shell real — eso llega en 1b.)*
- [ ] **Banner** — Togglear la red: el banner "sin conexión" aparece y desaparece.
- [ ] **Purga** — Logout: la base `morecedont` desaparece de IndexedDB.
- [ ] **Android** — Repetir instalación + persistencia + offline en la tablet real. Es el dispositivo del que menos sabemos.
- [ ] **Sin regresiones** — Recorrer el flujo normal online (crear paciente, wizard completo) y confirmar que nada cambió.

**Si `navigator.storage.persisted()` devuelve `false` en cualquiera de los dos dispositivos, eso es bloqueante para Fase 1a** y hay que resolverlo antes de seguir.