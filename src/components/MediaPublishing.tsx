import { useEffect, useMemo, useState } from "react";
import {
  ArrowSquareOut,
  CheckCircle,
  Copy,
  DownloadSimple,
  ImageSquare,
  WarningCircle,
} from "@phosphor-icons/react";
import type { Asset, Report } from "../core/model";
import {
  buildMediaArchive,
  canCopyImage,
  copyImage,
  collectMedia,
  detectPublishKind,
  isLabArchivesHost,
  mediaFileName,
  mediaProblem,
  type MediaGroup,
  type MediaKind,
} from "../core/media";
import { Field, Warning } from "./UI";

export type AssignMedia = (
  group: MediaGroup,
  url: string,
  kind: MediaKind,
) => Promise<void>;
export function MediaPublishing({
  doc,
  assets,
  onAssign,
  onFix,
  onOptions,
}: {
  doc: Report;
  assets: Asset[];
  onAssign?: AssignMedia;
  onFix: (id: string) => void;
  onOptions: (p: Partial<Report>) => void;
}) {
  const groups = useMemo(() => collectMedia(doc, assets), [doc, assets]);
  const pending = groups.filter((g) => g.problem),
    downloads = pending.filter((g) => g.asset?.data);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const initialOrigin = groups.find((g) => isLabArchivesHost(g.url))?.url;
  const [region, setRegion] = useState(() => {
    try {
      return (
        localStorage.getItem("composer-labarchives-origin") ||
        (initialOrigin
          ? new URL(initialOrigin).origin
          : "https://au-mynotebook.labarchives.com")
      );
    } catch {
      return "https://au-mynotebook.labarchives.com";
    }
  });
  const origins = [
    "https://au-mynotebook.labarchives.com",
    "https://mynotebook.labarchives.com",
    "https://uk-mynotebook.labarchives.com",
    "https://eu-mynotebook.labarchives.com",
    "https://ca-mynotebook.labarchives.com",
  ];
  const openOrigin = origins.includes(region) ? region : origins[0];
  const downloadAll = async () => {
    setBusy(true);
    setError("");
    try {
      const bytes = await buildMediaArchive(groups);
      const href = URL.createObjectURL(
        new Blob([bytes as BlobPart], { type: "application/zip" }),
      );
      const a = document.createElement("a");
      a.href = href;
      a.download =
        doc.name.replace(/[^\w-]+/g, "_") + "-images-for-LabArchives.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className="media-publishing"
      aria-label="Media publishing checklist"
    >
      <div className="publish-intro">
        <div>
          <h3>
            {pending.length
              ? "Prepare figures for LabArchives"
              : "Media URLs are assigned"}
          </h3>
          <p>
            Keep editing here. Upload each new image to LabArchives once, then
            link it below. Shared library assets reuse that URL across reports.
          </p>
        </div>
        <span className={"publish-count " + (pending.length ? "" : "complete")}>
          {groups.length - pending.length} / {groups.length} assigned
        </span>
      </div>
      <ol className="publish-steps">
        <li>
          <strong>1. Take your images</strong>
          <span>
            Download originals individually or together. Extract the ZIP before
            uploading.
          </span>
          <button
            disabled={!downloads.length || busy}
            onClick={() => void downloadAll()}
          >
            <DownloadSimple size={16} />
            {busy ? "Preparing…" : "Download pending images (.zip)"}
          </button>
        </li>
        <li>
          <strong>2. Upload in LabArchives</strong>
          <span>
            Add them as attachments in the target notebook. An image still on
            your clipboard can also be pasted into a Rich Text entry.
          </span>
          <div className="publish-open">
            <select
              aria-label="LabArchives region"
              value={openOrigin}
              onChange={(e) => {
                setRegion(e.target.value);
                try {
                  localStorage.setItem(
                    "composer-labarchives-origin",
                    e.target.value,
                  );
                } catch {}
              }}
            >
              <option value={origins[0]}>Australia</option>
              <option value={origins[1]}>US / International</option>
              <option value={origins[2]}>UK</option>
              <option value={origins[3]}>Europe</option>
              <option value={origins[4]}>Canada</option>
            </select>
            <a
              className="button"
              href={openOrigin}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open LabArchives <ArrowSquareOut size={15} />
            </a>
          </div>
        </li>
        <li>
          <strong>3. Paste back the URLs</strong>
          <span>
            Open each upload and copy its image address or complete /doc/view/
            URL, including query parameters. Save each link below.
          </span>
          <small>
            No account connection or automatic upload. Notebook access still
            determines who can view the media.
          </small>
        </li>
      </ol>
      {error && <Warning>{error}</Warning>}
      {groups.length ? (
        <div className="publish-items">
          {groups.map((g) => (
            <PublishRow
              key={g.key}
              group={g}
              policy={doc.mediaPolicy || "labarchives"}
              onAssign={onAssign}
              onFix={onFix}
            />
          ))}
        </div>
      ) : (
        <p className="helper">
          This report has no editable media frames. If Compatibility lists media
          in a preserved component, use its Fix control or the Advanced
          inspector.
        </p>
      )}
      <details className="publishing-settings">
        <summary>Publishing settings</summary>
        <label className="check-field">
          <input
            type="checkbox"
            checked={doc.mediaPolicy !== "hosted"}
            onChange={(e) =>
              onOptions({
                mediaPolicy: e.target.checked ? "labarchives" : "hosted",
              })
            }
          />
          Require LabArchives-hosted images and viewers
        </label>
        <p className="helper">
          Enabled by default. Turn off only for a deliberate exception, such as
          an institution-hosted image. External URLs must be accessible to
          notebook readers and must not expire. Local images and empty frames
          always block final export. Ordinary reference hyperlinks are
          unaffected.
        </p>
      </details>
      <p className="helper">
        “Assigned” means the URL passes local checks. Composer cannot verify
        notebook permissions or whether LabArchives will display an image or
        embed. Check the final entry in your notebook.
      </p>
    </section>
  );
}
function PublishRow({
  group: g,
  policy,
  onAssign,
  onFix,
}: {
  group: MediaGroup;
  policy: "labarchives" | "hosted";
  onAssign?: AssignMedia;
  onFix: (id: string) => void;
}) {
  const [url, setUrl] = useState(g.url),
    [kind, setKind] = useState<MediaKind>(g.kind),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false),
    [clipboardStatus, setClipboardStatus] = useState("");
  useEffect(() => {
    setUrl(g.url);
    setKind(g.kind);
  }, [g.url, g.kind]);
  const problem = mediaProblem(url.trim(), kind, policy),
    dirty = url.trim() !== g.url || kind !== g.kind;
  const save = async () => {
    if (problem || !onAssign) return;
    setBusy(true);
    setError("");
    try {
      await onAssign(g, url, kind);
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <article
      className={"publish-item " + (g.problem ? "pending" : "assigned")}
      aria-label={"Publish " + g.name}
    >
      <div className="publish-thumbnail">
        {g.asset?.data ? (
          <img src={g.asset.data} alt={"Local preview of " + g.name} />
        ) : (
          <ImageSquare size={30} weight="thin" />
        )}
      </div>
      <div className="publish-item-content">
        <div className="publish-item-heading">
          <div>
            <h4>{g.name}</h4>
            <span>
              {g.blocks.length} placement{g.blocks.length === 1 ? "" : "s"} in
              this report{g.shared ? " · shared library asset" : ""}
            </span>
          </div>
          <span className="publish-badge">
            {g.problem ? (
              <WarningCircle size={15} />
            ) : (
              <CheckCircle size={15} />
            )}{" "}
            {g.problem
              ? g.asset?.data
                ? "Needs a hosted URL"
                : "Needs attention"
              : "URL assigned"}
          </span>
        </div>
        {g.blocks[0].caption && (
          <p className="publish-caption">{g.blocks[0].caption}</p>
        )}
        <div className="publish-url-controls">
          <Field label={"URL for " + g.name}>
            <textarea
              rows={2}
              value={url}
              placeholder="https://au-mynotebook.labarchives.com/doc/view/…?nb_id=…"
              onChange={(e) => {
                setUrl(e.target.value);
                setKind(detectPublishKind(e.target.value.trim(), kind));
                setSaved(false);
                setError("");
              }}
            />
          </Field>
          <Field label={"Display " + g.name + " as"}>
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as MediaKind);
                setSaved(false);
              }}
            >
              <option value="image">Image</option>
              <option value="document">Document viewer</option>
              <option value="link">File hyperlink</option>
            </select>
          </Field>
        </div>
        {error ? (
          <p className="publish-error" role="alert">
            {error}
          </p>
        ) : problem && url ? (
          <p className="publish-error">{problem}</p>
        ) : null}
        <div className="publish-row-actions">
          {g.asset?.data && (
            <a
              className="button"
              href={g.asset.data}
              download={mediaFileName(g.asset)}
            >
              <DownloadSimple size={15} />
              Download original
            </a>
          )}
          {canCopyImage(g.asset) && (
            <button
              onClick={async () => {
                setError("");
                try {
                  await copyImage(g.asset!);
                  setClipboardStatus(
                    "Image copied. Paste into a LabArchives Rich Text entry, then return with its URL.",
                  );
                } catch {
                  setError(
                    "Clipboard access was denied. Download the original instead.",
                  );
                }
              }}
            >
              <Copy size={15} />
              Copy image
            </button>
          )}
          <button onClick={() => onFix(g.blocks[0].id)}>Find in report</button>
          <button
            className="primary"
            disabled={busy || !!problem || !dirty || !onAssign}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : "Save URL"}
          </button>
          {saved && !dirty && (
            <span role="status">Saved · layout preserved</span>
          )}
        </div>
        {clipboardStatus && (
          <p className="helper" role="status">
            {clipboardStatus}
          </p>
        )}
        {g.shared && (
          <p className="helper">
            Saving updates this library asset wherever it is reused without a
            frame-specific URL. Local originals, captions, and dimensions are
            kept.
          </p>
        )}
      </div>
    </article>
  );
}
