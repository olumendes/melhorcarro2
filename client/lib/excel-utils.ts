import * as XLSX from "xlsx";

export interface CarData {
  id: string;
  nome: string;
  valor: string;
  km: string;
  localizacao: string;
  imagem: string;
  imagens?: string[]; // Array of up to 5 photos for OLX imports
  link: string;
  portal: string;
  precoFipe?: string;
  codigoFipe?: string;
  ano?: string;
  info?: string;
  // Technical specification fields
  combustivel?: string;
  portas?: string;
  transmissao?: string;
  cor?: string;
  motor?: string;
  direcao?: string;
  tracao?: string;
  situacao?: string;
  versao?: string;
  tipo_veiculo?: string;
  carroceria?: string;
  historico?: boolean;
  vistoriado?: boolean;
  blindado?: boolean;
  aceita_troca?: boolean;
  // Detailed specification fields from OLX detail page
  potenciaMotor?: string;
  tipoDirecao?: string;
  cambio?: string;
  descricao?: string;
  palavrasProibidas?: string[];
  // Metadata fields
  likes?: number;
  dislikes?: number;
  tags?: string[];
  ignored?: boolean;
}

function csvCell(value: unknown): string {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export function carsToCsv(cars: CarData[]): string {
  const headers = [
    "Nome do Carro",
    "Valor",
    "KM",
    "Localização",
    "Portal",
    "Ano",
    "Potência do Motor",
    "Portas",
    "Direção",
    "Câmbio",
    "Tipo de Direção",
    "Combustível",
    "Link",
    "Imagem",
    "Info",
    "Descrição",
    "Palavras Proibidas",
    "Likes",
    "Dislikes",
    "Tags",
    "Preço FIPE",
    "Código FIPE",
  ];

  return [
    headers.map(csvCell).join(","),
    ...cars.map((car) =>
      [
        car.nome,
        car.valor,
        car.km,
        car.localizacao,
        car.portal,
        car.ano || "",
        car.potenciaMotor || "",
        car.portas || "",
        car.direcao || "",
        car.cambio || "",
        car.tipoDirecao || "",
        car.combustivel || "",
        car.link,
        car.imagem,
        car.info || "",
        car.descricao || "",
        (car.palavrasProibidas || []).join(";"),
        car.likes || 0,
        car.dislikes || 0,
        (car.tags || []).join(";"),
        car.precoFipe || "",
        car.codigoFipe || "",
      ]
        .map(csvCell)
        .join(","),
    ),
  ].join("\n");
}

export function detectDelimiter(text: string): "," | ";" {
  const first = text.replace(/^\uFEFF/, "").split(/\n/, 1)[0] || "";
  const commas = (first.match(/,/g) || []).length;
  const semis = (first.match(/;/g) || []).length;
  return semis > commas ? ";" : ",";
}

/** Parse CSV text, including quoted commas and escaped quotes. */
export function parseCsvText(text: string, delimiter = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      cell = "";
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((value) => value.length > 0)) rows.push(row);
  }
  return rows;
}

function parseStringList(value: string | undefined): string[] {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed === "[]") return [];
  return trimmed
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function rowsToCars(jsonData: any[][]): CarData[] {
  if (jsonData.length < 2) {
    throw new Error("Arquivo deve conter pelo menos uma linha de dados");
  }

  const headers = jsonData[0].map((h: string) =>
    (h || "").toString().replace(/^\uFEFF/, "").trim().toLowerCase(),
  );
  const normalizedHeaders = headers.map((header) =>
    header
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim(),
  );
  const cars: CarData[] = [];

  for (let i = 1; i < jsonData.length; i++) {
    const row = jsonData[i];
    if (!row || row.every((cell: any) => !cell)) continue;

    const values = row.map((value: any) =>
      value === null || value === undefined ? "" : value.toString().trim(),
    );
    const getValue = (...aliases: string[]) => {
      const index = normalizedHeaders.findIndex((header) =>
        aliases.includes(header),
      );
      return index >= 0 ? values[index] || undefined : undefined;
    };
    const imagens = normalizedHeaders
      .map((header, index) => ({
        header,
        index,
        order: Number(header.match(/\d+/)?.[0]) || index,
      }))
      .filter(({ header }) => /\b(foto|imagem|photo|image)s?\b/.test(header))
      .sort((a, b) => a.order - b.order)
      .flatMap(({ index }) =>
        values[index]?.match(/https?:\/\/[^\s,;]+/gi) || [],
      )
      .map((url) => url.replace(/[.)]+$/, ""))
      .filter((url, index, list) => list.indexOf(url) === index)
      .slice(0, 5);

    const likes = parseInt(getValue("likes", "curtidas") || "0", 10);
    const dislikes = parseInt(getValue("dislikes", "descurtidas") || "0", 10);
    const car: CarData = {
      id: `imported-${i}-${Date.now()}`,
      nome: getValue("nome do carro", "nome", "titulo", "title", "veiculo", "anuncio") || `Carro ${i}`,
      valor: getValue("valor", "preco", "price") || "N/A",
      km: getValue("km", "quilometragem", "mileage", "odometro") || "N/A",
      localizacao: getValue("localizacao", "local", "location", "cidade", "cidade uf") || "N/A",
      portal: getValue("portal", "fonte", "source", "origem") || "Estoque",
      link: getValue("item page link", "item_page_link", "link", "url", "url do anuncio", "link do anuncio") || "",
      imagem: imagens[0] || getValue("imagem", "image", "foto", "photo", "url da imagem", "url imagem") || "",
      imagens: imagens.length > 0 ? imagens : undefined,
      ano: getValue("ano", "year", "ano modelo"),
      info: getValue("info", "informacoes", "detalhes"),
      potenciaMotor: getValue("potencia do motor", "potenciamotor", "motor power", "potencia", "data8", "data 8"),
      tipoDirecao: getValue("tipo de direcao", "tipodirecao", "steering type"),
      cambio: getValue("cambio", "transmission", "transmissao"),
      descricao: getValue("descricao", "description"),
      combustivel: getValue("combustivel", "fuel"),
      portas: getValue("portas", "doors"),
      transmissao: getValue("transmissao", "transmission"),
      cor: getValue("cor", "color", "data3", "data 3"),
      motor: getValue("motor", "motorizacao", "engine"),
      direcao: getValue("direcao", "steering"),
      tracao: getValue("tracao", "traction"),
      situacao: getValue("situacao", "condicao", "condition"),
      versao: getValue("versao", "version"),
      tipo_veiculo: getValue("tipo de veiculo", "tipo veiculo", "vehicle type"),
      carroceria: getValue("carroceria", "body type", "data14", "data 14"),
      palavrasProibidas: parseStringList(getValue("palavras proibidas", "forbidden words")),
      likes: Number.isNaN(likes) ? 0 : likes,
      dislikes: Number.isNaN(dislikes) ? 0 : dislikes,
      tags: parseStringList(getValue("tags")),
      ignored: false,
      precoFipe: getValue("preco fipe", "fipe", "valor fipe", "preco da fipe"),
      codigoFipe: getValue("codigo fipe", "codigo da fipe", "fipe codigo"),
    };

    cars.push(car);
  }

  return cars;
}

export const exportToCSV = (cars: CarData[]) => {
  const csvContent = carsToCsv(cars);

  // Create and download CSV file
  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `estoque_melhorcarro_${new Date().toISOString().split("T")[0]}.csv`,
  );
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const exportToExcel = (cars: CarData[]) => {
  // Create workbook and worksheet
  const workbook = XLSX.utils.book_new();

  // Prepare data for Excel
  const headers = [
    "Nome do Carro",
    "Valor",
    "KM",
    "Localização",
    "Portal",
    "Ano",
    "Potência do Motor",
    "Portas",
    "Direção",
    "Câmbio",
    "Tipo de Direção",
    "Combustível",
    "Link",
    "Imagem",
    "Info",
    "Descrição",
    "Palavras Proibidas",
    "Likes",
    "Dislikes",
    "Tags",
    "Preço FIPE",
    "Código FIPE",
  ];

  const data = [
    headers,
    ...cars.map((car) => [
      car.nome,
      car.valor,
      car.km,
      car.localizacao,
      car.portal,
      car.ano || "",
      car.potenciaMotor || "",
      car.portas || "",
      car.direcao || "",
      car.cambio || "",
      car.tipoDirecao || "",
      car.combustivel || "",
      car.link,
      car.imagem,
      car.info || "",
      car.descricao || "",
      (car.palavrasProibidas || []).join(";"),
      car.likes || 0,
      car.dislikes || 0,
      (car.tags || []).join(";"),
      car.precoFipe || "",
      car.codigoFipe || "",
    ]),
  ];

  // Create worksheet
  const worksheet = XLSX.utils.aoa_to_sheet(data);

  // Set column widths
  worksheet["!cols"] = [
    { width: 30 }, // Nome
    { width: 15 }, // Valor
    { width: 15 }, // KM
    { width: 20 }, // Localização
    { width: 15 }, // Portal
    { width: 10 }, // Ano
    { width: 15 }, // Potência do Motor
    { width: 10 }, // Portas
    { width: 12 }, // Direção
    { width: 12 }, // Câmbio
    { width: 15 }, // Tipo de Direção
    { width: 12 }, // Combustível
    { width: 40 }, // Link
    { width: 40 }, // Imagem
    { width: 30 }, // Info
    { width: 40 }, // Descrição
    { width: 20 }, // Palavras Proibidas
    { width: 10 }, // Likes
    { width: 10 }, // Dislikes
    { width: 20 }, // Tags
  ];

  // Add worksheet to workbook
  XLSX.utils.book_append_sheet(workbook, worksheet, "Carros");

  // Generate Excel file and download
  const excelBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([excelBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `estoque_melhorcarro_${new Date().toISOString().split("T")[0]}.xlsx`,
  );
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const parseExcelFile = (file: File): Promise<CarData[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        let workbook: XLSX.WorkBook;
        let jsonData: any[][] = [];

        if (file.name.toLowerCase().endsWith(".csv")) {
          jsonData = parseCsvText(data as string, detectDelimiter(String(data)));
          if (jsonData.length < 2) {
            reject(
              new Error("Arquivo deve conter pelo menos uma linha de dados"),
            );
            return;
          }
        } else {
          // Handle Excel files (.xlsx, .xls)
          workbook = XLSX.read(data, { type: "array" });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];

          // Convert to array of arrays
          jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        }

        if (jsonData.length < 2) {
          reject(
            new Error("Arquivo deve conter pelo menos uma linha de dados"),
          );
          return;
        }

        resolve(rowsToCars(jsonData));
      } catch (error) {
        reject(
          new Error("Erro ao processar arquivo: " + (error as Error).message),
        );
      }
    };

    reader.onerror = () => {
      reject(new Error("Erro ao ler arquivo"));
    };

    // Read file based on type
    if (file.name.toLowerCase().endsWith(".csv")) {
      reader.readAsText(file);
    } else {
      // For Excel files (.xlsx, .xls)
      reader.readAsArrayBuffer(file);
    }
  });
};

// Mock data generator for demonstration
export const generateMockData = (count: number = 50): CarData[] => {
  const marcas = [
    "Honda",
    "Toyota",
    "Volkswagen",
    "Ford",
    "Hyundai",
    "Chevrolet",
    "Nissan",
    "Renault",
  ];
  const modelos = [
    "Civic",
    "Corolla",
    "Jetta",
    "Ka",
    "HB20",
    "Onix",
    "March",
    "Sandero",
  ];
  const anos = [
    "2014",
    "2015",
    "2016",
    "2017",
    "2018",
    "2019",
    "2020",
    "2021",
    "2022",
    "2023",
  ];
  const tipos = ["Sedan", "Hatch", "SUV", "Crossover"];
  const portais = ["Estoque"];
  const cidades = [
    "Belo Horizonte",
    "Contagem",
    "Betim",
    "Nova Lima",
    "Ribeirão das Neves",
  ];

  const images = [
    "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop",
    "https://images.unsplash.com/photo-1550355291-bbee04a92027?w=400&h=300&fit=crop",
    "https://images.unsplash.com/photo-1493238792000-8113da705763?w=400&h=300&fit=crop",
    "https://images.unsplash.com/photo-1486326658981-ed68abe5868e?w=400&h=300&fit=crop",
    "https://images.unsplash.com/photo-1590362891991-f776e747a588?w=400&h=300&fit=crop",
    "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=400&h=300&fit=crop",
  ];

  return Array.from({ length: count }, (_, i) => {
    const marca = marcas[Math.floor(Math.random() * marcas.length)];
    const modelo = modelos[Math.floor(Math.random() * modelos.length)];
    const ano = anos[Math.floor(Math.random() * anos.length)];
    const tipo = tipos[Math.floor(Math.random() * tipos.length)];
    const preco = Math.floor(Math.random() * 80000) + 20000;
    const km = Math.floor(Math.random() * 100000) + 10000;
    const cidade = cidades[Math.floor(Math.random() * cidades.length)];
    const portal = portais[Math.floor(Math.random() * portais.length)];
    const imagem = images[Math.floor(Math.random() * images.length)];

    return {
      id: `mock-${i}`,
      nome: `${marca} ${modelo} ${ano} ${tipo}`,
      valor: `R$ ${preco.toLocaleString("pt-BR")}`,
      km: `${km.toLocaleString("pt-BR")} km`,
      localizacao: `${cidade}, MG`,
      portal,
      link: "#",
      imagem,
      ano,
      info: `${tipo} ${ano} em excelente estado`,
      likes: 0,
      dislikes: 0,
      tags: [],
      ignored: false,
    };
  });
};
