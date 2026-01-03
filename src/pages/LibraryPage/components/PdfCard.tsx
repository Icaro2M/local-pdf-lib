import * as React from "react";
import { FileText } from "lucide-react";
import { join } from "@tauri-apps/api/path";
import { readFile } from "@tauri-apps/plugin-fs";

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
  filePath: string; // rel
  coverPath?: string; // rel
};

type Props = {
  item: PdfItem;
  storageDir: string; // abs
  onOpen: () => void;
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
  return "image/jpeg"; // jpg/jpeg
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

async function renderFirstPageToThumbUrl(pdfBytes: Uint8Array, targetWidth = 420): Promise<string> {
  ensurePdfWorker();

  // pdf.js 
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
    // ignore
  }

  return URL.createObjectURL(blob);
}

export default function PdfCard({ item, storageDir, onOpen }: Props) {
  const rootRef = React.useRef<HTMLButtonElement | null>(null);
  const [inView, setInView] = React.useState(false);

  const [coverUrl, setCoverUrl] = React.useState<string | null>(null);
  const [pdfThumbUrl, setPdfThumbUrl] = React.useState<string | null>(null);

  
  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const obs = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        setInView(!!first?.isIntersecting);
      },
      { root: null, rootMargin: "800px", threshold: 0 }
    );

    obs.observe(el);
    return () => obs.disconnect();
  }, []);

 
  React.useEffect(() => {
    let alive = true;

    async function loadCover() {
      setCoverUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });

      if (!inView) return;
      if (!storageDir || !item.coverPath) return;

      try {
        const parts = splitRel(item.coverPath);
        const abs = await join(storageDir, ...parts);

        const bytes = await readFile(abs);
        if (!alive) return;

        const blob = new Blob([bytes], { type: mimeOfImagePath(item.coverPath) });
        const url = URL.createObjectURL(blob);

        if (!alive) {
          URL.revokeObjectURL(url);
          return;
        }

        setCoverUrl(url);
      } catch {
        setCoverUrl(null);
      }
    }

    loadCover();

    return () => {
      alive = false;
      setCoverUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [inView, storageDir, item.coverPath]);


  React.useEffect(() => {
    let alive = true;

    async function loadPdfThumb() {
      setPdfThumbUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });

  
      if (item.coverPath) return;

      if (!inView) return;
      if (!storageDir || !item.filePath) return;

      try {
        const parts = splitRel(item.filePath);
        const abs = await join(storageDir, ...parts);

        const pdfBytes = await readFile(abs);
        if (!alive) return;

 
        const url = await renderFirstPageToThumbUrl(pdfBytes, 420);

        if (!alive) {
          URL.revokeObjectURL(url);
          return;
        }

        setPdfThumbUrl(url);
      } catch {
        setPdfThumbUrl(null);
      }
    }

    loadPdfThumb();

    return () => {
      alive = false;
      setPdfThumbUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, [inView, storageDir, item.filePath, item.coverPath]);

  const title = safe(item.title, "Sem título");
  const author = item.author ?? null

  const imgSrc = coverUrl ?? pdfThumbUrl;

  return (
    <button
      ref={rootRef}
      onClick={onOpen}
      className={[
        "group relative w-full text-left",
        "rounded-2xl overflow-hidden",
        "bg-transparent",
        "transition-transform duration-150",
        "hover:-translate-y-0.5",
        "focus:outline-none focus:ring-2 focus:ring-violet-500/40",
      ].join(" ")}
      title={title}
    >
      <div className="relative w-full aspect-[3/4]">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
            draggable={false}
          />
        ) : (
          <div className="absolute inset-0 bg-white/5 border border-white/10 flex items-center justify-center">
            <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
              <FileText className="w-6 h-6 text-zinc-200" />
            </div>
          </div>
        )}

   
        <div
          className={[
            "absolute inset-0",
            "opacity-0 group-hover:opacity-100",
            "transition-opacity duration-200",
            "bg-gradient-to-t from-black/80 via-black/35 to-black/0",
            "flex flex-col justify-end",
            "p-3",
          ].join(" ")}
        >
          <div className="text-sm font-semibold text-white line-clamp-2" title={title}>
            {title}
          </div>

          <div className="mt-0.5 text-xs text-zinc-200/90 line-clamp-1" title={author ?? ''}>
            {author}
          </div>

          <div className="mt-2 flex items-center gap-1.5 flex-wrap">
            {item.year ? (
              <span className="text-[10px] px-2 py-1 rounded-full bg-white/10 border border-white/10 text-zinc-100">
                {item.year}
              </span>
            ) : null}

            {item.tags.slice(0, 3).map((t) => (
              <span
                key={t}
                className="text-[10px] px-2 py-1 rounded-full bg-violet-500/20 border border-violet-400/20 text-violet-100"
                title={t}
              >
                {t}
              </span>
            ))}

            {item.tags.length > 3 ? (
              <span className="text-[10px] px-2 py-1 rounded-full bg-white/10 border border-white/10 text-zinc-100">
                +{item.tags.length - 3}
              </span>
            ) : null}
          </div>
        </div>

        <div className="absolute inset-0 rounded-2xl ring-1 ring-white/10 pointer-events-none" />
      </div>
    </button>
  );
}
