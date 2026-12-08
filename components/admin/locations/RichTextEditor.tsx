"use client";

import { useEffect, useId, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Italic, Link2, List, ListOrdered, Redo2, Undo2, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function RichTextEditor({ value, onChange, label }: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const id = useId();
  const [showLink, setShowLink] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: false, link: { openOnClick: false, autolink: false } })],
    immediatelyRender: false,
    content: value,
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
    editorProps: { attributes: { role: "textbox", "aria-label": label, "aria-multiline": "true", class: "location-rich-document" } },
  });
  const marks = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") ?? false,
      italic: editor?.isActive("italic") ?? false,
      bullet: editor?.isActive("bulletList") ?? false,
      ordered: editor?.isActive("orderedList") ?? false,
      link: editor?.isActive("link") ?? false,
    }),
  });
  useEffect(() => {
    if (editor && editor.getHTML() !== value && !(editor.isEmpty && !value)) {
      editor.commands.setContent(value, { emitUpdate: false });
    }
  }, [editor, value]);
  if (!editor) return <div className="location-rich-loading" role="status">Loading editor…</div>;

  function applyLink() {
    if (!editor) return;
    const valid = /^(https?:\/\/|mailto:|tel:)/i.test(url) || /^\/(?![\/\\])/.test(url) || /^#[a-z0-9_-]+$/i.test(url);
    if (!valid || /[\s\\]/.test(url)) {
      setError("Enter a website URL, email link, phone link or site path.");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    setShowLink(false);
    setError("");
  }
  return <div className="location-rich-editor">
    <div className="location-rich-toolbar" role="group" aria-label={label + " formatting"}>
      <Button type="button" variant={marks?.bold ? "secondary" : "ghost"} size="icon" aria-label="Bold" aria-pressed={marks?.bold} onClick={() => editor.chain().focus().toggleBold().run()}><Bold aria-hidden="true" /></Button>
      <Button type="button" variant={marks?.italic ? "secondary" : "ghost"} size="icon" aria-label="Italic" aria-pressed={marks?.italic} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic aria-hidden="true" /></Button>
      <Button type="button" variant={marks?.bullet ? "secondary" : "ghost"} size="icon" aria-label="Bullet list" aria-pressed={marks?.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()}><List aria-hidden="true" /></Button>
      <Button type="button" variant={marks?.ordered ? "secondary" : "ghost"} size="icon" aria-label="Numbered list" aria-pressed={marks?.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered aria-hidden="true" /></Button>
      <Button type="button" variant={marks?.link ? "secondary" : "ghost"} size="icon" aria-label="Insert link" aria-expanded={showLink} aria-controls={id} onClick={() => { setUrl(editor.getAttributes("link").href ?? ""); setShowLink(!showLink); }}><Link2 aria-hidden="true" /></Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Remove link" disabled={!marks?.link} onClick={() => editor.chain().focus().unsetLink().run()}><Unlink aria-hidden="true" /></Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Undo" onClick={() => editor.chain().focus().undo().run()}><Undo2 aria-hidden="true" /></Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Redo" onClick={() => editor.chain().focus().redo().run()}><Redo2 aria-hidden="true" /></Button>
    </div>
    {showLink && <div id={id} className="grid gap-2 border-b border-line p-3">
      <label htmlFor={id + "-url"} className="text-sm font-medium">Link destination</label>
      <div className="flex gap-2"><Input id={id + "-url"} value={url} onChange={(event) => setUrl(event.target.value)} /><Button type="button" onClick={applyLink}>Apply</Button></div>
      <p role="alert" className="text-sm text-destructive">{error}</p>
    </div>}
    <EditorContent editor={editor} />
  </div>;
}
