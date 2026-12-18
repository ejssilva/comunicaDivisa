// Hash e verificação de senhas usando scrypt do Node (sem dependências extras).
//
// O formato armazenado é `scrypt:<salt hex>:<hash hex>`. Guardar o salt junto do
// hash permite verificar a senha sem nenhum outro segredo no banco.

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const SCHEME = "scrypt";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `${SCHEME}:${salt}:${derived}`;
}

export function verifyPassword(
  password: string,
  stored: string | null | undefined
): boolean {
  if (!stored) return false;
  const [scheme, salt, hash] = stored.split(":");
  if (scheme !== SCHEME || !salt || !hash) return false;

  const expected = Buffer.from(hash, "hex");
  const derived = scryptSync(password, salt, KEY_LENGTH);
  if (expected.length !== derived.length) return false;

  // Comparação em tempo constante para não vazar informação por timing.
  return timingSafeEqual(expected, derived);
}
