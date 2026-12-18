import { and, asc, desc, eq, inArray, isNotNull, isNull, like, lte, ne, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  conversationParticipants,
  conversations,
  departments,
  meetingParticipants,
  meetings,
  messageAttachments,
  messages,
  notifications,
  InsertUser,
  users,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// Colunas de usuário seguras para enviar ao cliente. Exclui de propósito o
// passwordHash, para que o hash da senha nunca saia da API.
export const publicUserColumns = {
  id: users.id,
  openId: users.openId,
  name: users.name,
  email: users.email,
  loginMethod: users.loginMethod,
  role: users.role,
  departmentId: users.departmentId,
  jobTitle: users.jobTitle,
  avatarUrl: users.avatarUrl,
  isActive: users.isActive,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
  lastSignedIn: users.lastSignedIn,
};

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  values.lastSignedIn ??= new Date();
  updateSet.lastSignedIn ??= new Date();
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function getUserByEmailForAuth(email: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.email, email)).limit(1);
  return result[0];
}

export async function createLocalUser(values: {
  openId: string;
  name: string;
  email: string;
  passwordHash: string;
  role?: "user" | "admin";
  departmentId?: number | null;
  jobTitle?: string | null;
  avatarUrl?: string | null;
}) {
  const db = await getDb();
  if (!db) return;
  await db.insert(users).values({
    openId: values.openId,
    name: values.name,
    email: values.email,
    passwordHash: values.passwordHash,
    loginMethod: "local",
    role: values.role ?? "user",
    departmentId: values.departmentId ?? null,
    jobTitle: values.jobTitle ?? null,
    avatarUrl: values.avatarUrl ?? null,
  });
}

// Indica se já existe ao menos uma conta com senha. Usado para semear o
// primeiro administrador apenas quando o banco ainda não tem nenhum acesso.
export async function hasUserWithPassword(): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  const result = await db
    .select({ id: users.id })
    .from(users)
    .where(isNotNull(users.passwordHash))
    .limit(1);
  return result.length > 0;
}

export async function listDepartments() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(departments).orderBy(asc(departments.name));
}

export async function listUsersForAdmin() {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ user: publicUserColumns, department: departments })
    .from(users)
    .leftJoin(departments, eq(users.departmentId, departments.id))
    .orderBy(asc(users.name));
}

export async function getUserProfile(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select({ user: publicUserColumns, department: departments })
    .from(users)
    .leftJoin(departments, eq(users.departmentId, departments.id))
    .where(eq(users.id, userId))
    .limit(1);
  return result[0];
}

export async function listDirectoryUsers(search?: string) {
  const db = await getDb();
  if (!db) return [];
  const term = search?.trim();
  const where = term
    ? and(eq(users.isActive, 1), or(like(users.name, `%${term}%`), like(users.email, `%${term}%`)))
    : eq(users.isActive, 1);
  return db
    .select({ user: publicUserColumns, department: departments })
    .from(users)
    .leftJoin(departments, eq(users.departmentId, departments.id))
    .where(where)
    .orderBy(asc(departments.name), asc(users.name));
}

export async function listConversationsForUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({ conversation: conversations, participant: conversationParticipants })
    .from(conversationParticipants)
    .innerJoin(conversations, eq(conversationParticipants.conversationId, conversations.id))
    .where(eq(conversationParticipants.userId, userId))
    .orderBy(desc(conversations.updatedAt));

  // Para conversas individuais, busca o outro participante para exibir o nome
  // dele no lugar do rótulo genérico "Conversa individual".
  const directIds = rows
    .filter(row => row.conversation.kind === "direct")
    .map(row => row.conversation.id);

  const counterpartByConversation = new Map<number, { name: string | null; email: string | null; jobTitle: string | null; avatarUrl: string | null }>();
  if (directIds.length) {
    const others = await db
      .select({
        conversationId: conversationParticipants.conversationId,
        name: users.name,
        email: users.email,
        jobTitle: users.jobTitle,
        avatarUrl: users.avatarUrl,
      })
      .from(conversationParticipants)
      .innerJoin(users, eq(conversationParticipants.userId, users.id))
      .where(and(inArray(conversationParticipants.conversationId, directIds), ne(conversationParticipants.userId, userId)));
    for (const other of others) counterpartByConversation.set(other.conversationId, other);
  }

  // Última mensagem de cada conversa. Usada no cliente para avisar sobre
  // mensagens novas (notificação do navegador) mesmo sem abrir a conversa.
  const conversationIds = rows.map(row => row.conversation.id);
  const lastMessageByConversation = new Map<number, { id: number; senderId: number; body: string; createdAt: Date }>();
  if (conversationIds.length) {
    const latest = await db
      .select({ conversationId: messages.conversationId, maxId: sql<number>`max(${messages.id})` })
      .from(messages)
      .where(inArray(messages.conversationId, conversationIds))
      .groupBy(messages.conversationId);
    const latestIds = latest.map(item => Number(item.maxId)).filter(id => Number.isFinite(id) && id > 0);
    if (latestIds.length) {
      const latestMessages = await db
        .select({ id: messages.id, conversationId: messages.conversationId, senderId: messages.senderId, body: messages.body, createdAt: messages.createdAt })
        .from(messages)
        .where(inArray(messages.id, latestIds));
      for (const last of latestMessages) lastMessageByConversation.set(last.conversationId, last);
    }
  }

  // Mensagens não lidas por conversa: mensagens de outros participantes criadas
  // depois da última leitura (ou desde a entrada na conversa, quando nunca lida).
  const unreadByConversation = new Map<number, number>();
  if (conversationIds.length) {
    const unreadRows = await db
      .select({ conversationId: messages.conversationId, total: sql<number>`count(*)` })
      .from(messages)
      .innerJoin(
        conversationParticipants,
        and(eq(conversationParticipants.conversationId, messages.conversationId), eq(conversationParticipants.userId, userId))
      )
      .where(
        and(
          inArray(messages.conversationId, conversationIds),
          ne(messages.senderId, userId),
          sql`${messages.createdAt} > COALESCE(${conversationParticipants.lastReadAt}, ${conversationParticipants.joinedAt})`
        )
      )
      .groupBy(messages.conversationId);
    for (const item of unreadRows) unreadByConversation.set(item.conversationId, Number(item.total));
  }

  return rows.map(row => {
    const counterpart = row.conversation.kind === "direct" ? counterpartByConversation.get(row.conversation.id) ?? null : null;
    const title = row.conversation.kind === "group"
      ? row.conversation.title || "Grupo"
      : counterpart?.name || counterpart?.email || "Conversa individual";
    return {
      conversation: row.conversation,
      participant: row.participant,
      counterpart,
      title,
      lastMessage: lastMessageByConversation.get(row.conversation.id) ?? null,
      unreadCount: unreadByConversation.get(row.conversation.id) ?? 0,
    };
  });
}

// Marca a conversa como lida para o usuário, zerando o contador de não lidas.
export async function markConversationRead(conversationId: number, userId: number) {
  const db = await getDb();
  if (!db) return;
  await db
    .update(conversationParticipants)
    .set({ lastReadAt: new Date() })
    .where(and(eq(conversationParticipants.conversationId, conversationId), eq(conversationParticipants.userId, userId)));
}

export async function getConversationParticipants(conversationId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ user: publicUserColumns, department: departments })
    .from(conversationParticipants)
    .innerJoin(users, eq(conversationParticipants.userId, users.id))
    .leftJoin(departments, eq(users.departmentId, departments.id))
    .where(eq(conversationParticipants.conversationId, conversationId));
}

export async function listMessages(conversationId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ message: messages, sender: publicUserColumns })
    .from(messages)
    .innerJoin(users, eq(messages.senderId, users.id))
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt));
}

export async function createAttachment(values: {
  conversationId: number;
  uploaderId: number;
  fileName: string;
  mimeType: string;
  size: number;
  storageKey: string;
}) {
  const db = await getDb();
  if (!db) return null;
  const inserted = await db.insert(messageAttachments).values(values);
  return Number(inserted[0].insertId);
}

export async function getAttachment(attachmentId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(messageAttachments)
    .where(eq(messageAttachments.id, attachmentId))
    .limit(1);
  return result[0];
}

export async function attachToMessage(
  messageId: number,
  conversationId: number,
  uploaderId: number,
  attachmentIds: number[]
) {
  const db = await getDb();
  if (!db || attachmentIds.length === 0) return;
  await db
    .update(messageAttachments)
    .set({ messageId })
    .where(
      and(
        inArray(messageAttachments.id, attachmentIds),
        eq(messageAttachments.conversationId, conversationId),
        eq(messageAttachments.uploaderId, uploaderId),
        isNull(messageAttachments.messageId)
      )
    );
}

export async function listAttachmentsForMessages(messageIds: number[]) {
  const db = await getDb();
  if (!db || messageIds.length === 0) return [];
  return db
    .select()
    .from(messageAttachments)
    .where(inArray(messageAttachments.messageId, messageIds))
    .orderBy(asc(messageAttachments.id));
}

export async function listNotificationsForUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  const now = new Date();
  return db
    .select()
    .from(notifications)
    .where(
      and(
        eq(notifications.userId, userId),
        // Lembretes agendados só aparecem a partir do horário definido.
        or(isNull(notifications.deliverAt), lte(notifications.deliverAt, now))
      )
    )
    .orderBy(desc(notifications.createdAt));
}

export async function createNotifications(
  values: Array<{
    userId: number;
    title: string;
    body: string;
    deliveryAt?: Date | null;
  }>
) {
  const db = await getDb();
  if (!db || values.length === 0) return;
  await db.insert(notifications).values(
    values.map(item => ({
      userId: item.userId,
      kind: "chat_reminder" as const,
      title: item.title,
      body: item.body,
      deliverAt: item.deliveryAt ?? null,
    }))
  );
}

export async function listMeetingsForUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ meeting: meetings, participant: meetingParticipants })
    .from(meetingParticipants)
    .innerJoin(meetings, eq(meetingParticipants.meetingId, meetings.id))
    .where(eq(meetingParticipants.userId, userId))
    .orderBy(asc(meetings.startAt));
}

export async function getMeetingParticipants(meetingId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ user: publicUserColumns, department: departments })
    .from(meetingParticipants)
    .innerJoin(users, eq(meetingParticipants.userId, users.id))
    .leftJoin(departments, eq(users.departmentId, departments.id))
    .where(eq(meetingParticipants.meetingId, meetingId));
}

export async function isConversationParticipant(conversationId: number, userId: number) {
  const db = await getDb();
  if (!db) return false;
  const result = await db
    .select({ userId: conversationParticipants.userId })
    .from(conversationParticipants)
    .where(and(eq(conversationParticipants.conversationId, conversationId), eq(conversationParticipants.userId, userId)))
    .limit(1);
  return result.length > 0;
}

export async function isMeetingParticipant(meetingId: number, userId: number) {
  const db = await getDb();
  if (!db) return false;
  const result = await db
    .select({ userId: meetingParticipants.userId })
    .from(meetingParticipants)
    .where(and(eq(meetingParticipants.meetingId, meetingId), eq(meetingParticipants.userId, userId)))
    .limit(1);
  return result.length > 0;
}
