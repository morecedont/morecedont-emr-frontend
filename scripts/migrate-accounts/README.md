# Migración de cuentas: Supabase Auth → Better Auth

Copia las cuentas de `auth.users` a las tablas de Better Auth en la misma base. Cada cuenta conserva su id y su hash bcrypt, así que:

- los doctores entran con la contraseña de siempre;
- `profiles.id` no cambia, ni los pacientes, historias o archivos que cuelgan de él.

El SQL lo aplica una persona. Nunca con `prisma migrate` ni `db push`.

| Archivo | Qué hace |
|---|---|
| `1-precheck.sql` | Solo lectura. Muestra qué va a pasar y qué frena la migración. |
| `2-migrate.sql` | La migración, en una transacción. Si algo frena, no cambia nada. Se puede correr más de una vez. |
| `rollback.sql` | Vuelve a colgar `profiles` de `auth.users`, para volver a la versión anterior de la app. |
| `test-local.mjs` | Prueba todo contra una base local inventada, y opcionalmente el login en la app. |

## Qué cambia para cada cuenta

- **Cuentas con perfil en `profiles`:** se copian a `"user"` con el correo en minúscula, `email_verified = true` y sin 2FA.
- **Contraseña:** si la cuenta tiene una contraseña bcrypt, se copia a `account` (`provider_id = 'credential'`). Si no tiene, entra con "Olvidé mi contraseña".
- **2FA:** todas lo configuran en su primer login. La app las manda a `/configurar-2fa`.
- **Teléfonos:** pasan a formato internacional (`0412-1234567` → `+584121234567`), y se crea el índice único `profiles_phone_key`.
- **Sesiones:** las de Supabase dejan de servir, así que todos vuelven a iniciar sesión.
- **Lo que no se migra:** las cuentas de `auth.users` sin perfil (registros que quedaron a medias). `auth.users` no se borra.

## Qué frena la migración

`1-precheck.sql` lo muestra con `FRENA`, y `2-migrate.sql` se detiene sin cambiar nada:

- un perfil sin cuenta en `auth.users`;
- el correo del perfil distinto del de `auth.users`;
- un correo repetido sin distinguir mayúsculas;
- una cuenta borrada o bloqueada en Supabase Auth;
- un teléfono que no se puede pasar a formato internacional;
- un teléfono repetido.

Cada caso se corrige a mano en la base, después de decidir con el equipo qué dato vale. La columna `primeros_ids` del precheck dice qué perfiles mirar.

## Orden del corte en un entorno (staging primero, después producción)

1. Respaldo de la base.
2. `1-precheck.sql` en el SQL Editor. Si hay algún `FRENA` con cantidad mayor que 0, se resuelve y se vuelve a correr.
3. Variables de la versión nueva en el hosting: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` y `SUPABASE_SERVICE_ROLE_KEY`.
4. **Corte:**
   - correr `2-migrate.sql`;
   - publicar la versión con Better Auth enseguida;
   - el mensaje final dice cuántas cuentas se migraron y cuántas con contraseña.

   Entre los dos pasos, la versión vieja no puede registrar doctores nuevos, porque `profiles` ya apunta a `"user"`. Por eso conviene que sean seguidos.
5. Probar:
   - un doctor entra con su contraseña de siempre, configura el 2FA y ve solo sus pacientes;
   - un admin entra a `/solicitudes`.
6. **Si hay que volver atrás:**
   - publicar la versión anterior y correr `rollback.sql`;
   - si alguien se registró después del corte, `rollback.sql` se detiene y avisa.

## Probarlo en local

```bash
npm run db:local                                # en otra terminal
node scripts/migrate-accounts/test-local.mjs
```

Crea la base `morecedont_migtest` como está hoy producción (sin tablas de Better Auth), con cuentas inventadas. Después corre el precheck, la migración (dos veces), el rollback y cuatro casos que tienen que frenar.

Para probar además el login en la app con la contraseña de antes, levanta la app contra esa base y pasa `--app`:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/morecedont_migtest \
DIRECT_URL=postgresql://postgres:postgres@localhost:54329/morecedont_migtest \
BETTER_AUTH_URL=http://localhost:3002 NEXT_PUBLIC_SITE_URL=http://localhost:3002 \
npx next dev -p 3002

node scripts/migrate-accounts/test-local.mjs --app http://localhost:3002
```
