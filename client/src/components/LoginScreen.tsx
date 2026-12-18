import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { trpc } from "@/lib/trpc";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useState } from "react";
import logoPrefeitura from "../img/logoPrefeitura.png";

export default function LoginScreen() {
  const utils = trpc.useUtils();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const login = trpc.auth.login.useMutation({
    onSuccess: async () => {
      await utils.auth.me.invalidate();
      // Recarrega na raiz para que o app renderize o ambiente autenticado.
      window.location.href = "/";
    },
    onError: err => {
      setError(err.message || "Não foi possível entrar. Tente novamente.");
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError("Informe o e-mail e a senha.");
      return;
    }
    login.mutate({ email, password });
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#edf5fb] px-5 py-8 text-[#172b4d] sm:px-8 lg:px-12">
      <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[#d5e8f7] opacity-70" />
      <div className="pointer-events-none absolute -bottom-48 -left-32 h-[28rem] w-[28rem] rounded-full border-[3rem] border-[#e0eef8] opacity-80" />
      <div className="relative mx-auto grid min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center gap-10 lg:grid-cols-[1.05fr_.95fr]">
        <section className="hidden lg:block">
          <div className="mb-10 flex items-center gap-4">
            <div className="h-24 w-24 shrink-0 overflow-visible bg-transparent p-0 shadow-none ring-0">
              <img src={logoPrefeitura} alt="Brasão oficial de Divisa Nova" className="h-full w-full object-contain" />
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight">Prefeitura de Divisa Nova</p>
              <p className="text-xs uppercase tracking-[.22em] text-[#6b87a2]">Governo municipal</p>
            </div>
          </div>
          <p className="max-w-xl text-sm font-semibold uppercase tracking-[.22em] text-[#0b4c82]">Comunicação interna</p>
          <h1 className="mt-4 max-w-xl text-5xl font-semibold leading-[1.08] tracking-[-.04em]">Conectando quem faz Divisa Nova acontecer.</h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-[#5c7187]">Um espaço seguro para conversar, organizar equipes e manter as reuniões da Prefeitura em movimento.</p>
          <div className="mt-9 grid max-w-lg gap-3 sm:grid-cols-2">
            <p className="flex items-center gap-2 text-sm text-[#49657e]"><CheckCircle2 className="h-4 w-4 text-[#0b4c82]" />Conversas por departamento</p>
            <p className="flex items-center gap-2 text-sm text-[#49657e]"><CheckCircle2 className="h-4 w-4 text-[#0b4c82]" />Reuniões compartilhadas</p>
          </div>
        </section>

        <section className="mx-auto w-full max-w-md rounded-[2rem] border border-[#d6e4ef] bg-white p-7 shadow-[0_24px_80px_rgba(20,60,100,.12)] sm:p-10">
          <div className="mb-8 text-center lg:text-left">
            <div className="mx-auto mb-5 h-28 w-28 overflow-hidden lg:hidden">
              <img src={logoPrefeitura} alt="Brasão oficial de Divisa Nova" className="h-full w-full object-contain" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[.2em] text-[#0b4c82]">Acesso restrito</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">Entrar no sistema</h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">Use sua conta autorizada para acessar o ambiente de comunicação interna.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-sm font-medium text-[#243b5a]">E-mail</label>
              <Input
                id="login-email"
                type="email"
                autoComplete="username"
                placeholder="seu.email@divisanova.mg.gov.br"
                value={email}
                onChange={event => setEmail(event.target.value)}
                className="h-12 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="login-password" className="text-sm font-medium text-[#243b5a]">Senha</label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="Digite sua senha"
                value={password}
                onChange={event => setPassword(event.target.value)}
                className="h-12 rounded-xl"
              />
            </div>
            {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
            <Button
              type="submit"
              disabled={login.isPending}
              className="h-12 w-full rounded-xl bg-[#0b4c82] text-base shadow-[0_8px_18px_rgba(11,76,130,.2)] hover:bg-[#083a63]"
            >
              {login.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Entrando...</> : "Acessar"}
            </Button>
          </form>

          <div className="mt-6 border-t border-[#e7eef5] pt-5 text-center">
            <p className="text-xs leading-5 text-slate-400">O acesso é exclusivo para servidores autorizados da Prefeitura de Divisa Nova.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
