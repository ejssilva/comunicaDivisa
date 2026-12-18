import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { ImagePlus, Loader2, Pencil, Plus, ShieldCheck, UserPlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const ROLE_LABELS: Record<string, string> = { admin: "Administrador", user: "Usuário" };

function initials(name?: string | null) { return (name || "Servidor").split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase(); }

type EditUserInput = {
  userId: number;
  name: string;
  email: string;
  password?: string;
  departmentId: number | null;
  jobTitle: string;
  isActive: boolean;
  role: "user" | "admin";
  avatarUrl: string | null;
};

// Envia a imagem escolhida para o endpoint interno e devolve a URL pública.
async function uploadAvatar(file: File): Promise<string> {
  const response = await fetch("/api/avatars", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/octet-stream", "x-file-name": encodeURIComponent(file.name) },
    body: file,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || "Não foi possível enviar a imagem.");
  return payload.url as string;
}

export default function Admin() {
  const { user, isAuthenticated } = useAuth();
  const isAdmin = isAuthenticated && user?.role === "admin";
  const departments = trpc.admin.departments.useQuery(undefined, { enabled: isAdmin });
  const users = trpc.admin.users.useQuery(undefined, { enabled: isAdmin });
  const createUser = trpc.admin.createUser.useMutation({
    onSuccess: () => { users.refetch(); toast.success("Servidor cadastrado."); },
    onError: error => toast.error(error.message),
  });
  const update = trpc.admin.updateUser.useMutation({
    onSuccess: () => { users.refetch(); toast.success("Perfil atualizado."); },
    onError: error => toast.error(error.message),
  });

  if (!isAdmin) return <div className="p-8 text-center text-slate-500">Acesso restrito à administração.</div>;

  return (
    <div className="p-4 md:p-8 max-w-[1200px] mx-auto">
      <header className="mb-7">
        <p className="text-xs uppercase tracking-[.2em] font-semibold text-[#0b4c82]">Gestão institucional</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#172b4d]">Administração</h1>
        <p className="mt-1 text-sm text-slate-500">Cadastre servidores, defina o nível de acesso e organize a estrutura da Prefeitura.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="space-y-6">
          <NewUserCard
            departments={departments.data || []}
            saving={createUser.isPending}
            onCreate={data => createUser.mutate(data)}
          />
          <DepartmentCard departments={departments.data || []} onCreated={() => departments.refetch()} />
        </div>

        <section className="rounded-3xl border border-[#dbe7f1] bg-white p-6 shadow-[0_20px_60px_rgba(25,65,105,.06)]">
          <div className="mb-5">
            <h2 className="font-semibold text-[#172b4d]">Servidores</h2>
            <p className="mt-1 text-xs text-slate-400">Ajuste departamento, cargo e nível de acesso de cada perfil.</p>
          </div>
          <div className="space-y-3">
            {users.data?.map(item => (
              <UserRow
                key={item.user.id}
                item={item}
                departments={departments.data || []}
                saving={update.isPending}
                onSave={data => update.mutateAsync(data)}
              />
            ))}
            {!users.data?.length && (
              <div className="rounded-2xl border border-dashed border-[#cbdde9] p-8 text-center text-sm text-slate-400">Os servidores aparecem aqui após o cadastro.</div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function NewUserCard({
  departments,
  onCreate,
  saving,
}: {
  departments: Array<{ id: number; name: string }>;
  onCreate: (data: { name: string; email: string; password: string; role: "user" | "admin"; departmentId: number | null; jobTitle: string; avatarUrl: string | null }) => void;
  saving: boolean;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"user" | "admin">("user");
  const [departmentId, setDepartmentId] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const photoInputRef = useRef<HTMLInputElement>(null);

  const reset = () => { setName(""); setEmail(""); setPassword(""); setRole("user"); setDepartmentId(""); setJobTitle(""); setAvatarUrl(null); setError(""); };

  async function handlePhoto(selected: FileList | null) {
    const file = selected?.[0];
    if (!file) return;
    setUploading(true);
    try {
      setAvatarUrl(await uploadAvatar(file));
      setError("");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
    }
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setError("Informe o nome completo.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Informe um e-mail válido.");
    if (password.length < 6) return setError("A senha deve ter ao menos 6 caracteres.");
    setError("");
    onCreate({ name, email, password, role, departmentId: departmentId ? Number(departmentId) : null, jobTitle, avatarUrl });
    reset();
  };

  return (
    <section className="rounded-3xl border border-[#dbe7f1] bg-white p-6 shadow-[0_20px_60px_rgba(25,65,105,.06)]">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#e7f1fa] text-[#0b4c82]"><UserPlus className="h-5 w-5" /></div>
        <div><h2 className="font-semibold text-[#172b4d]">Cadastrar servidor</h2><p className="text-xs text-slate-400">Crie o acesso com e-mail e senha</p></div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-3">
        <div className="flex items-center gap-3">
          <Avatar className="h-14 w-14 border border-[#c9d9e8]">
            {avatarUrl ? <AvatarImage src={avatarUrl} alt="Imagem de perfil" /> : null}
            <AvatarFallback className="bg-[#dbeaf7] text-sm font-semibold text-[#0b4c82]">{initials(name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Imagem de perfil</p>
            <p className="mt-0.5 text-xs text-slate-400">Opcional · PNG, JPG, WEBP ou GIF até 5 MB</p>
            <div className="mt-2 flex items-center gap-3">
              <input ref={photoInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={event => { void handlePhoto(event.target.files); event.target.value = ""; }} />
              <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => photoInputRef.current?.click()} className="rounded-xl">
                {uploading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Enviando...</> : <><ImagePlus className="mr-2 h-4 w-4" />Enviar imagem</>}
              </Button>
              {avatarUrl && <button type="button" onClick={() => setAvatarUrl(null)} className="text-xs text-slate-400 hover:text-red-500">Remover</button>}
            </div>
          </div>
        </div>
        <Input placeholder="Nome completo" value={name} onChange={event => setName(event.target.value)} />
        <Input type="email" autoComplete="off" placeholder="E-mail institucional" value={email} onChange={event => setEmail(event.target.value)} />
        <Input type="password" autoComplete="new-password" placeholder="Senha (mínimo 6 caracteres)" value={password} onChange={event => setPassword(event.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <select value={role} onChange={event => setRole(event.target.value as "user" | "admin")} aria-label="Nível de acesso" className="h-10 rounded-xl border border-[#dbe7f1] bg-white px-3 text-sm text-[#526b86]">
            <option value="user">Usuário</option>
            <option value="admin">Administrador</option>
          </select>
          <select value={departmentId} onChange={event => setDepartmentId(event.target.value)} aria-label="Departamento" className="h-10 rounded-xl border border-[#dbe7f1] bg-white px-3 text-sm text-[#526b86]">
            <option value="">Sem departamento</option>
            {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
          </select>
        </div>
        <Input placeholder="Cargo (opcional)" value={jobTitle} onChange={event => setJobTitle(event.target.value)} />
        {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}
        <Button type="submit" disabled={saving} className="h-11 w-full rounded-xl bg-[#0b4c82] hover:bg-[#083a63]">
          {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Cadastrando...</> : <><Plus className="mr-2 h-4 w-4" />Cadastrar servidor</>}
        </Button>
      </form>
    </section>
  );
}

function DepartmentCard({ departments, onCreated }: { departments: Array<{ id: number; name: string }>; onCreated: () => void }) {
  const [departmentName, setDepartmentName] = useState("");
  const [departmentError, setDepartmentError] = useState("");
  const create = trpc.admin.createDepartment.useMutation({
    onSuccess: () => { onCreated(); setDepartmentName(""); toast.success("Departamento cadastrado."); },
    onError: error => toast.error(error.message),
  });

  return (
    <section className="rounded-3xl border border-[#dbe7f1] bg-white p-6 shadow-[0_20px_60px_rgba(25,65,105,.06)]">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#e7f1fa] text-[#0b4c82]"><ShieldCheck className="h-5 w-5" /></div>
        <div><h2 className="font-semibold text-[#172b4d]">Departamentos</h2><p className="text-xs text-slate-400">Estrutura institucional</p></div>
      </div>
      <form onSubmit={event => { event.preventDefault(); if (!departmentName.trim()) return setDepartmentError("Informe o nome do departamento."); setDepartmentError(""); create.mutate({ name: departmentName }); }} className="mt-6 space-y-2">
        <div className="flex gap-2">
          <Input required placeholder="Novo departamento" value={departmentName} onChange={event => setDepartmentName(event.target.value)} />
          <Button size="icon" disabled={create.isPending} className="shrink-0 rounded-xl bg-[#0b4c82] hover:bg-[#083a63]"><Plus className="h-4 w-4" /></Button>
        </div>
        {departmentError && <p role="alert" className="text-xs font-medium text-red-700">{departmentError}</p>}
      </form>
      <div className="mt-5 space-y-2">
        {departments.map(item => <div key={item.id} className="rounded-xl bg-[#f4f8fc] px-3 py-2 text-sm text-[#526b86]">{item.name}</div>)}
        {!departments.length && <p className="text-sm text-slate-400">Cadastre o primeiro departamento.</p>}
      </div>
    </section>
  );
}

function UserRow({
  item,
  departments,
  onSave,
  saving,
}: {
  item: any;
  departments: Array<{ id: number; name: string }>;
  onSave: (data: EditUserInput) => Promise<unknown>;
  saving: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const role = (item.user.role === "admin" ? "admin" : "user") as "user" | "admin";
  const departmentName = item.department?.name || departments.find(department => department.id === item.user.departmentId)?.name || "Sem departamento";

  return (
    <>
      <div className="flex flex-col gap-4 rounded-2xl border border-[#e5edf4] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar className="h-11 w-11 shrink-0 border border-[#dbe7f1]">
            {item.user.avatarUrl ? <AvatarImage src={item.user.avatarUrl} alt={item.user.name || "Servidor"} /> : null}
            <AvatarFallback className="bg-[#dbeaf7] text-xs font-semibold text-[#0b4c82]">{initials(item.user.name)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#243b5a]">{item.user.name || item.user.email || "Servidor sem nome"}</p>
            <p className="truncate text-xs text-slate-400">{item.user.email || "Sem e-mail"}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${role === "admin" ? "bg-[#e7f1fa] text-[#0b4c82]" : "bg-slate-100 text-slate-500"}`}>{ROLE_LABELS[role]}</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${item.user.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{item.user.isActive ? "Ativo" : "Inativo"}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 sm:justify-end">
          <div className="min-w-0 text-xs sm:text-right">
            <p className="truncate font-medium text-[#526b86]">{departmentName}</p>
            <p className="truncate text-slate-400">{item.user.jobTitle || "Sem cargo"}</p>
          </div>
          <Button type="button" variant="outline" size="sm" className="shrink-0 rounded-xl" onClick={() => setEditing(true)}>
            <Pencil className="mr-2 h-4 w-4" />Editar
          </Button>
        </div>
      </div>

      <EditUserDialog
        open={editing}
        onOpenChange={setEditing}
        item={item}
        departments={departments}
        onSave={onSave}
        saving={saving}
      />
    </>
  );
}

function EditUserDialog({
  open,
  onOpenChange,
  item,
  departments,
  onSave,
  saving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: any;
  departments: Array<{ id: number; name: string }>;
  onSave: (data: EditUserInput) => Promise<unknown>;
  saving: boolean;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [role, setRole] = useState<"user" | "admin">("user");
  const [isActive, setIsActive] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Repopula os campos sempre que o diálogo é aberto.
  useEffect(() => {
    if (!open) return;
    setName(item.user.name || "");
    setEmail(item.user.email || "");
    setPassword("");
    setDepartmentId(item.user.departmentId ? String(item.user.departmentId) : "");
    setJobTitle(item.user.jobTitle || "");
    setRole(item.user.role === "admin" ? "admin" : "user");
    setIsActive(Boolean(item.user.isActive));
    setAvatarUrl(item.user.avatarUrl || null);
    setError("");
  }, [open, item]);

  async function handlePhoto(selected: FileList | null) {
    const file = selected?.[0];
    if (!file) return;
    setUploading(true);
    try {
      setAvatarUrl(await uploadAvatar(file));
      setError("");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Não foi possível enviar a imagem.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("Informe o nome completo.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Informe um e-mail válido.");
    if (password && password.length < 6) return setError("A senha deve ter ao menos 6 caracteres.");
    setError("");
    try {
      await onSave({
        userId: item.user.id,
        name,
        email: email.trim(),
        ...(password ? { password } : {}),
        departmentId: departmentId ? Number(departmentId) : null,
        jobTitle,
        isActive,
        role,
        avatarUrl,
      });
      setPassword("");
      onOpenChange(false);
    } catch {
      // O erro já é exibido pelo toast da mutation.
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Editar servidor</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center gap-3">
            <Avatar className="h-14 w-14 border border-[#c9d9e8]">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt="Imagem de perfil" /> : null}
              <AvatarFallback className="bg-[#dbeaf7] text-sm font-semibold text-[#0b4c82]">{initials(name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Imagem de perfil</p>
              <div className="mt-2 flex items-center gap-3">
                <input ref={photoInputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={event => { void handlePhoto(event.target.files); event.target.value = ""; }} />
                <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => photoInputRef.current?.click()} className="rounded-xl">
                  {uploading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Enviando...</> : <><ImagePlus className="mr-2 h-4 w-4" />Enviar</>}
                </Button>
                {avatarUrl && <button type="button" onClick={() => setAvatarUrl(null)} className="text-xs text-slate-400 hover:text-red-500">Remover</button>}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-500">Nome completo</label>
            <Input value={name} onChange={event => setName(event.target.value)} placeholder="Nome completo" />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-500">E-mail institucional</label>
            <Input value={email} onChange={event => setEmail(event.target.value)} placeholder="E-mail institucional" />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-500">Nova senha (deixe em branco para manter)</label>
            <Input type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Mínimo 6 caracteres" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500">Departamento</label>
              <select value={departmentId} onChange={event => setDepartmentId(event.target.value)} className="h-10 w-full rounded-xl border border-[#dbe7f1] bg-white px-3 text-sm text-[#526b86]">
                <option value="">Sem departamento</option>
                {departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-500">Nível de acesso</label>
              <select value={role} onChange={event => setRole(event.target.value as "user" | "admin")} className="h-10 w-full rounded-xl border border-[#dbe7f1] bg-white px-3 text-sm text-[#526b86]">
                <option value="user">Usuário</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-500">Cargo</label>
            <Input value={jobTitle} onChange={event => setJobTitle(event.target.value)} placeholder="Cargo" />
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#f4f8fc] px-3 py-2.5">
            <span className="text-sm font-medium text-[#526b86]">Conta ativa</span>
            <button type="button" onClick={() => setIsActive(value => !value)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{isActive ? "Ativo" : "Inativo"}</button>
          </div>

          {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving} className="rounded-xl bg-[#0b4c82] hover:bg-[#083a63]">
              {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Salvando...</> : "Salvar alterações"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
