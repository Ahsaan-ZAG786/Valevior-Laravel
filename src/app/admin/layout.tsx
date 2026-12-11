import AdminShell from "@/components/admin/AdminShell";
import { ToastProvider } from "@/components/admin/Toast";
import { requireAdmin } from "@/lib/auth";
import { logoutAction } from "../login/actions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin(); // redirects to /login if the session is missing or the user is deactivated
  return (
    <ToastProvider>
      <AdminShell name={user.name} role={user.role} logout={logoutAction}>
        {children}
      </AdminShell>
    </ToastProvider>
  );
}
