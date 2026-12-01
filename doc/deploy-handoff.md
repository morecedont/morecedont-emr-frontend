# Despliegue de Morecedont en Vercel (MAE Labs): estado y próximos pasos

Última actualización: 2026-11-29. No contiene secretos: los valores reales están en `.env` (local, gitignored) y en Vercel.

## Resumen

Se clonó el repo, se levantó en local y se creó el proyecto en Vercel bajo el equipo de MAE Labs. Producción todavía no tiene un deploy exitoso. Falta crear el entorno de staging y decidir en qué cuenta de Supabase vive cada entorno.

## Hecho

### Local
- Repo clonado por SSH en `C:\Users\vvgs1\MAE-Labs\morecedont-emr-frontend` (`git@github.com:morecedont/morecedont-emr-frontend.git`).
- Ramas: `main` y `develop` (idénticas al momento del clon, commit `40a5b6c`) y `origin/feature/offline-first`. La rama local activa es `develop` y sigue a `origin/develop`.
- `npm install` hecho con Node v24.14.1. npm reporta 26 vulnerabilidades (1 crítica); no se ejecutó `npm audit fix` para no tocar el lockfile.
- `.env` movido desde `MAE-Labs/` a la raíz del repo (está en `.gitignore`).
- `npx prisma generate` hecho (v6.19.2). Hace falta porque `npm install` no genera el cliente; solo lo hace el script `build`.
- `npm run dev` funcionó: http://localhost:3000 respondía 200. El servidor está detenido.

### Vercel (equipo MAE Labs)
- Proyecto `morecedont-emr-frontend` importado desde GitHub (rama de producción: `main`). No se agregó ninguna integración del marketplace (Prisma Postgres, Resend, Supabase); no hay que agregarlas porque sobrescribirían las variables.
- El primer deploy se lanzó antes de cargar las variables y falló.
- Dominio de producción: `morecedont.vercel.app`. El dominio anterior, `morecedont-emr-frontend.vercel.app`, redirige a ese con un 307. Vercel muestra "No Deployment" porque todavía no hay un deploy de producción exitoso.
- Las variables de entorno se cargaron en el dashboard. Varias aparecen como "Needs Attention", sin confirmar por qué. Las dos causas probables:
  1. Hay valores privados guardados con tipo Config en vez de Secret.
  2. El equipo tiene activa la política "Separate Production Secret Values", que exige valores distintos entre Production y Preview/Development.

## Decisión (2026-11-29, corregida): el Supabase anterior TIENE datos reales

Se descartó la opción 3: no se puede empezar de cero. La recomendación es **transferir el proyecto de Supabase existente a la organización de la cuenta nueva** (Project Settings → General → Transfer project). Así no se mueven datos, y no cambian ni las URLs ni las claves. Ese proyecto pasa a ser producción. Staging se crea como un proyecto nuevo y vacío en la cuenta nueva.

- **No cambiar el `AUTH_SECRET` de producción.** Puede haber calendarios de Google ya conectados con tokens cifrados con él.
- La transferencia está pendiente: la dueña de la cuenta anterior tiene que invitar a la cuenta nueva como Owner de su organización de Supabase.
- **`doc/schema.sql` se regeneró (2026-11-29, todavía sin commit).** La versión anterior estaba desactualizada: le faltaban 4 tablas, 2 enums y 11 columnas. La nueva sale de `schema.prisma`, comparado y completado con la estructura real de producción (leída en solo lectura, sin datos). Incluye las 18 tablas, los enums, los índices, las FKs, 7 CHECKs, las funciones y triggers, RLS en todas las tablas, las 25 políticas (21 de public y 4 de storage), los buckets `clinical-records` (privado, 150 MB) y `assets` (público), y el event trigger opcional `ensure_rls`. **Está listo para aplicarse sobre el proyecto de staging vacío; aún no se ha probado contra ninguna base.**
- Drift detectado: el enum `pain_relief` en producción tiene `sweet`, pero `prisma/schema.prisma` no lo incluye. El SQL ya lo trae; falta agregarlo en Prisma.

## Contexto de la decisión (ya resuelta)

El `.env` actual apunta a un proyecto de Supabase de **otra cuenta** (región `aws-0-us-west-2`). La usuaria abrió una cuenta propia de Supabase y quiere configurar todo ahí. Falta definir cuál de estos casos aplica:

1. **Cuenta nueva solo para staging.** Producción sigue en el Supabase de la otra cuenta.
2. **Mover todo a la cuenta nueva.** Si producción tiene datos reales (doctores, pacientes, archivos), hay que migrarlos, y eso requiere acceso a la cuenta vieja o un dump. Los usuarios tendrían que volver a iniciar sesión.
3. **Producción aún no tiene datos reales.** Se crean dos proyectos vacíos (staging y producción) en la cuenta nueva.

Además falta dar acceso a Claude. Puede ser con los conectores de claude.ai (Settings → Connectors → Supabase y Vercel) o con los CLI (`vercel login` y `supabase login`, aprobando en el navegador).

## Arquitectura de entornos acordada

| Entorno | Rama | Dominio | Variables en Vercel |
|---|---|---|---|
| Producción | `main` | `morecedont.vercel.app` | scope **Production** |
| Staging | `develop` | `morecedont-staging.vercel.app` (por crear; asignado a la rama `develop`) | scope **Preview**, limitado a la rama `develop` |

Flujo de trabajo: rama de feature → PR a `develop` (se prueba en staging) → PR de `develop` a `main` (producción).

Staging necesita su **propio proyecto de Supabase** (base de datos, auth y storage separados) para que las pruebas no toquen datos clínicos reales.

## Variables de entorno: qué cambia en staging y por qué

| Variable | ¿Cambia en staging? | Valor / de dónde sale | Motivo |
|---|---|---|---|
| `DATABASE_URL` | Sí | Supabase → Connect → **Transaction pooler** (puerto 6543), con `?pgbouncer=true` al final | Conexión de Prisma. Con la de producción, staging modificaría pacientes reales. |
| `DIRECT_URL` | Sí | Supabase → Connect → **Session pooler** (puerto 5432) | Conexión directa a la misma base que `DATABASE_URL`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | Project Settings → API → Project URL | Define qué proyecto maneja el auth y el storage. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sí | Project Settings → API → `anon` (en la pestaña Legacy API Keys si no aparece) | Tiene que ser del mismo proyecto que la URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | Project Settings → API → `service_role` | Clave con acceso total que se salta RLS; nunca debe compartirse con un entorno de pruebas. |
| `NEXT_PUBLIC_SITE_URL` | Sí | `https://morecedont-staging.vercel.app` | Se usa en `src/lib/actions/auth.ts` y `src/lib/actions/admin.ts` para armar los links de los emails y las redirecciones. |
| `GOOGLE_OAUTH_REDIRECT_URI` | Sí | `https://morecedont-staging.vercel.app/api/google/callback` | Callback de Google Calendar (`src/app/api/google/callback/route.ts`). Hay que registrarla en Google Cloud Console. |
| `AUTH_SECRET` | Sí | Generar uno nuevo: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` | **No es legacy** (aunque CLAUDE.md diga lo contrario): cifra los tokens de Google guardados en la base (`src/lib/google/crypto.ts`) y firma el `state` de OAuth (`src/lib/google/oauth.ts`). |
| `RESEND_API_KEY` | Recomendado | Resend → API Keys → una clave nueva "morecedont-staging" con Sending access | Permite revocar la de staging sin afectar producción. El remitente es `noreply@morecedont.online`. |
| `GOOGLE_CLIENT_ID` | No | — | El mismo cliente OAuth sirve para los dos dominios; solo hay que agregar la redirect URI de staging. |
| `GOOGLE_CLIENT_SECRET` | No | — | Va siempre junto con el `CLIENT_ID`. |
| `AUTH_URL` | No | — | No se usa en el código; se puede borrar. |

⚠️ **Nunca cambiar el `AUTH_SECRET` de producción.** Los tokens de Google Calendar ya guardados quedarían imposibles de descifrar y cada doctor tendría que volver a conectar su calendario.

En producción, `NEXT_PUBLIC_SITE_URL` y `GOOGLE_OAUTH_REDIRECT_URI` tienen que usar `https://morecedont.vercel.app`.

## Pasos pendientes

### Supabase (proyecto de staging, y de producción si se elige la opción 2 o 3)
1. Crear el proyecto en la región **West US (Oregon)**, la misma zona que Vercel `pdx1`. Guardar la contraseña de la base de datos.
2. Revisar que `doc/schema.sql` esté al día con `prisma/schema.prisma`, y después ejecutarlo en el SQL Editor. No hay migraciones de Prisma: **nunca correr `prisma migrate` ni `prisma db push`**.
3. En Storage, crear el bucket privado `clinical-records`.
4. En Authentication → URL Configuration: poner la URL del entorno como *Site URL* y agregar `https://<dominio>/**` en *Redirect URLs*.

### Vercel
1. En Settings → Domains, agregar `morecedont-staging.vercel.app` y asignarlo a la rama `develop`.
2. En Settings → Environment Variables:
   - En las 9 variables que cambian, dejar el valor actual solo en **Production**.
   - Crear las mismas variables en **Preview**, limitadas a la rama `develop`, con los valores de staging.
   - Marcar como **Secret** todas las que no empiezan con `NEXT_PUBLIC_`.
3. Resolver los avisos "Needs Attention".
4. Redeploy de producción sin build cache. Push a `develop` (o redeploy) para crear staging.

### Google Cloud Console
- En el cliente OAuth → Authorized redirect URIs, agregar las URLs `/api/google/callback` de producción y de staging.

### Validación
- Abrir los dos dominios, probar registro y login, conectar Google Calendar y subir un archivo.

## Otras notas
- `vercel.json` fija la región `pdx1`. La base de datos de producción actual también está en us-west-2.
- El remitente de los emails usa el dominio `morecedont.online`. Si les pertenece, se puede usar como dominio de producción.
- El CLI de Vercel no está instalado en esta máquina.
