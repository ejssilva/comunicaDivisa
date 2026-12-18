import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { useIsMobile } from "@/hooks/useMobile";
import { CalendarDays, LogOut, MessageCircle, PanelLeft, Settings2 } from "lucide-react";
import { useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { DashboardLayoutSkeleton } from "./DashboardLayoutSkeleton";
import LoginScreen from "./LoginScreen";
import NotificationWatcher from "./NotificationWatcher";
import logoPrefeitura from "../img/logoPrefeitura.png";

const menuItems = [
  { icon: MessageCircle, label: "Chat", path: "/" },
  { icon: CalendarDays, label: "Reuniões", path: "/reunioes" },
  { icon: Settings2, label: "Administração", path: "/admin", adminOnly: true },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { loading, user } = useAuth();
  if (loading) return <DashboardLayoutSkeleton />;
  const forceLogin = window.location.pathname === "/login";
  if (!user || forceLogin) {
    return <LoginScreen />;
  }
  return <SidebarProvider><DashboardContent>{children}</DashboardContent></SidebarProvider>;
}

function DashboardContent({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const mobile = useIsMobile();
  const visibleMenuItems = menuItems.filter(item => !item.adminOnly || user?.role === "admin");
  const active = visibleMenuItems.find(item => item.path === location);
  const profile = trpc.profile.me.useQuery(undefined, { enabled: !!user });
  const department = profile.data?.department?.name || "Departamento não definido";
  return (
    <>
      <NotificationWatcher />
      <Sidebar collapsible="icon" className="border-r border-[#dbe6f1] bg-[#f8fbff]">
        <SidebarHeader className="h-20 border-b border-[#e3edf6] justify-center">
          <div className="flex items-center gap-3 px-2">
            <button onClick={toggleSidebar} aria-label="Recolher menu" className="h-14 w-14 overflow-hidden grid place-items-center shrink-0"><img src={logoPrefeitura} alt="Brasão oficial de Divisa Nova" className="h-full w-full scale-[1.12] object-contain" /></button>
            {state !== "collapsed" && <div className="min-w-0"><p className="font-semibold text-[#172b4d] truncate">Comunica Divisa</p><p className="text-[10px] uppercase tracking-widest text-[#7590ad]">Prefeitura</p></div>}
          </div>
        </SidebarHeader>
        <SidebarContent className="px-3 py-5"><p className="px-3 pb-2 text-[10px] uppercase tracking-[.18em] text-[#8aa0b7] group-data-[collapsible=icon]:hidden">Navegação</p><SidebarMenu>{visibleMenuItems.map(item => <SidebarMenuItem key={item.path}><SidebarMenuButton isActive={location === item.path} onClick={() => setLocation(item.path)} tooltip={item.label} className="h-11 rounded-xl"><item.icon className="h-4 w-4" /><span>{item.label}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu></SidebarContent>
        <SidebarFooter className="border-t border-[#e3edf6] p-3"><DropdownMenu><DropdownMenuTrigger asChild><button className="w-full flex items-center gap-3 rounded-xl p-2 text-left hover:bg-[#edf4fb]"><Avatar className="h-9 w-9 border border-[#c9d9e8]"><AvatarFallback className="bg-[#dbeaf7] text-[#0b4c82] font-semibold">{user?.name?.slice(0, 1).toUpperCase() || "S"}</AvatarFallback></Avatar><div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden"><p className="text-sm font-medium text-[#172b4d] truncate">{user?.name || "Servidor"}</p><p className="text-xs text-[#7c91a7] truncate">{profile.data?.user?.jobTitle || "Servidor municipal"}</p><p className="text-[10px] text-[#91a5b9] truncate">{department}</p></div></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-52"><DropdownMenuItem onClick={logout} className="text-destructive"><LogOut className="mr-2 h-4 w-4" />Sair</DropdownMenuItem></DropdownMenuContent></DropdownMenu></SidebarFooter>
      </Sidebar>
      <SidebarInset className="bg-[#f4f8fc]">{mobile && <div className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-white/90 px-3 backdrop-blur"><SidebarTrigger /><span className="font-semibold text-[#172b4d]">{active?.label || "Comunica Divisa"}</span></div>}<main className="min-h-screen">{children}</main></SidebarInset>
    </>
  );
}
