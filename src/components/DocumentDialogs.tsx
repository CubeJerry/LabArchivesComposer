import { useRef, useState } from "react";
import {
  Flask,
  FlowArrow,
  Thermometer,
  ChartLine,
  FirstAidKit,
  Flag,
  FileText,
  Plus,
  UploadSimple,
  Copy,
  Trash,
  DownloadSimple,
} from "@phosphor-icons/react";
import { templateInfo, createReport } from "../core/templates";
import { type Report, type Asset, clone, uid } from "../core/model";
import { importHTML, parseBackup } from "../core/import";
import { Modal, Field, Warning } from "./UI";
export function NewDialog({
  templates,
  onCreate,
  onClose,
}: {
  templates: Report[];
  onCreate: (d: Report) => void;
  onClose: () => void;
}) {
  const icons: Record<string, typeof Flask> = {
    expression: Flask,
    construct: FlowArrow,
    protocol: Flask,
    pcr: Thermometer,
    results: ChartLine,
    troubleshoot: FirstAidKit,
    milestone: Flag,
    blank: FileText,
  };
  return (
    <Modal
      title="Create a document"
      description="Start with an empty canvas or an optional report template."
      onClose={onClose}
      wide
    >
      <button
        className="blank-canvas-start"
        onClick={() => onCreate(createReport("canvas"))}
      >
        <Plus size={27} weight="light" />
        <span>
          <strong>Blank canvas</strong>
          <small>
            Start empty. Drag in text, images, shapes, and lines. Place
            everything yourself.
          </small>
        </span>
        <span>Start drawing →</span>
      </button>
      <div className="section-label optional-template-label">
        Or start from an editable report template
      </div>
      <div className="template-grid">
        {templateInfo.map((t) => {
          const Icon = icons[t.icon] || FileText;
          return (
            <div className="template-choice" key={t.id}>
              <button
                className="template-card"
                onClick={() => onCreate(createReport(t.id))}
              >
                <div className={"template-specimen specimen-" + t.id}>
                  {t.id === "bli" ? (
                    <div className="bli-specimen" aria-hidden="true">
                      <span>BINDING &amp; KINETICS</span>
                      <b>Biolayer interferometry</b>
                      <div className="bli-specimen-wells">
                        {Array.from({ length: 36 }, (_, i) => (
                          <i key={i} />
                        ))}
                      </div>
                      <small>96 wells · Sensorgrams · Results</small>
                    </div>
                  ) : t.id === "nanobody-expression" ? (
                    <div className="expression-specimen" aria-hidden="true">
                      <span>EXPRESSION RECORD</span>
                      <b>Nanobody expression</b>
                      <div className="expression-specimen-rule" />
                      <div className="expression-specimen-columns">
                        <div>
                          <i />
                          <i />
                          <i />
                        </div>
                        <div>
                          <i />
                          <i />
                          <i />
                        </div>
                      </div>
                      <small>Recovery · Evidence · Method</small>
                    </div>
                  ) : (
                    <>
                      <Icon size={30} weight="thin" />
                      <div className="specimen-lines">
                        <i />
                        <i />
                        <i />
                      </div>
                    </>
                  )}
                </div>
                <strong>{t.name}</strong>
                <p>{t.description}</p>
                <span>
                  Use template <Plus size={14} />
                </span>
              </button>
              {t.id === "nanobody-expression" && (
                <button
                  className="template-example"
                  onClick={() =>
                    onCreate(createReport("nanobody-expression-example"))
                  }
                >
                  Open WHT3162 reference redesign
                </button>
              )}
            </div>
          );
        })}
        {templates.map((t) => (
          <button
            className="template-card"
            key={t.id}
            onClick={() =>
              onCreate({
                ...clone(t),
                id: uid(),
                updatedAt: new Date().toISOString(),
              })
            }
          >
            <div className="template-specimen">
              <FileText size={30} />
            </div>
            <strong>{t.name}</strong>
            <p>Your saved template</p>
            <span>
              Use template <Plus size={14} />
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
export function ImportDialog({
  onClose,
  onHTML,
  onJSON,
}: {
  onClose: () => void;
  onHTML: (d: Report) => void;
  onJSON: (v: ReturnType<typeof parseBackup>) => Promise<void>;
}) {
  const [text, setText] = useState(""),
    [name, setName] = useState("Imported report"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    ref = useRef<HTMLInputElement>(null);
  const run = async (content: string, filename?: string) => {
    try {
      setBusy(true);
      setError("");
      if (content.trim().startsWith("{")) await onJSON(parseBackup(content));
      else
        onHTML(importHTML(content, filename?.replace(/\.html?$/i, "") || name));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Import a report"
      description="Open flattened LabArchives HTML or restore a Composer JSON backup."
      onClose={onClose}
    >
      <input
        hidden
        ref={ref}
        type="file"
        accept=".html,.htm,.json,text/html,application/json"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) await run(await f.text(), f.name);
        }}
      />
      <button className="import-drop" onClick={() => ref.current?.click()}>
        <UploadSimple size={30} weight="thin" />
        <strong>Choose an HTML or JSON file</strong>
        <span>Your existing report becomes a visual document.</span>
      </button>
      <div className="or-rule">
        <span>or paste HTML</span>
      </div>
      <Field label="Document name">
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="HTML source">
        <textarea
          className="code-input"
          rows={9}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="<div style=…>…</div>"
        />
      </Field>
      {error && <Warning>{error}</Warning>}
      <p className="helper">
        Unknown components are preserved. Active scripts are disabled. You can
        compare the original with your export.
      </p>
      <div className="modal-footer">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          disabled={!text.trim() || busy}
          onClick={() => void run(text)}
        >
          Import report
        </button>
      </div>
    </Modal>
  );
}
export function DocumentsDialog({
  docs,
  current,
  onOpen,
  onDuplicate,
  onDelete,
  onRename,
  onNew,
  onBackup,
  onSaveTemplate,
  onClose,
}: {
  docs: Report[];
  current: Report;
  onOpen: (d: Report) => void;
  onDuplicate: (d: Report) => void;
  onDelete: (id: string) => void;
  onRename: (d: Report, name: string) => void;
  onNew: () => void;
  onBackup: () => void;
  onSaveTemplate: () => void;
  onClose: () => void;
}) {
  const all = [current, ...docs.filter((d) => d.id !== current.id)];
  return (
    <Modal
      title="Your documents"
      description="Stored in this browser. Download a workspace backup to move between devices."
      onClose={onClose}
      wide
    >
      <div className="library-toolbar">
        <button className="primary" onClick={onNew}>
          <Plus size={16} />
          New document
        </button>
        <button onClick={onBackup}>
          <DownloadSimple size={16} />
          Back up workspace
        </button>
        <button onClick={onSaveTemplate}>Save current as template</button>
      </div>
      <div className="document-list">
        {all.map((d) => (
          <div className="document-row" key={d.id}>
            <FileText size={23} weight="light" />
            <button className="document-name" onClick={() => onOpen(d)}>
              <strong>{d.name}</strong>
              <span>
                {d.theme.name} · {new Date(d.updatedAt).toLocaleDateString()}
                {d.id === current.id ? " · Current" : ""}
              </span>
            </button>
            <button
              onClick={() => {
                const name = prompt("Document name", d.name);
                if (name?.trim()) onRename(d, name.trim());
              }}
            >
              Rename
            </button>
            <button
              className="icon-button"
              aria-label={"Duplicate " + d.name}
              onClick={() => onDuplicate(d)}
            >
              <Copy size={18} />
            </button>
            <button
              className="icon-button danger"
              aria-label={"Delete " + d.name}
              onClick={() => {
                if (
                  confirm(
                    "Delete “" +
                      d.name +
                      "” from this browser? Download a backup first if needed.",
                  )
                )
                  onDelete(d.id);
              }}
            >
              <Trash size={18} />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
