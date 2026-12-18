// Semeia o primeiro administrador quando o banco ainda não tem nenhuma conta
// com senha. Roda na inicialização do servidor. Depois que existir pelo menos
// um acesso, nada é criado — os usuários passam a ser gerenciados no banco.

import { createLocalUser, getDb, hasUserWithPassword } from "../db";
import { ENV } from "./env";
import { hashPassword } from "./password";

export async function ensureInitialAdmin(): Promise<void> {
  try {
    const db = await getDb();
    if (!db) return;
    if (await hasUserWithPassword()) return;

    const email = ENV.initialAdminEmail;
    const password = ENV.initialAdminPassword;
    if (!email || !password) {
      console.warn(
        "[Bootstrap] Nenhum administrador inicial configurado. Defina INITIAL_ADMIN_EMAIL e INITIAL_ADMIN_PASSWORD para criar o primeiro acesso."
      );
      return;
    }

    await createLocalUser({
      openId: email,
      name: "Administrador",
      email,
      passwordHash: hashPassword(password),
      role: "admin",
    });
    console.log(`[Bootstrap] Administrador inicial criado: ${email}`);
  } catch (error) {
    console.error("[Bootstrap] Falha ao criar administrador inicial:", error);
  }
}
