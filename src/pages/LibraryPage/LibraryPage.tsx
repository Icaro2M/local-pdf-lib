// src/LibraryPage.tsx
import * as React from "react";
import { invoke } from "@tauri-apps/api/core";

import Topbar from "./components/Topbar";
import EmptyState from "./components/EmptyState";
import PdfGrid from "./components/PdfGrid";
import AddPdfModal from "./modals/AddPdfModal";
import SidebarGroups from "./components/SidebarGroups";
import CreateGroupModal from "./modals/CreateGroupModal";

import PdfDetailsModal from "./modals/PdfDetailsModal";
import EditPdfModal from "./modals/EditPdfModal";
import EmptyGroupState from "./components/EmptyGroupState";
import SettingsModal from "./modals/SettingsModal";


type Group = { id: string; name: string };

type PdfRow = {
  id: number;
  title: string | null;
  author: string | null;
  year: number | null;
  tags: string | null;
  file_path: string;
  cover_path: string | null;
  group_id: number | null;
};

export type PdfItem = {
  id: string;
  idNum: number;
  title?: string;
  author?: string;
  year?: number;
  tags: string[];
  groupId: string; 
  filePath: string;
  coverPath?: string;
};

const PAGE_SIZE = 40;

function safeParseTags(raw: string): string[] {
  const s = raw.trim();
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    if (Array.isArray(v)) return v.map(String).map((x) => x.trim()).filter(Boolean);
    return [];
  } catch {
    return s
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }
}

export default function LibraryPage() {
  // data
  const [items, setItems] = React.useState<PdfItem[]>([]);
  const [groups, setGroups] = React.useState<Group[]>([{ id: "all", name: "Todos" }]);
  const [activeGroupId, setActiveGroupId] = React.useState<string>("all");

  // storage dir
  const [storageDir, setStorageDir] = React.useState<string>("");

  // ui
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = React.useState(false);

  const [showSearch, setShowSearch] = React.useState(false);
  const [query, setQuery] = React.useState("");

  // debounce
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  React.useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 350);
    return () => clearTimeout(t);
  }, [query]);

  // pagn
  const [cursor, setCursor] = React.useState<number | null>(null);
  const [hasMore, setHasMore] = React.useState(true);
  const [loading, setLoading] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);

  const loadMoreRef = React.useRef<HTMLDivElement | null>(null);
  const scrollRootRef = React.useRef<HTMLElement | null>(null);

  // token para ignorar respostas antigas
  const tokenRef = React.useRef(0);


  const [selectedPdf, setSelectedPdf] = React.useState<PdfItem | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = React.useState(false);
  const [isEditOpen, setIsEditOpen] = React.useState(false);


  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);



  async function loadStorageDir() {
    const dir = await invoke<string>("get_storage_dir");
    setStorageDir(dir);
  }

  async function loadGroups() {
    const rows = await invoke<Array<{ id: number; name: string }>>("list_groups");
    setGroups([{ id: "all", name: "Todos" }, ...(rows ?? []).map((g) => ({ id: String(g.id), name: g.name }))]);
  }

  async function createGroup(name: string) {
    await invoke<number>("create_group", { name });
    await loadGroups();
  }

  async function renameGroup(id: string, newName: string) {
    await invoke("set_group_name", { id: Number(id), newName: newName });
    await loadGroups();
  }

  async function removeGroup(id: string) {
    await invoke("delete_group", { id: Number(id) });
    await loadGroups();

    const nextActive = activeGroupId === id ? "all" : activeGroupId;
    setActiveGroupId(nextActive);

  
    await refreshFirstPage(nextActive, debouncedQuery);
  }

  function mapRows(rows: PdfRow[]): PdfItem[] {
    return (rows ?? []).map((r) => ({
      id: String(r.id),
      idNum: r.id,
      title: r.title ?? undefined,
      author: r.author ?? undefined,
      year: r.year ?? undefined,
      tags: r.tags ? safeParseTags(r.tags) : [],
      groupId: r.group_id != null ? String(r.group_id) : "all",
      filePath: r.file_path,
      coverPath: r.cover_path ?? undefined,
    }));
  }

  async function fetchPage(
    groupId: string,
    qRaw: string,
    nextCursor: number | null,
    append: boolean,
    token: number
  ) {
    const gid = groupId === "all" ? null : Number(groupId);
    const q = qRaw.trim() ? qRaw.trim() : null;

    const rows = await invoke<PdfRow[]>("list_pdfs", {
      groupId: gid,
      query: q,
      cursor: nextCursor,
      limit: PAGE_SIZE,
    });

    if (token !== tokenRef.current) return;

    const mapped = mapRows(rows);
    setItems((prev) => (append ? [...prev, ...mapped] : mapped));

    const last = rows?.[rows.length - 1];
    setCursor(last ? last.id : null);
    setHasMore((rows?.length ?? 0) === PAGE_SIZE);
  }

  async function refreshFirstPage(groupId = activeGroupId, q = debouncedQuery) {
    const token = ++tokenRef.current;
    setLoading(true);
    setHasMore(true);

    try {
      setCursor(null);
      await fetchPage(groupId, q, null, false, token);
    } finally {
      if (token === tokenRef.current) setLoading(false);
    }
  }

  async function loadMore() {
    if (!hasMore) return;
    if (loadingMore) return;
    if (cursor == null) return;

    const token = tokenRef.current;
    setLoadingMore(true);
    try {
      await fetchPage(activeGroupId, debouncedQuery, cursor, true, token);
    } finally {
      setLoadingMore(false);
    }
  }


  React.useEffect(() => {
    loadStorageDir().catch(console.error);
    loadGroups().catch(console.error);
  }, []);


  React.useEffect(() => {
    refreshFirstPage(activeGroupId, debouncedQuery).catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeGroupId, debouncedQuery]);


  React.useEffect(() => {
    const el = loadMoreRef.current;
    const root = scrollRootRef.current;
    if (!el || !root) return;

    const obs = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first?.isIntersecting) loadMore().catch(console.error);
      },
      { root, rootMargin: "700px", threshold: 0 }
    );

    obs.observe(el);
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, hasMore, loadingMore, activeGroupId, debouncedQuery]);


  function openDetails(pdf: PdfItem) {
    setSelectedPdf(pdf);
    setIsEditOpen(false);
    setIsDetailsOpen(true);
  }


  function closeDetails() {
    setIsDetailsOpen(false);
    setSelectedPdf(null);
  }

  // delete 
  async function handleDelete(pdf: PdfItem) {
    await invoke("delete_pdf", { id: pdf.idNum });

    setIsDetailsOpen(false);
    setIsEditOpen(false);
    setSelectedPdf(null);

    await refreshFirstPage(activeGroupId, debouncedQuery);
  }


  function requestEdit(pdf: PdfItem) {
    setSelectedPdf(pdf);
    setIsDetailsOpen(false);
    setIsEditOpen(true);
  }


  async function afterSaved() {
    setIsEditOpen(false);
    await refreshFirstPage(activeGroupId, debouncedQuery);
  }

  const currentGroupName =
     "Biblioteca";

 
  const addGroupId = activeGroupId === "all" ? undefined : activeGroupId;

  
  const EditPdfModalAny = EditPdfModal as any;

  return (
    <div className="h-screen w-screen overflow-hidden grid grid-cols-[280px_1fr] bg-zinc-950 text-zinc-100">
      <SidebarGroups
        groups={groups}
        activeGroupId={activeGroupId}
        onSelectGroup={setActiveGroupId}
        onCreateGroup={() => setIsCreateGroupOpen(true)}
        onRenameGroup={renameGroup}
        onDeleteGroup={removeGroup}
        totalCount={items.length}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="min-w-0 grid grid-rows-[64px_1fr]">
        <div className="border-b border-white/10 bg-zinc-950/40 backdrop-blur">
          <Topbar
            title={currentGroupName}
            showSearch={showSearch}
            query={query}
            onSearchOpenChange={setShowSearch}
            onQueryChange={setQuery}
            onOpenAdd={() => setIsAddOpen(true)}
          />
        </div>

        <section
          ref={(node) => {
            scrollRootRef.current = node;
          }}
          className="min-w-0 overflow-auto p-6"
        >
          {loading ? <div className="mb-3 text-xs text-zinc-400">Buscando…</div> : null}

          {items.length === 0 ? (
              activeGroupId === "all" ? (
                <EmptyState onAdd={() => setIsAddOpen(true)} />
              ) : (
                <EmptyGroupState onAdd={() => setIsAddOpen(true)} />
              )
            ) : (
              <>
                <PdfGrid items={items} storageDir={storageDir} onOpen={openDetails} />
                <div ref={loadMoreRef} className="h-10" />
                {loadingMore ? <div className="mt-2 text-xs text-zinc-400">Carregando mais…</div> : null}
                
              </>
            )}

        </section>
      </main>
            
      {/* Add */}
      <AddPdfModal
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        groupId={addGroupId}
        onCreated={() => refreshFirstPage(activeGroupId, debouncedQuery).catch(console.error)}
      />

      {/* Create group */}
      <CreateGroupModal
        open={isCreateGroupOpen}
        onClose={() => setIsCreateGroupOpen(false)}
        onCreate={createGroup}
      />

      {/* Details */}
      <PdfDetailsModal
        open={isDetailsOpen}
        onClose={closeDetails}
        pdf={selectedPdf}
        storageDir={storageDir}
        onRequestEdit={requestEdit}
        onDelete={handleDelete}
      />

      {/* Edit */}
      <EditPdfModalAny
        open={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        pdf={selectedPdf}
        groupId={addGroupId}
        storageDir={storageDir}
        onSaved={afterSaved}
        onUpdated={afterSaved}
        onRefresh={afterSaved}
      />


      <SettingsModal
        open={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onChanged={() => {
          loadStorageDir().catch(console.error); 
          refreshFirstPage(activeGroupId, debouncedQuery).catch(console.error);
        }}
      />

    </div>
  );
}
