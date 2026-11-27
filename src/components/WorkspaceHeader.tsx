import {
  Flask,
  SidebarSimple,
  Info,
  Eye,
  Export,
  CaretDown,
} from "@phosphor-icons/react";
type Props = {
  name: string;
  saveState: string;
  preview: boolean;
  rename: (name: string) => void;
  toggleOutline: () => void;
  togglePreview: () => void;
  help: () => void;
  onExport: () => void;
};
export function WorkspaceHeader({
  name,
  saveState,
  preview,
  rename,
  toggleOutline,
  togglePreview,
  help,
  onExport,
}: Props) {
  return (
    <header className="app-header">
      <div className="brand">
        <div className="brand-logo">
          <Flask size={23} weight="light" />
        </div>
        <span>
          LabArchives <strong>Composer</strong>
        </span>
      </div>
      <div className="header-file">
        <button
          className="icon-button mobile-menu"
          aria-label="Toggle document outline"
          onClick={toggleOutline}
        >
          <SidebarSimple size={20} />
        </button>
        <input
          aria-label="Document name"
          className="document-title-input"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
        <span
          className={
            "save-state " + (saveState === "Save failed" ? "failed" : "")
          }
        >
          <span className="status-dot" />
          {saveState}
        </span>
      </div>
      <div className="header-actions">
        <button
          title="Help and shortcuts"
          className="icon-button"
          aria-label="Help"
          onClick={help}
        >
          <Info size={19} />
        </button>
        <button onClick={togglePreview} className={preview ? "active" : ""}>
          <Eye size={17} />
          <span>{preview ? "Edit document" : "Preview"}</span>
        </button>
        <button className="primary" onClick={onExport}>
          <Export size={17} />
          Export <CaretDown size={12} />
        </button>
      </div>
    </header>
  );
}
