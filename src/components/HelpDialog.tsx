import { Modal } from "./UI";
import { DownloadSimple } from "@phosphor-icons/react";
export function HelpDialog({
  onClose,
  backupDocument,
}: {
  onClose: () => void;
  backupDocument: () => void;
}) {
  return (
    <Modal
      title="A workspace for your science"
      description="Write, arrange, and publish without editing HTML."
      onClose={onClose}
    >
      <div className="help-content">
        <h3>Blank canvas</h3>
        <p>
          Choose New blank canvas in the left sidebar. Drag elements from Insert
          onto the artboard, or draw text boxes, image frames, shapes, and lines
          with the toolbar. Select to resize; double-click text to edit it. Draw
          an arrow between objects or connect their edge handles to keep them
          linked. Use Properties for exact geometry, colours, layers, and canvas
          dimensions. Canvas settings also offers a reading-order export
          fallback.
        </p>
        <h3>Spreadsheet-style tables</h3>
        <p>
          Click a cell, then drag or Shift-click to select a range. Use Rows
          above/below and Columns left/right in the table toolbar, Properties,
          or the right-click menu. Copy, cut and paste ranges with Ctrl/⌘ C, X
          and V; Excel and Sheets data fill existing cells and expand the table
          if necessary. Double-click or press F2 to edit inside a cell. Arrow
          keys and Tab move between cells; Shift + arrows expands the selection.
          A single pasted value fills the selected range. Embedded figures
          remain separate document objects when copying or clearing cell text.
        </p>
        <h3>Images and gene-file viewers</h3>
        <p>
          Paste a screenshot directly onto the canvas. Select it to resize from
          the corners. Use Draw frame to plan a figure area, then paste a
          complete hosted URL into Properties. LabArchives doc/view URLs become
          document viewers.
        </p>
        <h3>Before exporting</h3>
        <p>
          Export → Publish media gathers all figures that need a LabArchives
          URL. Download the originals together, upload them to your target
          notebook, and save each URL in the checklist. Reused assets need
          linking once. Captions and dimensions stay in place. Final HTML copy
          and download remain blocked until required references are assigned;
          Save editable draft keeps your local images in a JSON backup.
        </p>
        <h3>Keep a portable copy</h3>
        <p>
          Reports and images are saved in this browser. A workspace backup
          includes all documents, local images, templates, and themes. A
          document backup includes just this report and its images.
        </p>
        <button onClick={backupDocument}>
          <DownloadSimple size={16} />
          Download document JSON
        </button>
        <p>
          <a
            className="button"
            href="https://github.com/CubeJerry/LabArchivesComposer/archive/refs/heads/main.zip"
          >
            <DownloadSimple size={16} />
            Download application source
          </a>
        </p>
        <h3>Keyboard shortcuts</h3>
        <dl className="shortcut-list">
          <dt>Ctrl / ⌘ S</dt>
          <dd>Save</dd>
          <dt>Ctrl / ⌘ Z</dt>
          <dd>Undo</dd>
          <dt>Ctrl / ⌘ Shift Z</dt>
          <dd>Redo</dd>
          <dt>Ctrl / ⌘ D</dt>
          <dd>Duplicate selected block</dd>
          <dt>Space, arrow keys, Space</dt>
          <dd>Move a focused drag handle</dd>
          <dt>Escape</dt>
          <dd>Cancel drawing or close a dialog</dd>
        </dl>
        <p className="helper">
          Independent editor; no LabArchives account connection or cloud
          document sync. Preview checks do not establish fidelity in the real
          LabArchives renderer.
        </p>
      </div>
    </Modal>
  );
}
