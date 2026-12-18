"use client";

import { useMemo, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { CopyButton } from "@/components/copy-button";
import { MermaidDiagram } from "@/components/mermaid-diagram";
import { useI18n } from "@/components/language-provider";

function nodeText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const item = node as { value?: unknown; children?: unknown[] };
  if (typeof item.value === "string") return item.value;
  return Array.isArray(item.children) ? item.children.map(nodeText).join("") : "";
}

function CodeBlock({
  source,
  language,
  copyLabel,
  children,
}: {
  source: string;
  language: string;
  copyLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="my-6 overflow-hidden rounded-xl border border-base-300">
      <div className="flex items-center justify-between gap-3 bg-base-200 px-4 py-2 text-xs text-muted">
        <span className="font-mono">{language || "text"}</span>
        <CopyButton value={source} label={copyLabel} />
      </div>
      <pre className="!m-0 !rounded-t-none">{children}</pre>
    </div>
  );
}

export function Markdown({ content }: { content: string }) {
  const { t } = useI18n();

  const components = useMemo<Components>(
    () => ({
      a: ({ children, href }) => (
        <a href={href} rel="nofollow noopener noreferrer">
          {children}
        </a>
      ),
      img: ({ src, alt }) =>
        typeof src === "string" && /^(https?:\/\/|\/(?!\/))/.test(src) ? (
          <img src={src} alt={alt || ""} loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span className="block border border-dashed border-base-300 p-4 text-sm">
            {t.markdown.unsupportedImage}
          </span>
        ),
      pre: ({ node, children }) => {
        const code = node?.children.find(
          (child) => child.type === "element" && child.tagName === "code",
        );
        if (!code || code.type !== "element") return <pre>{children}</pre>;

        const value = code.properties.className;
        const classes: string[] = Array.isArray(value)
          ? value.filter((part): part is string => typeof part === "string")
          : [];
        const language = classes.find((part) => part.startsWith("language-"))?.slice(9) || "";
        const source = nodeText(code).replace(/\n$/, "");

        return language.toLowerCase() === "mermaid" ? (
          <MermaidDiagram source={source} />
        ) : (
          <CodeBlock source={source} language={language} copyLabel={t.markdown.copyCode}>
            {children}
          </CodeBlock>
        );
      },
    }),
    [t.markdown.copyCode, t.markdown.unsupportedImage],
  );

  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { plainText: ["mermaid"] }]]}
        skipHtml
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
