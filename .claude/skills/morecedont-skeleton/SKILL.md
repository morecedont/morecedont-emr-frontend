---
name: morecedont-skeleton
description: Convención de estados de carga (skeletons y loading.tsx) en Morecedont. Usar al agregar un loading.tsx a una ruta del dashboard, al mostrar un estado de carga en un componente, al revisar un PR que agrega animate-pulse, o cuando la página "salta" al llegar los datos.
---

# Skeletons en Morecedont

Cómo mostrar la carga inicial sin que la página salte cuando llegan los datos. Las clases salen de `design-system` y cumplen `responsive-mobile-first` (el hook también revisa los `loading.tsx`).

## Las tres reglas

1. **La silueta coincide con el contenido.** El placeholder tiene la forma de lo que va a aparecer: el mismo contenedor, las mismas columnas, las mismas alturas y los mismos breakpoints. Si al llegar los datos el layout salta, el skeleton está mal.
2. **Mismo contenedor que la página.** `loading.tsx` usa exactamente el wrapper del `page.tsx` (hoy `p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto`). Si la página cambia su contenedor, su `loading.tsx` cambia en el mismo PR.
3. **Neutro y con tokens.** Bloques en `bg-surface-container` sobre `bg-surface-container-lowest` o `bg-surface-container-low`, con `animate-pulse` en el grupo. Sin hex, sin color de marca y sin `style={{}}`.

## Cuándo va un skeleton

- **Sí:** la primera carga de una ruta del dashboard, con un `loading.tsx` en el segmento de esa ruta. Hoy existen en `dashboard/`, `patients/`, `patients/[id]/` y `patients/[id]/files/`.
- **No:** acciones (`useTransition` de una Server Action). Ahí va el botón con `disabled` y su texto de carga ("Guardando…"), sin tapar la pantalla.
- **No:** cambios de tab o de filtro dentro de la misma vista. Ahí va un indicador chico en la zona que cambia.

## Cómo se arma

1. Leé el `page.tsx` y los componentes que renderiza. Copiá el contenedor, el grid (`grid-cols-1 sm:grid-cols-3`…), los paddings, los radios y las alturas de los controles (`h-11`).
2. Un bloque por elemento visible, con estas equivalencias:
   - título: `h-7 w-28`;
   - texto: `h-4 w-44`;
   - avatar: `w-9 h-9 rounded-full`;
   - pill: `h-5 w-14 rounded-full`;
   - input: `h-11 rounded-lg`.
3. Lo que solo aparece en algunos anchos lleva el mismo `hidden sm:block` o `hidden md:block` que el contenido real.
4. Las listas se dibujan con un número fijo de filas parecido al tamaño de página real (por ejemplo, 8 filas en `patients`).
5. Los bloques condicionales (una alerta que solo aparece si hay alergia) **no** se dibujan.
6. Los títulos que no dependen de los datos ("Pacientes") pueden ir como texto real en lugar de bloque.

Referencia canónica: `src/app/(dashboard)/patients/loading.tsx`.

```tsx
export default function XLoading() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
      <div className="space-y-2 mb-6 animate-pulse">
        <div className="w-28 h-7 bg-surface-container rounded" />
        <div className="w-44 h-4 bg-surface-container rounded" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-pulse">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-surface-container-low rounded-xl p-4 space-y-2">
            <div className="w-24 h-3 bg-surface-container rounded" />
            <div className="w-12 h-6 bg-surface-container rounded" />
          </div>
        ))}
      </div>
    </div>
  )
}
```

## Accesibilidad

El contenedor raíz del skeleton lleva `aria-busy="true"` y un texto solo para lectores: `<span className="sr-only">Cargando pacientes…</span>`.

## Si se repite

Si dos o más `loading.tsx` dibujan la misma pieza (fila de tabla, tarjeta de stat), proponé extraerla a `src/components/shared/skeletons/`. No crees la librería por adelantado.
