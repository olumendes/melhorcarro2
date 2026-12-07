import * as React from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { type CarData } from "@/lib/excel-utils";

const IMAGE_FALLBACK =
  "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop";

function imageSrc(imageUrl: string | undefined): string {
  if (!imageUrl) return IMAGE_FALLBACK;
  try {
    const parsed = new URL(imageUrl);
    const apiBase = String((import.meta.env as { VITE_API_BASE_URL?: string }).VITE_API_BASE_URL || "").trim().replace(/\/$/, "");
    if (parsed.hostname === "img.olx.com.br" && parsed.protocol === "https:") {
      const path = `/api/image-proxy?url=${encodeURIComponent(imageUrl)}`;
      return apiBase ? `${apiBase}${path}` : path;
    }
  } catch {
    return IMAGE_FALLBACK;
  }
  return imageUrl;
}

const STORAGE_ARCHIVE_KEY = "mc:car-archive:v1";
const STORAGE_META_KEY = "mc:car-meta:v1";
const STORAGE_RANKING_ORDER_KEY = "mc:ranking-order:v1";
const STORAGE_RANKING_NOTES_KEY = "mc:ranking-notes:v1";

type Meta = { likes: number; dislikes: number; tags: string[]; _last?: string };

type NotesMap = Record<string, string>;

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJSON<T>(key: string, value: T) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export default function Ranking() {
  const [archived, setArchived] = React.useState<Record<string, CarData>>({});
  const [meta, setMeta] = React.useState<Record<string, Meta>>({});
  const [order, setOrder] = React.useState<string[]>([]);
  const [notes, setNotes] = React.useState<NotesMap>({});
  const [query, setQuery] = React.useState("");
  const dragIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    setArchived(loadJSON(STORAGE_ARCHIVE_KEY, {}));
    setMeta(loadJSON(STORAGE_META_KEY, {}));
    setOrder(loadJSON(STORAGE_RANKING_ORDER_KEY, []));
    setNotes(loadJSON(STORAGE_RANKING_NOTES_KEY, {}));
  }, []);

  const likedCars = React.useMemo(() => {
    const arr = Object.values(archived).filter((c) => (meta[c.id]?.likes || 0) > 0);
    // apply saved order if exists
    if (order && order.length) {
      const byId: Record<string, CarData> = {};
      for (const c of arr) byId[c.id] = c;
      const sorted: CarData[] = [];
      for (const id of order) if (byId[id]) sorted.push(byId[id]);
      for (const c of arr) if (!order.includes(c.id)) sorted.push(c);
      return sorted;
    }
    // default: likes desc then name
    return [...arr].sort((a, b) => (meta[b.id]?.likes || 0) - (meta[a.id]?.likes || 0) || (a.nome || '').localeCompare(b.nome || ''));
  }, [archived, meta, order]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return likedCars;
    return likedCars.filter((c) => (c.nome || '').toLowerCase().includes(q));
  }, [likedCars, query]);

  const persistOrder = (ids: string[]) => {
    setOrder(ids);
    saveJSON(STORAGE_RANKING_ORDER_KEY, ids);
  };

  const onDragStart = (id: string) => (e: React.DragEvent) => {
    dragIdRef.current = id;
    e.dataTransfer.effectAllowed = "move";
    try { e.dataTransfer.setData("text/plain", id); } catch {}
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const onDrop = (targetId: string) => (e: React.DragEvent) => {
    e.preventDefault();
    const srcId = dragIdRef.current || e.dataTransfer.getData("text/plain");
    dragIdRef.current = null;
    if (!srcId || srcId === targetId) return;
    const visible = filtered.map((c) => c.id);
    const from = visible.indexOf(srcId);
    const to = visible.indexOf(targetId);
    if (from < 0 || to < 0) return;
    const nextVisible = [...visible];
    const [moved] = nextVisible.splice(from, 1);
    nextVisible.splice(to, 0, moved);
    const full = likedCars.map((c) => c.id);
    const slots = full
      .map((id, index) => ({ id, index }))
      .filter((item) => visible.includes(item.id));
    const merged = [...full];
    slots.forEach((slot, index) => {
      merged[slot.index] = nextVisible[index];
    });
    persistOrder(merged);
  };

  const [noteCarId, setNoteCarId] = React.useState<string | null>(null);
  const [noteDraft, setNoteDraft] = React.useState<string>("");

  const openNote = (id: string) => {
    setNoteCarId(id);
    setNoteDraft(notes[id] || "");
  };

  const saveNote = () => {
    if (!noteCarId) return;
    const next = { ...notes, [noteCarId]: noteDraft };
    setNotes(next);
    saveJSON(STORAGE_RANKING_NOTES_KEY, next);
    setNoteCarId(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <header className="bg-white shadow-sm border-b">
        <div className="container mx-auto px-3 sm:px-4 py-3 sm:py-4 flex items-center justify-between">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Ranking</h1>
          <div className="flex items-center gap-2">
            <Input placeholder="Buscar no ranking" value={query} onChange={(e) => setQuery(e.target.value)} className="w-44 sm:w-72" />
            <Link to="/"><Button variant="outline">Voltar</Button></Link>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        {filtered.length === 0 ? (
          <p className="text-gray-600">Nenhum carro curtido encontrado.</p>
        ) : (
          <div className="space-y-3">
            {filtered.map((c, idx) => (
              <div
                key={c.id}
                draggable
                onDragStart={onDragStart(c.id)}
                onDragOver={onDragOver}
                onDrop={onDrop(c.id)}
                className="bg-white border rounded-lg p-2 sm:p-3 flex items-center gap-3 shadow-sm"
              >
                <div className="w-6 text-center font-semibold select-none cursor-grab">{idx + 1}</div>
                <img
                  src={imageSrc(c.imagem)}
                  alt={c.nome}
                  className="w-20 h-14 object-cover rounded"
                  onError={(event) => {
                    const img = event.currentTarget;
                    if (!img.src.includes("unsplash.com")) img.src = IMAGE_FALLBACK;
                  }}
                />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-gray-900 truncate">{c.nome}</div>
                  <div className="text-gray-700">{c.valor}</div>
                  {notes[c.id] && (
                    <p className="text-sm text-gray-600 mt-1 line-clamp-2 whitespace-pre-wrap">{notes[c.id]}</p>
                  )}
                  <div className="mt-1 flex flex-wrap gap-2">
                    {((meta[c.id]?.tags?.length ? meta[c.id].tags : c.tags) || []).map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (c.link && c.link !== "#") window.open(c.link, "_blank", "noopener,noreferrer");
                    }}
                  >
                    Abrir
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => openNote(c.id)}>Descrição</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {noteCarId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setNoteCarId(null)}>
          <div className="bg-white rounded-lg shadow-lg w-[95%] max-w-xl p-4" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-2">Descrição do posicionamento</h2>
            <textarea className="w-full border rounded p-2 min-h-[140px]" value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Explique por que esse carro está nessa posição..." />
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setNoteCarId(null)}>Cancelar</Button>
              <Button onClick={saveNote}>Salvar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
