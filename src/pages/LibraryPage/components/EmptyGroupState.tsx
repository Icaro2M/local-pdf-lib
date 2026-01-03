import { Plus } from "lucide-react";

export default function EmptyGroupState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-6 w-full">
      <p className="text-xs text-zinc-500">Nenhum PDF adicionado ainda.</p>
      
      <button
        onClick={onAdd}
        className="flex items-center gap-1.5 px-3 h-8 rounded-lg border border-white/10 bg-white/5 text-xs font-medium text-zinc-300 hover:bg-white/10 hover:text-white transition-all"
      >
        <Plus className="w-3.5 h-3.5" />
        Adicionar
      </button>
    </div>
  );
}