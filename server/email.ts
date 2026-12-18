import nodemailer, { type Transporter } from "nodemailer";
import { ENV } from "./_core/env";

let _transporter: Transporter | null = null;

// O envio só funciona quando usuário e senha do SMTP estão configurados.
// Sem isso, as rotas devolvem um aviso claro em vez de falhar silenciosamente.
export function isEmailConfigured(): boolean {
  return Boolean(ENV.smtpUser && ENV.smtpPass);
}

function getTransporter(): Transporter {
  if (!_transporter) {
    _transporter = nodemailer.createTransport({
      host: ENV.smtpHost,
      port: ENV.smtpPort,
      // Porta 465 usa conexão segura; 587/25 usam STARTTLS.
      secure: ENV.smtpPort === 465,
      auth: { user: ENV.smtpUser, pass: ENV.smtpPass },
    });
  }
  return _transporter;
}

export async function sendEmail(input: {
  to: string[];
  subject: string;
  text: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}): Promise<void> {
  if (!isEmailConfigured()) throw new Error("O envio de e-mail não está configurado no servidor.");
  const recipients = input.to.filter(Boolean);
  if (!recipients.length) throw new Error("Nenhum destinatário válido para o e-mail.");
  await getTransporter().sendMail({
    from: ENV.smtpFrom,
    to: recipients.join(", "),
    subject: input.subject,
    text: input.text,
    attachments: input.attachments?.length ? input.attachments : undefined,
  });
}
