"use client";

import { useEffect, useState } from "react";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => setReady(true), []);

  async function copy() {
    const active = document.activeElement;
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(value);
      else copyFromSelection();
      setStatus(`已复制${label}`);
    } catch {
      setStatus("请长按或选中文字复制");
    }

    function copyFromSelection() {
      const field = document.createElement("textarea");
      field.value = value;
      field.readOnly = true;
      field.style.cssText = "position:fixed;top:0;left:0;opacity:0;";
      document.body.append(field);
      try {
        field.select();
        if (!document.execCommand("copy")) throw new Error("Copy failed");
      } finally {
        field.remove();
        if (active instanceof HTMLElement) active.focus();
      }
    }
  }

  if (!ready) return null;
  return <><button className="ed-small-button" type="button" onClick={copy}>复制{label}</button>
    <span className="ed-copy-status" role="status">{status}</span></>;
}
