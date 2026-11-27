import { useMemo, useState } from "react";
import {
  CheckCircle,
  WarningCircle,
  Copy,
  DownloadSimple,
  Code,
  Eye,
  ArrowSquareOut,
} from "@phosphor-icons/react";
import { type Report, type Asset, walk } from "../core/model";
import { exportHTML, validateHTML } from "../core/export";
import { readable, sanitize } from "../core/security";
import { collectMedia } from "../core/media";
import { MediaPublishing, type AssignMedia } from "./MediaPublishing";
import { download } from "../core/storage";
import { Modal, copyText, Warning } from "./UI";
export function ExportDialog({
  doc,
  assets,
  onClose,
  onFix,
  onOptions,
  onAssign,
  initial = "auto",
}: {
  doc: Report;
  assets: Asset[];
  onClose: () => void;
  onFix: (id: string) => void;
  onOptions: (p: Partial<Report>) => void;
  initial?: string;
  onAssign?: AssignMedia;
}) {
  const needsMedia = collectMedia(doc, assets).some((g) => g.problem);
  const [tab, setTab] = useState(() =>
      initial === "auto"
        ? needsMedia
          ? "media"
          : "preview"
        : initial === "checks" && needsMedia
          ? "media"
          : initial,
    ),
    [pretty, setPretty] = useState(false),
    [status, setStatus] = useState("");
  const html = useMemo(() => exportHTML(doc, assets), [doc, assets]),
    compatibleHtml = useMemo(
      () => exportHTML({ ...doc, compatibility: true }, assets),
      [doc, assets],
    ),
    issues = useMemo(
      () => validateHTML(compatibleHtml, doc, assets),
      [compatibleHtml, doc, assets],
    );
  const errors = issues.filter((i) => i.severity === "error");
  const copy = async () => {
    if (errors.length) {
      setTab(needsMedia ? "media" : "checks");
      return;
    }
    try {
      await copyText(compatibleHtml);
      setStatus("Copied single-line HTML");
    } catch (e) {
      setStatus((e as Error).message);
    }
  };
  return (
    <Modal
      title="Export to LabArchives"
      description="A self-contained report, ready for Plain Text Entry."
      onClose={onClose}
      wide
    >
      <div className="export-controls">
        <label className="check-field">
          <input
            type="checkbox"
            checked={doc.compatibility}
            onChange={(e) => onOptions({ compatibility: e.target.checked })}
          />
          LabArchives Compatibility Mode
        </label>
        <label className="inline-field">
          Diagrams
          <select
            aria-label="Diagram export format"
            value={doc.svgMode}
            onChange={(e) =>
              onOptions({ svgMode: e.target.value as "svg" | "table" })
            }
          >
            <option value="svg">Inline SVG</option>
            <option value="table">Accessible HTML tables</option>
          </select>
        </label>
      </div>
      <p className="helper">
        {doc.compatibility
          ? "Full-width, inline-styled HTML. Copy is always one uninterrupted line."
          : "Standard download uses your content width and readable HTML. Copy for LabArchives still applies compatibility rules."}
      </p>
      <div className="export-summary">
        <div>
          <strong>{walk(doc.blocks).length}</strong>
          <span>blocks</span>
        </div>
        <div>
          <strong>
            {(new TextEncoder().encode(html).length / 1024).toFixed(1)} KB
          </strong>
          <span>HTML fragment</span>
        </div>
        <div>
          <strong>{doc.compatibility ? 1 : html.split("\n").length}</strong>
          <span>
            {doc.compatibility ? "uninterrupted line" : "readable HTML lines"}
          </span>
        </div>
        <div className={errors.length ? "issue-count" : ""}>
          <strong>
            {errors.length
              ? errors.length + " to resolve"
              : issues.length
                ? "Review warnings"
                : "Checks passed"}
          </strong>
          <span>{issues.length} compatibility notices</span>
        </div>
      </div>
      <div className="dialog-tabs">
        {[
          ["media", "Publish media" + (needsMedia ? " •" : "")],
          ["preview", "Visual preview"],
          ["html", "HTML source"],
          ["checks", "Compatibility (" + issues.length + ")"],
          ...(doc.originalHtml ? [["compare", "Compare import"]] : []),
        ].map(([id, label]) => (
          <button
            className={tab === id ? "active" : ""}
            key={id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="export-body">
        {tab === "media" ? (
          <MediaPublishing
            doc={doc}
            assets={assets}
            onAssign={onAssign}
            onFix={onFix}
            onOptions={onOptions}
          />
        ) : tab === "preview" ? (
          <iframe
            className="report-preview"
            title="LabArchives-compatible preview"
            srcDoc={html}
            sandbox="allow-scripts allow-popups allow-forms"
          />
        ) : tab === "html" ? (
          <>
            <label className="check-field source-switch">
              <input
                type="checkbox"
                checked={pretty}
                onChange={(e) => setPretty(e.target.checked)}
              />
              Readable source for inspection (clipboard stays flattened)
            </label>
            <textarea
              className="html-output"
              aria-label="Generated HTML"
              readOnly
              value={pretty ? readable(html) : html}
            />
          </>
        ) : tab === "compare" ? (
          <>
            <p className="helper comparison-note">
              Original preview is sanitized for safety. Original source remains
              in the JSON backup; unsupported components stay identifiable.
            </p>
            <div className="comparison">
              <div>
                <strong>Imported original</strong>
                <iframe
                  title="Imported original preview"
                  srcDoc={sanitize(doc.originalHtml || "")}
                  sandbox="allow-scripts allow-popups"
                />
              </div>
              <div>
                <strong>Current export</strong>
                <iframe
                  title="Current export preview"
                  srcDoc={html}
                  sandbox="allow-scripts allow-popups"
                />
              </div>
            </div>
            <button
              onClick={() =>
                download(
                  "imported-original.html",
                  doc.originalHtml || "",
                  "text/html",
                )
              }
            >
              Download original source
            </button>
          </>
        ) : (
          <div className="compatibility-list">
            {doc.importNotes?.map((n, i) => (
              <Warning key={i}>{n}</Warning>
            ))}
            {issues.length ? (
              issues.map((i, index) => (
                <div
                  key={index}
                  className={"compatibility-issue " + i.severity}
                >
                  <WarningCircle size={19} />
                  <div>
                    <strong>
                      {i.severity === "error"
                        ? "Resolve before final export"
                        : "Review in LabArchives"}
                    </strong>
                    <p>{i.message}</p>
                  </div>
                  {i.blockId && (
                    <button onClick={() => onFix(i.blockId!)}>Fix</button>
                  )}
                </div>
              ))
            ) : (
              <div className="empty-state">
                <CheckCircle size={38} />
                <h3>Compatibility checks passed</h3>
                <p>
                  The fragment uses inline styles and contains no unresolved
                  media references.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="export-caveat">
        <WarningCircle size={15} />
        <span>
          This preview is a browser rendering. Confirm SVG, embeds, and layout
          in your actual LabArchives notebook.
        </span>
      </div>
      <div className="modal-footer">
        <span className="export-status" role="status">
          {status ||
            (errors.length
              ? "Resolve " +
                errors.length +
                " issue" +
                (errors.length === 1 ? "" : "s") +
                " before final export."
              : "Paste into LabArchives → Plain Text Entry.")}
        </span>
        {errors.length > 0 && (
          <button onClick={() => setTab(needsMedia ? "media" : "checks")}>
            {needsMedia ? "Publish media" : "Review issues"}
          </button>
        )}
        {errors.length > 0 && (
          <button
            onClick={() =>
              download(
                doc.name.replace(/[^\w-]+/g, "_") + ".composer.json",
                JSON.stringify(
                  {
                    format: "labarchives-composer-document",
                    document: doc,
                    assets: assets.filter((a) =>
                      walk(doc.blocks).some((b) => b.assetId === a.id),
                    ),
                  },
                  null,
                  2,
                ),
              )
            }
          >
            Save editable draft
          </button>
        )}
        <button
          disabled={errors.length > 0}
          onClick={() => {
            if (!errors.length)
              download(
                doc.name.replace(/[^\w-]+/g, "_") + ".html",
                html,
                "text/html;charset=utf-8",
              );
          }}
        >
          <DownloadSimple size={17} />
          Download HTML
        </button>
        <button
          className="primary"
          onClick={() => void copy()}
          disabled={errors.length > 0}
          title={
            errors.length
              ? "Resolve missing media and compatibility errors first"
              : ""
          }
        >
          <Copy size={17} />
          Copy for LabArchives
        </button>
      </div>
    </Modal>
  );
}
