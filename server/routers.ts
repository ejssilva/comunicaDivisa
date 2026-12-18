import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import {
  conversationParticipants,
  conversations,
  departments,
  notifications,
  meetingParticipants,
  meetings,
  messages,
  users,
} from "../drizzle/schema";
import {
  attachToMessage,
  createLocalUser,
  createNotifications,
  getConversationParticipants,
  getDb,
  getUserByEmailForAuth,
  listAttachmentsForMessages,
  listDepartments,
  listNotificationsForUser,
  listUsersForAdmin,
  getMeetingParticipants,
  getUserProfile,
  isConversationParticipant,
  isMeetingParticipant,
  listConversationsForUser,
  listDirectoryUsers,
  listMeetingsForUser,
  listMessages,
  markConversationRead,
  upsertUser,
} from "./db";
import { getSessionCookieOptions } from "./_core/cookies";
import { hashPassword, verifyPassword } from "./_core/password";
import { sdk } from "./_core/sdk";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { AVATAR_URL_PREFIX, readEmailAttachment, sanitizeFileName } from "./uploads";
import { isEmailConfigured, sendEmail } from "./email";

const participantIds = z.array(z.number().int().positive()).max(100);
// Link da chamada de vídeo (Google Meet, Zoom...). Aceita o endereço sem
// "https://" e completa o protocolo automaticamente.
const meetingUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform(value => {
    const raw = value?.trim();
    if (!raw) return null;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      return new URL(normalized).toString();
    } catch {
      return raw;
    }
  })
  .refine(value => value === null || /^https?:\/\//i.test(value), "Informe um link de chamada válido.");
// URL de imagem de perfil gerada pelo upload interno (/api/avatars/<arquivo>).
const avatarUrl = z
  .string()
  .trim()
  .startsWith(AVATAR_URL_PREFIX, "Imagem de perfil inválida.")
  .regex(/^\/api\/avatars\/[0-9a-f-]{36}\.(png|jpe?g|webp|gif)$/i, "Imagem de perfil inválida.")
  .nullable()
  .optional();
const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN", message: "Apenas administradores podem acessar esta área." });
  return next();
});
const ensureDb = async () => {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco de dados indisponível." });
  return db;
};

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    login: publicProcedure
      .input(z.object({ email: z.string().trim().toLowerCase().min(3).max(320), password: z.string().min(1).max(200) }))
      .mutation(async ({ ctx, input }) => {
        const db = await ensureDb();
        const user = await getUserByEmailForAuth(input.email);
        if (!user || !user.isActive || !verifyPassword(input.password, user.passwordHash)) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "E-mail ou senha inválidos." });
        }
        await upsertUser({ openId: user.openId, lastSignedIn: new Date() });
        const displayName = user.name || user.email || "Servidor";
        const token = await sdk.createSessionToken(user.openId, { name: displayName });
        ctx.res.cookie(COOKIE_NAME, token, {
          ...getSessionCookieOptions(ctx.req),
          maxAge: ONE_YEAR_MS,
        });
        return { success: true } as const;
      }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  profile: router({ me: protectedProcedure.query(({ ctx }) => getUserProfile(ctx.user.id)) }),
  notification: router({
    list: protectedProcedure.query(({ ctx }) => listNotificationsForUser(ctx.user.id)),
    markRead: protectedProcedure.input(z.object({ notificationId: z.number().int().positive() })).mutation(async ({ ctx, input }) => { const db = await ensureDb(); await db.update((await import("../drizzle/schema")).notifications).set({ readAt: new Date() }).where(and(eq((await import("../drizzle/schema")).notifications.id, input.notificationId), eq((await import("../drizzle/schema")).notifications.userId, ctx.user.id))); return { success: true }; }),
  }),
  reminder: router({
    create: protectedProcedure.input(z.object({
      conversationId: z.number().int().positive(),
      body: z.string().trim().min(1).max(2000),
      deliverAt: z.coerce.date().optional(),
      onlyMe: z.boolean().optional(),
    })).mutation(async ({ ctx, input }) => {
      if (!(await isConversationParticipant(input.conversationId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      const people = await getConversationParticipants(input.conversationId);
      const targetIds = input.onlyMe ? [ctx.user.id] : people.map(item => item.user.id);
      if (targetIds.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Não há destinatários para este lembrete." });
      await createNotifications(targetIds.map(userId => ({ userId, title: "Lembrete", body: input.body, deliveryAt: input.deliverAt ?? null })));
      return { success: true, recipients: targetIds.length };
    }),
  }),
  admin: router({
    departments: adminProcedure.query(() => listDepartments()),
    users: adminProcedure.query(() => listUsersForAdmin()),
    createDepartment: adminProcedure.input(z.object({ name: z.string().trim().min(2).max(160) })).mutation(async ({ input }) => { const db = await ensureDb(); await db.insert(departments).values({ name: input.name }); return { success: true }; }),
    createUser: adminProcedure
      .input(z.object({
        name: z.string().trim().min(2, "Informe o nome completo.").max(160),
        email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(320),
        password: z.string().min(6, "A senha deve ter ao menos 6 caracteres.").max(200),
        role: z.enum(["user", "admin"]).default("user"),
        departmentId: z.number().int().positive().nullable().optional(),
        jobTitle: z.string().trim().max(160).optional(),
        avatarUrl,
      }))
      .mutation(async ({ input }) => {
        await ensureDb();
        if (await getUserByEmailForAuth(input.email)) {
          throw new TRPCError({ code: "CONFLICT", message: "Já existe um servidor com este e-mail." });
        }
        await createLocalUser({
          openId: input.email,
          name: input.name,
          email: input.email,
          passwordHash: hashPassword(input.password),
          role: input.role,
          departmentId: input.departmentId ?? null,
          jobTitle: input.jobTitle || null,
          avatarUrl: input.avatarUrl ?? null,
        });
        return { success: true } as const;
      }),
    updateUser: adminProcedure
      .input(z.object({
        userId: z.number().int().positive(),
        name: z.string().trim().min(2, "Informe o nome completo.").max(160).optional(),
        email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(320).optional(),
        password: z.string().min(6, "A senha deve ter ao menos 6 caracteres.").max(200).optional(),
        departmentId: z.number().int().positive().nullable(),
        jobTitle: z.string().trim().max(160).optional(),
        isActive: z.boolean(),
        role: z.enum(["user", "admin"]).optional(),
        avatarUrl,
      }))
      .mutation(async ({ input }) => {
        const db = await ensureDb();
        // O e-mail é usado para login, então precisa continuar único.
        if (input.email) {
          const existing = await getUserByEmailForAuth(input.email);
          if (existing && existing.id !== input.userId) {
            throw new TRPCError({ code: "CONFLICT", message: "Já existe um servidor com este e-mail." });
          }
        }
        await db.update(users).set({
          ...(input.name ? { name: input.name } : {}),
          ...(input.email ? { email: input.email } : {}),
          ...(input.password ? { passwordHash: hashPassword(input.password) } : {}),
          departmentId: input.departmentId,
          jobTitle: input.jobTitle || null,
          isActive: input.isActive ? 1 : 0,
          ...(input.role ? { role: input.role } : {}),
          ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl ?? null } : {}),
        }).where(eq(users.id, input.userId));
        return { success: true } as const;
      }),
  }),
  email: router({
    // Envia um e-mail (assunto + mensagem) para o e-mail institucional dos outros
    // participantes da conversa. Requer SMTP configurado no servidor.
    send: protectedProcedure
      .input(z.object({
        conversationId: z.number().int().positive(),
        subject: z.string().trim().min(1, "Informe o assunto.").max(200),
        body: z.string().trim().min(1, "Escreva a mensagem.").max(20000),
        attachments: z
          .array(z.object({ token: z.string().trim().max(120), fileName: z.string().trim().min(1).max(200) }))
          .max(5)
          .optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!(await isConversationParticipant(input.conversationId, ctx.user.id))) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        if (!isEmailConfigured()) {
          throw new TRPCError({ code: "PRECONDITION_FAILED", message: "O envio de e-mail não está configurado. Peça ao administrador para configurar o SMTP." });
        }
        const attachments: { filename: string; content: Buffer; contentType: string }[] = [];
        for (const item of input.attachments ?? []) {
          const file = await readEmailAttachment(item.token, ctx.user.id);
          if (!file) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "Não foi possível anexar um dos arquivos. Envie-o novamente." });
          }
          attachments.push({ filename: sanitizeFileName(item.fileName), content: file.content, contentType: file.mimeType });
        }
        const participants = await getConversationParticipants(input.conversationId);
        const recipients = participants
          .filter(item => item.user.id !== ctx.user.id && item.user.email)
          .map(item => item.user.email as string);
        if (!recipients.length) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Não há destinatários com e-mail nesta conversa." });
        }
        const senderName = ctx.user.name || ctx.user.email || "Servidor";
        await sendEmail({
          to: recipients,
          subject: input.subject,
          text: `${input.body}\n\n---\nEnviado por ${senderName} pela plataforma Comunica Divisa.`,
          attachments,
        });
        return { success: true } as const;
      }),
  }),
  directory: router({
    list: protectedProcedure.input(z.object({ search: z.string().optional() }).default({})).query(({ input }) => listDirectoryUsers(input.search)),
  }),
  conversation: router({
    list: protectedProcedure.query(({ ctx }) => listConversationsForUser(ctx.user.id)),
    markRead: protectedProcedure.input(z.object({ conversationId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      if (!(await isConversationParticipant(input.conversationId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      await markConversationRead(input.conversationId, ctx.user.id);
      return { success: true } as const;
    }),
    participants: protectedProcedure.input(z.object({ conversationId: z.number().int().positive() })).query(async ({ ctx, input }) => {
      if (!(await isConversationParticipant(input.conversationId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      return getConversationParticipants(input.conversationId);
    }),
    create: protectedProcedure.input(z.object({ kind: z.enum(["direct", "group"]), title: z.string().trim().max(180).optional(), participantIds })).mutation(async ({ ctx, input }) => {
      const db = await ensureDb();
      const ids = Array.from(new Set([ctx.user.id, ...input.participantIds]));
      if (input.kind === "direct" && ids.length !== 2) throw new TRPCError({ code: "BAD_REQUEST", message: "Uma conversa individual precisa de dois participantes." });
      if (input.kind === "group" && ids.length < 2) throw new TRPCError({ code: "BAD_REQUEST", message: "Um grupo precisa de pelo menos dois participantes." });
      const inserted = await db.insert(conversations).values({ kind: input.kind, title: input.title || null, createdById: ctx.user.id });
      const conversationId = Number(inserted[0].insertId);
      await db.insert(conversationParticipants).values(ids.map(userId => ({ conversationId, userId })));
      return { conversationId };
    }),
    addParticipant: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), userId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const db = await ensureDb();
      if (!(await isConversationParticipant(input.conversationId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      await db.insert(conversationParticipants).values({ conversationId: input.conversationId, userId: input.userId }).onDuplicateKeyUpdate({ set: { userId: input.userId } });
      return { success: true };
    }),
    removeParticipant: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), userId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const db = await ensureDb();
      if (!(await isConversationParticipant(input.conversationId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      if (input.userId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "Você não pode remover a si mesmo desta conversa." });
      await db.delete(conversationParticipants).where(and(eq(conversationParticipants.conversationId, input.conversationId), eq(conversationParticipants.userId, input.userId)));
      return { success: true };
    }),
  }),
  message: router({
    list: protectedProcedure.input(z.object({ conversationId: z.number().int().positive() })).query(async ({ ctx, input }) => {
      if (!(await isConversationParticipant(input.conversationId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      const rows = await listMessages(input.conversationId);
      const attachments = await listAttachmentsForMessages(rows.map(row => row.message.id));
      return rows.map(row => ({ ...row, attachments: attachments.filter(attachment => attachment.messageId === row.message.id) }));
    }),
    send: protectedProcedure.input(z.object({ conversationId: z.number().int().positive(), body: z.string().trim().max(5000).optional(), attachmentIds: z.array(z.number().int().positive()).max(10).optional() })).mutation(async ({ ctx, input }) => {
      const db = await ensureDb();
      if (!(await isConversationParticipant(input.conversationId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      const body = input.body?.trim() || "";
      const attachmentIds = input.attachmentIds ?? [];
      if (!body && attachmentIds.length === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "Escreva uma mensagem ou anexe um arquivo." });
      const inserted = await db.insert(messages).values({ conversationId: input.conversationId, senderId: ctx.user.id, body });
      const messageId = Number(inserted[0].insertId);
      await attachToMessage(messageId, input.conversationId, ctx.user.id, attachmentIds);
      await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, input.conversationId));
      return { messageId };
    }),
  }),
  meeting: router({
    list: protectedProcedure.query(({ ctx }) => listMeetingsForUser(ctx.user.id)),
    participants: protectedProcedure.input(z.object({ meetingId: z.number().int().positive() })).query(async ({ ctx, input }) => {
      if (!(await isMeetingParticipant(input.meetingId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      return getMeetingParticipants(input.meetingId);
    }),
    create: protectedProcedure.input(z.object({ title: z.string().trim().min(1).max(220), description: z.string().trim().max(5000).optional(), meetingUrl, startAt: z.coerce.date(), endAt: z.coerce.date(), participantIds })).mutation(async ({ ctx, input }) => {
      if (input.endAt <= input.startAt) throw new TRPCError({ code: "BAD_REQUEST", message: "O horário final deve ser posterior ao inicial." });
      const db = await ensureDb();
      const inserted = await db.insert(meetings).values({ organizerId: ctx.user.id, title: input.title, description: input.description || null, meetingUrl: input.meetingUrl, startAt: input.startAt, endAt: input.endAt });
      const meetingId = Number(inserted[0].insertId);
      const ids = Array.from(new Set([ctx.user.id, ...input.participantIds]));
      await db.insert(meetingParticipants).values(ids.map(userId => ({ meetingId, userId })));
      const inviteeIds = ids.filter(userId => userId !== ctx.user.id);
      if (inviteeIds.length) {
        await db.insert(notifications).values(inviteeIds.map(userId => ({ userId, meetingId, kind: "meeting_invite" as const, title: `Convite: ${input.title}`, body: `Você foi convidado para uma reunião em ${input.startAt.toLocaleString("pt-BR")}.` })));
      }
      return { meetingId };
    }),
    update: protectedProcedure.input(z.object({ meetingId: z.number().int().positive(), title: z.string().trim().min(1).max(220), description: z.string().trim().max(5000).optional(), meetingUrl, startAt: z.coerce.date(), endAt: z.coerce.date() })).mutation(async ({ ctx, input }) => {
      if (input.endAt <= input.startAt) throw new TRPCError({ code: "BAD_REQUEST", message: "O horário final deve ser posterior ao inicial." });
      const db = await ensureDb();
      const current = await db.select().from(meetings).where(eq(meetings.id, input.meetingId)).limit(1);
      if (!current[0] || current[0].organizerId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
      await db.update(meetings).set({ title: input.title, description: input.description || null, meetingUrl: input.meetingUrl, startAt: input.startAt, endAt: input.endAt }).where(eq(meetings.id, input.meetingId));
      return { success: true };
    }),
    cancel: protectedProcedure.input(z.object({ meetingId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const db = await ensureDb();
      const current = await db.select().from(meetings).where(eq(meetings.id, input.meetingId)).limit(1);
      if (!current[0] || current[0].organizerId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
      await db.update(meetings).set({ status: "cancelled" }).where(eq(meetings.id, input.meetingId));
      return { success: true };
    }),
    addParticipant: protectedProcedure.input(z.object({ meetingId: z.number().int().positive(), userId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const db = await ensureDb();
      if (!(await isMeetingParticipant(input.meetingId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      await db.insert(meetingParticipants).values({ meetingId: input.meetingId, userId: input.userId }).onDuplicateKeyUpdate({ set: { userId: input.userId } });
      return { success: true };
    }),
    removeParticipant: protectedProcedure.input(z.object({ meetingId: z.number().int().positive(), userId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const db = await ensureDb();
      if (!(await isMeetingParticipant(input.meetingId, ctx.user.id))) throw new TRPCError({ code: "FORBIDDEN" });
      if (input.userId === ctx.user.id) throw new TRPCError({ code: "BAD_REQUEST", message: "O organizador não pode ser removido da reunião." });
      await db.delete(meetingParticipants).where(and(eq(meetingParticipants.meetingId, input.meetingId), eq(meetingParticipants.userId, input.userId)));
      return { success: true };
    }),
  }),
});

export type AppRouter = typeof appRouter;
