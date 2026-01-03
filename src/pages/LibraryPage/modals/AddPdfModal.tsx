// src/components/AddPdfModal.tsx
import * as React from "react";
import { X, Upload, Image as ImageIcon, Plus } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { readFile } from "@tauri-apps/plugin-fs";

import GroupSelect from "../../../ui/GroupSelect";

// pdf.js 
// @ts-expect-error
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf";
import pdfWorkerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

type Props = {
  open: boolean;
  onClose: () => void;
  groupId?: string;
  onCreated?: (createdId: number) => void;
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

function extractPaths(payload: any): string[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload.map(String);
  if (Array.isArray(payload.paths)) return payload.paths.map(String);
  if (Array.isArray(payload.payload)) return payload.payload.map(String);
  return [];
}

export default function AddPdfModal({ open, onClose, onCreated, groupId }: Props) {
  // ---------------- state ----------------
  const [pdfPath, setPdfPath] = React.useState<string | null>(null);
  const [coverPath, setCoverPath] = React.useState<string | null>(null);

  const [title, setTitle] = React.useState("");
  const [author, setAuthor] = React.useState("");
  const [year, setYear] = React.useState("");

  const [tags, setTags] = React.useState<string[]>([]);
  const [tagInput, setTagInput] = React.useState("");

  const [editingIndex, setEditingIndex] = React.useState<number | null>(null);
  const [editingValue, setEditingValue] = React.useState("");

  const tagInputRef = React.useRef<HTMLInputElement | null>(null);
  const editInputRef = React.useRef<HTMLInputElement | null>(null);

  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [pdfDrag, setPdfDrag] = React.useState(false);
  const [coverDrag, setCoverDrag] = React.useState(false);

  const [selectedGroupId, setSelectedGroupId] = React.useState<string>("all");
  const dropTargetRef = React.useRef<"pdf" | "cover" | null>(null);

  // ---------------- preview (imagem) ----------------
  const [coverUrl, setCoverUrl] = React.useState<string | null>(null);
  const [coverAspect, setCoverAspect] = React.useState<number | null>(null); // h/w

  // ---------------- preview (pdf) ----------------
  const [pdfBytes, setPdfBytes] = React.useState<Uint8Array | null>(null);
  const pdfCanvasRef = React.useRef<HTMLCanvasElement | null>(null);

  // mede largura do box do preview
  const pdfPreviewBoxRef = React.useRef<HTMLDivElement | null>(null);
  const [pdfBoxWidth, setPdfBoxWidth] = React.useState(0);

  const [pdfAspect, setPdfAspect] = React.useState<number | null>(null); // h/w
  const [pdfRenderErr, setPdfRenderErr] = React.useState<string | null>(null);

  // ✅ refs pra cancelar renders anteriores (resolve "Cannot use same canvas...")
  const pdfLoadingTaskRef = React.useRef<any>(null);
  const pdfRenderTaskRef = React.useRef<any>(null);
  const pdfRenderSeqRef = React.useRef(0);

  // worker do pdf.js
  React.useEffect(() => {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = pdfWorkerSrc;
  }, []);

  // reset ao abrir
  React.useEffect(() => {
    if (!open) return;

    setPdfPath(null);
    setCoverPath(null);

    setTitle("");
    setAuthor("");
    setYear("");

    setTags([]);
    setTagInput("");
    setEditingIndex(null);
    setEditingValue("");

    setSaving(false);
    setErrorMsg(null);

    setPdfDrag(false);
    setCoverDrag(false);

    setSelectedGroupId(groupId && groupId !== "all" ? groupId : "all");
    dropTargetRef.current = null;

    setCoverAspect(null);
    setPdfAspect(null);
    setPdfRenderErr(null);
    setPdfBytes(null);

    // limpa tasks
    try {
      pdfRenderTaskRef.current?.cancel?.();
    } catch {}
    pdfRenderTaskRef.current = null;

    try {
      pdfLoadingTaskRef.current?.destroy?.();
    } catch {}
    pdfLoadingTaskRef.current = null;
  }, [open, groupId]);

  React.useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  // foco no input de edição de tag
  React.useEffect(() => {
    if (editingIndex !== null) requestAnimationFrame(() => editInputRef.current?.focus());
  }, [editingIndex]);

  function clearDragState() {
    setPdfDrag(false);
    setCoverDrag(false);
    dropTargetRef.current = null;
  }

  // ✅ Drag & Drop (Tauri v2)
  React.useEffect(() => {
    if (!open) return;

    let unlisten: null | (() => void) = null;

    (async () => {
      try {
        unlisten = await getCurrentWindow().onDragDropEvent((event: any) => {
          if (saving) return;

          const payload = event?.payload ?? event;
          const type = payload?.type; // "enter" | "over" | "leave" | "drop"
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
            setPdfPath(p);
            return;
          }

          if (inferred === "cover") {
            if (!isImagePath(p)) return setErrorMsg("A capa precisa ser imagem (png/jpg/jpeg/webp).");
            setErrorMsg(null);
            setCoverPath(p);
            return;
          }
        });
      } catch (err: any) {
        console.error("Falhou ao registrar onDragDropEvent:", err);
        setErrorMsg(String(err?.message ?? err));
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

  function prevent(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
  }

  // ---------------- pickers ----------------
  async function pickPdf() {
    if (saving) return;
    setErrorMsg(null);

    const picked = await openDialog({
      multiple: false,
      directory: false,
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });

    if (typeof picked === "string" && picked.trim()) setPdfPath(picked);
  }

  async function pickCover() {
    if (saving) return;
    setErrorMsg(null);

    const picked = await openDialog({
      multiple: false,
      directory: false,
      filters: [{ name: "Imagens", extensions: ["png", "jpg", "jpeg", "webp"] }],
    });

    if (typeof picked === "string" && picked.trim()) setCoverPath(picked);
  }

  // ---------------- tags ----------------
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

  // ---------------- preview: imagem via bytes -> objectURL ----------------
  React.useEffect(() => {
    let alive = true;

    setCoverAspect(null);

    (async () => {
      if (!coverPath) {
        setCoverUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return null;
        });
        return;
      }

      try {
        const bytes = await readFile(coverPath);
        if (!alive) return;

        const blob = new Blob([bytes], { type: mimeOfImagePath(coverPath) });
        const url = URL.createObjectURL(blob);

        setCoverUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });

        const img = new Image();
        img.onload = () => {
          if (!alive) return;
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setCoverAspect(img.naturalHeight / img.naturalWidth); // h/w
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
        setErrorMsg(String(e?.message ?? e));
      }
    })();

    return () => {
      alive = false;
    };
  }, [coverPath]);

  // ---------------- preview: pdf bytes ----------------
  React.useEffect(() => {
    let alive = true;
    setPdfRenderErr(null);
    setPdfAspect(null);

    (async () => {
      if (!pdfPath) {
        setPdfBytes(null);
        return;
      }

      try {
        const bytes = await readFile(pdfPath);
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
  }, [pdfPath]);

  // mede a largura do box do preview do PDF
  React.useEffect(() => {
    if (!open) return;
    const el = pdfPreviewBoxRef.current;
    if (!el) return;

    const ro = new ResizeObserver(() => {
      const w = Math.floor(el.getBoundingClientRect().width);
      setPdfBoxWidth((prev) => (prev === w ? prev : Math.max(0, w)));
    });

    ro.observe(el);
    {
      const w = Math.floor(el.getBoundingClientRect().width);
      setPdfBoxWidth((prev) => (prev === w ? prev : Math.max(0, w)));
    }

    return () => ro.disconnect();
  }, [open, pdfPath]);

  // ✅ renderiza a primeira página no canvas com cancelamento real
  React.useEffect(() => {
    const seq = ++pdfRenderSeqRef.current;

    // cancela render anterior
    try {
      pdfRenderTaskRef.current?.cancel?.();
    } catch {}
    pdfRenderTaskRef.current = null;

    // cancela loading anterior
    try {
      pdfLoadingTaskRef.current?.destroy?.();
    } catch {}
    pdfLoadingTaskRef.current = null;

    let cancelled = false;

    (async () => {
      if (!pdfBytes || !pdfCanvasRef.current || pdfBoxWidth <= 20) return;

      try {
        setPdfRenderErr(null);

        // ✅ copia sempre (evita "ArrayBuffer detached")
        const dataCopy = pdfBytes.slice();

        const loadingTask = (pdfjsLib as any).getDocument({ data: dataCopy });
        pdfLoadingTaskRef.current = loadingTask;

        const pdf = await loadingTask.promise;
        if (cancelled || seq !== pdfRenderSeqRef.current) {
          try {
            await pdf.destroy?.();
          } catch {}
          return;
        }

        const page = await pdf.getPage(1);
        if (cancelled || seq !== pdfRenderSeqRef.current) {
          try {
            await pdf.destroy?.();
          } catch {}
          return;
        }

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
        pdfRenderTaskRef.current = renderTask;

        await renderTask.promise;

        if (cancelled || seq !== pdfRenderSeqRef.current) return;

        setPdfAspect(viewport.height / viewport.width);

        try {
          await page.cleanup?.();
          await pdf.cleanup?.();
          await pdf.destroy?.();
        } catch {
          // ignore
        }
      } catch (e: any) {
        const msg = String(e?.message ?? e);
        // cancelamento não é erro de UI
        if (!cancelled && seq === pdfRenderSeqRef.current && !/cancel/i.test(msg)) {
          setPdfRenderErr(msg);
        }
      } finally {
        pdfRenderTaskRef.current = null;
        pdfLoadingTaskRef.current = null;
      }
    })();

    return () => {
      cancelled = true;
      try {
        pdfRenderTaskRef.current?.cancel?.();
      } catch {}
      pdfRenderTaskRef.current = null;

      try {
        pdfLoadingTaskRef.current?.destroy?.();
      } catch {}
      pdfLoadingTaskRef.current = null;
    };
  }, [pdfBytes, pdfBoxWidth]);

  // ---------------- submit ----------------
  async function submit() {
    if (!pdfPath || saving) return;

    setSaving(true);
    setErrorMsg(null);

    try {
      const createdId = await invoke<number>("add_pdf", {
        title: title.trim() ? title.trim() : null,
        author: author.trim() ? author.trim() : null,
        year: parseOptionalYear(year),
        tags: tags.length ? JSON.stringify(tags) : null,

        sourcePdfPath: pdfPath,
        sourceCoverPath: coverPath ? coverPath : null,

        groupId: selectedGroupId !== "all" ? Number(selectedGroupId) : null,
      });

      onCreated?.(createdId);
      onClose();
    } catch (e: any) {
      setErrorMsg(String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const canSubmit = !!pdfPath && !saving;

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
        {/* modal com altura máxima e scroll no conteúdo */}
        <div
          className="w-full max-w-xl max-h-[90vh] rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl overflow-hidden flex flex-col"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* header fixo */}
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
            <div className="font-semibold text-lg">Adicionar PDF</div>
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 rounded-xl hover:bg-white/5 flex items-center justify-center"
              title="Fechar"
              disabled={saving}
            >
              <X className="w-5 h-5 text-zinc-200" />
            </button>
          </div>

          {/* conteúdo com scroll */}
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
              <div className="text-sm text-zinc-200 font-medium">PDF *</div>

              <div className="mt-2 relative">
                <button
                  type="button"
                  onClick={pickPdf}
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
                    "min-h-[80px]",
                  ].join(" ")}
                  disabled={saving}
                  title="Clique ou arraste um PDF"
                >
                  {!pdfPath ? (
                    <div className="h-[80px] flex items-center justify-center gap-2">
                      <Upload className="w-5 h-5 text-zinc-200" />
                      <div className="text-sm text-zinc-300">Selecionar / Arrastar PDF</div>
                    </div>
                  ) : (
                    <div className="p-2">
                      <div
                        ref={pdfPreviewBoxRef}
                        className="w-full rounded-xl border border-white/10 bg-black/20 overflow-hidden"
                        style={{
                          // reserva um espaço aproximado (opcional)
                          aspectRatio: pdfAspect ? `${1 / pdfAspect}` : undefined,
                        }}
                      >
                        {pdfRenderErr ? (
                          <div className="p-4 text-sm text-red-200">
                            Falhou ao renderizar preview do PDF: {pdfRenderErr}
                          </div>
                        ) : (
                          <div className="w-full flex justify-center">
                            <canvas ref={pdfCanvasRef} className="block" />
                          </div>
                        )}
                      </div>

                      <div className="mt-2 text-[12px] text-zinc-300 truncate">{fileNameOfPath(pdfPath)}</div>
                    </div>
                  )}
                </button>

                {pdfPath ? (
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.preventDefault();
                      ev.stopPropagation();
                      setPdfPath(null);
                      setPdfBytes(null);
                      setPdfAspect(null);
                      setPdfRenderErr(null);
                      setErrorMsg(null);
                    }}
                    className="absolute top-2 right-2 z-10 h-9 w-9 rounded-xl bg-black/60 hover:bg-black/70 border border-white/10 flex items-center justify-center"
                    title="Remover PDF"
                    disabled={saving}
                  >
                    <X className="w-4 h-4 text-zinc-100" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* Capa */}
            <div>
              <div className="text-sm text-zinc-200 font-medium">Capa</div>

              <div className="mt-2 relative">
                <button
                  type="button"
                  onClick={pickCover}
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
                    "min-h-[70px]",
                  ].join(" ")}
                  disabled={saving}
                  title="Clique ou arraste uma imagem"
                >
                  {!coverPath ? (
                    <div className="h-[70px] flex items-center justify-center gap-2">
                      <ImageIcon className="w-5 h-5 text-zinc-200" />
                      <div className="text-sm text-zinc-300">Selecionar / Arrastar imagem</div>
                    </div>
                  ) : (
                    <div className="p-2">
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
                          />
                        ) : (
                          <div className="p-4 text-sm text-zinc-300">Carregando prévia da imagem...</div>
                        )}
                      </div>

                      <div className="mt-2 text-[12px] text-zinc-300 truncate">{fileNameOfPath(coverPath)}</div>
                    </div>
                  )}
                </button>

                {coverPath ? (
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.preventDefault();
                      ev.stopPropagation();
                      setCoverPath(null);
                      setCoverAspect(null);
                      setErrorMsg(null);
                      setCoverUrl((prev) => {
                        if (prev) URL.revokeObjectURL(prev);
                        return null;
                      });
                    }}
                    className="absolute top-2 right-2 z-10 h-9 w-9 rounded-xl bg-black/60 hover:bg-black/70 border border-white/10 flex items-center justify-center"
                    title="Remover capa"
                    disabled={saving}
                  >
                    <X className="w-4 h-4 text-zinc-100" />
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

          {/* footer fixo */}
          <div className="px-5 py-4 border-t border-white/10 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onClose();
              }}
              className="h-11 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-200"
              disabled={saving}
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                submit();
              }}
              disabled={!canSubmit}
              className={[
                "h-11 px-5 rounded-xl font-medium text-white",
                canSubmit ? "bg-violet-600 hover:bg-violet-500" : "bg-violet-600/40 cursor-not-allowed",
              ].join(" ")}
            >
              {saving ? "Salvando..." : "Adicionar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
