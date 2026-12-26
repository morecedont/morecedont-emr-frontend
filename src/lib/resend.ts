import { Resend } from "resend"
import fs from "fs"
import path from "path"
import { isReservedTestEmail } from "@/lib/validation"

const FROM = "Morecedont <noreply@morecedont.online>"

// Se crea al primer envío: sin RESEND_API_KEY el constructor lanza, y no tiene
// que romper la carga de las actions que importan este módulo.
let client: Resend | null = null
function resend(): Resend {
  client ??= new Resend(process.env.RESEND_API_KEY)
  return client
}

// En desarrollo, los correos de prueba (dominios reservados como local.test)
// no se mandan: el link se muestra en la consola del servidor.
function isLocalTestAddress(to: string): boolean {
  return process.env.NODE_ENV !== "production" && isReservedTestEmail(to)
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

function renderWelcomeHtml(vars: {
  doctorName: string
  specialty: string
  loginUrl: string
}): string {
  const template = fs.readFileSync(
    path.join(process.cwd(), "emails", "welcome_email.html"),
    "utf-8"
  )
  return template
    .replace(/\{\{doctor_name\}\}/g, vars.doctorName)
    .replace(/\{\{specialty\}\}/g, vars.specialty)
    .replace(/\{\{login_url\}\}/g, vars.loginUrl)
    .replace(/\{\{unsubscribe_url\}\}/g, vars.loginUrl)
}

export async function sendWelcomeEmail(opts: {
  to: string
  doctorName: string
  specialty: string
  loginUrl: string
}): Promise<void> {
  const html = renderWelcomeHtml(opts)

  const { error } = await resend().emails.send({
    from: FROM,
    to: [opts.to],
    subject: "Bienvenido a Morecedont — tu cuenta está activa",
    html,
  })

  if (error) throw new Error(error.message)
}

// Mails de la cuenta (verificación, recuperación). HTML simple con estilos en
// línea, con los colores de la plantilla de bienvenida.
function renderAccountEmail(opts: {
  title: string
  paragraphs: string[]
  cta?: { label: string; url: string }
  code?: string
  footnote: string
}): string {
  const p = opts.paragraphs
    .map((t) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#171c23;">${escapeHtml(t)}</p>`)
    .join("")
  const cta = opts.cta
    ? `<p style="margin:24px 0;"><a href="${escapeHtml(opts.cta.url)}" style="display:inline-block;background:#224bdd;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 24px;border-radius:8px;">${escapeHtml(opts.cta.label)}</a></p>
       <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#747687;">Si el botón no funciona, copia este enlace en el navegador:<br><span style="color:#224bdd;word-break:break-all;">${escapeHtml(opts.cta.url)}</span></p>`
    : ""
  const code = opts.code
    ? `<p style="margin:24px 0;font-family:Manrope,Arial,sans-serif;font-size:32px;font-weight:800;letter-spacing:8px;color:#224bdd;">${escapeHtml(opts.code)}</p>`
    : ""
  return `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#eaeef9;font-family:Inter,Arial,sans-serif;">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px;">
<p style="margin:0 0 24px;font-family:Manrope,Arial,sans-serif;font-weight:800;font-size:20px;color:#224bdd;">Morecedont</p>
<h1 style="margin:0 0 16px;font-family:Manrope,Arial,sans-serif;font-size:22px;color:#171c23;">${escapeHtml(opts.title)}</h1>
${p}${code}${cta}
<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#747687;">${escapeHtml(opts.footnote)}</p>
</div></body></html>`
}

async function sendAccountEmail(to: string, subject: string, html: string, link?: string) {
  if (isLocalTestAddress(to)) {
    console.info(`[email local] ${subject} → ${to}${link ? `\n  ${link}` : ""}`)
    return
  }
  const { error } = await resend().emails.send({ from: FROM, to: [to], subject, html })
  if (error) throw new Error(error.message)
}

export async function sendVerificationCodeEmail(opts: { to: string; code: string }) {
  const html = renderAccountEmail({
    title: "Tu código de verificación",
    paragraphs: [
      "Para terminar tu registro en Morecedont, escribe este código en la pantalla de verificación:",
    ],
    code: opts.code,
    footnote: "El código vence en 10 minutos. Si no te registraste en Morecedont, ignora este mensaje.",
  })
  await sendAccountEmail(opts.to, `${opts.code} es tu código de Morecedont`, html, `código ${opts.code}`)
}

export async function sendPasswordResetEmail(opts: { to: string; name: string; url: string }) {
  const html = renderAccountEmail({
    title: "Restablece tu contraseña",
    paragraphs: [
      `Hola, ${opts.name}.`,
      "Recibimos un pedido para restablecer la contraseña de tu cuenta de Morecedont.",
    ],
    cta: { label: "Elegir una contraseña nueva", url: opts.url },
    footnote: "El enlace vence en 1 hora y sirve una sola vez. Si no lo pediste, ignora este mensaje: tu contraseña no cambia.",
  })
  await sendAccountEmail(opts.to, "Restablece tu contraseña de Morecedont", html, opts.url)
}

// Un admin rechazó la solicitud de acceso. El motivo va solo si el admin lo escribió.
export async function sendRejectionEmail(opts: { to: string; name: string; reason?: string | null; loginUrl: string }) {
  const html = renderAccountEmail({
    title: "Tu solicitud no fue aprobada",
    paragraphs: [
      `Hola, ${opts.name}.`,
      "Revisamos tu solicitud de acceso a Morecedont y por ahora no la pudimos aprobar.",
      ...(opts.reason ? [`Motivo: ${opts.reason}`] : []),
    ],
    cta: { label: "Ver mi solicitud", url: opts.loginUrl },
    footnote: "Recibes este correo porque solicitaste una cuenta en Morecedont con esta dirección.",
  })
  await sendAccountEmail(opts.to, "Tu solicitud en Morecedont no fue aprobada", html, opts.loginUrl)
}

// Un admin suspendió la cuenta: no puede entrar hasta que la reactiven.
export async function sendSuspensionEmail(opts: { to: string; name: string; reason?: string | null; supportUrl: string }) {
  const html = renderAccountEmail({
    title: "Tu cuenta está suspendida",
    paragraphs: [
      `Hola, ${opts.name}.`,
      "Un administrador suspendió tu cuenta de Morecedont. Mientras esté suspendida no puedes entrar ni ver pacientes. Cerramos todas tus sesiones abiertas.",
      ...(opts.reason ? [`Motivo: ${opts.reason}`] : []),
      "Si crees que es un error, escríbenos a soporte@morecedont.online.",
    ],
    cta: { label: "Escribir a soporte", url: opts.supportUrl },
    footnote: "Recibes este correo porque tienes una cuenta en Morecedont con esta dirección.",
  })
  await sendAccountEmail(opts.to, "Tu cuenta de Morecedont está suspendida", html, opts.supportUrl)
}

// Un admin reactivó la cuenta suspendida.
export async function sendReactivationEmail(opts: { to: string; name: string; loginUrl: string }) {
  const html = renderAccountEmail({
    title: "Tu cuenta está activa de nuevo",
    paragraphs: [
      `Hola, ${opts.name}.`,
      "Un administrador reactivó tu cuenta de Morecedont. Ya puedes entrar con tu contraseña y el código de tu app de autenticación.",
    ],
    cta: { label: "Iniciar sesión", url: opts.loginUrl },
    footnote: "Recibes este correo porque tienes una cuenta en Morecedont con esta dirección.",
  })
  await sendAccountEmail(opts.to, "Tu cuenta de Morecedont está activa de nuevo", html, opts.loginUrl)
}

// Aviso de seguridad a un admin: una cuenta se bloqueó por códigos 2FA incorrectos
// o superó el límite de intentos de login. Sin datos clínicos.
export async function sendSecurityAlertEmail(opts: {
  to: string
  adminName: string
  kind: "two_factor_locked" | "login_limit"
  accountName: string
  accountEmail: string
  ip: string | null
  adminUrl: string
}) {
  const what =
    opts.kind === "two_factor_locked"
      ? "se bloqueó 15 minutos por 10 códigos de verificación incorrectos seguidos. Quien lo intentó ya tenía la contraseña."
      : "superó el límite de intentos de inicio de sesión (8 contraseñas incorrectas en 15 minutos)."
  const html = renderAccountEmail({
    title: "Alerta de seguridad en Morecedont",
    paragraphs: [
      `Hola, ${opts.adminName}.`,
      `La cuenta de ${opts.accountName} (${opts.accountEmail}) ${what}`,
      ...(opts.ip ? [`Los intentos vinieron de la IP ${opts.ip}.`] : []),
      "Si la persona no fue, llámala a su teléfono. Puedes reiniciar su verificación o suspender la cuenta desde Solicitudes.",
    ],
    cta: { label: "Ir a Solicitudes", url: opts.adminUrl },
    footnote: "Recibes este correo porque eres administrador de Morecedont. Como mucho llega un aviso por cuenta cada hora.",
  })
  const subject =
    opts.kind === "two_factor_locked"
      ? "Alerta: una cuenta se bloqueó por códigos incorrectos"
      : "Alerta: una cuenta superó el límite de intentos de inicio de sesión"
  await sendAccountEmail(opts.to, subject, html, opts.adminUrl)
}

// Alguien intentó registrarse con un correo que ya tiene cuenta. El formulario
// responde igual que con un correo nuevo; el aviso le llega solo al dueño.
export async function sendExistingAccountEmail(opts: { to: string; name: string; loginUrl: string; resetUrl: string }) {
  const html = renderAccountEmail({
    title: "Ya tienes una cuenta",
    paragraphs: [
      `Hola, ${opts.name}.`,
      "Alguien intentó crear una cuenta de Morecedont con este correo, pero ya está registrado.",
      `Si fuiste tú, inicia sesión. Si no recuerdas tu contraseña, puedes restablecerla aquí: ${opts.resetUrl}`,
    ],
    cta: { label: "Iniciar sesión", url: opts.loginUrl },
    footnote: "Si no fuiste tú, ignora este mensaje: tu cuenta no cambió.",
  })
  await sendAccountEmail(opts.to, "Ya tienes una cuenta en Morecedont", html, opts.loginUrl)
}

// Un admin reinició la verificación en dos pasos (la persona perdió el teléfono).
// Si no lo pidió, tiene que saberlo: alguien con su contraseña podría configurarla.
export async function sendTwoFactorResetEmail(opts: { to: string; name: string; loginUrl: string }) {
  const html = renderAccountEmail({
    title: "Reiniciamos tu verificación en dos pasos",
    paragraphs: [
      `Hola, ${opts.name}.`,
      "Un administrador de Morecedont reinició la verificación en dos pasos de tu cuenta y cerró tus sesiones abiertas.",
      "La próxima vez que inicies sesión vas a configurarla de nuevo con tu app de autenticación.",
    ],
    cta: { label: "Iniciar sesión", url: opts.loginUrl },
    footnote: "Si no pediste este cambio, escríbenos de inmediato y cambia tu contraseña.",
  })
  await sendAccountEmail(opts.to, "Se reinició tu verificación en dos pasos en Morecedont", html, opts.loginUrl)
}

const TWO_FACTOR_CHANGE_TEXT = {
  enabled: {
    subject: "Activaste la verificación en dos pasos en Morecedont",
    title: "Activaste la verificación en dos pasos",
    body: "Tu cuenta de Morecedont ahora pide un código de tu app de autenticación al iniciar sesión.",
  },
  backup_codes: {
    subject: "Generaste códigos de respaldo nuevos en Morecedont",
    title: "Generaste códigos de respaldo nuevos",
    body: "Los códigos de respaldo anteriores de tu cuenta de Morecedont ya no sirven. Guarda los nuevos en un lugar seguro.",
  },
  restarted: {
    subject: "Se borró tu verificación en dos pasos en Morecedont",
    title: "Se borró tu verificación en dos pasos",
    body: "Se borró la configuración de la verificación en dos pasos de tu cuenta para cambiar de app o de teléfono. Hasta que la configures de nuevo no puedes usar Morecedont.",
  },
} as const

// Aviso al dueño de la cuenta cada vez que cambia su 2FA. Si no fue la persona,
// alguien tiene su contraseña y su sesión.
export async function sendTwoFactorChangedEmail(opts: {
  to: string
  name: string
  change: keyof typeof TWO_FACTOR_CHANGE_TEXT
  profileUrl: string
}) {
  const text = TWO_FACTOR_CHANGE_TEXT[opts.change]
  const html = renderAccountEmail({
    title: text.title,
    paragraphs: [`Hola, ${opts.name}.`, text.body],
    cta: { label: "Ver mi perfil", url: opts.profileUrl },
    footnote: "Si no fuiste tú, cambia tu contraseña de inmediato y escríbenos.",
  })
  await sendAccountEmail(opts.to, text.subject, html, opts.profileUrl)
}

// Avisos de citas (agendada, cambiada, cancelada). El contenido lo arma
// buildAppointmentNotice; aquí solo se manda, con el .ics adjunto si va.
export async function sendAppointmentEmail(opts: {
  to: string
  subject: string
  html: string
  text: string
  ics?: { method: "REQUEST" | "CANCEL"; content: string } | null
}): Promise<void> {
  if (isLocalTestAddress(opts.to)) {
    console.info(`[email local] ${opts.subject} → ${opts.to}${opts.ics ? ` (con cita.ics, ${opts.ics.method})` : ""}`)
    return
  }
  const { error } = await resend().emails.send({
    from: FROM,
    to: [opts.to],
    subject: opts.subject,
    html: opts.html,
    text: opts.text,
    attachments: opts.ics
      ? [
          {
            filename: opts.ics.method === "CANCEL" ? "cita-cancelada.ics" : "cita.ics",
            content: Buffer.from(opts.ics.content, "utf-8"),
            contentType: `text/calendar; charset=utf-8; method=${opts.ics.method}`,
          },
        ]
      : undefined,
  })
  if (error) throw new Error(error.message)
}
