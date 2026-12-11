import Link from "next/link";
export default function NotFound() {
  return <main className="login"><div className="card login-card"><h1>Page not found</h1><p><Link href="/admin">Back to admin</Link></p></div></main>;
}
