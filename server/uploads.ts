// Upload e download de anexos do chat, armazenados em disco local.
//
// O arquivo é enviado como corpo bruto (Content-Type: application/octet-stream)
// com os metadados em cabeçalhos, para não depender de multipart nem de
// bibliotecas extras. O nome original vai em `x-file-name` codificado com
// encodeURIComponent, porque cabeçalhos HTTP não aceitam acentuação direta.

import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { createAttachment, getAttachment, isConversationParticipant } from "./db";
import { resolveRequestUser } from "./_core/context";

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_FILE_MB = Math.round(MAX_FILE_BYTES / (1024 * 1024));

// Extensão -> tipo canônico. O tipo servido vem sempre daqui, nunca do cliente,
// para que um arquivo não seja interpretado como algo que ele não é.
const ALLOWED_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
};

export const ACCEPTED_EXTENSIONS = Object.keys(ALLOWED_TYPES);

// Imagens de perfil: ficam em uploads/avatars e são servidas por /api/avatars.
// O tipo servido vem sempre da extensão, nunca do cliente.
const AVATAR_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

export const AVATAR_URL_PREFIX = "/api/avatars/";
const AVATAR_DIR = "avatars";
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const MAX_AVATAR_MB = Math.round(MAX_AVATAR_BYTES / (1024 * 1024));
const AVATAR_FILE_PATTERN = /^[0-9a-f-]{36}\.(png|jpe?g|webp|gif)$/i;

// Anexos de e-mail: ficam em uploads/email/<usuario>/<uuid>.<ext>. O token
// devolvido ao cliente carrega o id do autor, para que só ele possa anexá-lo.
const EMAIL_DIR = "email";
const EMAIL_TOKEN_PATTERN = /^\d+\/[0-9a-f-]{36}\.[a-z0-9]+$/i;
const MAX_EMAIL_BYTES = 10 * 1024 * 1024;
const MAX_EMAIL_MB = Math.round(MAX_EMAIL_BYTES / (1024 * 1024));

export function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName).replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return base.slice(0, 200) || "arquivo";
}

function resolveStoredFile(storageKey: string): string | null {
  const absolute = path.resolve(UPLOAD_ROOT, storageKey);
  if (absolute !== UPLOAD_ROOT && !absolute.startsWith(UPLOAD_ROOT + path.sep)) return null;
  return absolute;
}

async function requireUser(req: Request, res: Response) {
  const user = await resolveRequestUser(req);
  if (!user) {
    res.status(401).json({ error: "Sessão não autenticada." });
    return null;
  }
  return user;
}

async function handleUpload(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return;

  const conversationId = Number(req.header("x-conversation-id"));
  if (!Number.isInteger(conversationId) || conversationId <= 0) {
    res.status(400).json({ error: "Conversa inválida." });
    return;
  }
  if (!(await isConversationParticipant(conversationId, user.id))) {
    res.status(403).json({ error: "Você não participa desta conversa." });
    return;
  }

  const body = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    res.status(400).json({ error: "Arquivo vazio." });
    return;
  }
  if (body.length > MAX_FILE_BYTES) {
    res.status(413).json({ error: `Arquivo maior que ${MAX_FILE_MB} MB.` });
    return;
  }

  let declaredName = "arquivo";
  try {
    const header = req.header("x-file-name");
    if (header) declaredName = decodeURIComponent(header);
  } catch {
    res.status(400).json({ error: "Nome do arquivo inválido." });
    return;
  }

  const fileName = sanitizeFileName(declaredName);
  const extension = path.extname(fileName).slice(1).toLowerCase();
  const mimeType = ALLOWED_TYPES[extension];
  if (!mimeType) {
    res.status(415).json({ error: `Tipo de arquivo não permitido. Aceitos: ${ACCEPTED_EXTENSIONS.join(", ")}.` });
    return;
  }

  const storageKey = `${conversationId}/${randomUUID()}.${extension}`;
  const absolute = resolveStoredFile(storageKey);
  if (!absolute) {
    res.status(400).json({ error: "Nome de arquivo inválido." });
    return;
  }

  try {
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, body);
  } catch (error) {
    console.error("[Uploads] Falha ao gravar arquivo:", error);
    res.status(500).json({ error: "Não foi possível salvar o arquivo." });
    return;
  }

  const attachmentId = await createAttachment({
    conversationId,
    uploaderId: user.id,
    fileName,
    mimeType,
    size: body.length,
    storageKey,
  });

  if (attachmentId === null) {
    await fs.rm(absolute, { force: true });
    res.status(500).json({ error: "Banco de dados indisponível." });
    return;
  }

  res.status(201).json({ id: attachmentId, fileName, mimeType, size: body.length, url: `/api/uploads/${attachmentId}` });
}

async function handleDownload(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return;

  const attachmentId = Number(req.params.attachmentId);
  if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
    res.status(400).json({ error: "Anexo inválido." });
    return;
  }

  const attachment = await getAttachment(attachmentId);
  if (!attachment) {
    res.status(404).json({ error: "Anexo não encontrado." });
    return;
  }

  const allowed =
    attachment.uploaderId === user.id ||
    (await isConversationParticipant(attachment.conversationId, user.id));
  if (!allowed) {
    res.status(403).json({ error: "Sem acesso a este anexo." });
    return;
  }

  const absolute = resolveStoredFile(attachment.storageKey);
  if (!absolute) {
    res.status(500).json({ error: "Caminho de arquivo inválido." });
    return;
  }

  const isImage = attachment.mimeType.startsWith("image/");
  const disposition = isImage
    ? "inline"
    : `attachment; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`;

  res.sendFile(absolute, {
    headers: {
      "Content-Type": attachment.mimeType,
      "Content-Disposition": disposition,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  }, error => {
    if (!error || res.headersSent) return;
    console.error("[Uploads] Falha ao servir arquivo:", error);
    res.status(404).json({ error: "Arquivo não encontrado no servidor." });
  });
}

// Recebe a imagem de perfil e devolve a URL interna para gravá-la no usuário.
async function handleAvatarUpload(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return;

  const body = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    res.status(400).json({ error: "Arquivo vazio." });
    return;
  }
  if (body.length > MAX_AVATAR_BYTES) {
    res.status(413).json({ error: `Imagem maior que ${MAX_AVATAR_MB} MB.` });
    return;
  }

  let declaredName = "avatar";
  try {
    const header = req.header("x-file-name");
    if (header) declaredName = decodeURIComponent(header);
  } catch {
    res.status(400).json({ error: "Nome do arquivo inválido." });
    return;
  }

  const extension = path.extname(sanitizeFileName(declaredName)).slice(1).toLowerCase();
  if (!AVATAR_TYPES[extension]) {
    res.status(415).json({ error: "Envie uma imagem PNG, JPG, WEBP ou GIF." });
    return;
  }

  const fileName = `${randomUUID()}.${extension}`;
  const absolute = resolveStoredFile(`${AVATAR_DIR}/${fileName}`);
  if (!absolute) {
    res.status(400).json({ error: "Nome de arquivo inválido." });
    return;
  }

  try {
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, body);
  } catch (error) {
    console.error("[Uploads] Falha ao gravar imagem de perfil:", error);
    res.status(500).json({ error: "Não foi possível salvar a imagem." });
    return;
  }

  res.status(201).json({ url: `${AVATAR_URL_PREFIX}${fileName}` });
}

async function handleAvatarDownload(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return;

  const fileName = String(req.params.fileName);
  if (!AVATAR_FILE_PATTERN.test(fileName)) {
    res.status(400).json({ error: "Imagem inválida." });
    return;
  }

  const absolute = resolveStoredFile(`${AVATAR_DIR}/${fileName}`);
  if (!absolute) {
    res.status(400).json({ error: "Caminho de arquivo inválido." });
    return;
  }

  const extension = path.extname(fileName).slice(1).toLowerCase();
  res.sendFile(absolute, {
    headers: {
      "Content-Type": AVATAR_TYPES[extension],
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  }, error => {
    if (!error || res.headersSent) return;
    res.status(404).json({ error: "Imagem não encontrada no servidor." });
  });
}

// Recebe um anexo de e-mail e devolve um token temporário que será enviado
// junto com o e-mail (o arquivo é lido do disco apenas no momento do envio).
async function handleEmailAttachmentUpload(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return;

  const body = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    res.status(400).json({ error: "Arquivo vazio." });
    return;
  }
  if (body.length > MAX_EMAIL_BYTES) {
    res.status(413).json({ error: `Arquivo maior que ${MAX_EMAIL_MB} MB.` });
    return;
  }

  let declaredName = "arquivo";
  try {
    const header = req.header("x-file-name");
    if (header) declaredName = decodeURIComponent(header);
  } catch {
    res.status(400).json({ error: "Nome do arquivo inválido." });
    return;
  }

  const fileName = sanitizeFileName(declaredName);
  const extension = path.extname(fileName).slice(1).toLowerCase();
  const mimeType = ALLOWED_TYPES[extension];
  if (!mimeType) {
    res.status(415).json({ error: `Tipo de arquivo não permitido. Aceitos: ${ACCEPTED_EXTENSIONS.join(", ")}.` });
    return;
  }

  const token = `${user.id}/${randomUUID()}.${extension}`;
  const absolute = resolveStoredFile(`${EMAIL_DIR}/${token}`);
  if (!absolute) {
    res.status(400).json({ error: "Nome de arquivo inválido." });
    return;
  }

  try {
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    await fs.writeFile(absolute, body);
  } catch (error) {
    console.error("[Uploads] Falha ao gravar anexo de e-mail:", error);
    res.status(500).json({ error: "Não foi possível salvar o arquivo." });
    return;
  }

  res.status(201).json({ token, fileName, mimeType, size: body.length });
}

// Lê um anexo de e-mail previamente enviado. O token precisa pertencer ao
// próprio usuário, garantindo que ninguém anexe arquivo de outra pessoa.
export async function readEmailAttachment(
  token: string,
  userId: number
): Promise<{ mimeType: string; content: Buffer } | null> {
  if (!EMAIL_TOKEN_PATTERN.test(token) || !token.startsWith(`${userId}/`)) return null;
  const extension = path.extname(token).slice(1).toLowerCase();
  const mimeType = ALLOWED_TYPES[extension];
  if (!mimeType) return null;
  const absolute = resolveStoredFile(`${EMAIL_DIR}/${token}`);
  if (!absolute) return null;
  try {
    const content = await fs.readFile(absolute);
    return { mimeType, content };
  } catch {
    return null;
  }
}

function handleBodyError(limitMb: number) {
  return (error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (!error) {
      next();
      return;
    }
    if ((error as { type?: string }).type === "entity.too.large") {
      res.status(413).json({ error: `Arquivo maior que ${limitMb} MB.` });
      return;
    }
    next(error);
  };
}

export function registerUploadRoutes(app: Express) {
  app.post(
    "/api/uploads",
    express.raw({ type: () => true, limit: MAX_FILE_BYTES + 1024 }),
    handleUpload,
    handleBodyError(MAX_FILE_MB)
  );
  app.get("/api/uploads/:attachmentId", handleDownload);
  app.post(
    "/api/avatars",
    express.raw({ type: () => true, limit: MAX_AVATAR_BYTES + 1024 }),
    handleAvatarUpload,
    handleBodyError(MAX_AVATAR_MB)
  );
  app.get("/api/avatars/:fileName", handleAvatarDownload);
  app.post(
    "/api/email-attachments",
    express.raw({ type: () => true, limit: MAX_EMAIL_BYTES + 1024 }),
    handleEmailAttachmentUpload,
    handleBodyError(MAX_EMAIL_MB)
  );
}
