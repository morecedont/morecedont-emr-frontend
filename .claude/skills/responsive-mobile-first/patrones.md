# Patrones responsive de Morecedont (Tailwind v4 + tokens)

Patrones mobile-first para armar pantallas sin arreglos después. Todos usan los tokens de `src/app/globals.css` y cumplen el hook `.claude/hooks/responsive-check.sh`: sin `w-[Npx]`, sin `style={{}}`, sin hex, `text-base` en inputs y `h-11` en lo que se toca. Si un patrón choca con `design-system/SKILL.md`, manda esa skill.

## Las reglas que no cambian

- **Mobile es la base:** clases sin prefijo. Después `md:` (768) para tablet y `lg:` (1024) para desktop. `sm:` (640) y `xl:` (1280) solo si el plan los pide.
- **Cada prefijo cambia solo lo que cambia.** Lo que es igual en todos los anchos va sin prefijo.
- **Nada de `max-md:` para "arreglar mobile"**: eso es desktop-first y rompe al tocar otro ancho.
- **Hijos de flex o grid llevan `min-w-0`** cuando tienen texto largo. Si no, empujan el ancho y aparece scroll horizontal en 375.

## Contenedor de página (dashboard)

```tsx
<div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
```

Es el que usan `patients/loading.tsx` y las páginas del dashboard. El `loading.tsx` de la ruta usa el mismo contenedor (ver `morecedont-skeleton`).

## Encabezado de página con acción

```tsx
<div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
  <div className="min-w-0">
    <h1 className="text-2xl sm:text-3xl font-bold font-headline text-on-surface truncate">Pacientes</h1>
    <p className="text-sm text-secondary">…</p>
  </div>
  <button className="w-full sm:w-auto h-11 px-6 …botón primario de design-system…">Nuevo paciente</button>
</div>
```

En mobile, el botón va abajo y a todo el ancho. Desde `sm:`, a la derecha.

## Grid de tarjetas (1 → 2 → 3)

```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
```

`grid-cols-1` siempre en la base: el hook avisa si falta.

## Fila de stats (KPIs)

```tsx
<div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
  <div className="bg-surface-container-low rounded-xl p-4 min-w-0">…</div>
</div>
```

Si los números son cortos y entran en 375, puede ser `grid-cols-3` con `gap-2`. Pero entonces el label va con `truncate` y se mira en 375.

## Tabla → tarjetas en mobile

Una tabla no entra en 375. Se muestran dos versiones del mismo dato:

```tsx
{/* Desktop */}
<table className="hidden md:table w-full text-sm">…</table>

{/* Mobile */}
<ul className="md:hidden space-y-3">
  {items.map((p) => (
    <li key={p.id} className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/10">
      <div className="flex items-center gap-3 min-w-0">
        <PatientAvatar fullName={p.fullName} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-on-surface truncate">{p.fullName}</p>
          <p className="text-xs text-secondary truncate">{p.clinic}</p>
        </div>
      </div>
    </li>
  ))}
</ul>
```

En mobile se ven solo los campos que importan para decidir (nombre, estado, última visita). El resto queda en el detalle.

## Layout con columna lateral (ficha del paciente)

```tsx
<div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
  <main className="lg:col-span-2 space-y-6 min-w-0">…historias…</main>
  <aside className="space-y-6 min-w-0">…datos personales, contacto, info clínica…</aside>
</div>
```

En mobile y tablet, la columna lateral va **debajo**. Si un dato del aside es crítico para el uso clínico (por ejemplo, alertas de alergia), va arriba de todo con `order-first lg:order-none`, o se repite como banner en mobile.

## Formulario en secciones (wizard, edición)

```tsx
<section className="bg-surface-container-low rounded-xl p-4 sm:p-6 md:p-10 space-y-6">
  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
    <label className="block">
      <span className="block text-xs font-bold text-secondary uppercase tracking-wider mb-2">Nombre</span>
      <input className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 …" />
    </label>
  </div>
  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
    <button className="w-full sm:w-auto h-11 …secundario…">Cancelar</button>
    <button className="w-full sm:w-auto h-11 …primario…">Guardar</button>
  </div>
</section>
```

- `flex-col-reverse` deja la acción principal arriba en mobile, que es donde llega el pulgar primero.
- Todos los inputs, selects y textareas llevan `text-base` (sin eso iOS hace zoom).

## Pasos de un wizard

```tsx
<ol className="flex gap-2 overflow-x-auto pb-2 md:overflow-visible">
  <li className="shrink-0 …">1. Datos personales</li>
</ol>
```

En mobile, los pasos scrollean de costado dentro de su caja: la página no. Alternativa: mostrar "Paso 2 de 6" y el nombre del paso actual.

## Tabs de la historia clínica

```tsx
<div role="tablist" className="flex gap-1 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
  <button role="tab" className="shrink-0 h-11 px-4 …">Antecedentes</button>
</div>
```

## Modal

```tsx
<div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-on-surface/40 p-0 sm:p-4">
  <div className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto bg-surface-container-lowest rounded-t-2xl sm:rounded-xl p-6">…</div>
</div>
```

En mobile se abre como bottom sheet; desde `sm:`, como modal centrado. `dvh` evita que la barra del navegador corte el contenido.

## Odontograma y diagramas anchos

Un diagrama que no se puede achicar sin perder legibilidad va en su propia caja con scroll horizontal. La página nunca scrollea de costado:

```tsx
<div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
  <div className="min-w-max">…</div>
</div>
```

Es el arreglo de `c4b3c96 fix(odontogram): contain mobile overflow`.

## Imágenes y archivos clínicos

```tsx
<div className="relative aspect-square w-full overflow-hidden rounded-lg bg-surface-container">
  <Image src={signedUrl} alt={descripcion} fill sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw" className="object-cover" />
</div>
```

`next/image` siempre (el hook bloquea `<img>`), con `sizes` acorde a la grilla.

## Errores comunes

| Pasa | Por qué | Arreglo |
|---|---|---|
| Scroll horizontal en 375 | Hijo sin `min-w-0`, tabla sin versión mobile, texto largo sin `truncate` o `break-words` | Lo que corresponda de esos tres |
| Arreglé mobile y se rompió desktop | Se cambió una clase sin prefijo pensando solo en mobile | Fijar el valor de desktop con `md:` o `lg:` |
| Zoom al tocar un input en iPhone | Falta `text-base` | `text-base` en todos los campos |
| Botón difícil de tocar | Menos de 44 px | `h-11` como mínimo |
| Modal cortado en mobile | `h-screen` o `vh` | `max-h-[90dvh] overflow-y-auto` |
