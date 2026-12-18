import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

// Fica montado durante toda a navegação autenticada e avisa dentro do próprio
// app quando chega uma mensagem nova (individual ou em grupo) ou um
// lembrete/convite de reunião.
export default function NotificationWatcher() {
  const { user, isAuthenticated } = useAuth();
  const conversations = trpc.conversation.list.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 5000 });
  const notifications = trpc.notification.list.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 15000 });
  const seenMessageIds = useRef<Map<number, number>>(new Map());
  const seenNotificationIds = useRef<Set<number>>(new Set());
  const messagesPrimed = useRef(false);
  const notificationsPrimed = useRef(false);

  // Remove o service worker de notificações registrado por versões anteriores.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.getRegistrations().then(registrations => {
      for (const registration of registrations) {
        const script = registration.active?.scriptURL ?? registration.installing?.scriptURL ?? registration.waiting?.scriptURL;
        if (script?.endsWith("/sw.js")) void registration.unregister();
      }
    });
  }, []);

  // Mensagens novas em qualquer conversa (individual ou grupo).
  useEffect(() => {
    const data = conversations.data;
    if (!data) return;
    if (!messagesPrimed.current) {
      // Primeira carga: apenas registra o estado atual, sem avisar o que já existia.
      for (const item of data) if (item.lastMessage) seenMessageIds.current.set(item.conversation.id, item.lastMessage.id);
      messagesPrimed.current = true;
      return;
    }
    for (const item of data) {
      const last = item.lastMessage;
      if (!last) continue;
      const previous = seenMessageIds.current.get(item.conversation.id) ?? 0;
      seenMessageIds.current.set(item.conversation.id, Math.max(previous, last.id));
      if (last.id > previous && last.senderId !== user?.id) {
        toast(item.title, { description: last.body || "Nova mensagem" });
      }
    }
  }, [conversations.data, user?.id]);

  // Lembretes e convites/avisos de reunião.
  useEffect(() => {
    const data = notifications.data;
    if (!data) return;
    if (!notificationsPrimed.current) {
      for (const item of data) seenNotificationIds.current.add(item.id);
      notificationsPrimed.current = true;
      return;
    }
    for (const item of data) {
      if (seenNotificationIds.current.has(item.id)) continue;
      seenNotificationIds.current.add(item.id);
      if (item.readAt) continue;
      toast(item.title, { description: item.body });
    }
  }, [notifications.data]);

  return null;
}
