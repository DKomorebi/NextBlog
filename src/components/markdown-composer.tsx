"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown as MarkdownExtension } from "@tiptap/markdown";
import Image from "@tiptap/extension-image";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Braces,
  Code2,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Undo2,
  Redo2,
  Check,
  X,
  type LucideIcon,
} from "lucide-react";
import { toIntlLocale } from "@/lib/i18n";
import { useI18n } from "@/components/language-provider";

function Tool({
  label,
  icon: Icon,
  onClick,
  active = false,
  disabled = false,
  text,
}: {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  text?: string;
}) {
  return (
    <button
      type="button"
      className={`btn btn-ghost btn-sm h-9 min-h-9 gap-1.5 rounded-lg px-2.5 font-normal transition-all duration-300 ease-out ${
        active ? "bg-primary/10 text-primary" : "text-muted hover:text-base-content"
      }`}
      onClick={onClick}
      onMouseDown={(event) => event.preventDefault()}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
    >
      <Icon size={16} aria-hidden="true" />
      {text && <span className="text-xs">{text}</span>}
    </button>
  );
}

export function MarkdownComposer({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { locale, t } = useI18n();
  const [mode, setMode] = useState<"visual" | "source">("visual");
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkHref, setLinkHref] = useState("https://");
  const [linkError, setLinkError] = useState("");
  const [, setSelectionVersion] = useState(0);
  const onChangeRef = useRef(onChange);
  const visualDirtyRef = useRef(false);
  const placeholderRef = useRef(t.composer.placeholder);
  onChangeRef.current = onChange;
  placeholderRef.current = t.composer.placeholder;

  const extensions = useMemo(
    () => [
      StarterKit.configure({ link: { openOnClick: false } }),
      Image.configure({ allowBase64: false }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: () => placeholderRef.current }),
      MarkdownExtension.configure({ markedOptions: { gfm: true } }),
    ],
    [],
  );

  const editor = useEditor({
    extensions,
    content: value,
    contentType: "markdown",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        "aria-label": t.composer.editorAria,
        class: "min-h-[500px] px-5 py-7 outline-none sm:px-9 sm:py-9 lg:px-14 lg:py-12",
      },
    },
    onUpdate: ({ editor: current }) => {
      visualDirtyRef.current = true;
      onChangeRef.current(current.getMarkdown());
    },
  });

  // 语言切换时原地刷新 Tiptap 空白占位符与无障碍标签，不重建实例、不丢失光标
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.setOptions({
      editorProps: {
        attributes: {
          "aria-label": t.composer.editorAria,
          class: "min-h-[500px] px-5 py-7 outline-none sm:px-9 sm:py-9 lg:px-14 lg:py-12",
        },
      },
    });
    editor.view.dispatch(editor.state.tr);
  }, [editor, t.composer.editorAria, t.composer.placeholder]);

  useEffect(() => {
    if (!editor) return;
    const refresh = () => setSelectionVersion((current) => current + 1);
    editor.on("selectionUpdate", refresh);
    return () => {
      editor.off("selectionUpdate", refresh);
    };
  }, [editor]);

  const toggleMode = () => {
    if (!editor) return;
    setLinkOpen(false);
    if (mode === "visual") {
      if (visualDirtyRef.current) {
        const markdown = editor.getMarkdown();
        if (markdown !== value) onChangeRef.current(markdown);
      }
      setMode("source");
    } else {
      editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
      visualDirtyRef.current = false;
      setMode("visual");
      requestAnimationFrame(() => editor.commands.focus());
    }
  };

  const addLink = () => {
    if (!editor) return;
    setLinkHref(editor.getAttributes("link").href || "https://");
    setLinkError("");
    setLinkOpen(true);
  };

  const applyLink = () => {
    if (!editor) return;
    const href = linkHref.trim();
    if (!/^(https?:\/\/|mailto:)/i.test(href) || href === "https://") {
      setLinkError(t.composer.linkInvalid);
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setLinkOpen(false);
  };

  const addMermaid = () => {
    if (!editor) return;
    const position = editor.state.selection.$from.after();
    editor
      .chain()
      .insertContentAt(position, {
        type: "codeBlock",
        attrs: { language: "mermaid" },
      })
      .setTextSelection(position + 1)
      .focus()
      .run();
  };

  return (
    <section className="overflow-hidden rounded-[24px] border border-base-300 bg-base-100 shadow-[0_18px_60px_#203b3010]">
      <div className="flex items-center justify-between gap-2 border-b border-base-300 bg-base-200/55 px-3 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {mode === "visual" && editor && (
            <>
              <Tool
                label={t.composer.heading2}
                icon={Heading2}
                active={editor.isActive("heading", { level: 2 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              />
              <Tool
                label={t.composer.bold}
                icon={Bold}
                active={editor.isActive("bold")}
                onClick={() => editor.chain().focus().toggleBold().run()}
              />
              <Tool
                label={t.composer.italic}
                icon={Italic}
                active={editor.isActive("italic")}
                onClick={() => editor.chain().focus().toggleItalic().run()}
              />
              <Tool
                label={t.composer.link}
                icon={Link2}
                active={editor.isActive("link")}
                onClick={addLink}
              />
              <span className="mx-1 hidden h-5 w-px bg-base-300 sm:block" aria-hidden="true" />
              <Tool
                label={t.composer.bulletList}
                icon={List}
                active={editor.isActive("bulletList")}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
              />
              <Tool
                label={t.composer.orderedList}
                icon={ListOrdered}
                active={editor.isActive("orderedList")}
                onClick={() => editor.chain().focus().toggleOrderedList().run()}
              />
              <Tool
                label={t.composer.blockquote}
                icon={Quote}
                active={editor.isActive("blockquote")}
                onClick={() => editor.chain().focus().toggleBlockquote().run()}
              />
              <Tool
                label={t.composer.divider}
                icon={Minus}
                onClick={() => editor.chain().focus().setHorizontalRule().run()}
              />
              <span className="mx-1 hidden h-5 w-px bg-base-300 sm:block" aria-hidden="true" />
              <Tool
                label={t.composer.inlineCode}
                icon={Code2}
                active={editor.isActive("code")}
                onClick={() => editor.chain().focus().toggleCode().run()}
              />
              <Tool
                label={t.composer.mermaidDiagram}
                text={t.composer.mermaidShort}
                icon={Braces}
                active={editor.isActive("codeBlock", { language: "mermaid" })}
                onClick={addMermaid}
              />
              <Tool
                label={t.composer.undo}
                icon={Undo2}
                disabled={!editor.can().undo()}
                onClick={() => editor.chain().focus().undo().run()}
              />
              <Tool
                label={t.composer.redo}
                icon={Redo2}
                disabled={!editor.can().redo()}
                onClick={() => editor.chain().focus().redo().run()}
              />
            </>
          )}
          {mode === "source" && (
            <span className="px-2 text-sm text-muted">{t.composer.markdownSource}</span>
          )}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm shrink-0 gap-2 rounded-lg font-normal"
          onClick={toggleMode}
          disabled={!editor}
        >
          <Code2 size={16} aria-hidden="true" />
          <span className="hidden sm:inline">
            {mode === "visual" ? t.composer.viewSource : t.composer.backToVisual}
          </span>
          <span className="sm:hidden">
            {mode === "visual" ? t.composer.sourceShort : t.composer.visualShort}
          </span>
        </button>
      </div>
      {linkOpen && mode === "visual" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-base-300 bg-base-200/35 px-4 py-3 sm:px-6">
          <input
            aria-label={t.composer.linkAria}
            className="input input-sm min-w-[180px] flex-1 bg-base-100"
            value={linkHref}
            onChange={(event) => {
              setLinkHref(event.target.value);
              setLinkError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyLink();
              }
            }}
            autoFocus
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={applyLink}
            aria-label={t.composer.applyLinkAria}
          >
            <Check size={15} aria-hidden="true" />
            {t.composer.apply}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setLinkOpen(false)}
            aria-label={t.composer.cancelLinkAria}
          >
            <X size={15} aria-hidden="true" />
          </button>
          {linkError && (
            <span className="w-full text-xs text-error" role="alert">
              {linkError}
            </span>
          )}
        </div>
      )}
      {mode === "visual" ? (
        <div className="[&_.tiptap]:mx-auto [&_.tiptap]:max-w-[780px] [&_.tiptap]:break-words [&_.tiptap]:text-[16px] [&_.tiptap]:leading-[1.95] [&_.tiptap_h1]:my-6 [&_.tiptap_h1]:text-3xl [&_.tiptap_h2]:my-6 [&_.tiptap_h2]:text-2xl [&_.tiptap_h3]:my-5 [&_.tiptap_h3]:text-xl [&_.tiptap_p]:my-4 [&_.tiptap_a]:text-primary [&_.tiptap_a]:underline [&_.tiptap_ul]:my-4 [&_.tiptap_ul]:list-disc [&_.tiptap_ul]:pl-7 [&_.tiptap_ul[data-type=taskList]]:list-none [&_.tiptap_ul[data-type=taskList]]:pl-0 [&_.tiptap_li[data-type=taskItem]]:flex [&_.tiptap_li[data-type=taskItem]]:gap-3 [&_.tiptap_ol]:my-4 [&_.tiptap_ol]:list-decimal [&_.tiptap_ol]:pl-7 [&_.tiptap_blockquote]:my-5 [&_.tiptap_blockquote]:border-l-[3px] [&_.tiptap_blockquote]:border-primary/50 [&_.tiptap_blockquote]:pl-5 [&_.tiptap_blockquote]:text-muted [&_.tiptap_pre]:my-6 [&_.tiptap_pre]:overflow-auto [&_.tiptap_pre]:rounded-xl [&_.tiptap_pre]:bg-base-200 [&_.tiptap_pre]:p-5 [&_.tiptap_pre]:font-mono [&_.tiptap_pre]:text-sm [&_.tiptap_code]:rounded [&_.tiptap_code]:bg-base-200 [&_.tiptap_code]:px-1 [&_.tiptap_pre_code]:bg-transparent [&_.tiptap_pre_code]:p-0 [&_.tiptap_img]:max-w-full [&_.tiptap_img]:rounded-xl [&_.tableWrapper]:overflow-x-auto [&_.tiptap_table]:my-6 [&_.tiptap_table]:w-full [&_.tiptap_table]:border-collapse [&_.tiptap_td]:border [&_.tiptap_td]:border-base-300 [&_.tiptap_td]:p-2 [&_.tiptap_th]:border [&_.tiptap_th]:border-base-300 [&_.tiptap_th]:bg-base-200 [&_.tiptap_th]:p-2 [&_.tiptap_p.is-editor-empty:first-child:before]:pointer-events-none [&_.tiptap_p.is-editor-empty:first-child:before]:float-left [&_.tiptap_p.is-editor-empty:first-child:before]:h-0 [&_.tiptap_p.is-editor-empty:first-child:before]:text-muted [&_.tiptap_p.is-editor-empty:first-child:before]:content-[attr(data-placeholder)]">
          <EditorContent editor={editor} />
        </div>
      ) : (
        <textarea
          aria-label={t.composer.markdownSource}
          className="block min-h-[500px] w-full resize-y bg-transparent px-5 py-7 font-mono text-sm leading-7 outline-none sm:px-9 lg:px-14"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={200000}
          spellCheck={false}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-base-300 bg-base-200/30 px-5 py-2.5 text-xs text-muted sm:px-7">
        <span>{mode === "visual" ? t.composer.visualHint : t.composer.sourceHint}</span>
        <span>{t.composer.charCount(value.length.toLocaleString(toIntlLocale(locale)))}</span>
      </div>
    </section>
  );
}
