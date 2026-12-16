---
name: design-system
description: Morecedont Clinical Curator design system. Use PROACTIVELY before writing or editing any .tsx, .jsx, layout, or page component in src/. Defines the authoritative color tokens, typography scale, button variants, badge styles, form patterns, card patterns, icon conventions, and spacing. Read this alongside responsive-mobile-first before generating any UI code.
---

# Morecedont — Clinical Curator Design System

**Source of truth:** `.claude/design-reference/design-system.html` (rendered reference) and `src/app/globals.css` (`@theme inline` token definitions).

Read this skill in full before writing any UI component. If your generated code contradicts any rule here, rewrite it.

---

## 1. Color tokens — the only way to express color

The design system uses semantic token names. **Never use hex values directly in component code** — the post-write hook blocks `bg-[#hex]`, `text-[#hex]`, and `border-[#hex]`. Use the token classes below.

### Full token mapping

| Role | Token class | Hex equivalent (reference only) |
|------|-------------|----------------------------------|
| Brand primary | `bg-primary` / `text-primary` / `border-primary` | `#224bdd` |
| Primary container | `bg-primary-container` | `#4367f7` |
| Primary fixed (light tint) | `bg-primary-fixed` | `#dde1ff` |
| Primary fixed dim | `bg-primary-fixed-dim` | `#b8c3ff` |
| Secondary text / icons | `text-secondary` / `bg-secondary` | `#525e7f` |
| Secondary container | `bg-secondary-container` | `#cad6fd` |
| Tertiary | `bg-tertiary` / `text-tertiary` | `#565b74` |
| Background page | `bg-background` | `#f8f9ff` |
| Surface (card base) | `bg-surface` | `#f8f9ff` |
| Surface lowest (inputs) | `bg-surface-container-lowest` | `#ffffff` |
| Surface low (sections) | `bg-surface-container-low` | `#f0f3ff` |
| Surface mid | `bg-surface-container` | `#eaeef9` |
| Surface high | `bg-surface-container-high` | `#e4e8f3` |
| Surface highest | `bg-surface-container-highest` | `#dee2ed` |
| Surface dim | `bg-surface-dim` | `#d6dae5` |
| Sidebar background | `bg-sidebar` | `#2e3a59` |
| Sidebar active item | `bg-sidebar-active` | `#4c6fff` |
| Main text | `text-on-surface` | `#171c23` |
| Secondary text | `text-on-surface-variant` | `#444655` |
| Muted / placeholder | `text-outline` | `#747687` |
| Border subtle | `border-outline-variant` | `#c4c5d8` |
| Error | `bg-error` / `text-error` | `#ba1a1a` |
| Error container | `bg-error-container` | `#ffdad6` |
| On error container | `text-on-error-container` | `#93000a` |
| Error soft background | `bg-error-surface` | `#fef2f2` |
| Success text / amounts paid | `text-success` | `#15803d` |
| Success pill background | `bg-success-container` | `#dcfce7` |
| Success soft background | `bg-success-surface` | `#f0fdf4` |
| Success dot / bar | `bg-success-accent` | `#22c55e` |
| Warning text | `text-warning` / `bg-warning` | `#b45309` |
| Strong text inside a warning box | `text-on-warning-surface` | `#92400e` |
| Warning pill background | `bg-warning-container` | `#fef3c7` |
| Warning box background | `bg-warning-surface` | `#fffbeb` |
| Warning box border | `border-warning-border` | `#fde68a` |
| Info text | `text-info` | `#1d4ed8` |
| Info pill background | `bg-info-surface` | `#eff6ff` |

### Category tones

Only to tell apart items of one list (endodontic phases, irrigants, body systems). They carry no status meaning: for success, warning or error use the tokens above.

Pair them as `bg-cat-<tone>-surface text-cat-<tone>`. Tones: `blue`, `indigo`, `purple`, `pink`, `red`, `orange`, `yellow`, `green`, `teal`, `cyan`.

```tsx
<span className="px-2.5 py-1 rounded-full text-xs font-bold bg-cat-purple-surface text-cat-purple">Instrumentación</span>
```

Don't use Tailwind palette colors (`bg-blue-50`, `text-orange-700`…) for this: if a list needs a new tone, add it to `globals.css` and to this table.

### Opacity modifiers (allowed)

Use Tailwind opacity modifiers on tokens: `border-outline-variant/20`, `border-outline-variant/40`, `bg-primary/5`, `bg-primary/10`, `bg-error-container/20`.

### Gradient (brand signature)

The brand gradient used on primary KPI cards, hero CTAs, and header accents:
```css
background: linear-gradient(135deg, #224bdd 0%, #4367f7 100%);
```
In Tailwind use: `bg-gradient-to-br from-primary to-primary-container`

---

## 2. Typography

**Font families:**
- `font-headline` (Manrope) — headings, card titles, section titles, sidebar brand name
- `font-body` (Inter) — body text, labels, table cells, form labels
- `font-label` (Inter) — captions, metadata, timestamps

**Scale — use these combinations:**

| Use case | Classes |
|----------|---------|
| Display XL (hero) | `text-5xl font-extrabold font-headline leading-tight` |
| Display L (section title) | `text-4xl font-bold font-headline leading-tight` |
| Headline M (card title) | `text-2xl font-semibold font-headline` |
| Headline S (section label) | `text-lg font-semibold font-headline` |
| Body L (paragraph) | `text-base leading-relaxed text-on-surface` |
| Body M (secondary) | `text-sm leading-relaxed text-secondary` |
| Label (form label) | `text-xs font-bold text-secondary uppercase tracking-wider` |
| Caption (metadata) | `text-xs text-outline italic` |
| Overline (section marker) | `text-xs font-bold text-primary uppercase tracking-widest` |

---

## 3. Buttons

Every button must have minimum height `h-11` (44px) on mobile. Use these exact variants:

### Primary button
```tsx
className="h-11 px-6 flex items-center justify-center gap-2 bg-gradient-to-br from-primary to-primary-container text-white font-semibold text-sm rounded-lg shadow-md hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
```
Use for: main CTAs, "Guardar", "Nueva historia clínica", "Agregar paciente"

### Secondary button (outlined)
```tsx
className="h-11 px-6 flex items-center justify-center gap-2 border border-primary text-primary font-semibold text-sm rounded-lg hover:bg-primary/5 transition-colors disabled:opacity-50"
```
Use for: secondary actions, "Cancelar", "Ver todo"

### Ghost button (no border)
```tsx
className="h-11 px-4 flex items-center gap-2 text-sm font-semibold text-secondary rounded-lg hover:bg-surface-container transition-colors"
```
Use for: tertiary actions, nav items, "Imprimir"

### Destructive button
```tsx
className="h-11 px-6 flex items-center justify-center gap-2 bg-error text-white font-semibold text-sm rounded-lg hover:brightness-110 active:scale-[0.98] transition-all"
```
Use for: "Eliminar", "Rechazar"

### Icon-only button
```tsx
className="h-9 w-9 flex items-center justify-center rounded-lg text-outline hover:text-primary hover:bg-surface-container-low transition-colors"
```
Use for: table action columns (ver, editar, eliminar)

---

## 4. Badges / status chips

All badges: `rounded-full text-xs font-bold uppercase tracking-wider px-3 py-1`

| Status | Classes |
|--------|---------|
| Active / Activo | `bg-success-container text-success` |
| Pending / Pendiente | `bg-warning-container text-warning` |
| Completed / Completado | `bg-primary-fixed text-primary` |
| Cancelled / Error | `bg-error-container text-on-error-container` |
| Archived / Inactivo | `bg-surface-container-highest text-secondary` |
| Clinic / Neutral | `bg-surface-container text-secondary` |

Dot indicator variants (for table rows):
```tsx
// Active
<span className="flex items-center gap-1.5 text-success text-xs font-semibold">
  <span className="w-1.5 h-1.5 rounded-full bg-success-accent" />Activo
</span>
```

---

## 5. Forms & inputs

**Standard input:**
```tsx
className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
```

**Input in error state:**
```tsx
className="w-full text-base bg-surface-container-lowest border border-error/50 rounded-lg px-3 py-2.5 text-error focus:outline-none focus:ring-2 focus:ring-error/20 focus:border-error transition-all"
```

**Select: usar `Select` de `@/components/shared/Select`, no `<select>` nativo.**
La lista nativa la dibuja el sistema operativo (fondo blanco, resaltado azul del sistema) y no se puede pintar con los tokens. `Select` dibuja la lista con el estilo de Morecedont y se maneja igual que un select: flechas, Enter, Escape, búsqueda por las primeras letras (sin importar tildes), y se cierra al tocar fuera.

```tsx
import Select from "@/components/shared/Select"

<label htmlFor="specialty" className="...">Especialidad</label>
<Select
  id="specialty"                 // el <label htmlFor> apunta al botón
  name="specialty"               // input oculto: el valor llega al FormData
  options={SPECIALTIES.map((s) => ({ value: s, label: s }))}
  defaultValue={profile.specialty} // o value + onChange si es controlado
  placeholder="Seleccionar especialidad"
  invalid={!!errors.specialty}
  describedBy={errors.specialty ? "specialty-error" : undefined}
  className="w-full bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
/>
```

- `className` lleva las mismas clases del input del formulario (borde fantasma, fondo, padding, ancho). El componente ya pone `text-base`, el chevron y el foco mientras está abierto.
- `triggerLabel` en una opción muestra una versión corta en el botón cerrado (ejemplo: `PhoneInput` muestra "VE +58" y la lista dice "Venezuela (+58)").
- `panelClassName` cambia el ancho de la lista cuando el botón es angosto (`w-72` en el código de país). Por defecto, el ancho del botón.
- Listas largas (más de unas 15 opciones): `searchable` agrega un buscador arriba (`searchPlaceholder` para su texto). Busca sin importar tildes, primero lo que empieza con lo escrito, y también por `keywords` de cada opción (en países: "+58", "58", "VE").
- `group` en cada opción muestra un título al cambiar de grupo (por ejemplo "Más usados" y "Todos los países"). Mientras se busca, los títulos se ocultan.
- Sin `<label>` visible, pasar `ariaLabel`.

Cómo se ve la lista (no cambiar sin actualizar esta sección):

| Parte | Clases |
|------|--------|
| Panel | `rounded-xl bg-surface-container-lowest p-1 shadow-xl shadow-secondary/15 ring-1 ring-outline-variant/20 max-h-72 overflow-y-auto` (sombra ambiental y borde fantasma de `DESIGN.md`) |
| Opción | `min-h-11 rounded-lg px-3 py-2 text-base text-on-surface` |
| Opción activa (hover o teclado) | `bg-surface-container-low` |
| Opción elegida | `bg-primary-fixed/60 text-primary font-semibold` + ícono `check` |
| Elegida y activa | `bg-primary-fixed` |
| Buscador | `h-11 rounded-lg bg-surface-container-low pl-10 text-base` + ícono `search` en `text-outline` |
| Título de grupo | `px-3 pt-3 pb-1 text-xs font-bold uppercase tracking-wider text-secondary` |

Se abre hacia arriba si abajo no entra. Los `<select>` nativos que ya existen (pacientes, agenda, endodoncia) se pasan a `Select` cuando se toque cada pantalla.

**Scroll: siempre el azul de la marca.**
Todas las barras de scroll (la página, tablas con `overflow-x-auto`, listas, modales y la lista de `Select`) usan el pulgar `primary` (#224bdd, el mismo azul de los botones principales como "Nuevo paciente") sobre fondo transparente y bordes redondeados. Lo pone `globals.css` una sola vez en `html` (`scrollbar-color`, con un bloque `::-webkit-scrollbar` para Safari) y se hereda: no agregar estilos de scroll en un componente ni dejar la barra gris del sistema. Si un contenedor necesita un scroll más fino, `[scrollbar-width:thin]`, sin cambiar el color.

**Textarea:**
```tsx
className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
```

**Form label:**
```tsx
className="block text-xs font-bold text-secondary uppercase tracking-wider mb-2"
```

**Error message below input:**
```tsx
<p className="text-xs text-error mt-1">Mensaje de error</p>
```

**All inputs MUST have `text-base`** — prevents iOS auto-zoom on focus.

**Form section container:**
```tsx
className="bg-surface-container-low rounded-xl p-6 md:p-10 space-y-6"
```

**Multi-column form grid:**
```tsx
className="grid grid-cols-1 md:grid-cols-2 gap-6"
// or 3-col:
className="grid grid-cols-1 md:grid-cols-3 gap-6"
```

**Fecha y hora: usar `DatePicker` y `TimePicker` de `@/components/shared/`, nunca `<input type="date">` ni `type="time"` nativos.**
El calendario y el reloj nativos los dibuja el sistema operativo y no se pintan con los tokens. Los dos se abren con un botón que se ve como un input (`h-11`, borde fantasma, ícono `calendar_today` o `schedule`) y muestran el panel con el mismo estilo que `Select`. Se manejan con teclado (flechas, Enter, Escape) y se cierran al tocar fuera.

```tsx
import DatePicker from "@/components/shared/DatePicker"
import TimePicker from "@/components/shared/TimePicker"

<DatePicker id="fecha" value={date} onChange={setDate} min={today} marked={diasConCitas} />
<TimePicker id="hora" value={time} onChange={setTime} start="07:00" end="20:00" step={15} isBusy={estaOcupada} />
```

- `DatePicker`: valor `"yyyy-MM-dd"`, semana desde el lunes, hoy con anillo, días anteriores a `min` apagados, punto en los días de `marked`.
- `TimePicker`: valor `"HH:mm"`, se muestra en 12 horas ("9:30 AM"), horas antes de `disabledUntil` apagadas, las ocupadas en ámbar con "Ocupado" (se pueden elegir igual).
- Los `type="date"` nativos que ya existen se pasan a `DatePicker` cuando se toque cada pantalla.

---

## 6. Cards

**Base card (patient summary, info sidebar):**
```tsx
className="bg-surface-container-lowest rounded-xl p-6 shadow-sm border border-outline-variant/10"
```

**Section card (within page):**
```tsx
className="bg-surface rounded-xl p-6 border border-outline-variant/10"
```

**KPI card (gradient):**
```tsx
className="bg-gradient-to-br from-primary to-primary-container rounded-xl p-6 shadow-lg text-white"
```

**Dark card (sidebar accent, DICOM):**
```tsx
className="bg-sidebar rounded-xl p-6 text-white"
```

**Card header pattern:**
```tsx
<div className="flex items-center justify-between mb-6">
  <h3 className="text-sm font-bold font-headline uppercase tracking-tight text-on-surface">
    Título de sección
  </h3>
  <button className="...ghost button...">Acción</button>
</div>
```

**Card field pair (label + value):**
```tsx
<div className="flex justify-between text-xs">
  <span className="text-secondary">Etiqueta</span>
  <span className="font-bold text-on-surface">Valor</span>
</div>
```

---

## 7. Tables

**Table container:**
```tsx
className="w-full text-sm"
```

**Table header row:**
```tsx
<thead>
  <tr className="border-b border-outline-variant/20">
    <th className="text-left py-3 px-4 text-xs font-bold text-outline uppercase tracking-wider">
      Columna
    </th>
  </tr>
</thead>
```

**Table body row:**
```tsx
<tr className="border-b border-outline-variant/10 hover:bg-surface-container-low transition-colors">
  <td className="py-3 px-4 text-on-surface">valor</td>
</tr>
```

**Mobile fallback** — tables become card lists at mobile:
```tsx
{/* Desktop table */}
<table className="hidden md:table w-full">...</table>

{/* Mobile cards */}
<div className="md:hidden space-y-3">
  {items.map(item => (
    <div className="bg-surface-container-lowest rounded-xl p-4 border border-outline-variant/10">
      ...
    </div>
  ))}
</div>
```

---

## 8. Icons (Material Symbols)

Usage pattern:
```tsx
<span className="material-symbols-outlined text-[20px] text-primary">icon_name</span>
// Filled:
<span className="material-symbols-filled text-[20px] text-primary">icon_name</span>
```

Common icon names for this domain:

| Use case | Icon name |
|----------|-----------|
| Dentistry / clinical | `dentistry` |
| Patient | `person` |
| Calendar / appointment | `calendar_month` |
| Medical services | `medical_services` |
| Clinical history | `history` |
| Add note | `note_add` |
| Analytics / stats | `analytics` |
| Compliance | `shield_with_heart` |
| Upload / attach | `attach_file` |
| Download | `download` |
| Preview / eye | `visibility` |
| Delete | `delete` |
| Edit | `edit` |
| Share | `share` |
| Search | `search` |
| Filter | `filter_list` |
| Settings | `settings` |
| Close / X | `close` |
| Arrow back | `arrow_back` |
| Chevron right | `chevron_right` |
| Add | `add` |
| Check | `check_circle` |
| Error / alert | `error` |
| Warning | `warning` |
| Folder | `folder_open` |
| Image | `image` |
| PDF | `picture_as_pdf` |
| More options | `more_vert` |
| Bell / notification | `notifications` |
| Tooth | `dentistry` |
| Location / clinic | `location_on` |
| Phone | `phone` |
| Email | `email` |
| Trending up | `trending_up` |

---

## 9. Spacing

Use Tailwind's default scale (multiples of 4px). Common values for this UI:

| Value | Tailwind | Use |
|-------|----------|-----|
| 4px | `p-1` / `gap-1` | Icon gap, tight badges |
| 8px | `p-2` / `gap-2` | Button icon gap, inline spacing |
| 12px | `p-3` / `gap-3` | Table row padding, card inner gap |
| 16px | `p-4` / `gap-4` | Card padding mobile, grid gap |
| 24px | `p-6` / `gap-6` | Card padding desktop, section gap |
| 32px | `p-8` / `gap-8` | Form section padding |
| 40px | `p-10` | Large section padding |

Page container padding: `px-4 sm:px-6 lg:px-8`
Section vertical spacing: `py-6 sm:py-8 lg:py-12`

---

## 10. Section dividers

```tsx
{/* Accent line before section titles */}
<div className="flex items-center space-x-3 mb-6">
  <span className="w-8 h-0.5 bg-primary" />
  <h2 className="text-xl font-bold font-headline">Título</h2>
</div>
```

---

## 11. Gate de diseño antes de commitear (lo usa `mae-cierre`)

Si el diff toca UI, revisalo contra esta lista. Si algo falla, no hay commit hasta corregirlo. Resultado: `DS: alineado` o `DS: no aplica` (sin UI).

- [ ] Colores solo con tokens (sin hex, `rgb()` ni colores de Tailwind sueltos como `bg-blue-500`). Las excepciones documentadas son los badges verde y ámbar de la sección 4.
- [ ] Sin `style={{}}` y sin `w-[Npx]`.
- [ ] Botones con las variantes de la sección 3 y `h-11` como mínimo. Inputs con las clases de la sección 5, incluido `text-base`.
- [ ] Listas desplegables nuevas con `Select` (sección 5), no con `<select>` nativo.
- [ ] Ningún estilo de scroll propio en componentes: el azul de la marca viene de `globals.css` (sección 5).
- [ ] Fecha y hora nuevas con `DatePicker` y `TimePicker` (sección 5), no con `type="date"` ni `type="time"` nativos.
- [ ] Sin divisores de 1px para separar secciones ("No-Line" en `DESIGN.md`): se separa con fondo o espacio. Excepción: las filas de tabla de la sección 7.
- [ ] Tipografía: `font-headline` en títulos y escala de la sección 2. Texto principal `text-on-surface`, nunca negro puro.
- [ ] Mobile-first según `responsive-mobile-first` y sus `patrones.md`. Las tablas tienen versión en tarjetas para mobile.
- [ ] Íconos Material Symbols de la tabla de la sección 8.
- [ ] Copy según `morecedont-ux-writing` (tuteo, sentence case, botones con objeto).
- [ ] Estados de carga según `morecedont-skeleton` si se agregó o cambió un `loading.tsx`.
- [ ] `npm run lint` y `npx tsc --noEmit` sin errores nuevos.

## 12. Full reference

For the visual rendering of every component, open:
`.claude/design-reference/design-system.html` in a browser.
For the PNG snapshot: `.claude/design-reference/design-system.png`
