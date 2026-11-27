import {
  Plus,
  FolderOpen,
  FloppyDisk,
  ArrowCounterClockwise,
  ArrowClockwise,
  ImageSquare,
  FileText,
  Code,
  Copy,
} from "@phosphor-icons/react";
import type { Theme } from "../core/model";
type Props = {
  theme: Theme;
  allThemes: Theme[];
  canUndo: boolean;
  canRedo: boolean;
  drawingImage: boolean;
  selectTheme: (id: string) => void;
  onNew: () => void;
  onImport: () => void;
  save: () => void;
  undo: () => void;
  redo: () => void;
  insert: () => void;
  drawImage: () => void;
  drawDocument: () => void;
  previewHTML: () => void;
  copyHTML: () => void;
};
export function CommandBar({
  theme,
  allThemes,
  canUndo,
  canRedo,
  drawingImage,
  selectTheme,
  onNew,
  onImport,
  save,
  undo,
  redo,
  insert,
  drawImage,
  drawDocument,
  previewHTML,
  copyHTML,
}: Props) {
  return (
    <div className="command-bar">
      <div className="command-group">
        <button onClick={onNew}>
          <Plus size={17} />
          New
        </button>
        <button onClick={onImport}>
          <FolderOpen size={17} />
          Open / import
        </button>
        <button onClick={save} title="Save (Ctrl/⌘ S)">
          <FloppyDisk size={17} />
          Save
        </button>
        <button
          className="icon-button"
          aria-label="Undo"
          title="Undo (Ctrl/⌘ Z)"
          disabled={!canUndo}
          onClick={undo}
        >
          <ArrowCounterClockwise size={18} />
        </button>
        <button
          className="icon-button"
          aria-label="Redo"
          title="Redo"
          disabled={!canRedo}
          onClick={redo}
        >
          <ArrowClockwise size={18} />
        </button>
      </div>
      <div className="command-group theme-select">
        <span className="theme-swatch" style={{ background: theme.accent }} />
        <select
          aria-label="Report theme"
          value={theme.id}
          onChange={(e) => selectTheme(e.target.value)}
        >
          {allThemes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <button onClick={insert}>
          <Plus size={17} />
          Insert
        </button>
        <button
          onClick={drawImage}
          className={drawingImage ? "active" : ""}
          title="Draw an image frame"
        >
          <ImageSquare size={17} />
          <span>Draw frame</span>
        </button>
        <button
          className="icon-button"
          aria-label="Draw document frame"
          title="Draw document frame"
          onClick={drawDocument}
        >
          <FileText size={17} />
        </button>
      </div>
      <div className="command-group export-shortcuts">
        <button onClick={previewHTML} title="Preview compiled LabArchives HTML">
          <Code size={17} />
          LabArchives preview
        </button>
        <button onClick={copyHTML}>
          <Copy size={17} />
          Copy HTML
        </button>
      </div>
    </div>
  );
}
