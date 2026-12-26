# Consultas del registro de auditoría

`audit_log` guarda las acciones de admin, los eventos de seguridad y, desde la fase 5 de la auditoría de seguridad (2026-12), **quién leyó datos de un paciente**. Por ahora no hay pantalla: un admin corre estas consultas en el SQL Editor de Supabase. Son de solo lectura.

Lecturas que se anotan (`target_id` = el paciente, `actor_id` = el doctor):

| `action` | Qué abrió | `metadata` |
|---|---|---|
| `patient.viewed` | La ficha del paciente | — |
| `history.viewed` | Una historia clínica | `historyId` |
| `patient_files.viewed` | La galería de archivos | — |
| `attachment.opened` | Ver o bajar un archivo | `historyId`, `attachmentId` |

La misma lectura del mismo doctor se anota una vez cada 10 minutos (recargar no llena el registro). `metadata.key` es la clave de esa regla. Nunca hay datos clínicos.

## Quién vio a un paciente en los últimos 90 días

Reemplazar `<id del paciente>` (está en la URL de la ficha: `/patients/<id>`).

```sql
select a.created_at at time zone 'America/Caracas' as fecha_venezuela,
       p.full_name as doctor,
       p.email,
       a.action,
       a.metadata ->> 'historyId' as historia,
       a.metadata ->> 'attachmentId' as archivo,
       a.ip
  from audit_log a
  left join profiles p on p.id = a.actor_id
 where a.target_id = '<id del paciente>'
   and a.action in ('patient.viewed', 'history.viewed', 'patient_files.viewed', 'attachment.opened')
   and a.created_at > now() - interval '90 days'
 order by a.created_at desc;
```

Usa el índice `audit_log_target_id_created_at_idx`, que ya existe.

## Qué pacientes abrió un doctor en los últimos 30 días

```sql
select a.target_id as paciente,
       count(*) as lecturas,
       max(a.created_at) at time zone 'America/Caracas' as ultima
  from audit_log a
 where a.actor_id = (select id from profiles where email = '<correo del doctor>')
   and a.action in ('patient.viewed', 'history.viewed', 'patient_files.viewed', 'attachment.opened')
   and a.created_at > now() - interval '30 days'
 group by a.target_id
 order by ultima desc;
```

Usa el índice `audit_log_actor_id_created_at_idx`.
