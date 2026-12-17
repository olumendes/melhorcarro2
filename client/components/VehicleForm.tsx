import React from "react";
import { toast } from "sonner";
import { api, apiUrl } from "@/lib/api";
import { compressPhoto, vehiclePhotoSrc } from "@/lib/photo";
import { CarPhoto } from "@/components/CarPhoto";
import { loadBrands, loadFamilies, loadVersions, loadYears } from "@/lib/fipe";
import { FIPE_SOURCE, type FipeOption, type FipeYear } from "@shared/fipe";
import type { Vehicle, VehicleInput } from "@shared/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const EMPTY: VehicleInput = {
  nome: "",
  marca: "",
  modelo: "",
  ano: "",
  valor: "",
  km: "",
  localizacao: "Belo Horizonte, MG",
  combustivel: "Flex",
  cambio: "Manual",
  portas: "4",
  cor: "",
  motor: "",
  potenciaMotor: "",
  direcao: "Elétrica",
  situacao: "Seminovo",
  descricao: "",
  precoFipe: "",
  codigoFipe: "",
  fipeMesReferencia: "",
  notas: "",
};

export function VehicleForm({
  vehicle,
  onSaved,
  onCancel,
}: {
  vehicle?: Vehicle | null;
  onSaved: (vehicle: Vehicle) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = React.useState<VehicleInput>(() =>
    vehicle
      ? {
          nome: vehicle.nome,
          marca: vehicle.marca,
          modelo: vehicle.modelo,
          versao: vehicle.versao,
          ano: vehicle.ano,
          valor: vehicle.valor,
          km: vehicle.km,
          localizacao: vehicle.localizacao,
          combustivel: vehicle.combustivel,
          cambio: vehicle.cambio,
          portas: vehicle.portas,
          cor: vehicle.cor,
          motor: vehicle.motor,
          potenciaMotor: vehicle.potenciaMotor,
          direcao: vehicle.direcao,
          tracao: vehicle.tracao,
          situacao: vehicle.situacao,
          descricao: vehicle.descricao,
          precoFipe: vehicle.precoFipe,
          codigoFipe: vehicle.codigoFipe,
          fipeMesReferencia: vehicle.fipeMesReferencia,
          notas: vehicle.notas,
          link: vehicle.link,
        }
      : EMPTY,
  );
  const [pending, setPending] = React.useState(false);
  const [marcas, setMarcas] = React.useState<FipeOption[]>([]);
  const [familias, setFamilias] = React.useState<FipeOption[]>([]);
  const [versoes, setVersoes] = React.useState<FipeOption[]>([]);
  const [anos, setAnos] = React.useState<FipeYear[]>([]);
  const [fipeIds, setFipeIds] = React.useState({ marca: "", familia: "", versao: "", ano: "" });
  const [photoFile, setPhotoFile] = React.useState<File | null>(null);
  const [localPreview, setLocalPreview] = React.useState("");

  function set<K extends keyof VehicleInput>(key: K, value: VehicleInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function loadMarcas() {
    try {
      setMarcas(await loadBrands());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "A FIPE não respondeu.");
    }
  }

  async function onMarca(codigo: string) {
    setFipeIds({ marca: codigo, familia: "", versao: "", ano: "" });
    setFamilias([]);
    setVersoes([]);
    setAnos([]);
    const marca = marcas.find((item) => item.codigo === codigo);
    if (marca) set("marca", marca.nome);
    if (!codigo) return;
    try {
      setFamilias(await loadFamilies(codigo));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não achei os modelos.");
    }
  }

  async function onFamilia(codigo: string) {
    setFipeIds((current) => ({ ...current, familia: codigo, versao: "", ano: "" }));
    setVersoes([]);
    setAnos([]);
    const familia = familias.find((item) => item.codigo === codigo);
    if (familia) set("modelo", familia.nome);
    if (!codigo || !fipeIds.marca) return;
    try {
      setVersoes(await loadVersions(fipeIds.marca, codigo));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não achei as versões.");
    }
  }

  async function onVersao(codigo: string) {
    setFipeIds((current) => ({ ...current, versao: codigo, ano: "" }));
    setAnos([]);
    const versao = versoes.find((item) => item.codigo === codigo);
    if (versao) set("modelo", versao.nome);
    if (!codigo || !fipeIds.marca) return;
    try {
      setAnos(await loadYears(fipeIds.marca, codigo));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não achei os anos.");
    }
  }

  function onAno(codigo: string) {
    setFipeIds((current) => ({ ...current, ano: codigo }));
    const price = anos.find((item) => item.codigo === codigo);
    if (!price) return;
    setForm((current) => ({
      ...current,
      precoFipe: price.valor,
      codigoFipe: price.codigoFipe,
      fipeMesReferencia: price.mesReferencia,
      ano: price.ano || current.ano || "",
      nome: current.nome || `${current.marca} ${price.modelo}`.trim(),
    }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      if (form.imagem && !/^https?:\/\//i.test(String(form.imagem))) {
        throw new Error("A URL da foto precisa começar com http:// ou https://.");
      }
      let saved = await api<Vehicle>(vehicle ? `/api/vehicles/${vehicle.id}` : "/api/vehicles", {
        method: vehicle ? "PATCH" : "POST",
        body: JSON.stringify(form),
      });
      if (photoFile) {
        const blob = await compressPhoto(photoFile);
        const response = await fetch(apiUrl(`/api/vehicles/${saved.id}/foto`), {
          method: "POST",
          credentials: "include",
          headers: { "content-type": blob.type || "image/jpeg" },
          body: blob,
        });
        const payload = (await response.json().catch(() => ({}))) as Vehicle & { error?: string };
        if (!response.ok) throw new Error(payload.error || "Não foi possível enviar a foto.");
        saved = payload;
      }
      onSaved(saved);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid max-h-[75vh] gap-3 overflow-y-auto pr-1">
      <div className="grid gap-3 sm:grid-cols-2">
        <Text label="Nome" value={form.nome || ""} onChange={(value) => set("nome", value)} required />
        <Text label="Preço pedido" value={String(form.valor || "")} onChange={(value) => set("valor", value)} required placeholder="R$ 98.900" />
        <Text label="Marca" value={form.marca || ""} onChange={(value) => set("marca", value)} />
        <Text label="Modelo" value={form.modelo || ""} onChange={(value) => set("modelo", value)} />
        <Text label="Ano" value={form.ano || ""} onChange={(value) => set("ano", value)} />
        <Text label="Quilometragem" value={form.km || ""} onChange={(value) => set("km", value)} placeholder="45.000 km" />
        <Text label="Cidade" value={form.localizacao || ""} onChange={(value) => set("localizacao", value)} />
        <Text label="Combustível" value={form.combustivel || ""} onChange={(value) => set("combustivel", value)} />
        <Text label="Câmbio" value={form.cambio || ""} onChange={(value) => set("cambio", value)} />
        <Text label="Portas" value={form.portas || ""} onChange={(value) => set("portas", value)} />
        <Text label="Cor" value={form.cor || ""} onChange={(value) => set("cor", value)} />
        <Text label="Motor" value={form.motor || ""} onChange={(value) => set("motor", value)} />
        <Text label="Potência" value={form.potenciaMotor || ""} onChange={(value) => set("potenciaMotor", value)} placeholder="155 cv" />
        <Text label="Direção" value={form.direcao || ""} onChange={(value) => set("direcao", value)} />
        <Text label="Situação" value={form.situacao || ""} onChange={(value) => set("situacao", value)} />
        <Text label="Preço FIPE" value={String(form.precoFipe || "")} onChange={(value) => set("precoFipe", value)} />
        <Text label="Código FIPE" value={form.codigoFipe || ""} onChange={(value) => set("codigoFipe", value)} />
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="photo-url">URL da foto</Label>
          <Input
            id="photo-url"
            data-testid="photo-url"
            value={String(form.imagem || "")}
            placeholder="https://"
            onChange={(event) => set("imagem", event.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <CarPhoto
          src={localPreview || vehiclePhotoSrc({ id: vehicle?.id || "", imagem: String(form.imagem || ""), temFoto: Boolean(vehicle?.temFoto) && !localPreview })}
          alt={form.nome || "Foto do veículo"}
          className="h-24 w-36"
        />
        <div className="grid gap-2">
          <Label htmlFor="photo-file">Enviar foto (JPG, PNG ou WebP, até 300 KB)</Label>
          <input
            id="photo-file"
            data-testid="photo-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="text-sm"
            onChange={(event) => {
              const file = event.target.files?.[0] || null;
              setPhotoFile(file);
              setLocalPreview((current) => {
                if (current.startsWith("blob:")) URL.revokeObjectURL(current);
                return file ? URL.createObjectURL(file) : "";
              });
            }}
          />
          {vehicle?.temFoto && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                if (!vehicle) return;
                const updated = await api<Vehicle>(`/api/vehicles/${vehicle.id}/foto`, { method: "DELETE" });
                onSaved(updated);
              }}
            >
              Remover foto enviada
            </Button>
          )}
        </div>
      </div>
      <Text label="Descrição" value={form.descricao || ""} onChange={(value) => set("descricao", value)} />
      <Text label="Notas internas" value={form.notas || ""} onChange={(value) => set("notas", value)} />

      <div className="rounded-lg border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium">Consultar a tabela FIPE</p>
          {marcas.length === 0 && (
            <Button type="button" variant="outline" size="sm" onClick={loadMarcas}>
              Carregar marcas
            </Button>
          )}
        </div>
        {marcas.length > 0 && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <NativeSelect label="Marca FIPE" value={fipeIds.marca} onChange={onMarca} options={marcas} testId="fipe-marca" />
            <NativeSelect label="Família" value={fipeIds.familia} onChange={onFamilia} options={familias} />
            <NativeSelect label="Versão" value={fipeIds.versao} onChange={onVersao} options={versoes} />
            <NativeSelect label="Ano" value={fipeIds.ano} onChange={onAno} options={anos} />
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          A FIPE é referência de mercado, não um laudo. Fonte: {FIPE_SOURCE}. Se a consulta falhar, preencha o preço à mão.
        </p>
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending} data-testid="save-vehicle">
          {pending ? "Salvando…" : "Salvar no estoque"}
        </Button>
      </div>
    </form>
  );
}

function Text({
  label,
  value,
  onChange,
  required,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  const id = `field-${label}`;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        required={required}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function NativeSelect({
  label,
  value,
  onChange,
  options,
  testId,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FipeOption[];
  testId?: string;
}) {
  return (
    <label className="grid gap-1 text-xs">
      {label}
      <select
        data-testid={testId}
        className="h-10 rounded-md border bg-background px-2 text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Selecionar</option>
        {options.map((option) => (
          <option key={option.codigo} value={option.codigo}>
            {option.nome}
          </option>
        ))}
      </select>
    </label>
  );
}
