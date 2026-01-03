// src/components/SidebarGroups.tsx
import * as React from "react";
import { MoreHorizontal, Pencil, Trash2, X, Settings } from "lucide-react";

type Group = { id: string; name: string };

type Props = {
  groups: Group[];
  activeGroupId: string;
  onSelectGroup: (groupId: string) => void;
  onCreateGroup: () => void;

  onRenameGroup: (id: string, newName: string) => Promise<void>;
  onDeleteGroup: (id: string) => Promise<void>;

  totalCount?: number;
  onOpenSettings?: () => void;
};

function normalizeName(v: string) {
  return v.replace(/\s+/g, " ").trim();
}

function stop(e: React.SyntheticEvent) {
  e.preventDefault();
  e.stopPropagation();
}

export default function SidebarGroups({
  groups,
  activeGroupId,
  onSelectGroup,
  onCreateGroup,
  onRenameGroup,
  onDeleteGroup,
  totalCount,
  onOpenSettings,
}: Props) {
  const [menu, setMenu] = React.useState<{
    id: string;
    x: number;
    y: number;
    name: string;
  } | null>(null);

  const [rename, setRename] = React.useState<{ id: string; name: string } | null>(null);
  const [confirmDel, setConfirmDel] = React.useState<{ id: string; name: string } | null>(null);

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMenu(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function openMenu(g: Group, ev: React.MouseEvent<HTMLButtonElement>) {
    stop(ev);
    const r = ev.currentTarget.getBoundingClientRect();
    setMenu({
      id: g.id,
      name: g.name,
      x: Math.round(r.right),
      y: Math.round(r.bottom + 6),
    });
  }

  async function doRename(nextNameRaw: string) {
    if (!rename) return;
    const nextName = normalizeName(nextNameRaw);
    if (!nextName) return;

    await onRenameGroup(rename.id, nextName);
    setRename(null);
  }

  async function doDelete() {
    if (!confirmDel) return;
    await onDeleteGroup(confirmDel.id);
    setConfirmDel(null);
  }

  return (
    <aside className="border-r border-white/10 bg-zinc-900/30">
      <div className="h-full flex flex-col">
        <div className="sticky top-0 z-10 bg-zinc-950/40 backdrop-blur border-b border-white/10 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-semibold text-zinc-200">Grupos</div>

            <button
              className="h-9 px-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm text-zinc-200"
              onClick={onCreateGroup}
              title="Criar novo grupo"
            >
              + Novo
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-2 space-y-1">
          {groups.map((g) => {
            const active = g.id === activeGroupId;

            return (
              <div
                key={g.id}
                className={[
                  "group flex items-center gap-2 rounded-lg transition",
                  active ? "bg-white/10" : "hover:bg-white/5",
                ].join(" ")}
              >
                <button
                  onClick={() => onSelectGroup(g.id)}
                  className={[
                    "min-w-0 flex-1 text-left px-3 py-2 rounded-lg",
                    "truncate",
                    active ? "text-white" : "text-zinc-300 group-hover:text-zinc-100",
                  ].join(" ")}
                  title={g.name}
                >
                  {g.name}
                </button>

                {g.id !== "all" ? (
                  <button
                    onClick={(ev) => openMenu(g, ev)}
                    className={[
                      "mr-2 h-8 w-8 rounded-lg flex items-center justify-center",
                      "opacity-0 group-hover:opacity-100 transition-opacity",
                      "text-zinc-400 hover:text-zinc-100",
                      "hover:bg-white/5",
                      "focus:outline-none focus:ring-2 focus:ring-white/10",
                    ].join(" ")}
                    title="Opções"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </button>
                ) : (
                  <div className="w-9" />
                )}
              </div>
            );
          })}
        </div>

        <div className="px-3 py-2 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="text-xs text-zinc-500">
            {typeof totalCount === "number" ? `${totalCount} PDF(s)` : " "}
          </div>

          <button
            onClick={onOpenSettings}
            disabled={!onOpenSettings}
            className={[
              "h-8 w-8 rounded-xl flex items-center justify-center",
              "text-zinc-400 hover:text-zinc-100",
              "hover:bg-white/5 transition",
              !onOpenSettings ? "opacity-40 cursor-not-allowed" : "",
            ].join(" ")}
            title="Configurações"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {menu ? (
        <div className="fixed inset-0 z-50" onMouseDown={() => setMenu(null)}>
          <div
            className="fixed rounded-xl border border-white/10 bg-zinc-950 shadow-2xl overflow-hidden w-48"
            style={{ left: menu.x - 190, top: menu.y }}
            onMouseDown={(e) => stop(e)}
          >
            <button
              className="w-full px-3 py-2 text-sm text-zinc-200 hover:bg-white/5 flex items-center gap-2"
              onClick={() => {
                setMenu(null);
                setRename({ id: menu.id, name: menu.name });
              }}
            >
              <Pencil className="w-4 h-4" />
              Renomear
            </button>

            <button
              className="w-full px-3 py-2 text-sm text-red-200 hover:bg-red-500/10 flex items-center gap-2"
              onClick={() => {
                setMenu(null);
                setConfirmDel({ id: menu.id, name: menu.name });
              }}
            >
              <Trash2 className="w-4 h-4" />
              Excluir
            </button>
          </div>
        </div>
      ) : null}

      {rename ? (
        <RenameGroupModal initialName={rename.name} onClose={() => setRename(null)} onConfirm={doRename} />
      ) : null}

      {confirmDel ? (
        <ConfirmDeleteModal name={confirmDel.name} onClose={() => setConfirmDel(null)} onConfirm={doDelete} />
      ) : null}
    </aside>
  );
}

function RenameGroupModal({
  initialName,
  onClose,
  onConfirm,
}: {
  initialName: string;
  onClose: () => void;
  onConfirm: (nextName: string) => Promise<void>;
}) {
  const [name, setName] = React.useState(initialName);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  async function submit() {
    const n = normalizeName(name);
    if (!n || saving) return;

    setSaving(true);
    setError(null);
    try {
      await onConfirm(n);
      onClose();
    } catch (e: any) {
      const msg = String(e ?? "");
      if (msg.toLowerCase().includes("unique") || msg.toLowerCase().includes("groups.name")) {
        setError("Já existe um grupo com esse nome.");
      } else {
        setError("Não foi possível renomear. Tente novamente.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60]">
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
            <div className="font-semibold text-lg">Renomear grupo</div>
            <button
              onClick={onClose}
              className="h-9 w-9 rounded-xl hover:bg-white/5 flex items-center justify-center"
              title="Fechar"
              disabled={saving}
            >
              <X className="w-5 h-5 text-zinc-200" />
            </button>
          </div>

          <div className="p-5 space-y-3">
            <div>
              <div className="text-sm text-zinc-200 font-medium">Novo nome</div>
              <input
                ref={inputRef}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submit();
                  }
                }}
                className="mt-2 w-full h-11 rounded-xl border border-white/10 bg-white/5 px-3 outline-none focus:border-violet-400/40"
                disabled={saving}
              />
              {error ? <div className="mt-2 text-xs text-red-300">{error}</div> : null}
            </div>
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
              disabled={!normalizeName(name) || saving}
              className={[
                "h-11 px-5 rounded-xl font-medium text-white",
                normalizeName(name) && !saving ? "bg-violet-600 hover:bg-violet-500" : "bg-violet-600/40 cursor-not-allowed",
              ].join(" ")}
            >
              {saving ? "Salvando…" : "Salvar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ConfirmDeleteModal({
  name,
  onClose,
  onConfirm,
}: {
  name: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [saving, setSaving] = React.useState(false);

  async function submit() {
    if (saving) return;
    setSaving(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60]">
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
            <div className="font-semibold text-lg">Excluir grupo</div>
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
              Tem certeza que deseja excluir <span className="font-semibold">{name}</span>?
            </div>
            <div className="text-xs text-zinc-500">
              Os PDFs desse grupo não serão apagados — eles continuarão no “Todos”.
            </div>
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
              disabled={saving}
              className="h-11 px-5 rounded-xl font-medium text-white bg-red-600 hover:bg-red-500"
            >
              {saving ? "Excluindo…" : "Excluir"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
