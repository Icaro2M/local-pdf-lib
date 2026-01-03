// src/components/PdfGrid.tsx

import type { PdfItem } from "../LibraryPage";
import PdfCard from "./PdfCard";

type Props = {
  items: PdfItem[];
  storageDir: string; // abs
  onOpen: (pdf: PdfItem) => void;
};

export default function PdfGrid({ items, storageDir, onOpen }: Props) {
  return (
    <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((it) => (
        <PdfCard
          key={it.id}
          item={it}
          storageDir={storageDir}
          onOpen={() => onOpen(it)}
        />
      ))}
    </div>
  );
}
