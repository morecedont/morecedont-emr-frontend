# Addendum v4 — `docs/OFFLINE_FIRST.md`

> Tres hallazgos al releer el documento aplicado. El primero es una **contradicción entre dos invariantes del propio plan** que, combinada con el detalle de `/login` precacheado, produce la peor ruta de fallo del diseño actual. Aplicar los tres bloques.

---

## F · CRÍTICO — I5 e I6 se contradicen: `logout` destruye datos sin sincronizar

### El defecto

El plan afirma dos cosas incompatibles:

- **I5** — *"Un registro local solo se puede podar cuando el servidor confirmó. Ante cualquier duda, el dato local se conserva."*
- **I6** — *"Al hacer logout, `db.delete()` completo."*

Si la doctora cierra sesión con 3 historias en estado `dirty`, `db.delete()` **las destruye**. No hay copia en ningún otro lado: el servidor nunca las vio. Es pérdida de datos clínicos, silenciosa y definitiva.

Hoy no se manifiesta porque todavía no existe escritura local. **A partir de Fase 2 sí.** Esto es bloqueante para Fase 2.

### La cadena de fallo completa (esto es lo grave)

El defecto no vive solo. Se compone con dos cosas más que ya están en el repo:

1. La doctora trabaja toda la mañana sin señal. 6 historias en `dirty`, en IndexedDB.
2. El token de Supabase vence (Fase 4.2 — todavía sin verificar qué hace `@supabase/ssr` sin red).
3. La app la manda a `/login`. **`/login` está precacheado**, así que carga perfecto: un formulario normal, como cualquier otro día.
4. Si el flujo de logout/expiración dispara `db.delete()` → **la mañana entera desaparece**.
5. Ella escribe su contraseña. No funciona, porque no hay red. No hay ningún mensaje que diga que está offline ni que sus datos están a salvo.

Desde su lado: *"perdí toda la mañana y encima me quedé afuera del sistema"*. En un consultorio, con la paciente enfrente. Es el peor resultado posible del producto y hoy el diseño lo permite.

### Corrección de los invariantes

Reemplazar el texto de **I6** por:

> ### I6 — Purga al cerrar sesión, nunca sobre datos sin sincronizar
>
> Son historias clínicas: datos sensibles en el disco de una notebook y una tablet. Al hacer logout se borra la base local completa (`db.delete()`), **pero solo si el outbox está vacío**. I5 tiene prioridad sobre I6: ningún camino de código puede destruir un registro que el servidor nunca confirmó.
>
> - **Logout con outbox vacío** → purga completa, sin fricción.
> - **Logout con outbox lleno y con red** → sincronizar primero, después purgar. Mostrar el progreso.
> - **Logout con outbox lleno y sin red** → **bloquear el logout.** *"Tenés 6 cambios sin sincronizar. Necesitás conexión para cerrar sesión sin perderlos."* Ofrecer exportar un respaldo local como escape.
> - **Expiración de sesión / fallo de refresh de token** → **nunca dispara purga.** Es la ruta de fallo más peligrosa del diseño: la sesión se cae sola y se lleva la jornada puesta. La expiración degrada a modo solo-local, no a logout.
>
> Auditar todos los caminos que llaman `db.delete()` y verificar que ninguno pueda ejecutarse con el outbox no vacío, salvo confirmación explícita de la doctora sobre una advertencia que nombre la cantidad exacta de cambios que se pierden.

**Además, en §Fase 0 Paso 5** — la purga en logout ya está implementada sin este guard. Agregar nota: *"Implementado en Fase 0 sin la protección de I6. Corregir en Fase 2, cuando exista el outbox — antes de que exista dato `dirty` que perder."*

**Criterios de aceptación (verificar en Fase 2):**

- [ ] Logout con outbox vacío → purga limpia.
- [ ] Logout offline con outbox lleno → bloqueado, mensaje con el número exacto de cambios pendientes.
- [ ] Forzar expiración de token estando offline → **no** se purga nada; la app sigue mostrando los datos locales.
- [ ] Buscar `db.delete()` en todo el repo: cada llamada tiene el guard o está justificada por escrito.

---

## G · `/login` precacheado no es una inconsistencia — es una trampa

En §12 quedó anotado como *"no rompe nada hoy"*. Sí rompe: es el paso 3 de la cadena de arriba. Un formulario de login que carga normalmente sin red y falla sin explicar por qué es peor que no cargar nada.

**Pero la solución no es sacarlo del precache.** Sin precache, offline muestra el error del navegador — también confuso, y encima pierde la oportunidad de decirle lo único que importa: *que sus datos están a salvo*.

**Solución: páginas de auth conscientes del estado de red.** Se quedan precacheadas, y detectan offline al montar:

> **Sin conexión**
> No podés iniciar sesión sin internet.
> **Tus datos guardados en este dispositivo están intactos** y se van a sincronizar cuando vuelvas a tener señal.
> *(Si el outbox tiene entradas: "Tenés 6 cambios esperando sincronizar.")*

El formulario se deshabilita, no se oculta. Aplica a `/login`, `/register`, `/forgot-password`, `/reset-password`.

Esa última línea — el conteo del outbox en la pantalla de login — es lo que convierte "perdí la mañana" en "está todo bien, sincronizo cuando llegue". Es tres líneas de código y es la diferencia entre que confíe en el producto o no.

**Corregir §Fase 0 2b**, que hoy dice que estas rutas *"deben mostrar un mensaje claro de necesitás conexión, no el shell de la app"*. Queda: **precacheadas y conscientes del estado de red**, con el mensaje de arriba. Mover a Fase 1b como tarea propia, no como nota al pie.

---

## H · Falta `/dashboard` en la lista de conversión de Fase 1b

`start_url` del manifest es `/dashboard`. Es literalmente lo primero que ve al abrir la PWA instalada. Y es donde vive el semáforo "Listo para trabajar sin conexión" (Fase 1a §Paso 3).

No está en la tabla de 7 rutas de Fase 1b. Sin convertir, abrir la app sin red va a `/dashboard` → falla → cae a `/offline`. O sea: **el criterio de aceptación de 1b ("abrir la PWA muestra el shell real") no se puede cumplir sin convertir `/dashboard` primero.**

Insertar como **fila 0** de la tabla, antes de `ClinicSelector`:

| # | Ruta | Por qué en este orden |
|---|---|---|
| 0 | `dashboard/page.tsx` | `start_url` del manifest y hogar del semáforo. Es lo primero que se ve al abrir la PWA — sin esto, 1b no puede cumplir su criterio principal. |

**Y una regla para el handler de navegación del SW, a definir en 1b:** una vez que haya shells reales precacheados, el fallback deja de ser único. Debe ser: *ruta offline-crítica → su propio shell precacheado; cualquier otra cosa → `/offline`.* Hoy todo cae a `/offline` porque no hay nada mejor; en 1b eso deja de ser correcto y hay que hacerlo explícito o las rutas convertidas van a seguir mostrando la pantalla de "sin conexión" aunque tengan su shell disponible.

---

## Orden de aplicación

F es lo único urgente conceptualmente, pero **ninguno requiere código ahora**: F se implementa en Fase 2, G y H en Fase 1b. Lo que hay que hacer hoy es escribirlos en el documento, antes de que se pierdan.

Sigue en pie: **verificar a mano el checklist del bloque E antes de arrancar Fase 1a.**