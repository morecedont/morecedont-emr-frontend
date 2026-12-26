# Pruebas de punta a punta de auth

Llaman a las Server Actions por HTTP, igual que el navegador, contra `next dev` y una base **local**. Cubren:

- `two-factor.mjs`: 2FA obligatorio, login con código, dispositivo de confianza, códigos de respaldo y límite por desafío.
- `rate-limit.mjs`: límite de intentos de login, recuperación y acciones con contraseña, y su registro en `audit_log`.
- `admin.mjs`: contador de solicitudes, reinicio del 2FA de otra cuenta y rechazo de solicitudes (correo al doctor, solo si confirmó su correo) desde `/solicitudes`.
- `uploads.mjs`: controles del servidor antes de firmar una subida. La subida real a Supabase Storage no se prueba aquí.
- `headers.mjs`: headers de seguridad (CSP, HSTS, `X-Frame-Options` y otros) en una página pública y en una con sesión.
- `clinics.mjs`: clínicas individuales. Dos doctores crean una clínica con el mismo nombre y cada uno queda con la suya; el B no encuentra ni puede usar la del A (cita, historia), el alta no crea historia ni acepta una cédula repetida, y después de un traspaso la historia nueva no hereda la clínica del doctor anterior.
- `signup.mjs`: el registro no revela qué correos tienen cuenta. Con un correo ya registrado, el formulario, la pantalla de verificación y "reenviar código" responden igual que con uno nuevo, y el aviso le llega solo al dueño.
- `isolation.mjs`: aislamiento entre doctores. El doctor B no ve ni cambia nada de un paciente del A (ficha, historias y sus secciones, borradores, archivos, citas y pagos): se comprueba en la respuesta y en la base. Después de una transferencia, el acceso pasa al B y el A solo conserva la lectura de las historias que creó. El A ve en la ficha solo sus historias, en modo lectura, y el que registra pagos es el B.
- `pain-relief.mjs`: el alivio del dolor de endodoncia guarda varias opciones (incluida "dulce"), descarta valores que no existen y repetidos, y la historia abre con lo guardado.
- `first-visit.mjs`: un paciente agendado como nuevo sigue en "Primera consulta" con la historia en borrador y pasa a activo cuando el doctor la confirma.
- `sessions.mjs`: duración de la sesión. Vence después de 1 hora sin uso y a las 12 horas aunque se use (se adelanta el reloj en la base local); usarla renueva la cookie como mucho cada 5 minutos; al vencer, el login vuelve a la página donde estaba y nunca a otro dominio; confiar en el dispositivo dura 7 días. "Cerrar las demás sesiones" queda pendiente (no falla) hasta que una pantalla use `listMySessions`.
- `read-audit.mjs`: registro de lecturas. Un doctor con acceso "ver" abre la ficha, una historia, la galería y pide un archivo: quedan cuatro filas en `audit_log` con su id y solo ids en `metadata`; recargar dentro de 10 minutos no repite; sin acceso no queda lectura. Corre también la consulta de `doc/consultas-auditoria.md`.
- `suspend.mjs`: cuenta suspendida. Con `status` suspended, cualquier ruta y cualquier action terminan en `/cuenta-suspendida`, también al iniciar sesión. `suspendDoctor` y `reactivateDoctor` (solo admin, con su contraseña, cierran sesiones y dispositivos de confianza, correo y `audit_log`) quedan pendientes (no fallan) hasta que una pantalla las use. Necesita el CHECK de `scripts/sql/2026-12-estado-suspendido.sql` (lo trae `npm run db:local`).
- `alerts.mjs`: alertas a los admins. El bloqueo del 2FA y el límite de login de un correo con cuenta mandan un correo a cada admin activo (se lee del log de `next dev`, `E2E_DEV_LOG`), uno por cuenta cada hora; un correo sin cuenta no genera alerta.
- `input-validation.mjs`: entradas malas a las Server Actions, como un POST armado a mano (opción que no existe, número como texto, monto negativo, texto gigante, fecha imposible, id sin formato). Cada una devuelve un error con mensaje claro, nunca un 500, y la base no cambia. Lo que manda el formulario de verdad se sigue guardando.

**Solo local.** Borran filas de `rate_limit` y `audit_log`, crean y borran un admin temporal y cambian el 2FA de las cuentas de prueba. `lib.mjs` corta si la base o la app no están en `localhost`.

## Qué necesitas

1. La base local: `npm run db:local` (Postgres en el puerto 54329 con `doc/schema.sql`) y `npm run db:local:seed` (cuentas `*@local.test`).
2. La app corriendo con `npm run dev`, con `BETTER_AUTH_URL` y `NEXT_PUBLIC_SITE_URL` apuntando a esa misma URL.

## Cómo correrlas

```bash
E2E_BASE_URL=http://localhost:3000 \
E2E_DEV_LOG=ruta/al/log-de-next-dev.txt \
npm run test:e2e
```

- `E2E_DATABASE_URL` y `E2E_PASSWORD`: otra base local u otra contraseña, si no usas las del seed.
- `E2E_DEV_LOG` es opcional: es la salida de `next dev` redirigida a un archivo. En desarrollo los correos a `@local.test` no se mandan, se escriben ahí, y con el log las pruebas también revisan que salgan.

Cada script imprime una línea por control (✓ o ✗) y termina con código 1 si alguno falla. Al terminar deja las cuentas sin 2FA, como estaban.
