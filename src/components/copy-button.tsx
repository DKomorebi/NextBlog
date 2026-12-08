"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {
      // 在不允许 Clipboard API 的环境中尝试浏览器的复制命令。
    }
  }

  const field = document.createElement("textarea");
  field.value = value;
  field.className = "fixed opacity-0";
  field.setAttribute("aria-hidden", "true");
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("复制失败");
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "done" | "failed">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2200);
    return () => window.clearTimeout(timer);
  }, [status]);

  return (
    <button
      type="button"
      className="btn btn-ghost btn-xs gap-1.5 font-normal transition-all duration-300 ease-out"
      aria-label={label}
      title={label}
      onClick={async () => {
        try {
          await copyText(value);
          setStatus("done");
        } catch {
          setStatus("failed");
        }
      }}
    >
      {status === "done" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {status === "done" ? "已复制" : status === "failed" ? "复制失败" : "复制"}
    </button>
  );
}
