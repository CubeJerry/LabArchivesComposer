import { useCallback, useEffect, useRef, useState } from "react";
import {
  clone,
  uid,
  walk,
  type Asset,
  type Report,
  type Theme,
  type LibraryState,
} from "./model";
import { createReport } from "./templates";
import * as storage from "./storage";
export function useWorkspace() {
  const [doc, setDoc] = useState<Report>(() => createReport("canvas"));
  const [documents, setDocuments] = useState<Report[]>([]),
    [assets, setAssets] = useState<Asset[]>([]),
    [customThemes, setCustomThemes] = useState<Theme[]>([]),
    [templates, setTemplates] = useState<Report[]>([]),
    [loaded, setLoaded] = useState(false),
    [saveState, setSaveState] = useState("Opening…"),
    [error, setError] = useState("");
  const ref = useRef(doc),
    past = useRef<Report[]>([]),
    future = useRef<Report[]>([]),
    last = useRef({ key: "", time: 0 }),
    [, redraw] = useState(0),
    pending = useRef(Promise.resolve());
  ref.current = doc;
  useEffect(() => {
    storage
      .loadLibrary()
      .then((s) => {
        setDocuments(s.documents);
        setAssets(s.assets);
        setCustomThemes(s.themes);
        setTemplates(s.templates);
        const next =
          s.documents.find((d) => d.id === s.activeId) ||
          s.documents[0] ||
          ref.current;
        ref.current = next;
        setDoc(next);
        setLoaded(true);
      })
      .catch((e) => {
        setError(
          "Browser storage is unavailable: " +
            e.message +
            ". Download JSON backups to protect your work.",
        );
        setLoaded(true);
      });
  }, []);
  const persist = useCallback((d: Report) => {
    setSaveState("Saving…");
    setDocuments((ds) => [d, ...ds.filter((x) => x.id !== d.id)]);
    pending.current = pending.current
      .catch(() => {})
      .then(async () => {
        await storage.saveReport(d);
        setDocuments((ds) => [d, ...ds.filter((x) => x.id !== d.id)]);
        if (ref.current.updatedAt === d.updatedAt)
          setSaveState("Saved in this browser");
      })
      .catch((e) => {
        setSaveState("Save failed");
        setError("Could not save: " + e.message + ". Download a JSON backup.");
      });
    return pending.current;
  }, []);
  useEffect(() => {
    if (!loaded) return;
    setSaveState("Unsaved changes");
    const timer = setTimeout(() => void persist(doc), 350);
    return () => clearTimeout(timer);
  }, [doc, loaded, persist]);
  useEffect(() => {
    const fn = () => {
      if (loaded) void persist(ref.current);
    };
    window.addEventListener("pagehide", fn);
    return () => window.removeEventListener("pagehide", fn);
  }, [loaded, persist]);
  const change = useCallback((fn: (d: Report) => Report, key = "") => {
    const old = ref.current,
      next = fn(clone(old));
    const now = Date.now();
    if (!key || key !== last.current.key || now - last.current.time > 700) {
      past.current.push(clone(old));
      if (past.current.length > 70) past.current.shift();
    }
    last.current = { key, time: now };
    future.current = [];
    next.updatedAt = new Date().toISOString();
    ref.current = next;
    setDoc(next);
  }, []);
  const undo = () => {
    const prev = past.current.pop();
    if (prev) {
      future.current.push(clone(ref.current));
      prev.updatedAt = new Date().toISOString();
      ref.current = prev;
      setDoc(prev);
    }
    last.current = { key: "", time: 0 };
    redraw((x) => x + 1);
  };
  const redo = () => {
    const next = future.current.pop();
    if (next) {
      past.current.push(clone(ref.current));
      next.updatedAt = new Date().toISOString();
      ref.current = next;
      setDoc(next);
    }
    last.current = { key: "", time: 0 };
    redraw((x) => x + 1);
  };
  const open = async (next: Report) => {
    await persist(ref.current);
    past.current = [];
    future.current = [];
    ref.current = clone(next);
    setDoc(clone(next));
    last.current = { key: "", time: 0 };
  };
  const addAsset = async (data: string, name: string) => {
    const a: Asset = {
      id: uid(),
      name,
      type: "image",
      data,
      width: 100,
      height: 280,
      caption: "",
      group: "Unsorted",
      createdAt: new Date().toISOString(),
    };
    await storage.saveAsset(a);
    setAssets((as) => [...as, a]);
    return a;
  };
  const updateAsset = async (a: Asset) => {
    await storage.saveAsset(a);
    setAssets((as) => as.map((x) => (x.id === a.id ? a : x)));
  };
  const addHostedAsset = async (a: Asset) => {
    await storage.saveAsset(a);
    setAssets((as) => [...as.filter((x) => x.id !== a.id), a]);
  };
  const saveTheme = async (t: Theme) => {
    const next = [...customThemes.filter((x) => x.id !== t.id), t];
    await storage.saveThemes(next);
    setCustomThemes(next);
  };
  const saveTemplate = async () => {
    const d = { ...clone(ref.current), id: uid() };
    await storage.saveTemplate(d);
    setTemplates((ts) => [...ts, d]);
  };
  const removeDoc = async (id: string) => {
    await persist(ref.current);
    await storage.deleteReport(id);
    const rest = documents.filter((x) => x.id !== id);
    setDocuments(rest);
    if (ref.current.id === id) {
      const next = rest[0] || createReport("blank");
      ref.current = next;
      setDoc(next);
      past.current = [];
      future.current = [];
    }
  };
  const renameReport = async (id: string, name: string) => {
    if (id === ref.current.id) {
      change((d) => ({ ...d, name }));
      return;
    }
    const d = documents.find((x) => x.id === id);
    if (d) {
      const next = { ...d, name, updatedAt: new Date().toISOString() };
      await storage.saveReport(next, false);
      setDocuments((ds) => ds.map((x) => (x.id === id ? next : x)));
    }
  };
  const removeAsset = async (id: string) => {
    if (
      [...documents, ref.current, ...templates].some((d) =>
        walk(d.blocks).some((b) => b.assetId === id),
      )
    )
      throw new Error(
        "This asset is used in a document or saved template. Remove those references first.",
      );
    await storage.deleteAsset(id);
    setAssets((as) => as.filter((a) => a.id !== id));
  };
  const backup = (): LibraryState => ({
    documents: [
      ref.current,
      ...documents.filter((d) => d.id !== ref.current.id),
    ],
    assets,
    themes: customThemes,
    templates,
    activeId: ref.current.id,
  });
  const restore = async (s: LibraryState) => {
    await persist(ref.current);
    await storage.importBackup(s);
    const merged = await storage.loadLibrary();
    setDocuments(merged.documents);
    setAssets(merged.assets);
    setCustomThemes(merged.themes);
    setTemplates(merged.templates);
    const next = s.documents[0] || ref.current;
    ref.current = next;
    setDoc(next);
    past.current = [];
    future.current = [];
  };
  return {
    doc,
    documents,
    assets,
    customThemes,
    templates,
    loaded,
    saveState,
    error,
    setError,
    change,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    open,
    addAsset,
    updateAsset,
    addHostedAsset,
    saveTheme,
    saveTemplate,
    removeDoc,
    renameReport,
    removeAsset,
    backup,
    restore,
    save: () => persist(ref.current),
  };
}
