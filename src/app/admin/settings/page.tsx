import { requireAdmin } from "@/lib/auth";
import { SETTING_DEFAULTS, getSetting, type Settings } from "@/lib/settings";
import SettingsForm from "@/components/admin/SettingsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings | VALEVOIR Admin" };

export default async function SettingsPage() {
  const user = await requireAdmin();
  let s: Settings = SETTING_DEFAULTS, failed = false;
  try { const [store, delivery, tax, payment] = await Promise.all([getSetting("store"), getSetting("delivery"), getSetting("tax"), getSetting("payment")]); s = { store, delivery, tax, payment }; } catch (e) { console.error("[settings] failed:", e); failed = true; }
  return (<><h1 className="page-title">Settings</h1>{failed ? <div className="card alert" role="alert"><b>Can’t load settings.</b><p>The database isn’t reachable.</p></div> : <SettingsForm initial={s} canEdit={user.role !== "STAFF"} />}</>);
}
