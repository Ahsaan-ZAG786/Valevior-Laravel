"use client";
import { useEffect, useRef } from "react";

// Lightweight rich text editor. The server sanitises the HTML again on save, so this is a convenience, not a security boundary.
export default function RichText({ value, onChange, label }: { value: string; onChange: (html: string) => void; label: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => { if (el.current) el.current.innerHTML = value; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const run = (cmd: string, arg?: string) => { el.current?.focus(); document.execCommand(cmd, false, arg); onChange(el.current?.innerHTML ?? ""); };
  const link = () => {
    const url = window.prompt("Link address (https://…)");
    if (url && /^(https?:\/\/|mailto:)/i.test(url)) run("createLink", url);
    else if (url) window.alert("Links must start with https://, http:// or mailto:");
  };
  const B = ({ c, a, t, children }: { c?: string; a?: string; t: string; children: React.ReactNode }) => (
    <button type="button" className="rte-btn" title={t} aria-label={t} onMouseDown={(e) => e.preventDefault()} onClick={() => (c ? run(c, a) : link())}>{children}</button>
  );
  return (
    <div className="rte">
      <div className="rte-bar" role="toolbar" aria-label={`${label} formatting`}>
        <B c="bold" t="Bold"><b>B</b></B><B c="italic" t="Italic"><i>I</i></B>
        <B c="formatBlock" a="h2" t="Heading">H2</B><B c="formatBlock" a="h3" t="Subheading">H3</B><B c="formatBlock" a="p" t="Paragraph">¶</B>
        <B c="insertUnorderedList" t="Bullet list">• List</B><B c="insertOrderedList" t="Numbered list">1. List</B>
        <B t="Link">Link</B><B c="removeFormat" t="Clear formatting">Clear</B>
      </div>
      <div ref={el} className="rte-body" contentEditable role="textbox" aria-multiline="true" aria-label={label} suppressContentEditableWarning
        onInput={() => onChange(el.current?.innerHTML ?? "")}
        onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }} />
    </div>
  );
}
