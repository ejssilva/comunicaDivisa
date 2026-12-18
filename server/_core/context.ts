import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { sdk } from "./sdk";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

// Resolve o usuário a partir da sessão (cookie `app_session_id` assinado em JWT,
// com fallback para o header Authorization). Sem sessão válida devolve null, o
// que faz o app abrir na tela de login.
export async function resolveRequestUser(
  req: CreateExpressContextOptions["req"]
): Promise<User | null> {
  try {
    const user = await sdk.authenticateRequest(req);
    if (!user) return null;
    // Nunca expõe o hash da senha para o cliente (o próprio usuário incluído).
    const { passwordHash: _passwordHash, ...safeUser } = user;
    return safeUser as User;
  } catch {
    // Autenticação é opcional para procedimentos públicos.
    return null;
  }
}

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  return {
    req: opts.req,
    res: opts.res,
    user: await resolveRequestUser(opts.req),
  };
}
