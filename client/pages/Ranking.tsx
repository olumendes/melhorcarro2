import React from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Vehicle } from "@shared/types";
import { RequireAccess } from "@/components/Guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CarPhoto } from "@/components/CarPhoto";
import { vehiclePhotoSrc } from "@/lib/photo";

export default function Ranking() {
  return (
    <RequireAccess>
      <RankingBoard />
    </RequireAccess>
  );
}

function RankingBoard() {
  const [vehicles, setVehicles] = React.useState<Vehicle[]>([]);
  const [query, setQuery] = React.useState("");
  const [noteId, setNoteId] = React.useState<string | null>(null);
  const [note, setNote] = React.useState("");
  const dragId = React.useRef<string | null>(null);

  React.useEffect(() => {
    api<{ vehicles: Vehicle[] }>("/api/vehicles")
      .then((stock) => setVehicles(stock.vehicles.filter((car) => car.likes > 0)))
      .catch((error) => toast.error(error instanceof Error ? error.message : "Falha ao carregar."));
  }, []);

  const ordered = React.useMemo(() => {
    const list = [...vehicles].sort((a, b) => {
      const left = a.rankingPos ?? Number.MAX_SAFE_INTEGER;
      const right = b.rankingPos ?? Number.MAX_SAFE_INTEGER;
      return left - right || a.nome.localeCompare(b.nome, "pt-BR");
    });
    const q = query.trim().toLowerCase();
    return q ? list.filter((car) => car.nome.toLowerCase().includes(q)) : list;
  }, [vehicles, query]);

  async function persist(ids: string[]) {
    const next = vehicles.map((car) => {
      const index = ids.indexOf(car.id);
      return index >= 0 ? { ...car, rankingPos: index } : car;
    });
    setVehicles(next);
    try {
      await api("/api/vehicles/ranking", {
        method: "PUT",
        body: JSON.stringify({ ids }),
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a ordem.");
    }
  }

  function onDrop(targetId: string) {
    const sourceId = dragId.current;
    dragId.current = null;
    if (!sourceId || sourceId === targetId) return;
    const ids = ordered.map((car) => car.id);
    const from = ids.indexOf(sourceId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    const hidden = vehicles.map((car) => car.id).filter((id) => !ids.includes(id));
    persist([...ids, ...hidden]);
  }

  async function saveNote() {
    if (!noteId) return;
    try {
      const saved = await api<Vehicle>(`/api/vehicles/${noteId}`, {
        method: "PATCH",
        body: JSON.stringify({ notas: note }),
      });
      setVehicles((current) => current.map((car) => (car.id === saved.id ? saved : car)));
      setNoteId(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a nota.");
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Ranking dos curtidos</h1>
          <p className="text-sm text-muted-foreground">Arraste para mudar a ordem da loja.</p>
        </div>
        <Input
          className="max-w-xs"
          placeholder="Buscar no ranking"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {ordered.length === 0 ? (
        <p className="mt-8 text-muted-foreground">Nenhum veículo curtido. Curta um carro no estoque para montar o ranking.</p>
      ) : (
        <ol className="mt-4 space-y-2">
          {ordered.map((car, index) => (
            <li
              key={car.id}
              draggable
              onDragStart={() => {
                dragId.current = car.id;
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => onDrop(car.id)}
              className="flex cursor-grab items-center gap-3 rounded-lg border bg-card p-3"
            >
              <span className="w-6 text-center font-semibold">{index + 1}</span>
              <CarPhoto src={vehiclePhotoSrc(car)} alt={car.nome} className="h-14 w-20" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{car.nome}</p>
                <p className="text-sm text-muted-foreground">{car.valor}</p>
                {car.notas && <p className="mt-1 line-clamp-2 text-sm">{car.notas}</p>}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setNoteId(car.id);
                  setNote(car.notas || "");
                }}
              >
                Nota
              </Button>
            </li>
          ))}
        </ol>
      )}
      {noteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setNoteId(null)}>
          <div className="w-full max-w-lg rounded-xl bg-card p-4" onClick={(event) => event.stopPropagation()}>
            <h2 className="font-semibold">Por que este carro está nesta posição</h2>
            <textarea
              className="mt-3 min-h-32 w-full rounded-md border bg-background p-2 text-sm"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setNoteId(null)}>Cancelar</Button>
              <Button onClick={saveNote}>Salvar</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
