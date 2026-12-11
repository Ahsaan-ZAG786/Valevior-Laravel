"use client";
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card alert" role="alert">
      <b>Something went wrong.</b>
      <p>This page couldn’t be displayed. Try again, and if it keeps happening check the server logs{error.digest ? ` (reference ${error.digest})` : ""}.</p>
      <button className="btn" onClick={reset}>Try again</button>
    </div>
  );
}
