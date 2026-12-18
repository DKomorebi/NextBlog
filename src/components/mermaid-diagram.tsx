"use client";

import { useEffect, useState } from "react";
import { Check, Code2, Download, Eye, Images, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { useI18n } from "@/components/language-provider";

let nextDiagramId = 0;
let renderQueue: Promise<void> = Promise.resolve();

function themeColor(name: string, fallback: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return /^#[\da-f]{6}$/i.test(value) ? value : fallback;
}

function renderMermaid(source: string, theme: string): Promise<string> {
  const job = renderQueue.then(async () => {
    const mermaid = (await import("mermaid")).default;
    const dark = theme === "dimo-dark";
    const paper = themeColor("--color-base-100", dark ? "#111a19" : "#faf9f6");
    const surface = themeColor("--color-base-200", dark ? "#192423" : "#efeee8");
    const border = themeColor("--color-base-300", dark ? "#30403c" : "#dedfd7");
    const ink = themeColor("--color-base-content", dark ? "#e3eae5" : "#252c2a");
    const accent = themeColor("--color-primary", dark ? "#83c5b3" : "#2f7068");

    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      suppressErrorRendering: true,
      maxTextSize: 20000,
      theme: "base",
      themeVariables: {
        darkMode: dark,
        background: paper,
        primaryColor: surface,
        primaryTextColor: ink,
        primaryBorderColor: accent,
        secondaryColor: paper,
        secondaryTextColor: ink,
        secondaryBorderColor: border,
        tertiaryColor: surface,
        tertiaryTextColor: ink,
        lineColor: accent,
        textColor: ink,
        noteBkgColor: surface,
        noteTextColor: ink,
        noteBorderColor: border,
        fontFamily: 'Arial, "Microsoft YaHei", sans-serif',
      },
      flowchart: { htmlLabels: false },
    });

    const { svg } = await mermaid.render(`dimo-diagram-${++nextDiagramId}`, source);
    return svg;
  });
  renderQueue = job.then(() => undefined, () => undefined);
  return job;
}

async function copySvgImage(svg: string, unsupportedMsg: string) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error(unsupportedMsg);
  }
  await navigator.clipboard.write([
    new ClipboardItem({
      "image/svg+xml": new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
    }),
  ]);
}

export function MermaidDiagram({ source }: { source: string }) {
  const { t } = useI18n();
  const [showSource, setShowSource] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");
  const [theme, setTheme] = useState("dimo");
  const [imageCopyState, setImageCopyState] = useState<"idle" | "done" | "failed">("idle");

  useEffect(() => {
    if (imageCopyState === "idle") return;
    const timer = window.setTimeout(() => setImageCopyState("idle"), 2200);
    return () => window.clearTimeout(timer);
  }, [imageCopyState]);

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setTheme(root.dataset.theme || "dimo");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (source.length > 20000) {
        setError(t.mermaid.tooLong);
        setSvg("");
        return;
      }
      setError("");
      void renderMermaid(source, theme)
        .then((nextSvg) => {
          if (active) setSvg(nextSvg);
        })
        .catch((cause) => {
          if (active) {
            setSvg("");
            setError(cause instanceof Error ? cause.message : t.mermaid.syntaxError);
          }
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [source, theme, t.mermaid.tooLong, t.mermaid.syntaxError]);

  const downloadSvg = () => {
    if (!svg) return;
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "diagram.svg";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <figure className="my-7 overflow-hidden rounded-2xl border border-base-300 bg-base-100/90 shadow-[0_10px_30px_#203b3010]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-base-300 bg-base-200/55 px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn btn-ghost btn-sm gap-1.5 font-normal"
            onClick={() => setShowSource((current) => !current)}
            aria-pressed={showSource}
            aria-label={showSource ? t.mermaid.viewImage : t.mermaid.viewSource}
          >
            {showSource ? <Eye size={16} aria-hidden="true" /> : <Code2 size={16} aria-hidden="true" />}
            {showSource ? t.mermaid.viewImage : t.mermaid.viewSource}
          </button>
          <span className="text-xs text-muted">Mermaid</span>
        </div>
        <div className="flex flex-wrap items-center gap-0.5">
          {!showSource && (
            <>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setZoom((value) => Math.max(0.5, Math.round((value - 0.2) * 10) / 10))}
                disabled={zoom <= 0.5}
                aria-label={t.mermaid.zoomOut}
                title={t.mermaid.zoomOut}
              >
                <ZoomOut size={15} aria-hidden="true" />
              </button>
              <span className="min-w-10 text-center font-mono text-xs text-muted">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setZoom((value) => Math.min(2.5, Math.round((value + 0.2) * 10) / 10))}
                disabled={zoom >= 2.5}
                aria-label={t.mermaid.zoomIn}
                title={t.mermaid.zoomIn}
              >
                <ZoomIn size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setZoom(1)}
                disabled={zoom === 1}
                aria-label={t.mermaid.resetZoom}
                title={t.mermaid.resetZoom}
              >
                <RotateCcw size={14} aria-hidden="true" />
              </button>
            </>
          )}
          <CopyButton value={source} label={t.mermaid.copySource} />
          <button
            type="button"
            className="btn btn-ghost btn-xs gap-1.5 font-normal"
            onClick={async () => {
              try {
                await copySvgImage(svg, t.mermaid.copyNotSupported);
                setImageCopyState("done");
              } catch {
                setImageCopyState("failed");
              }
            }}
            disabled={!svg}
            aria-label={t.mermaid.copyImage}
            title={t.mermaid.copySvgTitle}
          >
            {imageCopyState === "done" ? <Check size={14} aria-hidden="true" /> : <Images size={14} aria-hidden="true" />}
            <span className="hidden sm:inline">
              {imageCopyState === "done"
                ? t.common.copied
                : imageCopyState === "failed"
                  ? t.common.copyFailed
                  : t.mermaid.copyImage}
            </span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs gap-1.5 font-normal"
            onClick={downloadSvg}
            disabled={!svg}
            aria-label={t.mermaid.downloadSvgTitle}
            title={t.mermaid.downloadSvgTitle}
          >
            <Download size={14} aria-hidden="true" />
            <span className="hidden sm:inline">{t.mermaid.downloadSvg}</span>
          </button>
        </div>
      </div>

      {showSource ? (
        <pre className="!m-0 max-h-[65vh] overflow-auto !rounded-none p-5 text-sm leading-7">
          <code>{source}</code>
        </pre>
      ) : error ? (
        <div className="p-6 text-sm text-error" role="alert">
          {t.mermaid.renderFailed}
          {error}
        </div>
      ) : svg ? (
        <div className="max-h-[70vh] min-h-[180px] overflow-auto p-4 sm:p-6" aria-label={t.mermaid.diagramAria}>
          <div
            className="mx-auto [&_svg]:!h-auto [&_svg]:!w-full [&_svg]:!max-w-none"
            style={{ width: `${zoom * 100}%` }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
      ) : (
        <div className="p-6 text-sm text-muted" role="status">
          {t.mermaid.drawing}
        </div>
      )}
    </figure>
  );
}
