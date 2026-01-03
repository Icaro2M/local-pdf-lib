// src/components/SettingsModal.tsx
import * as React from "react";
import { X, FolderOpen, Save } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";

type Props = {
  open: boolean;
  onClose: () => void;
  onChanged?: () => void; 
};

export default function SettingsModal({ open, onClose, onChanged }: Props) {
  const [dir, setDir] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;

    setErr(null);
    setBusy(false);

    (async () => {
      const current = await invoke<string>("get_storage_dir");
      setDir(current ?? "");
    })().catch((e) => setErr(String((e as any)?.message ?? e)));
  }, [open]);

  if (!open) return null;

  async function pickFolder() {
    setErr(null);
    try {
      const picked = await openDialog({
        directory: true,
        multiple: false,
        title: "Escolher pasta de armazenamento",
      });

      if (typeof picked === "string" && picked.trim()) {
        setDir(picked);
      }
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    }
  }

  async function save() {
    if (busy) return;
    const next = dir.trim();
    if (!next) {
      setErr("Informe um caminho válido.");
      return;
    }

    setBusy(true);
    setErr(null);

    try {
      await invoke("set_storage_dir", {
        newDir: next,
        moveExisting: true,
      });

      onChanged?.();
      onClose();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-black/60" aria-hidden="true" />

      <div
        className="absolute inset-0 flex items-center justify-center p-4"
        onMouseDown={(e) => {
          if (busy) return;
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className="w-full max-w-xl rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl overflow-hidden"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
            <div className="font-semibold text-lg">Configurações</div>
            <button
              onClick={onClose}
              className="h-9 w-9 rounded-xl hover:bg-white/5 flex items-center justify-center"
              title="Fechar"
              disabled={busy}
            >
              <X className="w-5 h-5 text-zinc-200" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            {err ? (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 text-red-100 px-4 py-3 text-sm">
                {err}
              </div>
            ) : null}

            <div>
              <div className="text-sm text-zinc-200 font-medium">Pasta de armazenamento</div>

              <div className="mt-2 flex gap-2">
                <input
                  value={dir}
                  onChange={(e) => setDir(e.target.value)}
                  className="flex-1 h-11 rounded-xl border border-white/10 bg-white/5 px-3 outline-none focus:border-violet-400/40 text-zinc-200"
                  placeholder="Escolha ou digite um caminho"
                  disabled={busy}
                />

                <button
                  type="button"
                  onClick={pickFolder}
                  className="h-11 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-200 flex items-center gap-2"
                  disabled={busy}
                  title="Escolher no explorador"
                >
                  <FolderOpen className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-2 text-xs text-zinc-500">
                Ao salvar, o app <span className="text-zinc-300">sempre</span> move os arquivos existentes para a nova
                pasta e garante as subpastas <span className="text-zinc-300">pdfs/</span> e{" "}
                <span className="text-zinc-300">covers/</span>.
              </div>
            </div>
          </div>

          <div className="px-5 py-4 border-t border-white/10 flex items-center justify-end gap-3">
            <button
              onClick={onClose}
              className="h-11 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-200"
              disabled={busy}
            >
              Cancelar
            </button>

            <button
              onClick={save}
              className={[
                "h-11 px-5 rounded-xl font-medium text-white flex items-center gap-2",
                busy ? "bg-violet-600/40 cursor-not-allowed" : "bg-violet-600 hover:bg-violet-500",
              ].join(" ")}
              disabled={busy}
            >
              <Save className="w-4 h-4" />
              Salvar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
