import { config } from "dotenv";
import { isLocalAuthEnabled as isLocalAuthEnabledForEnvironment } from "@shared/authMode";

// Carrega o ambiente antes de ler qualquer variável abaixo. O Vite já usa
// `.env.local` para o cliente, então o servidor precisa ler o mesmo arquivo:
// sem isso DEV_AUTH_ENABLED/DATABASE_URL/JWT_SECRET ficam indefinidos e o login
// local falha silenciosamente. Variáveis já definidas no processo não são
// sobrescritas, então `.env.local` tem precedência sobre `.env`.
config({ path: [".env.local", ".env"] });

export const isLocalAuthEnabled = () =>
  isLocalAuthEnabledForEnvironment(process.env.NODE_ENV, process.env.DEV_AUTH_ENABLED);

export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  devAuthEnabled: isLocalAuthEnabled(),
  // Credenciais do primeiro administrador, criadas apenas quando o banco ainda
  // não tem nenhuma conta com senha. Depois disso o login usa os usuários do banco.
  initialAdminEmail: (process.env.INITIAL_ADMIN_EMAIL ?? "").trim().toLowerCase(),
  initialAdminPassword: process.env.INITIAL_ADMIN_PASSWORD ?? "",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  // Envio de e-mail (SMTP). Por padrão aponta para o Gmail/Google Workspace.
  // O Gmail exige uma "senha de app" em SMTP_PASS (com verificação em duas etapas).
  smtpHost: (process.env.SMTP_HOST ?? "smtp.gmail.com").trim(),
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpUser: (process.env.SMTP_USER ?? "").trim(),
  // A "senha de app" do Gmail costuma vir em 4 blocos com espaços; o Gmail
  // aceita com ou sem eles, então os removemos para evitar erro de login.
  smtpPass: (process.env.SMTP_PASS ?? "").replace(/\s+/g, ""),
  smtpFrom: (process.env.SMTP_FROM ?? process.env.SMTP_USER ?? "").trim(),
};
