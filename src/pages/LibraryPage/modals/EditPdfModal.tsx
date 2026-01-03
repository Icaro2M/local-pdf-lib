// src/components/EditPdfModal.tsx
import * as React from "react";
import { X, Upload, Image as ImageIcon, Plus, Trash2, RefreshCcw } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { readFile } from "@tauri-apps/plugin-fs";
import { join } from "@tauri-apps/api/path";
import { getCurrentWindow } from "@tauri-apps/api/window";

import GroupSelect from "../../../ui/GroupSelect";

// pdf.js 
// @ts-expect-error 
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf";
import pdfWorkerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

type PdfItem = {
  id: string;
  idNum: number;
  title?: string;
  author?: string;
  year?: number;
  tags: string[];
  groupId: string;
  filePath: string; 
  coverPath?: string; 
};

type Props = {
  open: boolean;
  onClose: () => void;
  pdf: PdfItem | null;        
  storageDir: string;         
  onSaved?: () => void;       
};

function normalizeTag(raw: string) {
  return raw.replace(/\s+/g, " ").trim();
}

function fileNameOfPath(p: string) {
  const s = p.split("\\").join("/");
  const parts = s.split("/");
  return parts[parts.length - 1] || p;
}

function parseOptionalYear(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  return Math.trunc(n);
}

function extLower(path: string) {
  const s = String(path).toLowerCase();
  const i = s.lastIndexOf(".");
  return i >= 0 ? s.slice(i + 1) : "";
}
function isPdfPath(path: string) {
  return extLower(path) === "pdf";
}
function isImagePath(path: string) {
  const e = extLower(path);
  return e === "png" || e === "jpg" || e === "jpeg" || e === "webp";
}
function mimeOfImagePath(path: string) {
  const e = extLower(path);
  if (e === "png") return "image/png";
  if (e === "webp") return "image/webp";
  return "image/jpeg";
}
function splitRel(rel: string) {
  return rel.split(/[\\/]+/g).filter(Boolean);
}
function extractPaths(payload: any): string[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload.map(String);
  if (Array.isArray(payload.paths)) return payload.paths.map(String);
  if (Array.isArray(payload.payload)) return payload.payload.map(String);
  return [];
}

export default function EditPdfModal({ open, onClose, pdf, storageDir, onSaved }: Props) {
  // pdf.js worker
  React.useEffect(() => {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = pdfWorkerSrc;
  }, []);


  const [title, setTitle] = React.useState("");
  const [author, setAuthor] = React.useState("");
  const [year, setYear] = React.useState("");

  const [tags, setTags] = React.useState<string[]>([]);
  const [tagInput, setTagInput] = React.useState("");

  const [selectedGroupId, setSelectedGroupId] = React.useState<string>("all");


  const [newPdfPath, setNewPdfPath] = React.useState<string | null>(null);    
  const [newCoverPath, setNewCoverPath] = React.useState<string | null>(null);
  const [removeCover, setRemoveCover] = React.useState(false);

  // ui
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // tags edit
  const [editingIndex, setEditingIndex] = React.useState<number | null>(null);
  const [editingValue, setEditingValue] = React.useState("");
  const tagInputRef = React.useRef<HTMLInputElement | null>(null);
  const editInputRef = React.useRef<HTMLInputElement | null>(null);

  // drag state (tauri)
  const [pdfDrag, setPdfDrag] = React.useState(false);
  const [coverDrag, setCoverDrag] = React.useState(false);
  const dropTargetRef = React.useRef<"pdf" | "cover" | null>(null);


  const [coverUrl, setCoverUrl] = React.useState<string | null>(null);
  const [coverAspect, setCoverAspect] = React.useState<number | null>(null); // h/w


  const [pdfBytes, setPdfBytes] = React.useState<Uint8Array | null>(null);
  const [pdfAspect, setPdfAspect] = React.useState<number | null>(null); // h/w
  const [pdfRenderErr, setPdfRenderErr] = React.useState<string | null>(null);
  const pdfCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const pdfPreviewBoxRef = React.useRef<HTMLDivElement | null>(null);
  const [pdfBoxWidth, setPdfBoxWidth] = React.useState(0);

  
  React.useEffect(() => {
    if (!open || !pdf) return;

    setTitle(pdf.title ?? "");
    setAuthor(pdf.author ?? "");
    setYear(pdf.year != null ? String(pdf.year) : "");
    setTags(Array.isArray(pdf.tags) ? pdf.tags : []);
    setTagInput("");

    setSelectedGroupId(pdf.groupId ?? "all");

    setNewPdfPath(null);
    setNewCoverPath(null);
    setRemoveCover(false);

    setSaving(false);
    setErrorMsg(null);

    setPdfDrag(false);
    setCoverDrag(false);
    dropTargetRef.current = null;

    setCoverAspect(null);
    setPdfAspect(null);
    setPdfRenderErr(null);

    setPdfBytes(null);
    setCoverUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [open, pdf]);

  React.useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  
  React.useEffect(() => {
    if (editingIndex !== null) requestAnimationFrame(() => editInputRef.current?.focus());
  }, [editingIndex]);

  function prevent(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
  }

  function clearDragState() {
    setPdfDrag(false);
    setCoverDrag(false);
    dropTargetRef.current = null;
  }

  // drag and drop
  React.useEffect(() => {
    if (!open) return;

    let unlisten: null | (() => void) = null;

    (async () => {
      try {
        unlisten = await getCurrentWindow().onDragDropEvent((event: any) => {
          if (saving) return;

          const payload = event?.payload ?? event;
          const type = payload?.type; 
          const paths = extractPaths(payload);
          const p = paths[0];

          if (type === "leave") {
            clearDragState();
            return;
          }

          if (!p) return;

          const forced = dropTargetRef.current;
          const inferred = forced ?? (isPdfPath(p) ? "pdf" : isImagePath(p) ? "cover" : null);

          if (type === "enter" || type === "over") {
            setPdfDrag(inferred === "pdf");
            setCoverDrag(inferred === "cover");
            return;
          }

          if (type !== "drop") return;

          clearDragState();

          if (!inferred) {
            setErrorMsg("Arquivo inválido. Use PDF ou imagem.");
            return;
          }

          if (inferred === "pdf") {
            if (!isPdfPath(p)) return setErrorMsg("Arraste um arquivo .pdf.");
            setErrorMsg(null);
            setNewPdfPath(p);
            return;
          }

          if (inferred === "cover") {
            if (!isImagePath(p)) return setErrorMsg("A capa precisa ser imagem (png/jpg/jpeg/webp).");
            setErrorMsg(null);
            setNewCoverPath(p);
            setRemoveCover(false);
            return;
          }
        });
      } catch (err: any) {
        console.error("Falhou ao registrar onDragDropEvent:", err);
      }
    })();

    return () => {
      try {
        unlisten?.();
      } catch {
        // ignore
      }
    };
  }, [open, saving]);


  async function pickNewPdf() {
    if (saving) return;
    setErrorMsg(null);

    const picked = await openDialog({
      multiple: false,
      directory: false,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });

    if (typeof picked === "string" && picked.trim()) setNewPdfPath(picked);
  }

  async function pickNewCover() {
    if (saving) return;
    setErrorMsg(null);

    const picked = await openDialog({
      multiple: false,
      directory: false,
      filters: [{ name: "Imagens", extensions: ["png", "jpg", "jpeg", "webp"] }],
    });

    if (typeof picked === "string" && picked.trim()) {
      setNewCoverPath(picked);
      setRemoveCover(false);
    }
  }

  // tags
  function addTag(raw?: string) {
    const candidate = normalizeTag(raw ?? tagInput);
    if (!candidate) return;

    const exists = tags.some((t) => t.toLowerCase() === candidate.toLowerCase());
    if (!exists) setTags((prev) => [...prev, candidate]);

    setTagInput("");
    requestAnimationFrame(() => tagInputRef.current?.focus());
  }

  function removeTag(index: number) {
    setTags((prev) => prev.filter((_, i) => i !== index));
  }

  function startEditTag(index: number) {
    setEditingIndex(index);
    setEditingValue(tags[index] ?? "");
  }

  function commitEdit() {
    if (editingIndex === null) return;

    const next = normalizeTag(editingValue);
    const idx = editingIndex;

    if (!next) {
      setTags((prev) => prev.filter((_, i) => i !== idx));
      setEditingIndex(null);
      setEditingValue("");
      return;
    }

    const dup = tags.some((t, i) => i !== idx && t.toLowerCase() === next.toLowerCase());
    if (!dup) setTags((prev) => prev.map((t, i) => (i === idx ? next : t)));

    setEditingIndex(null);
    setEditingValue("");
  }

  function cancelEdit() {
    setEditingIndex(null);
    setEditingValue("");
  }

  function onTagInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      addTag();
    }
  }

  function onEditKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      commitEdit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEdit();
    }
  }


  React.useEffect(() => {
    let alive = true;

    setCoverAspect(null);
    setCoverUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    (async () => {
      if (!open || !pdf) return;

      if (removeCover) return;

      const hasNew = !!newCoverPath;
      const hasOld = !!pdf.coverPath;

      if (!hasNew && !hasOld) return;

      try {
        let abs: string;

        if (hasNew && newCoverPath) {
          abs = newCoverPath;
        } else {
  
          const parts = splitRel(pdf.coverPath!);
          abs = await join(storageDir, ...parts);
        }

        const bytes = await readFile(abs);
        if (!alive) return;

        const mime = hasNew && newCoverPath ? mimeOfImagePath(newCoverPath) : mimeOfImagePath(pdf.coverPath!);
        const blob = new Blob([bytes], { type: mime });
        const url = URL.createObjectURL(blob);

        if (!alive) {
          URL.revokeObjectURL(url);
          return;
        }

        setCoverUrl(url);

        const img = new Image();
        img.onload = () => {
          if (!alive) return;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setCoverAspect(img.naturalHeight / img.naturalWidth);
          }
        };
        img.src = url;
      } catch (e: any) {
        console.error(e);
        if (!alive) return;
        setCoverUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
        setCoverAspect(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, [open, pdf, storageDir, newCoverPath, removeCover]);


  React.useEffect(() => {
    let alive = true;

    setPdfBytes(null);
    setPdfAspect(null);
    setPdfRenderErr(null);

    (async () => {
      if (!open || !pdf) return;

      try {
        let abs: string;

        if (newPdfPath) {
          abs = newPdfPath;
        } else {
          const parts = splitRel(pdf.filePath);
          abs = await join(storageDir, ...parts);
        }

        const bytes = await readFile(abs);
        if (!alive) return;
        setPdfBytes(bytes);
      } catch (e: any) {
        console.error(e);
        if (!alive) return;
        setPdfBytes(null);
        setPdfRenderErr(String(e?.message ?? e));
      }
    })();

    return () => {
      alive = false;
    };
  }, [open, pdf, storageDir, newPdfPath]);


  React.useEffect(() => {
    if (!open) return;
    const el = pdfPreviewBoxRef.current;
    if (!el) return;

    const ro = new ResizeObserver(() => {
      const w = el.getBoundingClientRect().width;
      setPdfBoxWidth(Math.max(0, Math.floor(w)));
    });

    ro.observe(el);
    setPdfBoxWidth(Math.floor(el.getBoundingClientRect().width));

    return () => ro.disconnect();
  }, [open]);


  React.useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!open) return;
      if (!pdfBytes || !pdfCanvasRef.current || pdfBoxWidth <= 20) return;

      try {
        setPdfRenderErr(null);

        const dataCopy = pdfBytes.slice();
        const loadingTask = (pdfjsLib as any).getDocument({ data: dataCopy });
        const doc = await loadingTask.promise;
        if (cancelled) return;

        const page = await doc.getPage(1);
        if (cancelled) return;

        const viewport1 = page.getViewport({ scale: 1 });
        const targetW = Math.max(50, pdfBoxWidth);
        const scale = targetW / viewport1.width;
        const viewport = page.getViewport({ scale });

        const canvas = pdfCanvasRef.current!;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas sem contexto 2D");

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, viewport.width, viewport.height);

        const renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;

        if (cancelled) return;
        setPdfAspect(viewport.height / viewport.width);

        try {
          await page.cleanup?.();
          await doc.cleanup?.();
          await doc.destroy?.();
        } catch {
          // ignore
        }
      } catch (e: any) {
        console.error(e);
        if (cancelled) return;
        setPdfRenderErr(String(e?.message ?? e));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, pdfBytes, pdfBoxWidth]);


 async function save() {
  if (!pdf || saving) return;

  setSaving(true);
  setErrorMsg(null);

  try {
    const y = year.trim();
    const newYear = y === "" ? -1 : (parseOptionalYear(y) ?? -1);

    await invoke("update_pdf", {
      id: pdf.idNum,

      newTitle: title.trim(),
      newAuthor: author.trim(),
      newYear,
      newTags: JSON.stringify(tags),

      newGroupId: selectedGroupId !== "all" ? Number(selectedGroupId) : null,

      newSourcePdfPath: newPdfPath ? newPdfPath : null,
      newSourceCoverPath: newCoverPath ? newCoverPath : null,

      removeCover,
    });

    onSaved?.();
    onClose();
  } catch (e: any) {
    setErrorMsg(String(e?.message ?? e));
  } finally {
    setSaving(false);
  }
}




  if (!open || !pdf) return null;

  const canSave = !saving;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/60" aria-hidden="true" />

      <div
        className="absolute inset-0 flex items-center justify-center p-4"
        onMouseDown={(e) => {
          if (saving) return;
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className="w-full max-w-xl max-h-[90vh] rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl overflow-hidden flex flex-col"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* header */}
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="font-semibold text-lg">Editar PDF</div>

            <button
              onClick={onClose}
              className="h-9 w-9 rounded-xl hover:bg-white/5 flex items-center justify-center"
              title="Fechar"
              disabled={saving}
            >
              <X className="w-5 h-5 text-zinc-200" />
            </button>
          </div>

          {/* body */}
          <div className="p-5 space-y-4 flex-1 overflow-y-auto">
            {errorMsg ? (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 text-red-100 px-4 py-3 text-sm">
                {errorMsg}
              </div>
            ) : null}

            {/* Grupo */}
            <div>
              <div className="text-sm text-zinc-200 font-medium">Grupo</div>
              <div className="mt-2">
                <GroupSelect
                  value={selectedGroupId}
                  onChange={setSelectedGroupId}
                  disabled={saving}
                  refreshKey={open}
                  noneLabel="Sem grupo"
                />
              </div>
            </div>

            {/* PDF */}
            <div>
              <div className="text-sm text-zinc-200 font-medium">PDF</div>

              <div className="mt-2 relative">
                <button
                  type="button"
                  onClick={pickNewPdf}
                  onDragEnter={(e) => {
                    prevent(e);
                    dropTargetRef.current = "pdf";
                    setPdfDrag(true);
                  }}
                  onDragOver={(e) => {
                    prevent(e);
                    dropTargetRef.current = "pdf";
                    setPdfDrag(true);
                  }}
                  onDragLeave={(e) => {
                    prevent(e);
                    if (dropTargetRef.current === "pdf") dropTargetRef.current = null;
                    setPdfDrag(false);
                  }}
                  onDrop={(e) => {
                    prevent(e);
                    if (dropTargetRef.current === "pdf") dropTargetRef.current = null;
                    setPdfDrag(false);
                  }}
                  className={[
                    "w-full rounded-2xl border border-dashed overflow-hidden",
                    "bg-white/5 hover:bg-white/10",
                    pdfDrag ? "border-violet-400/50 bg-violet-500/10" : "border-white/15",
                    "min-h-[90px]",
                  ].join(" ")}
                  disabled={saving}
                  title="Clique para trocar ou arraste um PDF"
                >
                  <div className="p-2">
                    <div className="flex items-center justify-between gap-2 px-2 py-1">
                      <div className="text-[12px] text-zinc-300 truncate">
                        {newPdfPath ? fileNameOfPath(newPdfPath) : fileNameOfPath(pdf.filePath)}
                      </div>

                      <div className="flex items-center gap-1">
                        {newPdfPath ? (
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.preventDefault();
                              ev.stopPropagation();
                              setNewPdfPath(null);
                            }}
                            className="h-8 px-2 rounded-lg hover:bg-white/5 text-zinc-200 flex items-center gap-1"
                            title="Voltar pro PDF atual"
                            disabled={saving}
                          >
                            <RefreshCcw className="w-4 h-4" />
                          </button>
                        ) : null}

                        <div className="h-8 w-8 rounded-lg flex items-center justify-center">
                          <Upload className="w-4 h-4 text-zinc-200" />
                        </div>
                      </div>
                    </div>

                    <div
                      ref={pdfPreviewBoxRef}
                      className="w-full rounded-xl border border-white/10 bg-black/20"
                      style={{
                        aspectRatio: pdfAspect ? `${1 / pdfAspect}` : undefined, // width/height
                      }}
                    >
                      {pdfRenderErr ? (
                        <div className="p-4 text-sm text-red-200">Preview falhou: {pdfRenderErr}</div>
                      ) : (
                        <div className="w-full flex justify-center">
                          <canvas ref={pdfCanvasRef} className="block" />
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Capa  */}
            <div>
              <div className="flex items-center justify-between">
                <div className="text-sm text-zinc-200 font-medium">Capa</div>

                <div className="flex items-center gap-2">
                  {(pdf.coverPath || newCoverPath) && !removeCover ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRemoveCover(true);
                        setNewCoverPath(null);
                      }}
                      className="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-200 text-sm flex items-center gap-2"
                      disabled={saving}
                      title="Remover capa"
                    >
                      <Trash2 className="w-4 h-4" />
                      Remover
                    </button>
                  ) : null}

                  {removeCover ? (
                    <button
                      type="button"
                      onClick={() => setRemoveCover(false)}
                      className="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-200 text-sm flex items-center gap-2"
                      disabled={saving}
                      title="Desfazer remover capa"
                    >
                      <RefreshCcw className="w-4 h-4" />
                      Desfazer
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="mt-2 relative">
                <button
                  type="button"
                  onClick={pickNewCover}
                  onDragEnter={(e) => {
                    prevent(e);
                    dropTargetRef.current = "cover";
                    setCoverDrag(true);
                  }}
                  onDragOver={(e) => {
                    prevent(e);
                    dropTargetRef.current = "cover";
                    setCoverDrag(true);
                  }}
                  onDragLeave={(e) => {
                    prevent(e);
                    if (dropTargetRef.current === "cover") dropTargetRef.current = null;
                    setCoverDrag(false);
                  }}
                  onDrop={(e) => {
                    prevent(e);
                    if (dropTargetRef.current === "cover") dropTargetRef.current = null;
                    setCoverDrag(false);
                  }}
                  className={[
                    "w-full rounded-2xl border border-dashed overflow-hidden",
                    "bg-white/5 hover:bg-white/10",
                    coverDrag ? "border-violet-400/50 bg-violet-500/10" : "border-white/15",
                    "min-h-[80px]",
                  ].join(" ")}
                  disabled={saving || removeCover}
                  title={removeCover ? "Capa marcada para remover" : "Clique para trocar ou arraste uma imagem"}
                >
                  {!removeCover ? (
                    <div className="p-2">
                      {/* preview */}
                      <div
                        className="w-full rounded-xl border border-white/10 bg-black/20 overflow-hidden"
                        style={{
                          aspectRatio: coverAspect ? `${1 / coverAspect}` : undefined,
                        }}
                      >
                        {coverUrl ? (
                          <img
                            src={coverUrl}
                            alt="Prévia capa"
                            className="block w-full h-auto object-contain"
                            style={{ pointerEvents: "none" }}
                            draggable={false}
                          />
                        ) : (
                          <div className="h-[80px] flex items-center justify-center gap-2 text-zinc-300">
                            <ImageIcon className="w-5 h-5" />
                            <span className="text-sm">
                              {pdf.coverPath || newCoverPath ? "Carregando capa..." : "Selecionar / Arrastar capa"}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-2 text-[12px] text-zinc-300 truncate">
                        {newCoverPath
                          ? fileNameOfPath(newCoverPath)
                          : pdf.coverPath
                          ? fileNameOfPath(pdf.coverPath)
                          : "Sem capa"}
                      </div>
                    </div>
                  ) : (
                    <div className="h-[80px] flex items-center justify-center gap-2 text-zinc-300">
                      <Trash2 className="w-5 h-5" />
                      <span className="text-sm">Capa será removida</span>
                    </div>
                  )}
                </button>

                {newCoverPath && !removeCover ? (
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.preventDefault();
                      ev.stopPropagation();
                      setNewCoverPath(null);
                    }}
                    className="absolute top-2 right-2 z-10 h-9 w-9 rounded-xl bg-black/60 hover:bg-black/70 border border-white/10 flex items-center justify-center"
                    title="Voltar pra capa atual"
                    disabled={saving}
                  >
                    <RefreshCcw className="w-4 h-4 text-zinc-100" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* Campos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <div className="text-sm text-zinc-200 font-medium">Título</div>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="(opcional)"
                  className="mt-2 w-full h-11 rounded-xl border border-white/10 bg-white/5 px-3 outline-none focus:border-violet-400/40"
                  disabled={saving}
                />
              </div>

              <div>
                <div className="text-sm text-zinc-200 font-medium">Autor</div>
                <input
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="(opcional)"
                  className="mt-2 w-full h-11 rounded-xl border border-white/10 bg-white/5 px-3 outline-none focus:border-violet-400/40"
                  disabled={saving}
                />
              </div>

              <div>
                <div className="text-sm text-zinc-200 font-medium">Ano</div>
                <input
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  inputMode="numeric"
                  placeholder="(opcional)"
                  className="mt-2 w-full h-11 rounded-xl border border-white/10 bg-white/5 px-3 outline-none focus:border-violet-400/40"
                  disabled={saving}
                />
              </div>

              {/* Tags */}
              <div className="sm:col-span-2">
                <div className="text-sm text-zinc-200 font-medium">Tags</div>

                {tags.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {tags.map((t, i) => {
                      const isEditing = editingIndex === i;

                      return (
                        <div
                          key={`${t}-${i}`}
                          className="rounded-full bg-violet-500/10 border border-violet-400/20 text-violet-100 text-[12px] px-3 py-1 flex items-center gap-2"
                        >
                          {!isEditing ? (
                            <button
                              type="button"
                              className="leading-none select-none"
                              onDoubleClick={() => startEditTag(i)}
                              title={t}
                              disabled={saving}
                            >
                              {t}
                            </button>
                          ) : (
                            <input
                              ref={editInputRef}
                              value={editingValue}
                              onChange={(e) => setEditingValue(e.target.value)}
                              onKeyDown={onEditKeyDown}
                              onBlur={commitEdit}
                              className="bg-transparent outline-none text-violet-100 w-40"
                              aria-label="Editar tag"
                              disabled={saving}
                            />
                          )}

                          <button
                            type="button"
                            onClick={() => removeTag(i)}
                            className="text-violet-200/80 hover:text-violet-100"
                            title="Remover"
                            disabled={saving}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                <div className="mt-3 flex gap-2">
                  <input
                    ref={tagInputRef}
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={onTagInputKeyDown}
                    placeholder="Digite e Enter"
                    className="w-full h-11 rounded-xl border border-white/10 bg-white/5 px-3 outline-none focus:border-violet-400/40"
                    disabled={saving}
                  />
                  <button
                    type="button"
                    onClick={() => addTag()}
                    disabled={saving || !normalizeTag(tagInput)}
                    className={[
                      "h-11 px-4 rounded-xl font-medium text-white flex items-center gap-2",
                      !saving && normalizeTag(tagInput)
                        ? "bg-violet-600 hover:bg-violet-500"
                        : "bg-violet-600/40 cursor-not-allowed",
                    ].join(" ")}
                    title="Adicionar tag"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* footer */}
          <div className="px-5 py-4 border-t border-white/10 flex items-center justify-end gap-3 shrink-0">
            <button
              onClick={onClose}
              className="h-11 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-200"
              disabled={saving}
            >
              Cancelar
            </button>

            <button
              onClick={save}
              disabled={!canSave}
              className={[
                "h-11 px-5 rounded-xl font-medium text-white",
                canSave ? "bg-violet-600 hover:bg-violet-500" : "bg-violet-600/40 cursor-not-allowed",
              ].join(" ")}
            >
              {saving ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
