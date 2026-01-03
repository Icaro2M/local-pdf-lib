// src/ui/GroupSelect.tsx
import * as React from "react";
import { invoke } from "@tauri-apps/api/core";
import { ChevronDown } from "lucide-react";

type GroupRow = { id: number; name: string };

type Props = {
  value: string; 
  onChange: (v: string) => void;
  disabled?: boolean;

  refreshKey?: any; 
  noneLabel?: string;

  className?: string;
};

export default function GroupSelect({
  value,
  onChange,
  disabled,
  refreshKey,
  noneLabel = "Sem grupo",
  className,
}: Props) {
  const [groups, setGroups] = React.useState<GroupRow[]>([]);
  const [open, setOpen] = React.useState(false);

  const rootRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    let alive = true;
    invoke<GroupRow[]>("list_groups")
      .then((rows) => {
        if (alive) setGroups(rows);
      })
      .catch(() => {
        if (alive) setGroups([]);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  
  React.useEffect(() => {
    if (!open) return;

    function onPointerDown(e: PointerEvent) {
      const root = rootRef.current;
      const target = e.target as Node | null;
      if (!root || !target) return;
      if (!root.contains(target)) setOpen(false);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selectedLabel =
    value === "all"
      ? noneLabel
      : groups.find((g) => String(g.id) === value)?.name ?? noneLabel;

  function pick(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={["relative", className ?? ""].join(" ")}>

      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={[
          "w-full h-11 rounded-xl border border-white/10 bg-white/5",
          "px-3 pr-9 text-left outline-none",
          "focus:border-violet-400/40",
          "text-zinc-100",
          disabled ? "opacity-60 cursor-not-allowed" : "hover:bg-white/10",
        ].join(" ")}
        title={selectedLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="block truncate">{selectedLabel}</span>


        <span className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
          <ChevronDown className="w-4 h-4 text-zinc-300" />
        </span>
      </button>


      {open ? (
        <div
          className={[
            "absolute z-50 mt-2 w-full",
            "rounded-xl border border-white/10",
            "bg-zinc-950 shadow-2xl overflow-hidden",
          ].join(" ")}
          role="listbox"
        >
          <div className="max-h-64 overflow-auto p-1">
  
            <Option
              active={value === "all"}
              label={noneLabel}
              onClick={() => pick("all")}
            />

            {groups.map((g) => (
              <Option
                key={g.id}
                active={value === String(g.id)}
                label={g.name}
                onClick={() => pick(String(g.id))}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Option({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "w-full text-left px-3 py-2 rounded-lg",
        "text-sm truncate",
        active
          ? "bg-white/10 text-zinc-100"
          : "text-zinc-300 hover:bg-white/5 hover:text-zinc-100",
      ].join(" ")}
      title={label}
    >
      {label}
    </button>
  );
}
