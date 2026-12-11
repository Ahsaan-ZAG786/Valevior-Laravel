"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV = [
  ["Overview", "/admin"], ["Orders", "/admin/orders"], ["Products", "/admin/products"], ["Collections", "/admin/collections"],
  ["Inventory", "/admin/inventory"], ["Customers", "/admin/customers"], ["Discounts", "/admin/discounts"],
  ["Content & Pages", "/admin/pages"], ["Blog", "/admin/blog"], ["Theme Editor", "/admin/theme"],
  ["Media Library", "/admin/media"], ["Analytics", "/admin/analytics"], ["Settings", "/admin/settings"],
] as const;

export default function AdminShell(p: { name: string; role: string; logout: () => Promise<void>; children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/admin" ? path === href : path.startsWith(href));
  return (
    <div className="shell">
      <aside className={"side" + (open ? " open" : "")} aria-label="Admin navigation">
        <div className="wordmark light">VALEVOIR</div>
        <nav>
          {NAV.map(([label, href]) => (
            <div key={href} className="navgrp">
              <Link href={href} className={active(href) && !(href === "/admin/products" && path !== "/admin/products") ? "on" : ""} aria-current={path === href ? "page" : undefined} onClick={() => setOpen(false)}>
                {label}
              </Link>
              {href === "/admin/products" && path.startsWith("/admin/products") && (
                <div className="sub">
                  <Link href="/admin/products" className={path === "/admin/products" ? "on" : ""} onClick={() => setOpen(false)}>All products</Link>
                  <Link href="/admin/products/new" className={path === "/admin/products/new" ? "on" : ""} onClick={() => setOpen(false)}>Add product</Link>
                </div>
              )}
            </div>
          ))}
        </nav>
        <Link href="/storefront/index.html" className="side-foot" target="_blank">View storefront</Link>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <div className="main">
        <header className="top">
          <button className="btn menu" onClick={() => setOpen(!open)} aria-label="Toggle navigation" aria-expanded={open}>☰</button>
          <span className="grow" />
          <span className="who">{p.name} <small>{p.role.toLowerCase()}</small></span>
          <form action={p.logout}><button className="btn">Sign out</button></form>
        </header>
        <div className="content">{p.children}</div>
      </div>
    </div>
  );
}
