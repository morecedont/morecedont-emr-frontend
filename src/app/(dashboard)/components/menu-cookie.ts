// Cookie con cómo se vio el menú lateral la última vez (1 = angosto). La escribe el cliente
// (use-menu-mini.ts) y la lee el layout para que el servidor dibuje el menú igual y no salte
// al cargar. Es solo una pista visual. Va aparte porque el layout (servidor) no puede leer
// constantes de un módulo "use client".
export const MENU_COOKIE = "mc-menu"
