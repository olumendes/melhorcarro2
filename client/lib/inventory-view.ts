import type { CarData } from "@/lib/excel-utils";
import type { Vehicle, VehicleInput } from "@shared/types";

export function vehicleToCar(vehicle: Vehicle): CarData {
  return {
    id: vehicle.id,
    nome: vehicle.nome,
    valor: vehicle.valor,
    km: vehicle.km,
    localizacao: vehicle.localizacao,
    imagem: vehicle.imagem,
    link: vehicle.link,
    portal: vehicle.origem || "Estoque",
    ano: vehicle.ano,
    combustivel: vehicle.combustivel,
    portas: vehicle.portas,
    cambio: vehicle.cambio,
    cor: vehicle.cor,
    motor: vehicle.motor,
    potenciaMotor: vehicle.potenciaMotor,
    direcao: vehicle.direcao,
    tracao: vehicle.tracao,
    situacao: vehicle.situacao,
    versao: vehicle.versao,
    descricao: vehicle.descricao || vehicle.notas,
    likes: vehicle.likes,
    dislikes: vehicle.dislikes,
    tags: vehicle.tags,
    ignored: vehicle.ignored,
    precoFipe: vehicle.precoFipe,
    codigoFipe: vehicle.codigoFipe,
  };
}

export function carToInput(car: CarData): VehicleInput {
  return {
    nome: car.nome,
    valor: car.valor,
    km: car.km === "N/A" ? "" : car.km,
    localizacao: car.localizacao === "N/A" ? "" : car.localizacao,
    ano: car.ano,
    combustivel: car.combustivel,
    portas: car.portas,
    cambio: car.cambio || car.transmissao,
    cor: car.cor,
    motor: car.motor,
    potenciaMotor: car.potenciaMotor,
    direcao: car.direcao || car.tipoDirecao,
    tracao: car.tracao,
    situacao: car.situacao,
    descricao: car.descricao,
    link: car.link,
    imagem: car.imagem,
    versao: car.versao,
    codigoFipe: car.codigoFipe,
    precoFipe: car.precoFipe,
    likes: car.likes,
    dislikes: car.dislikes,
    tags: car.tags,
    ignored: car.ignored,
  };
}
