import "server-only"

// Envío de códigos de verificación por WhatsApp con la API de WhatsApp Cloud (Meta).
// Usa una plantilla de categoría "Autenticación" aprobada en WhatsApp Manager, con
// el código como parámetro del cuerpo y del botón "Copiar código".
//
// Variables de entorno:
//   WHATSAPP_ACCESS_TOKEN     token de un usuario del sistema con permiso whatsapp_business_messaging
//   WHATSAPP_PHONE_NUMBER_ID  id del número que envía (no el número en sí)
//   WHATSAPP_OTP_TEMPLATE     nombre de la plantilla (por defecto "codigo_verificacion")
//   WHATSAPP_TEMPLATE_LANG    idioma de la plantilla (por defecto "es")
//   WHATSAPP_API_VERSION      versión de la Graph API (por defecto "v23.0")
//
// Sin configurar: en desarrollo el código se muestra en la consola del servidor;
// en producción el envío falla con un error claro.

function config() {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  if (!token || !phoneNumberId) return null
  return {
    token,
    phoneNumberId,
    template: process.env.WHATSAPP_OTP_TEMPLATE || "codigo_verificacion",
    lang: process.env.WHATSAPP_TEMPLATE_LANG || "es",
    version: process.env.WHATSAPP_API_VERSION || "v23.0",
  }
}

/** Manda el código a un teléfono en formato E.164 (+584121234567). */
export async function sendWhatsAppCode(phoneE164: string, code: string): Promise<void> {
  const cfg = config()
  if (!cfg) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[whatsapp local] código ${code} → ${phoneE164}`)
      return
    }
    throw new Error("WhatsApp no está configurado (WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID)")
  }

  const res = await fetch(
    `https://graph.facebook.com/${cfg.version}/${cfg.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phoneE164.replace(/^\+/, ""),
        type: "template",
        template: {
          name: cfg.template,
          language: { code: cfg.lang },
          components: [
            { type: "body", parameters: [{ type: "text", text: code }] },
            {
              type: "button",
              sub_type: "url",
              index: "0",
              parameters: [{ type: "text", text: code }],
            },
          ],
        },
      }),
      signal: AbortSignal.timeout(10_000),
    }
  )

  if (!res.ok) {
    // El cuerpo trae el código de error de Meta; no incluye el código enviado.
    const body = await res.text().catch(() => "")
    throw new Error(`WhatsApp respondió ${res.status}: ${body.slice(0, 300)}`)
  }
}
