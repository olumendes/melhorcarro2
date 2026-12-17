import React from "react";
import { toast } from "sonner";
import { GitCompare, Heart, HeartOff, Plus, Upload } from "lucide-react";
import { exportToExcel, parseExcelFile } from "@/lib/excel-utils";
import { carToInput, vehicleToCar } from "@/lib/inventory-view";
import { scoreAndRankCars } from "@/lib/ranking-utils";
import { api, ApiError } from "@/lib/api";
import { fipeComparison, filterVehicles, type InventoryFilters } from "@shared/inventory";
import type { PreferenceWeights, Vehicle } from "@shared/types";
import { RequireAccess } from "@/components/Guard";
import { PreferenceRankingComponent } from "@/components/PreferenceRanking";
import { VehicleForm } from "@/components/VehicleForm";
import { CarPhoto } from "@/components/CarPhoto";
import { vehiclePhotoSrc } from "@/lib/photo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const EMPTY_FILTERS: InventoryFilters = {
  q: "",
  anoMin: "",
  anoMax: "",
  precoMin: "",
  precoMax: "",
  kmMax: "",
  combustivel: "",
  cambio: "",
  situacao: "",
  cidade: "",
  somenteCurtidos: false,
  ocultarDescartados: true,
};

export default function Estoque() {
  return (
    <RequireAccess>
      <EstoqueApp />
    </RequireAccess>
  );
}

function EstoqueApp() {
  const [vehicles, setVehicles] = React.useState<Vehicle[]>([]);
  const [weights, setWeights] = React.useState<PreferenceWeights>({
    quilometragem: 4,
    potenciaMotor: 3,
    portas: 2,
    ano: 1,
  });
  const [filters, setFilters] = React.useState<InventoryFilters>(EMPTY_FILTERS);
  const [ready, setReady] = React.useState(false);
  const [compareIds, setCompareIds] = React.useState<string[]>([]);
  const [showCompare, setShowCompare] = React.useState(false);
  const [editing, setEditing] = React.useState<Vehicle | null | undefined>(undefined);
  const [detail, setDetail] = React.useState<Vehicle | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    Promise.all([
      api<{ vehicles: Vehicle[] }>("/api/vehicles"),
      api<PreferenceWeights>("/api/preferences"),
    ])
      .then(([stock, prefs]) => {
        setVehicles(stock.vehicles);
        setWeights(prefs);
      })
      .catch((error) => toast.error(error instanceof Error ? error.message : "Falha ao carregar."))
      .finally(() => setReady(true));
  }, []);

  const visible = React.useMemo(
    () => filterVehicles(vehicles, filters),
    [vehicles, filters],
  );
  const scored = React.useMemo(() => {
    const pool = vehicles.filter((car) => !car.ignored);
    const base = pool.length > 0 ? pool : visible;
    return scoreAndRankCars(base.map(vehicleToCar), weights);
  }, [vehicles, visible, weights]);
  const scoreById = React.useMemo(
    () => new Map(scored.map((car) => [car.id, car.score])),
    [scored],
  );
  const ordered = React.useMemo(
    () =>
      [...visible].sort(
        (a, b) =>
          (scoreById.get(b.id) || 0) - (scoreById.get(a.id) || 0) ||
          a.nome.localeCompare(b.nome, "pt-BR"),
      ),
    [visible, scoreById],
  );
  const bestId = ordered.find((car) => !car.ignored)?.id;

  function replace(vehicle: Vehicle) {
    setVehicles((current) => {
      const exists = current.some((item) => item.id === vehicle.id);
      return exists
        ? current.map((item) => (item.id === vehicle.id ? vehicle : item))
        : [vehicle, ...current];
    });
  }

  async function react(id: string, action: string) {
    try {
      replace(await api<Vehicle>(`/api/vehicles/${id}/reaction`, {
        method: "POST",
        body: JSON.stringify({ action }),
      }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar.");
    }
  }

  async function remove(id: string) {
    if (!confirm("Remover este veículo do estoque?")) return;
    try {
      await api(`/api/vehicles/${id}`, { method: "DELETE" });
      setVehicles((current) => current.filter((item) => item.id !== id));
      setCompareIds((current) => current.filter((item) => item !== id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover.");
    }
  }

  function toggleCompare(id: string) {
    setCompareIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 4) {
        toast.error("Compare até 4 veículos por vez.");
        return current;
      }
      return [...current, id];
    });
  }

  async function onImport(file: File) {
    try {
      const cars = await parseExcelFile(file);
      const result = await api<{ imported: number; vehicles: Vehicle[] }>("/api/vehicles/import", {
        method: "POST",
        body: JSON.stringify({ vehicles: cars.map(carToInput) }),
      });
      setVehicles((current) => [...result.vehicles, ...current]);
      toast.success(`${result.imported} veículo(s) importados.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível importar.");
    }
  }

  async function loadSample() {
    try {
      await api("/api/vehicles/sample", { method: "POST" });
      const stock = await api<{ vehicles: Vehicle[] }>("/api/vehicles");
      setVehicles(stock.vehicles);
      toast.success("Estoque de exemplo carregado.");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível carregar o exemplo.");
    }
  }

  function savePreferences(next: PreferenceWeights) {
    setWeights(next);
    api("/api/preferences", { method: "PUT", body: JSON.stringify(next) }).catch(() => {
      toast.error("Não foi possível salvar as preferências.");
    });
  }

  const compared = compareIds
    .map((id) => vehicles.find((vehicle) => vehicle.id === id))
    .filter((vehicle): vehicle is Vehicle => Boolean(vehicle));

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Estoque</h1>
          <p className="text-sm text-muted-foreground">
            {visible.length} veículo(s) nesta visão
            {filters.ocultarDescartados ? " · descartados ocultos" : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setEditing(null)} data-testid="new-vehicle">
            <Plus className="h-4 w-4" /> Cadastrar
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()} data-testid="import-button">
            <Upload className="h-4 w-4" /> Importar planilha
          </Button>
          <input
            ref={fileRef}
            data-testid="import-file"
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onImport(file);
              event.target.value = "";
            }}
          />
          <Button
            variant="outline"
            data-testid="export-excel"
            onClick={() => exportToExcel(visible.map(vehicleToCar))}
            disabled={visible.length === 0}
          >
            Exportar Excel
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 rounded-xl border bg-card p-3 md:grid-cols-4">
        <Input
          placeholder="Buscar nome, cidade, cor…"
          value={filters.q}
          data-testid="vehicle-search"
          onChange={(event) => setFilters({ ...filters, q: event.target.value })}
        />
        <Input
          placeholder="Ano mínimo"
          value={filters.anoMin}
          onChange={(event) => setFilters({ ...filters, anoMin: event.target.value })}
        />
        <Input
          placeholder="Preço máximo"
          value={filters.precoMax}
          onChange={(event) => setFilters({ ...filters, precoMax: event.target.value })}
        />
        <Input
          placeholder="Km máxima"
          value={filters.kmMax}
          onChange={(event) => setFilters({ ...filters, kmMax: event.target.value })}
        />
        <Input
          placeholder="Cidade"
          value={filters.cidade}
          onChange={(event) => setFilters({ ...filters, cidade: event.target.value })}
        />
        <Input
          placeholder="Combustível"
          value={filters.combustivel}
          onChange={(event) => setFilters({ ...filters, combustivel: event.target.value })}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={Boolean(filters.somenteCurtidos)}
            onChange={(event) => setFilters({ ...filters, somenteCurtidos: event.target.checked })}
          />
          Só curtidos
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={!filters.ocultarDescartados}
            data-testid="show-discarded"
            onChange={(event) => setFilters({ ...filters, ocultarDescartados: !event.target.checked })}
          />
          Mostrar descartados
        </label>
      </div>

      <details className="mt-4 rounded-xl border bg-card p-3">
        <summary className="cursor-pointer text-sm font-medium">Preferências do ranking</summary>
        <div className="mt-3">
          <PreferenceRankingComponent ranking={weights} onRankingChange={savePreferences} />
        </div>
      </details>

      {!ready ? (
        <p className="mt-8 text-muted-foreground">Carregando estoque…</p>
      ) : visible.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed p-8 text-center">
          <p className="text-muted-foreground">Nenhum veículo nesta busca.</p>
          {vehicles.length === 0 && (
            <Button className="mt-4" variant="outline" onClick={loadSample} data-testid="load-sample">
              Carregar estoque de exemplo
            </Button>
          )}
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          {ordered.map((vehicle) => {
            const comparison = fipeComparison(vehicle.valorCentavos, vehicle.precoFipeCentavos);
            const score = scoreById.get(vehicle.id);
            return (
              <article
                key={vehicle.id}
                data-testid="vehicle-card"
                className={`rounded-xl border bg-card p-4 ${vehicle.id === bestId ? "ring-2 ring-primary" : ""} ${vehicle.ignored ? "opacity-60" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <button
                    type="button"
                    className="shrink-0"
                    onClick={() => setDetail(vehicle)}
                    aria-label={`Ver ${vehicle.nome}`}
                  >
                    <CarPhoto src={vehiclePhotoSrc(vehicle)} alt={vehicle.nome} className="h-24 w-36" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold">{vehicle.nome}</h2>
                      {vehicle.id === bestId && <Badge>Melhor para o perfil</Badge>}
                      {vehicle.ignored && <Badge variant="secondary">Descartado</Badge>}
                      {typeof score === "number" && <Badge variant="outline">Nota {score}</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {[vehicle.ano, vehicle.km, vehicle.localizacao, vehicle.combustivel, vehicle.cambio]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-semibold">{vehicle.valor}</p>
                    {comparison && (
                      <p className={comparison.deltaCents <= 0 ? "text-sm text-primary" : "text-sm text-amber-800"}>
                        {comparison.label}
                      </p>
                    )}
                    {vehicle.precoFipe && (
                      <p className="text-xs text-muted-foreground">FIPE {vehicle.precoFipe}</p>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant={vehicle.likes ? "default" : "outline"} onClick={() => react(vehicle.id, "like")}>
                    <Heart className="h-4 w-4" /> {vehicle.likes ? "Curtido" : "Curtir"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => react(vehicle.id, vehicle.ignored ? "restore" : "discard")}
                  >
                    <HeartOff className="h-4 w-4" /> {vehicle.ignored ? "Restaurar" : "Descartar"}
                  </Button>
                  <Button
                    size="sm"
                    variant={compareIds.includes(vehicle.id) ? "default" : "outline"}
                    onClick={() => toggleCompare(vehicle.id)}
                  >
                    <GitCompare className="h-4 w-4" /> Comparar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(vehicle)}>
                    Editar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(vehicle.id)}>
                    Excluir
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {compareIds.length > 0 && (
        <div className="sticky bottom-4 mt-6 flex items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-lg">
          <p className="text-sm">{compareIds.length} selecionado(s)</p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setCompareIds([])}>Limpar</Button>
            <Button data-testid="open-compare" disabled={compareIds.length < 2} onClick={() => setShowCompare(true)}>
              Comparar lado a lado
            </Button>
          </div>
        </div>
      )}

      <Dialog open={showCompare} onOpenChange={setShowCompare}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Comparação</DialogTitle>
            <DialogDescription>Preço pedido, FIPE e o que pesa no ranking.</DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="p-2 text-left">Campo</th>
                  {compared.map((vehicle) => (
                    <th key={vehicle.id} className="p-2 text-left">{vehicle.nome}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr className="border-t">
                  <td className="p-2 font-medium">Foto</td>
                  {compared.map((vehicle) => (
                    <td key={vehicle.id} className="p-2">
                      <CarPhoto src={vehiclePhotoSrc(vehicle)} alt={vehicle.nome} className="h-20 w-32" />
                    </td>
                  ))}
                </tr>
                {[
                  ["Preço", (car: Vehicle) => car.valor],
                  ["FIPE", (car: Vehicle) => car.precoFipe || "—"],
                  ["Contra a FIPE", (car: Vehicle) => fipeComparison(car.valorCentavos, car.precoFipeCentavos)?.label || "—"],
                  ["Nota", (car: Vehicle) => String(scoreById.get(car.id) ?? "—")],
                  ["Km", (car: Vehicle) => car.km || "—"],
                  ["Ano", (car: Vehicle) => car.ano || "—"],
                  ["Potência", (car: Vehicle) => car.potenciaMotor || "—"],
                  ["Portas", (car: Vehicle) => car.portas || "—"],
                  ["Câmbio", (car: Vehicle) => car.cambio || "—"],
                  ["Cidade", (car: Vehicle) => car.localizacao || "—"],
                ].map(([label, read]) => (
                  <tr key={String(label)} className="border-t">
                    <td className="p-2 font-medium">{label as string}</td>
                    {compared.map((vehicle) => (
                      <td key={vehicle.id} className="p-2">{(read as (car: Vehicle) => string)(vehicle)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(detail)} onOpenChange={(open) => !open && setDetail(null)}>
        <DialogContent className="max-w-2xl">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle>{detail.nome}</DialogTitle>
                <DialogDescription>
                  {[detail.ano, detail.km, detail.localizacao].filter(Boolean).join(" · ") || "Detalhes do veículo"}
                </DialogDescription>
              </DialogHeader>
              <CarPhoto src={vehiclePhotoSrc(detail)} alt={detail.nome} className="max-h-80 w-full" />
              <div className="grid gap-1 text-sm">
                <p className="text-lg font-semibold">{detail.valor}</p>
                {detail.precoFipe && <p>FIPE {detail.precoFipe}</p>}
                {detail.descricao && <p>{detail.descricao}</p>}
              </div>
              <Button
                onClick={() => {
                  setEditing(detail);
                  setDetail(null);
                }}
              >
                Editar
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={editing !== undefined} onOpenChange={(open) => !open && setEditing(undefined)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar veículo" : "Cadastrar veículo"}</DialogTitle>
            <DialogDescription>Este carro entra só no estoque da sua loja.</DialogDescription>
          </DialogHeader>
          {editing !== undefined && (
            <VehicleForm
              vehicle={editing}
              onCancel={() => setEditing(undefined)}
              onSaved={(vehicle) => {
                replace(vehicle);
                setEditing(undefined);
                toast.success("Veículo salvo.");
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
