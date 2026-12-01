---
name: morecedont-ux-writing
description: Voz, tono y patrones del texto que ve el usuario en Morecedont (doctores y personal de clínicas odontológicas en Latinoamérica), en español con tuteo. Usar al escribir o editar cualquier texto visible (títulos, botones, labels, placeholders, estados vacíos, de carga, de error y de éxito, mensajes de error de Server Actions, emails) o al revisar un PR por redacción y terminología.
---

# UX writing — Morecedont

Quien lee es un doctor u odontólogo, muchas veces entre paciente y paciente. El texto tiene que entenderse en una lectura y no dejar dudas sobre datos clínicos.

## Regla de oro

Si después de leer el texto la persona no sabe **qué significa el dato** o **qué va a pasar al tocar**, el texto está incompleto.

## Persona gramatical: tuteo

- **Tuteo neutro** en todo el producto: "Ingresa", "Selecciona", "Puedes", "Tienes". Es lo que ya usa la UI y lo que espera el público (Venezuela y LatAm).
- **Nunca voseo** ("Ingresá", "tenés"). Inconsistencias conocidas para corregir cuando se toque ese archivo:
  - `"No tenés acceso a esta cita"` → "No tienes acceso a esta cita";
  - `"No tenés acceso a este paciente"` → "No tienes acceso a este paciente".
- Al usuario no se le dice "usted" en la UI. En emails formales se mantiene el tuteo, con un saludo cordial.

## Convenciones

- **Sentence case** en títulos, botones y labels: "Nueva clínica", no "Nueva Clínica" (inconsistencia conocida en el repo).
- **Botones:** verbo + objeto: "Guardar alergias", "Subir archivos", "Nueva historia clínica", "Transferir paciente". Un "Guardar" solo vale si hay un único formulario a la vista.
- Sin punto final en botones ni labels. Con punto en mensajes completos.
- **Fechas:** con `date-fns` y locale `es` ("12 de marzo de 2026", "hace 3 días"), nunca formato ISO a la vista.
- **Montos:** siempre con su moneda (`USD`, `VES`, `EUR`) según el registro, nunca un número suelto.

## Terminología del dominio (usar siempre igual)

| Usar | No usar |
|---|---|
| paciente | cliente, usuario (para el paciente) |
| historia clínica | ficha, expediente, registro |
| antecedentes médicos | historial médico (en títulos) |
| examen dental, odontograma | chequeo |
| endodoncia, conducto | canal (en la UI; el código usa `canal`) |
| plan de tratamiento | presupuesto (salvo que se hable del costo) |
| pago, saldo | deuda |
| clínica | consultorio (salvo que el usuario lo escriba) |
| archivos (radiografías, PDFs, DICOM) | adjuntos, documentos (mezclados) |
| transferir paciente (pasa a otro doctor; el anterior deja de verlo) | compartir, dar acceso (no existe compartir) |
| cita (agenda) | turno, consulta (mezclados) |

Los nombres de enums (`decayed`, `biopulpectomy`) nunca se muestran crudos: siempre su etiqueta en español.

## Estados

| Estado | Estructura | Ejemplo |
|---|---|---|
| Vacío | Qué falta + cómo empezar | "Aún no tienes pacientes registrados. Agrega el primero para crear su historia clínica." |
| Carga | Qué se está haciendo | "Guardando historia clínica…" (en el botón) |
| Error | Qué pasó + qué hacer | "No se pudo guardar el pago. Revisa el monto e intenta de nuevo." |
| Éxito | Qué se completó + qué sigue | "Paciente transferido. Ahora lo atiende la Dra. Pérez y ya no aparece en tu lista." |
| Sin acceso | Qué falta, sin culpar | "No tienes acceso a este paciente. Lo atiende otro doctor." |

- El error va junto al campo o la acción que lo causó, y no borra lo que la persona escribió.
- No marques campos en rojo antes de que la persona intente enviar.
- No uses solo el color: agregá texto o ícono.
- **Errores de Server Actions:** mensaje corto y genérico para el usuario, sin detalles técnicos ni datos de otros pacientes. El detalle va a `console.error`. `"No autorizado"` sirve como respuesta de seguridad; en la UI, mostralo como el mensaje de "Sin acceso".

## Datos clínicos

- Los avisos de salud críticos (alergias, sangrado fácil) se nombran directo y arriba: "Alergia a penicilina", no "Ver alertas".
- Las acciones destructivas dicen qué se pierde: "¿Eliminar esta radiografía? No se puede deshacer." Botón: "Eliminar radiografía".
- Nunca uses datos reales de pacientes en placeholders ni en ejemplos. Usá ejemplos genéricos ("Ej.: María Pérez").

## Al revisar un PR

- Tuteo consistente.
- Sentence case.
- Botones con objeto.
- Términos de la tabla.
- Estados con su estructura.
- Enums traducidos.
- Montos con moneda.
