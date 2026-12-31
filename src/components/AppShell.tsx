import { LogOut, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { EmptyState, Panel } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem,
  SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { HOTEL_NAME } from "@/domain/config";
import { canOpen, NAV } from "@/lib/access";
import { useAuth, useStaff } from "@/store/auth";
import { resetDemoData } from "@/store/store";

function Nav({ onReset }: { onReset: () => void }) {
  const user = useStaff();
  const { signOut } = useAuth();
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" className="hover:bg-transparent">
              <Link to="/dashboard" onClick={() => setOpenMobile(false)}>
                <img src="/favicon.svg" alt="" className="size-8 rounded-md ring-1 ring-white/25" />
                <span className="font-serif text-xl text-white">BioStay OS</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {NAV.filter((n) => n.roles.includes(user.role)).map(({ path, label, icon: Icon }) => (
              <SidebarMenuItem key={path}>
                <SidebarMenuButton asChild tooltip={label} isActive={pathname.startsWith(path)}>
                  <Link to={path} onClick={() => setOpenMobile(false)} aria-current={pathname.startsWith(path) ? "page" : undefined}><Icon aria-hidden /><span>{label}</span></Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem><SidebarMenuButton tooltip="Reset demo data" onClick={onReset}><RotateCcw aria-hidden /><span>Reset demo data</span></SidebarMenuButton></SidebarMenuItem>
          <SidebarMenuItem><SidebarMenuButton tooltip="Logout" onClick={() => void signOut()}><LogOut aria-hidden /><span>Logout</span></SidebarMenuButton></SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export function AppShell() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const [resetting, setResetting] = useState(false);
  if (loading) return <p className="p-10 text-center text-sm text-muted-foreground" role="status">Loading BioStay OS…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: pathname }} />;
  return (
    <SidebarProvider>
      <Nav onReset={() => setResetting(true)} />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b bg-card px-4">
          <SidebarTrigger />
          <p className="truncate text-sm font-medium">{HOTEL_NAME}</p>
          <div className="ml-auto min-w-0 text-right leading-tight">
            <p className="truncate text-sm font-medium">{user.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">{user.role}</p>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl p-4 sm:p-6">
          {canOpen(user.role, pathname) ? <Outlet /> : (
            <Panel><EmptyState title="This page is not available for your role">Your account is set up as {user.role}. Use the menu to open the pages you work with.</EmptyState></Panel>
          )}
        </main>
      </SidebarInset>
      <Dialog open={resetting} onOpenChange={setResetting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset demo data?</DialogTitle>
            <DialogDescription>
              Every room, booking, protocol, passport and feedback record in this browser goes back to the original sample data. Room 204 is set to 90 minutes after a scented clean again. Staff accounts are not affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetting(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { resetDemoData(); setResetting(false); toast.success("Demo data reset"); }}>Reset demo data</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SidebarProvider>
  );
}
