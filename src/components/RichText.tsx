import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Superscript from "@tiptap/extension-superscript";
import Subscript from "@tiptap/extension-subscript";
import {
  TextStyle,
  Color,
  FontFamily,
  FontSize,
} from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import { useEffect } from "react";
import {
  TextB,
  TextItalic,
  TextUnderline,
  TextSuperscript,
  TextSubscript,
  Link,
  ListBullets,
  ListNumbers,
  TextAlignLeft,
  TextAlignCenter,
  TextAlignRight,
} from "@phosphor-icons/react";
import { sanitize } from "../core/security";
export function RichText({
  html,
  onChange,
  onEditor,
  label = "Text",
  autoFocus = false,
}: {
  html: string;
  onChange: (html: string) => void;
  onEditor?: (editor: Editor | null) => void;
  label?: string;
  autoFocus?: boolean;
}) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        undoRedo: false,
        link: { openOnClick: false },
        heading: false,
      }),
      Superscript,
      Subscript,
      TextStyle,
      Color,
      FontFamily,
      FontSize,
      TextAlign.configure({ types: ["paragraph"] }),
    ],
    content: html,
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        "aria-label": label,
        role: "textbox",
        "aria-multiline": "true",
      },
      handlePaste: (_view, event) => {
        const data = event.clipboardData;
        if (data?.files.length || data?.getData("text/html").match(/<img\b/i))
          return true;
        return false;
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });
  useEffect(() => {
    if (editor && editor.getHTML() !== html)
      editor.commands.setContent(html, { emitUpdate: false });
  }, [html, editor]);
  useEffect(() => {
    onEditor?.(editor);
    return () => onEditor?.(null);
  }, [editor, onEditor]);
  return <EditorContent editor={editor} />;
}
export function RichDisplay({ html }: { html: string }) {
  return (
    <div
      className="rich-display"
      dangerouslySetInnerHTML={{ __html: sanitize(html, true) }}
    />
  );
}
export function RichToolbar({ editor }: { editor: Editor | null }) {
  const act = (fn: (e: Editor) => void) => {
    if (editor) fn(editor);
  };
  const buttons = [
    {
      name: "Bold",
      icon: TextB,
      run: (e: Editor) => e.chain().focus().toggleBold().run(),
      active: "bold",
    },
    {
      name: "Italic",
      icon: TextItalic,
      run: (e: Editor) => e.chain().focus().toggleItalic().run(),
      active: "italic",
    },
    {
      name: "Underline",
      icon: TextUnderline,
      run: (e: Editor) => e.chain().focus().toggleUnderline().run(),
      active: "underline",
    },
    {
      name: "Superscript",
      icon: TextSuperscript,
      run: (e: Editor) => e.chain().focus().toggleSuperscript().run(),
      active: "superscript",
    },
    {
      name: "Subscript",
      icon: TextSubscript,
      run: (e: Editor) => e.chain().focus().toggleSubscript().run(),
      active: "subscript",
    },
    {
      name: "Bulleted list",
      icon: ListBullets,
      run: (e: Editor) => e.chain().focus().toggleBulletList().run(),
      active: "bulletList",
    },
    {
      name: "Numbered list",
      icon: ListNumbers,
      run: (e: Editor) => e.chain().focus().toggleOrderedList().run(),
      active: "orderedList",
    },
  ];
  return (
    <div className="rich-toolbar" aria-label="Text formatting">
      <select
        aria-label="Text style font"
        disabled={!editor}
        defaultValue=""
        onChange={(e) =>
          act((ed) => ed.chain().focus().setFontFamily(e.target.value).run())
        }
      >
        <option value="">Document font</option>
        <option value="Arial">Arial</option>
        <option value="Helvetica">Helvetica</option>
        <option value="Georgia">Georgia</option>
        <option value="Courier New">Monospace</option>
      </select>
      <div className="toolbar-rule" />
      {buttons.map((b) => (
        <button
          key={b.name}
          className={
            "icon-button " + (editor?.isActive(b.active) ? "active" : "")
          }
          title={b.name}
          aria-label={b.name}
          disabled={!editor}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => act(b.run)}
        >
          <b.icon size={17} />
        </button>
      ))}
      <div className="toolbar-rule" />
      {[
        ["left", TextAlignLeft],
        ["center", TextAlignCenter],
        ["right", TextAlignRight],
      ].map(([align, Icon]) => {
        const I = Icon as typeof TextAlignLeft;
        return (
          <button
            key={String(align)}
            className="icon-button"
            aria-label={"Align text " + align}
            disabled={!editor}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              act((ed) => ed.chain().focus().setTextAlign(String(align)).run())
            }
          >
            <I size={17} />
          </button>
        );
      })}
      <button
        className="icon-button"
        title="Insert hyperlink"
        aria-label="Insert hyperlink"
        disabled={!editor}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          const u = prompt(
            "Link URL",
            editor?.getAttributes("link").href || "https://",
          );
          if (u) act((ed) => ed.chain().focus().setLink({ href: u }).run());
        }}
      >
        <Link size={17} />
      </button>
      <select
        aria-label="Insert scientific symbol"
        disabled={!editor}
        value=""
        onChange={(e) => {
          act((ed) => ed.chain().focus().insertContent(e.target.value).run());
        }}
      >
        <option value="">Ω Symbols</option>
        {[
          "α",
          "β",
          "γ",
          "δ",
          "ε",
          "θ",
          "λ",
          "μ",
          "π",
          "σ",
          "φ",
          "ω",
          "Δ",
          "Ω",
          "°C",
          "µL",
          "µg",
          "×",
          "±",
          "→",
          "≤",
          "≥",
        ].map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
    </div>
  );
}
