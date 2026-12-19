# Configuración MAE del proyecto — Morecedont

Lo leen las skills de MAE Labs (`mae-cierre`, `mae-clickup`, `mae-security-gate`, `mae-staging-smoke`, `pantalla-responsive`, `responsive-fix`), que viven en `MAE-Labs/.claude/skills/`. Sin secretos. Lo que no se sabe queda `<completar>`.

## Repo
- **Nombre:** morecedont-emr-frontend. EMR odontológico (Next.js 16 + Supabase + Prisma).
- **GitHub:** `morecedont/morecedont-emr-frontend`
- **Rama de integración:** `develop` · **Producción:** `main`
- **Nombre de ramas:** `feat/<tema>`, `fix/<tema>`
- **Estilo de commit:** `tipo(scope): descripción` en inglés y en presente, por ejemplo `fix(agenda): surface broken Google Calendar connection`
- **Revisor:** Valentina García (GitHub `vgmaestre19`) revisa y mergea todos los PRs, incluidos los de Luis Alfredo Maestre (`luismaestre10`), que no revisa. Luis Augusto Maestre (`lmaestredev`) revisa solo lo que Valentina le pida puntualmente: no pedirle revisión por defecto. El pase de `develop` a `main` lo hace Valentina.

## Verificación (en este orden)
- `npm run lint`
- `npx tsc --noEmit` (necesita el cliente de Prisma: `npx prisma generate` si falla por tipos de `@prisma/client`)
- `npm run build` (`prisma generate && next build`; necesita las env de `.env`)
- **Tests:** no hay `npm test`. Están `npm run test:unit`, `npm run test:migrate-accounts` (con `npm run db:local`) y `npm run test:e2e` (con la base local y `next dev`; ver `scripts/e2e/README.md`).
- **CI:** GitHub Actions (`.github/workflows/ci.yml`) corre lint, tipos, unitarias, build, migración y e2e en cada PR. Se lee con `gh pr checks <n>`; el check se llama "Lint, tipos, build y pruebas".

## Diseño
- **Skills de diseño que mandan:** `.claude/skills/design-system/SKILL.md`, `.claude/skills/responsive-mobile-first/SKILL.md` y `DESIGN.md`. El hook `.claude/hooks/responsive-check.sh` bloquea al escribir `.tsx` y `.jsx`.
- **UX writing:** `.claude/skills/morecedont-ux-writing/SKILL.md` (tuteo)
- **Estados de carga:** `.claude/skills/morecedont-skeleton/SKILL.md`
- **Responsive:** patrones en `.claude/skills/responsive-mobile-first/patrones.md`
  - Breakpoints de Tailwind: `sm` 640, `md` 768, `lg` 1024 y `xl` 1280.
  - Anchos de verificación: 375, 768 y 1280.
  - `check:responsive` todavía no está instalado: ver `pantalla-responsive`, "Instalar el control".
- **Login para revisar pantallas:** casi todo está detrás de `/login` (solo `/`, `/login` y `/register*` son públicas).
  - Sesión con `npm run responsive:login -- --login=/login --after=/dashboard`, una vez instalado.
  - La cuenta tiene que estar en `status=active`.

## Entornos
- **Local:** `npm run dev` → http://localhost:3000. Después de `npm install`, correr `npx prisma generate`.
- **Staging:** `https://morecedont-staging.vercel.app` (rama `develop`). **Todavía no está creado**: ver `doc/deploy-handoff.md`. Hasta que exista, el smoke queda `pendiente`.
- **Producción:** `https://morecedont.vercel.app` (rama `main`). El agent no la abre.
- **Cuentas de prueba en staging:** <completar: doctor A y doctor B, ambos `active`, sin contraseña acá>

## Seguridad
- **Modelo de acceso:**
  - Pacientes: dueño único `patients.current_doctor_id === profile.id`. Se transfiere con `transferPatient` (cambia el dueño y registra en `patient_transfers`). No existe `doctor_patients` ni "compartir".
  - Historia clínica (lectura): su creador (`medical_histories.doctor_id`) o el doctor actual del paciente.
  - Archivos y citas: el doctor actual del paciente.
  - Rol `admin` en `profiles.role`; estado de cuenta en `profiles.status` (`pending`, `active`, `rejected`).
  - Sesión con `requireActiveProfile()` (solo cuentas `active`; `getProfile()` devuelve cualquier status y se usa solo en `/register/pending`) (`src/lib/session.ts`).
- **Datos sensibles:** datos clínicos y personales de pacientes (historias, diagnósticos, archivos en el bucket privado `clinical-records`), tokens de Google Calendar cifrados con `AUTH_SECRET`.
- **Rutas API existentes:** `src/app/api/google/auth` y `src/app/api/google/callback` (OAuth de Google Calendar, con `state` firmado).
- **Caché de perfil:** `getProfile()` cachea 5 min (tag `profile-<id>`). Un cambio de `status` o `role` sin `revalidateTag` es un bug.
- **Schema:** se cambia en `prisma/schema.prisma` + `doc/schema.sql`. El SQL lo aplica una persona en Supabase. Nunca `prisma migrate` ni `db push`.

## ClickUp
- **Workspace:** `90141829944`
- **Space / Folder / List:** Space → folder `Maelabs` → lista `Morecedont` (ID `901423418623`)
- **Sprints:** lista fija
- **Estados:** iniciar → `in progress` · bloqueada → sin estado propio: queda en `in progress`, con el tag `blocked` y un comentario de qué la bloquea · PR abierto → `qa` · hecha → `complete` (solo con confirmación de una persona)
- **Asignar a:** quien toma la tarea. Equipo: Valentina García (líder; plataforma, login, AWS) y Luis Alfredo Maestre (funcionalidades y mantenimiento). En el workspace hay dos usuarios "Luis Maestre": asignar a Luis Alfredo por su email, nunca por nombre.
- **Tags (cortos, en inglés):** `security`, `infra`, `chore`, `product`, y `blocked` para las tareas bloqueadas. No se usan feature ni bug.

## Slack
- **Workspace:** <completar>
- **Canal de features/cambios:** <completar `#canal`>
- **Canal de bugs:** <completar `#canal`>
- **Saludo Slack:** <completar>
- **¿El agent puede enviar?:** no. Solo si la persona lo pide en la conversación.
