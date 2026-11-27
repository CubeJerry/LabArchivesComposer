import { useState } from "react";
import {
  ImageSquare,
  FileText,
  UploadSimple,
  Plus,
  Trash,
  CheckCircle,
  WarningCircle,
} from "@phosphor-icons/react";
import { type Asset, uid } from "../core/model";
import { Modal, Field, Numeric, Warning } from "./UI";
import { inferKind, safeUrl } from "../core/security";
import { isLabArchivesHost } from "../core/media";
import { fileData } from "../core/storage";
export function MediaLibrary({
  assets,
  onClose,
  onInsert,
  onUpdate,
  onRemove,
  onAdd,
  onUpload,
}: {
  assets: Asset[];
  onClose: () => void;
  onInsert: (a: Asset) => void;
  onUpdate: (a: Asset) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onAdd: (a: Asset) => Promise<void>;
  onUpload: (f: File) => Promise<void>;
}) {
  const [selected, setSelected] = useState<string>(),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const a = assets.find((x) => x.id === selected);
  const run = async (f: () => Promise<void>) => {
    try {
      setBusy(true);
      await f();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Media library"
      description="Reusable figures and document links, saved in this browser."
      onClose={onClose}
      wide
    >
      <div className="library-toolbar">
        <input
          aria-label="Search media"
          placeholder="Search name or collection…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="button">
          <UploadSimple size={16} />
          Upload images
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            hidden
            onChange={(e) => {
              const fs = [...(e.target.files || [])];
              void run(async () => {
                for (const f of fs) await onUpload(f);
              });
            }}
          />
        </label>
        <button
          onClick={() => {
            const asset: Asset = {
              id: uid(),
              name: "New linked document",
              type: "document",
              width: 100,
              height: 760,
              caption: "",
              group: "Unsorted",
              createdAt: new Date().toISOString(),
            };
            void run(async () => {
              await onAdd(asset);
              setSelected(asset.id);
            });
          }}
        >
          <Plus size={16} />
          Add URL
        </button>
      </div>
      {error && <Warning>{error}</Warning>}
      <div className="media-library-body">
        <div className="asset-grid">
          {assets
            .filter((a) =>
              (a.name + " " + a.group)
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((a) => (
              <button
                key={a.id}
                className={
                  "asset-card " + (a.id === selected ? "selected" : "")
                }
                onClick={() => setSelected(a.id)}
              >
                <div className="asset-preview">
                  {a.data ? (
                    <img src={a.data} alt={a.name} />
                  ) : a.type === "document" ? (
                    <FileText size={38} weight="thin" />
                  ) : (
                    <ImageSquare size={38} weight="thin" />
                  )}
                </div>
                <strong>{a.name}</strong>
                <small>{a.group}</small>
                <span
                  className={
                    "asset-state " +
                    (a.url || a.documentUrl ? "ready" : "local")
                  }
                >
                  {a.url || a.documentUrl ? (
                    <CheckCircle size={13} />
                  ) : (
                    <WarningCircle size={13} />
                  )}{" "}
                  {isLabArchivesHost(a.documentUrl || a.url || "")
                    ? "LabArchives URL assigned"
                    : a.url || a.documentUrl
                      ? "External URL / review"
                      : "Local / needs hosting"}
                </span>
              </button>
            ))}
          {!assets.length && (
            <div className="empty-state">
              <ImageSquare size={36} weight="thin" />
              <h3>Your figures belong here</h3>
              <p>
                Paste a screenshot into a report, upload an image, or add a
                LabArchives document link.
              </p>
            </div>
          )}
        </div>
        <div className="asset-inspector" key={a?.id}>
          {a ? (
            <>
              <Field label="Display name">
                <input
                  value={a.name}
                  onChange={(e) =>
                    void run(() => onUpdate({ ...a, name: e.target.value }))
                  }
                />
              </Field>
              <Field label="Collection">
                <input
                  value={a.group}
                  onChange={(e) =>
                    void run(() => onUpdate({ ...a, group: e.target.value }))
                  }
                />
              </Field>
              <Field label="Hosted image or file URL">
                <textarea
                  rows={3}
                  value={a.url || ""}
                  onChange={(e) =>
                    void run(() =>
                      onUpdate({
                        ...a,
                        url: e.target.value,
                        type: inferKind(e.target.value),
                      }),
                    )
                  }
                />
              </Field>
              <Field label="LabArchives document URL">
                <textarea
                  rows={3}
                  value={a.documentUrl || ""}
                  onChange={(e) =>
                    void run(() =>
                      onUpdate({
                        ...a,
                        documentUrl: e.target.value,
                        type: e.target.value ? "document" : a.type,
                      }),
                    )
                  }
                />
              </Field>
              <Field label="Caption">
                <textarea
                  value={a.caption}
                  onChange={(e) =>
                    void run(() => onUpdate({ ...a, caption: e.target.value }))
                  }
                />
              </Field>
              <div className="field-pair">
                <Numeric
                  label="Preferred width (%)"
                  min={1}
                  max={100}
                  value={a.width}
                  onChange={(width) =>
                    void run(() => onUpdate({ ...a, width }))
                  }
                />
                <Numeric
                  label="Height (px)"
                  min={60}
                  value={a.height}
                  onChange={(height) =>
                    void run(() => onUpdate({ ...a, height }))
                  }
                />
              </div>
              <label className="button">
                <UploadSimple size={16} />
                Replace local image
                <input
                  hidden
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      void run(async () =>
                        onUpdate({
                          ...a,
                          data: await fileData(f),
                          mime: f.type,
                        }),
                      );
                  }}
                />
              </label>
              <button
                className="primary full"
                disabled={busy}
                onClick={() => onInsert(a)}
              >
                Insert into report
              </button>
              <button
                className="danger full"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await onRemove(a.id);
                    setSelected(undefined);
                  })
                }
              >
                <Trash size={16} />
                Remove from library
              </button>
              <p className="helper">
                Deleting a used asset is blocked. Hosted references apply to
                frames using this asset unless that frame has its own URL.
              </p>
            </>
          ) : (
            <p className="helper">
              Select an asset to view details and insert it.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
