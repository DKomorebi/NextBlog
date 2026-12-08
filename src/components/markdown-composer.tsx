"use client";

import { useEffect, useRef, useState } from "react";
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
  Bold, Braces, Code2, Heading2, Italic, Link2, List, ListOrdered,
  Minus, Quote, Undo2, Redo2, Check, X, type LucideIcon,
} from "lucide-react";

const extensions = [
  StarterKit.configure({ link: { openOnClick: false } }),
  Image.configure({ allowBase64: false }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  TaskList,
  TaskItem.configure({ nested: true }),
  Placeholder.configure({ placeholder: "从这里开始写。输入 ## 后按空格，标题会立即成形。" }),
  MarkdownExtension.configure({ markedOptions: { gfm: true } }),
];

function Tool({ label, icon: Icon, onClick, active = false, disabled = false, text }: {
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
      className={`btn btn-ghost btn-sm h-9 min-h-9 gap-1.5 rounded-lg px-2.5 font-normal transition-all duration-300 ease-out ${active ? "bg-primary/10 text-primary" : "text-muted hover:text-base-content"}`}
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

export function MarkdownComposer({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [mode, setMode] = useState<"visual" | "source">("visual");
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkHref, setLinkHref] = useState("https://");
  const [linkError, setLinkError] = useState("");
  const [, setSelectionVersion] = useState(0);
  const onChangeRef = useRef(onChange);
  const visualDirtyRef = useRef(false);
  onChangeRef.current = onChange;

  const editor = useEditor({
    extensions,
    content: value,
    contentType: "markdown",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        "aria-label": "文章正文所见即所得编辑器",
        class: "min-h-[500px] px-5 py-7 outline-none sm:px-9 sm:py-9 lg:px-14 lg:py-12",
      },
    },
    onUpdate: ({ editor: current }) => {
      visualDirtyRef.current = true;
      onChangeRef.current(current.getMarkdown());
    },
  });

  useEffect(() => {
    if (!editor) return;
    const refresh = () => setSelectionVersion((current) => current + 1);
    editor.on("selectionUpdate", refresh);
    return () => { editor.off("selectionUpdate", refresh); };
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
      setLinkError("请输入完整的 http、https 或邮箱地址");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    setLinkOpen(false);
  };

  const addMermaid = () => {
    if (!editor) return;
    const position = editor.state.selection.$from.after();
    editor.chain().insertContentAt(position, {
      type: "codeBlock",
      attrs: { language: "mermaid" },
    }).setTextSelection(position + 1).focus().run();
  };

  return (
    <section className="overflow-hidden rounded-[24px] border border-base-300 bg-base-100 shadow-[0_18px_60px_#203b3010]">
      <div className="flex items-center justify-between gap-2 border-b border-base-300 bg-base-200/55 px-3 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {mode === "visual" && editor && (
            <>
              <Tool label="二级标题" icon={Heading2} active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} />
              <Tool label="加粗" icon={Bold} active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} />
              <Tool label="斜体" icon={Italic} active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} />
              <Tool label="链接" icon={Link2} active={editor.isActive("link")} onClick={addLink} />
              <span className="mx-1 hidden h-5 w-px bg-base-300 sm:block" aria-hidden="true" />
              <Tool label="无序列表" icon={List} active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()} />
              <Tool label="有序列表" icon={ListOrdered} active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
              <Tool label="引用" icon={Quote} active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
              <Tool label="分隔线" icon={Minus} onClick={() => editor.chain().focus().setHorizontalRule().run()} />
              <span className="mx-1 hidden h-5 w-px bg-base-300 sm:block" aria-hidden="true" />
              <Tool label="行内代码" icon={Code2} active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()} />
              <Tool label="Mermaid 图表" text="图表" icon={Braces} active={editor.isActive("codeBlock", { language: "mermaid" })} onClick={addMermaid} />
              <Tool label="撤销" icon={Undo2} disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()} />
              <Tool label="重做" icon={Redo2} disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()} />
            </>
          )}
          {mode === "source" && <span className="px-2 text-sm text-muted">Markdown 源码</span>}
        </div>
        <button type="button" className="btn btn-ghost btn-sm shrink-0 gap-2 rounded-lg font-normal" onClick={toggleMode} disabled={!editor}>
          <Code2 size={16} aria-hidden="true" />
          <span className="hidden sm:inline">{mode === "visual" ? "查看源码" : "返回排版"}</span>
          <span className="sm:hidden">{mode === "visual" ? "源码" : "排版"}</span>
        </button>
      </div>
      {linkOpen && mode === "visual" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-base-300 bg-base-200/35 px-4 py-3 sm:px-6">
          <input
            aria-label="链接地址"
            className="input input-sm min-w-[180px] flex-1 bg-base-100"
            value={linkHref}
            onChange={(event) => { setLinkHref(event.target.value); setLinkError(""); }}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyLink(); } }}
            autoFocus
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={applyLink} aria-label="应用链接"><Check size={15} aria-hidden="true" />应用</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLinkOpen(false)} aria-label="取消链接"><X size={15} aria-hidden="true" /></button>
          {linkError && <span className="w-full text-xs text-error" role="alert">{linkError}</span>}
        </div>
      )}
      {mode === "visual" ? (
        <div className="[&_.tiptap]:mx-auto [&_.tiptap]:max-w-[780px] [&_.tiptap]:break-words [&_.tiptap]:text-[16px] [&_.tiptap]:leading-[1.95] [&_.tiptap_h1]:my-6 [&_.tiptap_h1]:text-3xl [&_.tiptap_h2]:my-6 [&_.tiptap_h2]:text-2xl [&_.tiptap_h3]:my-5 [&_.tiptap_h3]:text-xl [&_.tiptap_p]:my-4 [&_.tiptap_a]:text-primary [&_.tiptap_a]:underline [&_.tiptap_ul]:my-4 [&_.tiptap_ul]:list-disc [&_.tiptap_ul]:pl-7 [&_.tiptap_ul[data-type=taskList]]:list-none [&_.tiptap_ul[data-type=taskList]]:pl-0 [&_.tiptap_li[data-type=taskItem]]:flex [&_.tiptap_li[data-type=taskItem]]:gap-3 [&_.tiptap_ol]:my-4 [&_.tiptap_ol]:list-decimal [&_.tiptap_ol]:pl-7 [&_.tiptap_blockquote]:my-5 [&_.tiptap_blockquote]:border-l-[3px] [&_.tiptap_blockquote]:border-primary/50 [&_.tiptap_blockquote]:pl-5 [&_.tiptap_blockquote]:text-muted [&_.tiptap_pre]:my-6 [&_.tiptap_pre]:overflow-auto [&_.tiptap_pre]:rounded-xl [&_.tiptap_pre]:bg-base-200 [&_.tiptap_pre]:p-5 [&_.tiptap_pre]:font-mono [&_.tiptap_pre]:text-sm [&_.tiptap_code]:rounded [&_.tiptap_code]:bg-base-200 [&_.tiptap_code]:px-1 [&_.tiptap_pre_code]:bg-transparent [&_.tiptap_pre_code]:p-0 [&_.tiptap_img]:max-w-full [&_.tiptap_img]:rounded-xl [&_.tableWrapper]:overflow-x-auto [&_.tiptap_table]:my-6 [&_.tiptap_table]:w-full [&_.tiptap_table]:border-collapse [&_.tiptap_td]:border [&_.tiptap_td]:border-base-300 [&_.tiptap_td]:p-2 [&_.tiptap_th]:border [&_.tiptap_th]:border-base-300 [&_.tiptap_th]:bg-base-200 [&_.tiptap_th]:p-2 [&_.tiptap_p.is-editor-empty:first-child:before]:pointer-events-none [&_.tiptap_p.is-editor-empty:first-child:before]:float-left [&_.tiptap_p.is-editor-empty:first-child:before]:h-0 [&_.tiptap_p.is-editor-empty:first-child:before]:text-muted [&_.tiptap_p.is-editor-empty:first-child:before]:content-[attr(data-placeholder)]">
          <EditorContent editor={editor} />
        </div>
      ) : (
        <textarea
          aria-label="Markdown 源码"
          className="block min-h-[500px] w-full resize-y bg-transparent px-5 py-7 font-mono text-sm leading-7 outline-none sm:px-9 lg:px-14"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={200000}
          spellCheck={false}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-base-300 bg-base-200/30 px-5 py-2.5 text-xs text-muted sm:px-7">
        <span>{mode === "visual" ? "输入 Markdown 快捷语法会直接排版" : "源码模式可编辑代码块与完整语法"}</span>
        <span>{value.length.toLocaleString()} / 200,000 字符</span>
      </div>
    </section>
  );
}
