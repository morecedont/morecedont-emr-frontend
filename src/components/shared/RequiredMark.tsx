// Marca de campo obligatorio: un * rojo al final de la etiqueta.
// El campo opcional no lleva ninguna marca (ni "(opcional)"). El lector de
// pantalla ya sabe que es obligatorio por `required` o `aria-required` del campo.
export default function RequiredMark() {
  return (
    <span aria-hidden="true" className="ml-0.5 font-bold text-error">
      *
    </span>
  )
}
