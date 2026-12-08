import nodemailer from "nodemailer";

// Sends email through SMTP when SMTP_HOST is configured.
// Without SMTP settings (local development) the message is printed to the server console instead.
let transporter = null;
function getTransporter() {
  if (transporter || !process.env.SMTP_HOST) return transporter;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || "false") === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
  });
  return transporter;
}

export async function sendMail({ to, subject, text, html }) {
  const t = getTransporter();
  if (!t) {
    console.log(`\n[mail:dev] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return { dev: true };
  }
  await t.sendMail({ from: process.env.MAIL_FROM || "ApnaKart <no-reply@apnakart.local>", to, subject, text, html });
  return { dev: false };
}
