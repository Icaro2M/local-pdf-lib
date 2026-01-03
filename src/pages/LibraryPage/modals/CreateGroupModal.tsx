// src/components/CreateGroupModal.tsx
import * as React from "react";
import { X } from "lucide-react";

type Props = {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
};

function normalizeName(v: string) {
  return v.replace(/\s+/g, " ").trim();
}

export default function CreateGroupModal({ open, onClose, onCreate }: Props) {
  const [name, setName] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setName("");
    setError(null);
    setSaving(false);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!open) return;
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const canSubmit = !!normalizeName(name) && !saving;

  async function submit() {
    const n = normalizeName(name);
    if (!n || saving) return;

    setSaving(true);
    setError(null);

    try {
      await onCreate(n);
      onClose();
    } catch (e: any) {
      const msg = String(e ?? "");
      if (msg.toLowerCase().includes("unique") || msg.toLowerCase().includes("groups.name")) {
        setError("Já existe um grupo com esse nome.");
      } else {
        setError("Não foi possível criar o grupo. Tente novamente.");
      }
    } finally {
      setSaving(false);
    }
  }

  function onInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    }
  }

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
          className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl overflow-hidden"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
            <div className="font-semibold text-lg">Novo grupo</div>
            <button
              onClick={onClose}
              className="h-9 w-9 rounded-xl hover:bg-white/5 flex items-center justify-center"
              title="Fechar"
            >
              <X className="w-5 h-5 text-zinc-200" />
            </button>
          </div>

          <div className="p-5 space-y-3">
            <div>
              <div className="text-sm text-zinc-200 font-medium">Nome do grupo</div>
              <input
                ref={inputRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={onInputKeyDown}
                placeholder="Ex.: Documentos"
                className="mt-2 w-full h-11 rounded-xl border border-white/10 bg-white/5 px-3 outline-none focus:border-violet-400/40"
              />
              {error ? <div className="mt-2 text-xs text-red-300">{error}</div> : null}
            </div>

            <div className="text-xs text-zinc-500">Nomes iguais não são permitidos.</div>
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
              onClick={submit}
              disabled={!canSubmit}
              className={[
                "h-11 px-5 rounded-xl font-medium text-white",
                canSubmit ? "bg-violet-600 hover:bg-violet-500" : "bg-violet-600/40 cursor-not-allowed",
              ].join(" ")}
            >
              {saving ? "Criando…" : "Criar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
