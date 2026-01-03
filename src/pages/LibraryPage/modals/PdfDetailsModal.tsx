// src/components/PdfDetailsModal.tsx
import * as React from "react";
import { X, ExternalLink, Trash2, Pencil, FolderOpen, FileText, Calendar, User } from "lucide-react";
import { openPath, revealItemInDir } from "@tauri-apps/plugin-opener";
import { join } from "@tauri-apps/api/path";
import { readFile } from "@tauri-apps/plugin-fs";
import type { PdfItem } from "../LibraryPage";


// pdf.js
// @ts-expect-error - typings variam por bundler
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf";
import pdfWorkerSrc from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

type Props = {
  open: boolean;
  onClose: () => void;
  pdf: PdfItem | null;
  storageDir: string;
  onRequestEdit: (pdf: PdfItem) => void;
  onDelete: (pdf: PdfItem) => Promise<void>;
};


function safe(v: any, fallback = "—") {
  const s = v == null ? "" : String(v);
  return s.trim() ? s : fallback;
}

function extLower(path: string) {
  const s = String(path).toLowerCase();
  const i = s.lastIndexOf(".");
  return i >= 0 ? s.slice(i + 1) : "";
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

let _pdfWorkerSet = false;
function ensurePdfWorker() {
  if (_pdfWorkerSet) return;
  (pdfjsLib as any).GlobalWorkerOptions.workerSrc = pdfWorkerSrc;
  _pdfWorkerSet = true;
}

async function renderFirstPageToThumbUrl(pdfBytes: Uint8Array, targetWidth = 780): Promise<string> {
  ensurePdfWorker();
  const dataCopy = pdfBytes.slice();
  const loadingTask = (pdfjsLib as any).getDocument({ data: dataCopy });
  const pdf = await loadingTask.promise;
  const page = await pdf.getPage(1);
  const viewport1 = page.getViewport({ scale: 1 });
  const scale = Math.max(0.1, targetWidth / viewport1.width);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas sem contexto 2D");

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(viewport.width * dpr);
  canvas.height = Math.floor(viewport.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, viewport.width, viewport.height);

  const renderTask = page.render({ canvasContext: ctx, viewport });
  await renderTask.promise;

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Falha ao gerar thumbnail do PDF"));
    }, "image/png");
  });

  try {
    await page.cleanup?.();
    await pdf.cleanup?.();
    await pdf.destroy?.();
  } catch {
    /* ignore */
  }

  return URL.createObjectURL(blob);
}


export default function PdfDetailsModal({
  open,
  onClose,
  pdf,
  storageDir,
  onRequestEdit,
  onDelete,
}: Props) {
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const [coverUrl, setCoverUrl] = React.useState<string | null>(null);
  const [pdfThumbUrl, setPdfThumbUrl] = React.useState<string | null>(null);


  const [confirmDel, setConfirmDel] = React.useState(false);
  const [delErr, setDelErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setBusy(false);
    setErr(null);


    setConfirmDel(false);
    setDelErr(null);
  }, [open, pdf?.id]);

  React.useEffect(() => {
    let alive = true;
    setCoverUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    (async () => {
      if (!open || !pdf || !storageDir || !pdf.coverPath) return;
      try {
        const parts = splitRel(pdf.coverPath);
        const abs = await join(storageDir, ...parts);
        const bytes = await readFile(abs);
        if (!alive) return;
        const blob = new Blob([bytes], { type: mimeOfImagePath(pdf.coverPath) });
        const url = URL.createObjectURL(blob);
        if (!alive) {
          URL.revokeObjectURL(url);
          return;
        }
        setCoverUrl(url);
      } catch {
        setCoverUrl(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, pdf?.id, pdf?.coverPath, storageDir]);

  React.useEffect(() => {
    let alive = true;
    setPdfThumbUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    (async () => {
      if (!open || !pdf || !storageDir || pdf.coverPath) return;
      try {
        const absPdf = await join(storageDir, ...splitRel(pdf.filePath));
        const bytes = await readFile(absPdf);
        if (!alive) return;
        const url = await renderFirstPageToThumbUrl(bytes, 780);
        if (!alive) {
          URL.revokeObjectURL(url);
          return;
        }
        setPdfThumbUrl(url);
      } catch {
        setPdfThumbUrl(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, pdf?.id, pdf?.filePath, pdf?.coverPath, storageDir]);


  React.useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape" || busy) return;
      if (confirmDel) setConfirmDel(false);
      else onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, confirmDel, onClose]);

  if (!open || !pdf) return null;
  const current = pdf;

  async function handleOpenPdf() {
    if (!storageDir) return;
    setErr(null);
    try {
      setBusy(true);
      const abs = await join(storageDir, ...splitRel(current.filePath));
      await openPath(abs);
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  async function handleReveal() {
    if (!storageDir) return;
    setErr(null);
    try {
      setBusy(true);
      const abs = await join(storageDir, ...splitRel(current.filePath));
      await revealItemInDir(abs);
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }


  function requestDelete() {
    if (busy) return;
    setDelErr(null);
    setConfirmDel(true);
  }

 
  async function confirmDelete() {
    if (busy) return;
    setDelErr(null);

    try {
      setBusy(true);
      await onDelete(current);
      setConfirmDel(false);
      onClose();
    } catch (e: any) {
      setDelErr(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  const previewSrc = coverUrl ?? pdfThumbUrl;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={() => (!busy && !confirmDel ? onClose() : null)}
      />

      <div className="relative w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/10 bg-zinc-950 shadow-2xl flex flex-col md:flex-row h-full max-h-[640px]">

        <div className="w-full md:w-[380px] bg-black/20 flex items-center justify-center p-8 border-b md:border-b-0 md:border-r border-white/5">
          <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden shadow-2xl border border-white/10 bg-zinc-900">
            {previewSrc ? (
              <img src={previewSrc} alt="Capa" className="h-full w-full object-cover" draggable={false} />
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-zinc-600 gap-4">
                <FileText className="w-16 h-16 opacity-20" />
                <span className="text-sm">Sem visualização</span>
              </div>
            )}
          </div>
        </div>


        <div className="flex-1 flex flex-col p-8 md:p-10 overflow-y-auto">
          <div className="flex justify-between items-start gap-6">
            <div className="min-w-0 flex-1">
              <h2 className="text-3xl font-bold text-white tracking-tight leading-tight">
                {safe(current.title, "Sem título")}
              </h2>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-4 text-zinc-400">
                <div className="flex items-center gap-2 text-sm">
                  {current.author && <User className="w-4 h-4" />}
                  {current.author ?? null}
                </div>
                {current.year && (
                  <div className="flex items-center gap-2 text-sm">
                    <Calendar className="w-4 h-4" />
                    {current.year}
                  </div>
                )}
              </div>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/5 text-zinc-500 transition-colors" disabled={busy}>
              <X className="w-6 h-6" />
            </button>
          </div>


          <div className="flex flex-wrap gap-2 mt-6">
            {current.tags?.length
              ? current.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-200"
                  >
                    {t}
                  </span>
                ))
              : ""}
          </div>

          <div className="mt-8">
            <button
              onClick={handleOpenPdf}
              disabled={busy}
              className="w-full h-12 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-xl font-bold text-base flex items-center justify-center gap-2 transition-all shadow-lg shadow-violet-900/10"
            >
              <ExternalLink className="w-5 h-5" />
              Abrir
            </button>
          </div>

          {err && (
            <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
              {err}
            </div>
          )}

          <div className="mt-auto pt-8 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                onClick={handleReveal}
                disabled={busy}
                className="flex items-center justify-center gap-2 h-11 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-300 text-sm transition-colors"
              >
                <FolderOpen className="w-4 h-4" />
                <span>Abrir local do arquivo</span>
              </button>

              <button
                onClick={() => onRequestEdit(current)}
                disabled={busy}
                className="flex items-center justify-center gap-2 h-11 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-300 text-sm transition-colors"
              >
                <Pencil className="w-4 h-4" />
                <span>Editar</span>
              </button>


              <button
                onClick={requestDelete}
                disabled={busy}
                className="flex items-center justify-center gap-2 h-11 rounded-xl border border-red-500/10 bg-red-500/5 hover:bg-red-500/20 text-red-400 text-sm transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span>Excluir</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {confirmDel ? (
        <ConfirmDeletePdfModal
          title={safe(current.title, "este PDF")}
          onClose={() => (!busy ? setConfirmDel(false) : null)}
          onConfirm={confirmDelete}
          saving={busy}
          error={delErr}
        />
      ) : null}
    </div>
  );
}

function ConfirmDeletePdfModal({
  title,
  onClose,
  onConfirm,
  saving,
  error,
}: {
  title: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  saving: boolean;
  error: string | null;
}) {
  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/60" onClick={() => (!saving ? onClose() : null)} aria-hidden="true" />
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
            <div className="font-semibold text-lg">Excluir PDF</div>
            <button
              onClick={onClose}
              className="h-9 w-9 rounded-xl hover:bg-white/5 flex items-center justify-center"
              title="Fechar"
              disabled={saving}
            >
              <X className="w-5 h-5 text-zinc-200" />
            </button>
          </div>

          <div className="p-5 space-y-2">
            <div className="text-sm text-zinc-200">
              Tem certeza que deseja excluir <span className="font-semibold">{title}</span>?
            </div>
            <div className="text-xs text-zinc-500">
              Isso remove o registro e os arquivos salvos.
            </div>

            {error ? (
              <div className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs">
                {error}
              </div>
            ) : null}
          </div>

          <div className="px-5 py-4 border-t border-white/10 flex items-center justify-end gap-3">
            <button
              onClick={onClose}
              disabled={saving}
              className="h-11 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-200 disabled:opacity-60"
            >
              Cancelar
            </button>

            <button
              onClick={() => onConfirm()}
              disabled={saving}
              className="h-11 px-5 rounded-xl font-medium text-white bg-red-600 hover:bg-red-500 disabled:opacity-60"
            >
              {saving ? "Excluindo…" : "Excluir"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
