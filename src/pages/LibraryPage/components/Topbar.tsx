import { useEffect, useRef } from "react";
import { Search, Plus, X } from "lucide-react";

type Props = {
  title: string;
  showSearch: boolean;
  query: string;
  onSearchOpenChange: (open: boolean) => void;
  onQueryChange: (v: string) => void;
  onOpenAdd: () => void;
};

export default function Topbar({
  title,
  showSearch,
  query,
  onSearchOpenChange,
  onQueryChange,
  onOpenAdd,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);


  useEffect(() => {
    if (showSearch) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [showSearch]);


  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      if (!showSearch) return;
      const root = rootRef.current;
      if (!root) return;

      const target = e.target as Node | null;
      const clickedOutside = target ? !root.contains(target) : true;

      if (clickedOutside && !query.trim()) {
        onSearchOpenChange(false);
      }
    }

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [showSearch, query, onSearchOpenChange]);

  function openSearch() {
    onSearchOpenChange(true);
  }

  function clearOrClose() {
    if (query.trim()) {
      onQueryChange("");
      requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }

    onSearchOpenChange(false);
  }

  return (
    <div ref={rootRef} className="h-16 px-4 flex items-center justify-between gap-3">

      <div className="flex items-center gap-3 min-w-0">
        <div className="text-lg font-semibold truncate">{title}</div>


        {!showSearch ? (
          <button
            onClick={openSearch}
            className="h-9 w-9 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 flex items-center justify-center"
            title="Pesquisar"
          >
            <Search className="w-5 h-5 text-zinc-200" />
          </button>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <Search className="w-4 h-4 text-zinc-300" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Pesquisar PDFs…"
              className="bg-transparent outline-none text-sm text-zinc-100 placeholder:text-zinc-400 w-[320px]"
            />
            <button
              className="text-zinc-300 hover:text-white"
              onClick={clearOrClose}
              title={query.trim() ? "Limpar" : "Fechar"}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>


      <div className="flex items-center gap-2">
        <button
          onClick={onOpenAdd}
          className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          <span className="hidden sm:inline">Adicionar</span>
        </button>
      </div>
    </div>
  );
}
