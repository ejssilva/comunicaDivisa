import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Bell, BellRing, Clock, FileText, Loader2, Mail, MessageCircle, Paperclip, Plus, Send, Users, Wifi, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

const MAX_ATTACHMENTS = 10;
const MAX_EMAIL_ATTACHMENTS = 5;
const ATTACHMENT_ACCEPT = "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain,text/csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip";

function initials(name?: string | null) { return (name || "Servidor").split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase(); }

function formatFileSize(bytes: number) { if (bytes < 1024) return `${bytes} B`; if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`; return `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }

export default function Home() {
  const { user, isAuthenticated } = useAuth();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [selectedContacts, setSelectedContacts] = useState<number[]>([]);
  const [newKind, setNewKind] = useState<"direct" | "group">("direct");
  const [groupTitle, setGroupTitle] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastMarkedRef = useRef<{ conversationId: number; messageId: number } | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderBody, setReminderBody] = useState("");
  const [reminderWhen, setReminderWhen] = useState("");
  const [reminderOnlyMe, setReminderOnlyMe] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [emailError, setEmailError] = useState("");
  const [emailFiles, setEmailFiles] = useState<File[]>([]);
  const [emailUploading, setEmailUploading] = useState(false);
  const emailFileInputRef = useRef<HTMLInputElement>(null);
  const conversations = trpc.conversation.list.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 4000 });
  const contacts = trpc.directory.list.useQuery({ search }, { enabled: isAuthenticated });
  const messages = trpc.message.list.useQuery({ conversationId: selectedId || 0 }, { enabled: isAuthenticated && !!selectedId, refetchInterval: 3000 });
  const participants = trpc.conversation.participants.useQuery({ conversationId: selectedId || 0 }, { enabled: isAuthenticated && !!selectedId, refetchInterval: 10000 });
  const createConversation = trpc.conversation.create.useMutation({ onSuccess: () => { conversations.refetch(); setNewDialogOpen(false); setSelectedContacts([]); setNewKind("direct"); setGroupTitle(""); }, onError: error => toast.error(error.message) });
  const markConversationRead = trpc.conversation.markRead.useMutation({ onSuccess: () => conversations.refetch() });
  const sendMessage = trpc.message.send.useMutation({ onSuccess: () => { setMessage(""); messages.refetch(); conversations.refetch(); }, onError: error => toast.error(error.message) });
  const addParticipant = trpc.conversation.addParticipant.useMutation({ onSuccess: () => participants.refetch(), onError: error => toast.error(error.message) });
  const removeParticipant = trpc.conversation.removeParticipant.useMutation({ onSuccess: () => participants.refetch(), onError: error => toast.error(error.message) });
  const notifications = trpc.notification.list.useQuery(undefined, { enabled: isAuthenticated, refetchInterval: 15000 });
  const markNotificationRead = trpc.notification.markRead.useMutation({ onSuccess: () => notifications.refetch(), onError: error => toast.error(error.message) });
  const createReminder = trpc.reminder.create.useMutation({
    onSuccess: result => { toast.success(result.recipients > 1 ? `Lembrete enviado para ${result.recipients} pessoas.` : "Lembrete agendado."); notifications.refetch(); setReminderOpen(false); setReminderBody(""); setReminderWhen(""); setReminderOnlyMe(false); },
    onError: error => toast.error(error.message),
  });
  const sendEmail = trpc.email.send.useMutation({
    onSuccess: () => { toast.success("E-mail enviado."); setEmailOpen(false); setEmailSubject(""); setEmailBody(""); setEmailError(""); setEmailFiles([]); },
    onError: error => setEmailError(error.message),
  });
  const unreadCount = notifications.data?.filter(item => !item.readAt).length || 0;
  const selectedItem = useMemo(() => conversations.data?.find(item => item.conversation.id === selectedId), [conversations.data, selectedId]);
  const selectedConversation = selectedItem?.conversation;
  const groupedContacts = useMemo(() => contacts.data?.reduce<Record<string, typeof contacts.data>>((acc, item) => { const key = item.department?.name || "Sem departamento"; (acc[key] ||= []).push(item); return acc; }, {}), [contacts.data]);

  // Ao abrir a conversa (ou chegar mensagem nova com ela aberta), marca como lida
  // para zerar o destaque de "não lida" na lista.
  useEffect(() => {
    const list = messages.data;
    const latest = list?.[list.length - 1];
    if (!selectedId || !latest) return;
    const last = lastMarkedRef.current;
    if (last && last.conversationId === selectedId && last.messageId >= latest.message.id) return;
    lastMarkedRef.current = { conversationId: selectedId, messageId: latest.message.id };
    markConversationRead.mutate({ conversationId: selectedId });
  }, [selectedId, messages.data]);

  function addFiles(selected: FileList | null) {
    if (!selected?.length) return;
    // Copiamos os arquivos antes de esvaziar o input: a FileList é "viva" e
    // ficaria vazia se fosse lida depois de limparmos o campo.
    const picked = Array.from(selected);
    setFiles(current => [...current, ...picked].slice(0, MAX_ATTACHMENTS));
  }

  async function uploadAttachments(conversationId: number, selected: File[]) {
    const attachmentIds: number[] = [];
    for (const file of selected) {
      const response = await fetch("/api/uploads", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/octet-stream",
          "x-file-name": encodeURIComponent(file.name),
          "x-conversation-id": String(conversationId),
        },
        body: file,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || `Não foi possível enviar ${file.name}.`);
      attachmentIds.push(payload.id);
    }
    return attachmentIds;
  }

  async function uploadEmailAttachments(selected: File[]) {
    const uploaded: { token: string; fileName: string }[] = [];
    for (const file of selected) {
      const response = await fetch("/api/email-attachments", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/octet-stream",
          "x-file-name": encodeURIComponent(file.name),
        },
        body: file,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || `Não foi possível anexar ${file.name}.`);
      uploaded.push({ token: payload.token, fileName: payload.fileName || file.name });
    }
    return uploaded;
  }

  async function submitEmail(conversationId: number) {
    setEmailError("");
    setEmailUploading(true);
    try {
      const attachments = emailFiles.length ? await uploadEmailAttachments(emailFiles) : [];
      await sendEmail.mutateAsync({ conversationId, subject: emailSubject.trim(), body: emailBody.trim(), attachments });
    } catch (error) {
      setEmailError(error instanceof Error ? error.message : "Não foi possível enviar o e-mail.");
    } finally {
      setEmailUploading(false);
    }
  }

  async function submitMessage() {
    if (!selectedConversation) return;
    const body = message.trim();
    if (!body && files.length === 0) return;
    setUploading(true);
    try {
      const attachmentIds = files.length ? await uploadAttachments(selectedConversation.id, files) : [];
      await sendMessage.mutateAsync({ conversationId: selectedConversation.id, body, attachmentIds });
      setFiles([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar a mensagem.");
    } finally {
      setUploading(false);
    }
  }

  if (!isAuthenticated) return <div className="min-h-screen bg-[#f4f8fc] flex items-center justify-center"><div className="text-center text-slate-500">Carregando acesso seguro...</div></div>;

  return <div className="p-4 md:p-8 max-w-[1500px] mx-auto">
    <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs uppercase tracking-[.2em] font-semibold text-[#0b4c82]">Comunicação interna</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#172b4d]">Chat</h1><p className="mt-1 text-sm text-slate-500">Converse com servidores e departamentos da Prefeitura.</p></div><div className="flex items-center gap-2"><Dialog open={notificationsOpen} onOpenChange={setNotificationsOpen}><DialogTrigger asChild><Button variant="outline" size="icon" aria-label="Notificações e lembretes" title="Notificações e lembretes" className="relative h-10 w-10 rounded-full border-[#cde0ef] bg-white">{unreadCount > 0 ? <BellRing className="h-4 w-4 text-[#0b4c82]" /> : <Bell className="h-4 w-4 text-[#52708e]" />}{unreadCount > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#0b4c82] px-1 text-[10px] font-semibold text-white">{unreadCount}</span>}</Button></DialogTrigger><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Notificações e lembretes</DialogTitle></DialogHeader><div className="max-h-96 space-y-2 overflow-auto">{notifications.isLoading ? <Loader2 className="mx-auto my-6 h-5 w-5 animate-spin text-[#0b4c82]" /> : notifications.data?.length ? notifications.data.map(item => <div key={item.id} className={cn("rounded-2xl border p-3", item.readAt ? "border-[#e7eef5] bg-white" : "border-[#cde0ef] bg-[#f2f8fd]")}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#172b4d]">{item.title}</p><p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-500">{item.body}</p><p className="mt-1 text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString("pt-BR")}{item.deliverAt ? ` · agendado para ${new Date(item.deliverAt).toLocaleString("pt-BR")}` : ""}</p></div>{!item.readAt && <Button variant="ghost" size="sm" className="shrink-0 text-xs text-[#0b4c82]" onClick={() => markNotificationRead.mutate({ notificationId: item.id })}>Marcar lida</Button>}</div></div>) : <div className="py-8 text-center"><Bell className="mx-auto h-8 w-8 text-[#b8cde0]" /><p className="mt-3 text-sm text-slate-500">Nenhuma notificação por aqui.</p></div>}</div></DialogContent></Dialog><div className="flex items-center gap-2 rounded-full border border-[#cde0ef] bg-white px-3 py-2 text-xs text-[#52708e]"><Wifi className="h-3.5 w-3.5 text-emerald-500" /> Atualização automática ativa</div></div></header>
    <section className="grid min-h-[650px] overflow-hidden rounded-3xl border border-[#dbe7f1] bg-white shadow-[0_20px_60px_rgba(25,65,105,.08)] lg:grid-cols-[310px_1fr]">
      <aside className="border-b border-[#e7eef5] bg-[#f8fbfe] lg:border-b-0 lg:border-r"><div className="flex items-center justify-between border-b border-[#e7eef5] p-5"><div><p className="text-sm font-semibold text-[#172b4d]">Conversas</p><p className="mt-1 text-xs text-slate-400">{conversations.data?.length || 0} ativas</p></div><Dialog open={newDialogOpen} onOpenChange={value => { setNewDialogOpen(value); if (value) setDialogError(""); }}><DialogTrigger asChild><Button size="icon" className="rounded-xl bg-[#0b4c82] hover:bg-[#083a63]" aria-label="Nova conversa"><Plus className="h-4 w-4" /></Button></DialogTrigger><DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Iniciar conversa</DialogTitle></DialogHeader><div className="space-y-4"><div className="grid grid-cols-2 gap-2 rounded-xl bg-[#f2f6fa] p-1"><button type="button" onClick={() => setNewKind("direct")} className={cn("rounded-lg py-2 text-sm", newKind === "direct" ? "bg-white font-semibold text-[#0b4c82] shadow-sm" : "text-slate-500")}>Conversa individual</button><button type="button" onClick={() => setNewKind("group")} className={cn("rounded-lg py-2 text-sm", newKind === "group" ? "bg-white font-semibold text-[#0b4c82] shadow-sm" : "text-slate-500")}>Criar grupo</button></div>{newKind === "group" && <Input placeholder="Nome do grupo" value={groupTitle} onChange={event => setGroupTitle(event.target.value)} />}<Input placeholder="Buscar servidor ou departamento" value={search} onChange={event => setSearch(event.target.value)} />{dialogError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">{dialogError}</p>}<div className="max-h-72 space-y-2 overflow-auto">{contacts.isError ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">Não foi possível carregar o diretório.</p> : Object.entries(groupedContacts || {}).map(([department, people]) => <div key={department}><p className="px-2 py-1 text-xs font-semibold uppercase tracking-wider text-slate-400">{department}</p>{people.map(item => <button key={item.user.id} onClick={() => setSelectedContacts(value => newKind === "direct" ? [item.user.id] : value.includes(item.user.id) ? value.filter(id => id !== item.user.id) : [...value, item.user.id])} className={cn("flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-[#eef5fb]", selectedContacts.includes(item.user.id) && "bg-[#e6f0f9] ring-1 ring-[#0b4c82]")}><Avatar className="h-8 w-8"><AvatarFallback className="bg-[#dbeaf7] text-xs text-[#0b4c82]">{initials(item.user.name)}</AvatarFallback></Avatar><span className="min-w-0"><span className="block truncate text-sm text-[#243b5a]">{item.user.name || item.user.email}</span><span className="block truncate text-xs text-slate-400">{item.user.jobTitle || item.department?.name || "Servidor"}</span></span></button>)}</div>)}</div><Button disabled={createConversation.isPending} onClick={() => { if (newKind === "group" && !groupTitle.trim()) return setDialogError("Informe um nome para o grupo."); if (selectedContacts.length < 1) return setDialogError(newKind === "direct" ? "Selecione um servidor para iniciar a conversa." : "Selecione pelo menos um participante para o grupo."); setDialogError(""); createConversation.mutate({ kind: newKind, title: newKind === "group" ? groupTitle : undefined, participantIds: selectedContacts }); }} className="w-full bg-[#0b4c82] hover:bg-[#083a63]">{createConversation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Começar conversa</Button></div></DialogContent></Dialog></div><div className="max-h-[510px] overflow-y-auto p-3">{conversations.isLoading ? <Loader2 className="mx-auto mt-8 h-5 w-5 animate-spin text-[#0b4c82]" /> : conversations.isError ? <p role="alert" className="m-4 rounded-xl bg-red-50 p-3 text-xs text-red-700">Não foi possível carregar as conversas. Tente novamente.</p> : conversations.data?.length ? conversations.data.map(item => { const unread = item.unreadCount > 0; return <button key={item.conversation.id} onClick={() => setSelectedId(item.conversation.id)} className={cn("mb-1 flex w-full items-center gap-3 rounded-2xl p-3 text-left transition-colors", selectedId === item.conversation.id ? "bg-[#e7f1fa]" : unread ? "bg-[#eef6fd] hover:bg-[#e4eff9]" : "hover:bg-[#eef5fb]")}><Avatar className="h-10 w-10">{item.counterpart?.avatarUrl ? <AvatarImage src={item.counterpart.avatarUrl} alt={item.title} /> : null}<AvatarFallback className="bg-[#dbeaf7] text-xs font-semibold text-[#0b4c82]">{item.conversation.kind === "group" ? <Users className="h-4 w-4" /> : initials(item.counterpart?.name || item.counterpart?.email)}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className={cn("truncate text-sm", unread ? "font-semibold text-[#0b4c82]" : "font-medium text-[#243b5a]")}>{item.title}</p>{unread && <span className="ml-auto grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#0b4c82] px-1.5 text-[10px] font-semibold text-white">{item.unreadCount}</span>}</div><p className={cn("truncate text-xs", unread ? "font-medium text-[#3d688f]" : "text-slate-400")}>{item.conversation.kind === "group" ? "Grupo" : item.counterpart?.jobTitle || "Conversa direta"}</p></div></button>; }) : <div className="px-4 py-10 text-center"><MessageCircle className="mx-auto h-8 w-8 text-[#b8cde0]" /><p className="mt-3 text-sm font-medium text-[#526b86]">Nenhuma conversa ainda</p><p className="mt-1 text-xs leading-5 text-slate-400">Use o botão + para localizar um servidor.</p></div>}</div></aside>
      <div className="flex min-h-[600px] flex-col bg-white">{selectedConversation ? <><div className="flex items-center gap-3 border-b border-[#e7eef5] px-6 py-5"><Avatar className="h-11 w-11">{selectedItem?.counterpart?.avatarUrl ? <AvatarImage src={selectedItem.counterpart.avatarUrl} alt={selectedItem.title} /> : null}<AvatarFallback className="bg-[#0b4c82] text-sm font-semibold text-white">{selectedConversation.kind === "group" ? <Users className="h-5 w-5" /> : initials(selectedItem?.counterpart?.name || selectedItem?.counterpart?.email)}</AvatarFallback></Avatar><div className="flex-1"><p className="font-semibold text-[#172b4d]">{selectedItem?.title}</p><p className="text-xs text-emerald-600">Conectado agora</p></div><Dialog open={emailOpen} onOpenChange={value => { setEmailOpen(value); if (value) { setEmailSubject(""); setEmailBody(""); setEmailError(""); setEmailFiles([]); } }}><DialogTrigger asChild><Button variant="outline" size="sm" className="rounded-xl"><Mail className="mr-2 h-4 w-4" />E-mail</Button></DialogTrigger><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Enviar e-mail</DialogTitle></DialogHeader><div className="space-y-4"><div><label htmlFor="email-subject" className="text-xs font-semibold uppercase tracking-wider text-slate-400">Assunto</label><Input id="email-subject" value={emailSubject} onChange={event => setEmailSubject(event.target.value)} placeholder="Assunto do e-mail" className="mt-1" /></div><div><label htmlFor="email-body" className="text-xs font-semibold uppercase tracking-wider text-slate-400">Mensagem</label><Textarea id="email-body" value={emailBody} onChange={event => setEmailBody(event.target.value)} placeholder="Escreva o e-mail..." className="mt-1 min-h-32 resize-none rounded-2xl border-[#d7e4ef] bg-[#fbfdff]" /></div><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Anexos</p><input ref={emailFileInputRef} type="file" multiple hidden accept={ATTACHMENT_ACCEPT} onChange={event => { const picked = Array.from(event.target.files ?? []); event.target.value = ""; if (picked.length) setEmailFiles(current => [...current, ...picked].slice(0, MAX_EMAIL_ATTACHMENTS)); }} /><Button type="button" variant="outline" size="sm" className="mt-1 rounded-xl" disabled={emailUploading || emailFiles.length >= MAX_EMAIL_ATTACHMENTS} onClick={() => emailFileInputRef.current?.click()}><Paperclip className="mr-2 h-4 w-4" />Anexar arquivos</Button>{emailFiles.length > 0 && <div className="mt-2 space-y-2">{emailFiles.map((file, index) => <span key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-xl border border-[#d7e4ef] bg-[#fbfdff] px-3 py-2 text-xs text-[#243b5a]"><FileText className="h-3.5 w-3.5 text-[#0b4c82]" /><span className="max-w-[200px] truncate">{file.name}</span><span className="text-slate-400">{formatFileSize(file.size)}</span><button type="button" aria-label={`Remover ${file.name}`} onClick={() => setEmailFiles(current => current.filter((_, position) => position !== index))} className="ml-auto text-slate-400 hover:text-red-500"><X className="h-3.5 w-3.5" /></button></span>)}</div>}<p className="mt-1 text-xs text-slate-400">Até {MAX_EMAIL_ATTACHMENTS} arquivos, 10 MB cada.</p></div><p className="text-xs text-slate-400">Enviado para o e-mail institucional {selectedConversation.kind === "group" ? "dos demais participantes do grupo" : "do contato"}.</p>{emailError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">{emailError}</p>}<Button disabled={sendEmail.isPending || emailUploading || !emailSubject.trim() || !emailBody.trim()} onClick={() => void submitEmail(selectedConversation.id)} className="w-full bg-[#0b4c82] hover:bg-[#083a63]">{sendEmail.isPending || emailUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Enviar e-mail</Button></div></DialogContent></Dialog>{selectedConversation.kind === "group" && <Dialog><DialogTrigger asChild><Button variant="outline" size="sm" className="rounded-xl"><Users className="mr-2 h-4 w-4" />Participantes</Button></DialogTrigger><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Participantes do grupo</DialogTitle></DialogHeader><div className="space-y-2">{participants.data?.map(item => <div key={item.user.id} className="flex items-center gap-3 rounded-xl border border-[#e3edf5] p-2"><Avatar className="h-8 w-8"><AvatarFallback className="bg-[#dbeaf7] text-xs text-[#0b4c82]">{initials(item.user.name)}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><p className="truncate text-sm text-[#243b5a]">{item.user.name || item.user.email}</p><p className="text-xs text-slate-400">{item.department?.name || "Sem departamento"}</p></div>{item.user.id !== user?.id && <Button variant="ghost" size="sm" className="text-red-500" onClick={() => removeParticipant.mutate({ conversationId: selectedConversation.id, userId: item.user.id })}>Remover</Button>}</div>)}<p className="pt-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Adicionar ao grupo</p>{contacts.data?.filter(item => !participants.data?.some(member => member.user.id === item.user.id)).slice(0, 12).map(item => <button key={item.user.id} onClick={() => addParticipant.mutate({ conversationId: selectedConversation.id, userId: item.user.id })} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-[#eef5fb]"><Avatar className="h-8 w-8"><AvatarFallback className="bg-[#dbeaf7] text-xs text-[#0b4c82]">{initials(item.user.name)}</AvatarFallback></Avatar><span className="min-w-0 flex-1"><span className="block truncate text-sm text-[#243b5a]">{item.user.name || item.user.email}</span><span className="block truncate text-xs text-slate-400">{item.user.jobTitle || item.department?.name || "Servidor"}</span></span><Plus className="ml-auto h-4 w-4 text-[#0b4c82]" /></button>)}</div></DialogContent></Dialog>}</div><div className="flex-1 space-y-4 overflow-y-auto bg-[#fbfdff] p-6">{messages.isLoading ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-[#0b4c82]" /> : messages.isError ? <p role="alert" className="m-auto rounded-xl bg-red-50 p-3 text-xs text-red-700">Não foi possível carregar as mensagens.</p> : messages.data?.length ? messages.data.map(item => { const own = item.message.senderId === user?.id; return <div key={item.message.id} className={cn("flex items-end gap-2", own && "justify-end")}><Avatar className="h-7 w-7"><AvatarFallback className="bg-[#dbeaf7] text-[10px] text-[#0b4c82]">{initials(item.sender.name)}</AvatarFallback></Avatar><div className={cn("max-w-[78%] rounded-2xl px-4 py-3", own ? "rounded-br-sm bg-[#0b4c82] text-white" : "rounded-bl-sm bg-[#eaf1f7] text-[#243b5a]")}>{item.message.body ? <p className="text-sm leading-5">{item.message.body}</p> : null}{item.attachments.map(attachment => attachment.mimeType.startsWith("image/") ? <a key={attachment.id} href={`/api/uploads/${attachment.id}`} target="_blank" rel="noreferrer" className="mt-2 block"><img src={`/api/uploads/${attachment.id}`} alt={attachment.fileName} className="max-h-52 rounded-xl border border-black/5" /></a> : <a key={attachment.id} href={`/api/uploads/${attachment.id}`} className={cn("mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-xs", own ? "bg-white/15 text-white" : "bg-white text-[#243b5a]")}><FileText className="h-4 w-4 shrink-0" /><span className="max-w-[200px] truncate">{attachment.fileName}</span><span className={cn("shrink-0", own ? "text-blue-100" : "text-slate-400")}>{formatFileSize(attachment.size)}</span></a>)}<p className={cn("mt-1 text-[10px]", own ? "text-blue-100" : "text-slate-400")}>{new Date(item.message.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</p></div></div> }) : <div className="m-auto text-center"><MessageCircle className="mx-auto h-10 w-10 text-[#c6d9e8]" /><p className="mt-3 text-sm text-slate-500">Esta conversa está pronta para começar.</p></div>}</div><form onSubmit={event => { event.preventDefault(); void submitMessage(); }} className="border-t border-[#e7eef5] p-4">{files.length > 0 && <div className="mb-3 flex flex-wrap gap-2">{files.map((file, index) => <span key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-xl border border-[#d7e4ef] bg-[#fbfdff] px-3 py-2 text-xs text-[#243b5a]"><FileText className="h-3.5 w-3.5 text-[#0b4c82]" /><span className="max-w-[180px] truncate">{file.name}</span><span className="text-slate-400">{formatFileSize(file.size)}</span><button type="button" aria-label={`Remover ${file.name}`} onClick={() => setFiles(current => current.filter((_, position) => position !== index))} className="text-slate-400 hover:text-red-500"><X className="h-3.5 w-3.5" /></button></span>)}</div>}<div className="flex items-end gap-3"><input ref={fileInputRef} type="file" multiple hidden accept={ATTACHMENT_ACCEPT} onChange={event => { addFiles(event.target.files); event.target.value = ""; }} /><Button type="button" variant="outline" size="icon" aria-label="Anexar arquivos" title="Anexar arquivos" onClick={() => fileInputRef.current?.click()} disabled={uploading || files.length >= MAX_ATTACHMENTS} className="h-12 w-12 shrink-0 rounded-2xl border-[#d7e4ef]"><Paperclip className="h-4 w-4" /></Button><Dialog open={reminderOpen} onOpenChange={value => { setReminderOpen(value); if (value) { setReminderBody(""); setReminderWhen(""); setReminderOnlyMe(false); } }}><DialogTrigger asChild><Button type="button" variant="outline" size="icon" aria-label="Enviar lembrete" title="Enviar lembrete" className="h-12 w-12 shrink-0 rounded-2xl border-[#d7e4ef]"><Clock className="h-4 w-4" /></Button></DialogTrigger><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Enviar lembrete</DialogTitle></DialogHeader><div className="space-y-4"><Textarea value={reminderBody} onChange={event => setReminderBody(event.target.value)} placeholder="Escreva o lembrete..." className="min-h-24 resize-none rounded-2xl border-[#d7e4ef] bg-[#fbfdff]" /><div><label htmlFor="reminder-when" className="text-xs font-semibold uppercase tracking-wider text-slate-400">Quando</label><Input id="reminder-when" type="datetime-local" value={reminderWhen} onChange={event => setReminderWhen(event.target.value)} className="mt-1" /><p className="mt-1 text-xs text-slate-400">Deixe em branco para lembrar agora.</p></div><button type="button" onClick={() => setReminderOnlyMe(value => !value)} className={cn("flex w-full items-center justify-between rounded-xl border p-3 text-left text-sm", reminderOnlyMe ? "border-[#0b4c82] bg-[#e6f0f9] text-[#0b4c82]" : "border-[#e3edf5] text-slate-500")}><span>Lembrar apenas a mim</span><span className={cn("h-4 w-4 rounded-full border", reminderOnlyMe ? "border-[#0b4c82] bg-[#0b4c82]" : "border-slate-300")} /></button><Button disabled={createReminder.isPending || !reminderBody.trim()} onClick={() => createReminder.mutate({ conversationId: selectedConversation.id, body: reminderBody.trim(), deliverAt: reminderWhen ? new Date(reminderWhen) : undefined, onlyMe: reminderOnlyMe })} className="w-full bg-[#0b4c82] hover:bg-[#083a63]">{createReminder.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Agendar lembrete</Button></div></DialogContent></Dialog><Textarea value={message} onChange={event => setMessage(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submitMessage(); } }} placeholder="Escreva uma mensagem..." className="min-h-12 resize-none rounded-2xl border-[#d7e4ef] bg-[#fbfdff]" /><Button type="submit" size="icon" disabled={(!message.trim() && files.length === 0) || uploading || sendMessage.isPending} className="h-12 w-12 rounded-2xl bg-[#0b4c82] hover:bg-[#083a63]">{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</Button></div></form></> : <div className="flex flex-1 flex-col items-center justify-center p-10 text-center"><div className="grid h-20 w-20 place-items-center rounded-3xl bg-[#e8f2fa] text-[#0b4c82]"><MessageCircle className="h-9 w-9" /></div><h2 className="mt-6 text-xl font-semibold text-[#172b4d]">Selecione uma conversa</h2><p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">Escolha uma conversa existente ou encontre um servidor no diretório para iniciar uma nova troca.</p><Button onClick={() => setNewDialogOpen(true)} className="mt-6 rounded-xl bg-[#0b4c82] hover:bg-[#083a63]"><Plus className="mr-2 h-4 w-4" />Nova conversa</Button></div>}</div>
    </section>
  </div>;
}
