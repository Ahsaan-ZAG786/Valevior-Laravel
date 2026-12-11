import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in | VALEVOIR Admin", robots: { index: false } };

export default async function LoginPage(props: { searchParams: Promise<{ next?: string }> }) {
  const searchParams = await props.searchParams;
  // If already signed in, skip the form. A database outage must not break the login page itself.
  try { if (await getAdmin()) redirect("/admin"); } catch (e) {
    if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw e;
  }
  return (
    <main className="login">
      <div className="card login-card">
        <div className="wordmark">VALEVOIR</div>
        <h1>Admin sign in</h1>
        <LoginForm next={searchParams.next ?? ""} />
      </div>
    </main>
  );
}
