// Sending email (used for the parent PIN reset code).
// Set ONE of these in .env:
//   Resend:  RESEND_API_KEY=re_...           MAIL_FROM="KIDSTube <noreply@your-domain.com>"
//   SMTP:    SMTP_HOST=smtp.gmail.com SMTP_PORT=465 SMTP_USER=you@gmail.com SMTP_PASS=<app password>
//            MAIL_FROM is optional with SMTP (defaults to SMTP_USER).
// For local testing only: MAIL_DEV_LOG=1 prints the email in the server log instead of sending it.
import nodemailer, { type Transporter } from 'nodemailer'

export type Mail = { to: string; subject: string; text: string; html: string }

export const mailConfigured = () =>
  Boolean(process.env.RESEND_API_KEY || process.env.SMTP_HOST || process.env.MAIL_DEV_LOG === '1')

let transport: Transporter | null = null
const smtp = () => {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT ?? 465)
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    })
  }
  return transport
}

export async function sendMail(mail: Mail) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'KIDSTube <onboarding@resend.dev>'
  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, ...mail }),
    })
    if (!res.ok) throw new Error(`Resend refused the email (${res.status}): ${(await res.text()).slice(0, 300)}`)
    return
  }
  if (process.env.SMTP_HOST) {
    await smtp().sendMail({ from, ...mail })
    return
  }
  if (process.env.MAIL_DEV_LOG === '1') {
    console.log(`[mail:dev] to=${mail.to} subject=${mail.subject}\n${mail.text}`)
    return
  }
  throw new Error('Email is not set up on the server.')
}
