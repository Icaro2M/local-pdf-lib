
import { FileText, Plus } from "lucide-react";

type Props = {
  onAdd?: () => void;
};

export default function EmptyState({ onAdd }: Props) {
  return (
    <div className="w-full h-full min-h-[60vh] flex items-center justify-center">
      <div className="max-w-md w-full text-center">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center">
          <FileText className="w-7 h-7 text-violet-300" />
        </div>

        <h2 className="mt-5 text-2xl font-semibold">Sua biblioteca está vazia</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Adicione seu primeiro PDF e comece a organizar por grupos.
        </p>

        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            onClick={onAdd}
            className="h-11 px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium flex items-center gap-2"
          >
            <Plus className="w-5 h-5" />
            Adicionar PDF
          </button>

          <div className="text-xs text-zinc-500 border border-white/10 bg-white/5 rounded-xl px-3 py-2">
            Dica: use grupos para separar seus arquivos
          </div>
        </div>
      </div>
    </div>
  );
}
