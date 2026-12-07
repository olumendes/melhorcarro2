import { RequestHandler } from "express";
import path from "path";
import { spawn, type ChildProcessWithoutNullStreams } from "child_process";
import fs from "fs";
import { isBeloHorizonteRegion, parseLocaleInteger, placeIncludes } from "../../shared/numbers";
import { fallbackCityCode } from "../../shared/locations";

// Track spawned Python child processes so we can attempt to terminate them from /api/scraping/stop
const activePythonChildren = new Set<any>();
let nextUserAgentOffset = 0;

function scraperPythonEnv() {
  return {
    ...process.env,
    PYTHONUNBUFFERED: "1",
    SCRAPER_UA_ROTATION_OFFSET: String(nextUserAgentOffset++),
  };
}

// Stop route handler (exports function to be wired in server/index.ts)
export const handleScrapingStop: RequestHandler = async (_req, res) => {
  const stopSignalPath = path.join(process.cwd(), "STOP_SIGNAL.txt");
  try {
    fs.writeFileSync(stopSignalPath, "stop");
  } catch (e) {
    console.error("Falha ao escrever o arquivo de stop signal:", e);
  }

  try {
    for (const child of Array.from(activePythonChildren)) {
      try {
        if (!child.killed) child.kill();
      } catch (e) {
        console.error("Erro ao tentar matar child process:", e);
      }
      try {
        activePythonChildren.delete(child);
      } catch {}
    }
  } catch (e) {
    console.error("Erro ao iterar sobre activePythonChildren:", e);
  }

  res.json({ success: true, message: "Stop signal enviado. Scraper será encerrado." });
};
import * as XLSX from "xlsx";

export interface ScrapingFilters {
  cidade?: string;
  cidadeUf?: string;
  cidadeMl?: string;
  cidadeCodigo?: string;
  anoMin?: string;
  anoMax?: string;
  precoMin?: string;
  precoMax?: string;
  kmMin?: string;
  kmMax?: string;
  marca?: string;
  modelo?: string;
  carroceria?: string;
  historico?: boolean;
  vistoriado?: boolean;
  combustivel?: string;
  portas?: string;
  transmissao?: string;
  cor?: string;
  motor?: string;
  direcao?: string;
  tracao?: string;
  aceita_troca?: boolean;
  blindado?: boolean;
  versao?: string;
  tipo_veiculo?: string;
  situacao?: string;
  portals?: string[];
  captureDetails?: boolean;
  manualCaptcha?: boolean;
  forbiddenWords?: string[];
}

export interface CarData {
  "Nome do Carro": string;
  Valor: string;
  KM: string;
  Localização: string;
  Imagem: string;
  Link: string;
  Portal: string;
  Ano?: string;
  "Potência do Motor"?: string;
  Portas?: string;
  Direção?: string;
  Câmbio?: string;
  "Tipo de Direção"?: string;
  Combustível?: string;
  Descrição?: string;
  "Palavras Proibidas"?: string[];
}

function buildPythonCandidates() {
  if (process.platform === "win32") {
    return [
      ["py", "-3"],
      ["py", "-3.13"],
      ["py", "-3.12"],
      ["python3.13"],
      ["python3.12"],
      ["python3"],
      ["python"],
    ];
  }
  return [["python3.13"], ["python3.12"], ["python3"], ["python"]];
}

const DEFAULT_IMAGE_URL =
  "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop";

interface PythonExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

function spawnPythonProcess(
  scriptPath: string,
  filtersJson: string,
): Promise<ChildProcessWithoutNullStreams> {
  const candidates = buildPythonCandidates();

  const tryCandidate = (
    index: number,
    lastError: unknown,
  ): Promise<ChildProcessWithoutNullStreams> => {
    if (index >= candidates.length) {
      const error = new Error(
        "Nenhum interpretador Python disponível para executar o scraper.",
      );
      (error as { cause?: unknown }).cause = lastError;
      return Promise.reject(error);
    }

    const [command, ...baseArgs] = candidates[index];
    const args = baseArgs.concat([scriptPath, filtersJson]);
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        stdio: ["ignore", "pipe", "pipe"],
        env: scraperPythonEnv(),
      });

      const onError = (error: NodeJS.ErrnoException) => {
        child.off("spawn", onSpawn);
        if (error?.code === "ENOENT") {
          resolve(tryCandidate(index + 1, error));
          return;
        }
        reject(error);
      };
      const onSpawn = () => {
        child.off("error", onError);
        try {
          activePythonChildren.add(child);
          child.on("close", () => activePythonChildren.delete(child));
          child.on("error", () => activePythonChildren.delete(child));
        } catch {
          // The stop route still covers children registered above.
        }
        resolve(child);
      };

      child.once("error", onError);
      child.once("spawn", onSpawn);
    });
  };

  return tryCandidate(0, null);
}

function runPythonCommand(
  command: string,
  args: string[],
): Promise<PythonExecutionResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: scraperPythonEnv(),
    });

    // register child so /api/scraping/stop can attempt to terminate it
    try {
      activePythonChildren.add(child);
      child.on("close", () => activePythonChildren.delete(child));
      child.on("error", () => activePythonChildren.delete(child));
    } catch (e) {
      // ignore
    }
    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });

    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (error) => {
      reject(error);
    });

    child.on("close", (code) => {
      if (code === 0 || code === null) {
        resolve({ stdout, stderr, exitCode: code ?? 0 });
      } else {
        const err = new Error(`Python process exited with code ${code}`);
        (err as any).stdout = stdout;
        (err as any).stderr = stderr;
        (err as any).code = code;
        reject(err);
      }
    });
  });
}

async function executePythonScript(
  scriptPath: string,
  filtersJson: string,
): Promise<PythonExecutionResult> {
  const candidates = buildPythonCandidates();
  let lastError: unknown = null;

  for (const candidate of candidates) {
    const [command, ...baseArgs] = candidate;
    const args = baseArgs.concat([scriptPath, filtersJson]);
    try {
      console.log(
        `Tentando executar Python com comando: ${command} ${baseArgs.join(" ")}`,
      );
      return await runPythonCommand(command, args);
    } catch (error) {
      lastError = error;
      console.warn(
        `Falha ao executar Python com comando ${command}:`,
        (error as Error)?.message || error,
      );
      // Try another interpreter only when this command could not start.
      // A scraper failure must be reported, not silently run again.
      if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") throw error;
    }
  }

  const error = new Error(
    "Nenhum interpretador Python disponível para executar o scraper.",
  );
  (error as any).cause = lastError;
  throw error;
}

let cachedFallbackCars: CarData[] | null = null;

function loadFallbackCars(): CarData[] {
  if (cachedFallbackCars) return cachedFallbackCars;

  const filePath = path.join(process.cwd(), "anuncios_carros.xlsx");
  if (!fs.existsSync(filePath)) {
    console.warn("Arquivo de fallback 'anuncios_carros.xlsx' não encontrado.");
    cachedFallbackCars = [];
    return cachedFallbackCars;
  }

  try {
    // Namespace imports of xlsx expose read(), not readFile().
    const workbook = XLSX.read(fs.readFileSync(filePath));
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, {
      defval: "",
    });

    cachedFallbackCars = rows.map((row, index) => {
      const rawCar: CarData = {
        "Nome do Carro": String(
          row["Nome do Carro"] ??
            row["Nome"] ??
            row["Carro"] ??
            `Carro ${index + 1}`,
        ),
        Valor: String(
          row["Valor"] ?? row["Preço"] ?? row["Preco"] ?? row["price"] ?? "N/A",
        ),
        KM: String(
          row["KM"] ??
            row["Quilometragem"] ??
            row["km"] ??
            row["mileage"] ??
            "N/A",
        ),
        Localização: String(
          row["Localização"] ??
            row["Local"] ??
            row["Cidade"] ??
            row["location"] ??
            "N/A",
        ),
        Imagem: String(row["Imagem"] ?? row["Image"] ?? row["Foto"] ?? ""),
        Link: String(row["Link"] ?? row["URL"] ?? "#"),
        Portal: String(
          row["Portal"] ?? row["Fonte"] ?? row["Source"] ?? "Importado",
        ),
      };

      return {
        ...rawCar,
        Imagem: rawCar["Imagem"] || DEFAULT_IMAGE_URL,
        Link: rawCar["Link"] || "#",
      };
    });
  } catch (error) {
    console.error(
      "Falha ao carregar dados de fallback a partir do Excel:",
      error,
    );
    cachedFallbackCars = [];
  }

  return cachedFallbackCars;
}

function extractNumericValue(value: unknown): number {
  return parseLocaleInteger(value) ?? 0;
}

function parseOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (String(value).trim() === "") return null;
  return parseLocaleInteger(value);
}

function extractYearFromText(text: string): number | null {
  const match = text.match(/\b(19|20)\d{2}\b/);
  return match ? parseInt(match[0], 10) : null;
}

function matchesFallbackFilters(
  car: CarData,
  filters: ScrapingFilters,
): boolean {
  const portals = Array.isArray(filters.portals)
    ? filters.portals.filter(Boolean)
    : [];
  if (
    portals.length > 0 &&
    !portals.some(
      (portal) => car["Portal"].toLowerCase() === portal.toLowerCase(),
    )
  ) {
    return false;
  }

  const cidadeFiltro = (filters.cidade || "").trim();
  if (cidadeFiltro && !isBeloHorizonteRegion(cidadeFiltro)) {
    if (!placeIncludes(car["Localização"], cidadeFiltro)) {
      return false;
    }
  }

  const precoMin = parseOptionalNumber(filters.precoMin);
  const precoMax = parseOptionalNumber(filters.precoMax);
  if (precoMin !== null || precoMax !== null) {
    const valor = extractNumericValue(car["Valor"]);
    if (precoMin !== null && valor < precoMin) return false;
    if (precoMax !== null && valor > precoMax) return false;
  }

  const kmMin = parseOptionalNumber(filters.kmMin);
  const kmMax = parseOptionalNumber(filters.kmMax);
  if (kmMin !== null || kmMax !== null) {
    const kmValue = extractNumericValue(car["KM"]);
    if (kmMin !== null && kmValue < kmMin) return false;
    if (kmMax !== null && kmValue > kmMax) return false;
  }

  const anoMin = parseOptionalNumber(filters.anoMin);
  const anoMax = parseOptionalNumber(filters.anoMax);
  if (anoMin !== null || anoMax !== null) {
    const nome = car["Nome do Carro"] || "";
    const detectedYear = extractYearFromText(nome);
    if (detectedYear !== null) {
      if (anoMin !== null && detectedYear < anoMin) return false;
      if (anoMax !== null && detectedYear > anoMax) return false;
    }
  }

  const marcaFiltro = (filters.marca || "").trim().toLowerCase();
  if (
    marcaFiltro &&
    !car["Nome do Carro"].toLowerCase().includes(marcaFiltro)
  ) {
    return false;
  }

  const modeloFiltro = (filters.modelo || "").trim().toLowerCase();
  if (
    modeloFiltro &&
    !car["Nome do Carro"].toLowerCase().includes(modeloFiltro)
  ) {
    return false;
  }

  const carroceriaFiltro = (filters.carroceria || "").trim().toLowerCase();
  if (carroceriaFiltro) {
    const carCarroceria = (car["Carroceria"] || "").toLowerCase().trim();
    if (!carCarroceria || carCarroceria !== carroceriaFiltro) {
      return false;
    }
  }

  const combustivelFiltro = (filters.combustivel || "").trim().toLowerCase();
  if (combustivelFiltro) {
    const carCombustivel = (car["Combustível"] || "").toLowerCase().trim();
    if (!carCombustivel || carCombustivel !== combustivelFiltro) {
      return false;
    }
  }

  const portasFiltro = (filters.portas || "").trim();
  if (portasFiltro) {
    const carPortas = (car["Portas"] || "").trim();
    if (!carPortas || carPortas !== portasFiltro) {
      return false;
    }
  }

  const transmissaoFiltro = (filters.transmissao || "").trim().toLowerCase();
  if (transmissaoFiltro) {
    const carTransmissao = (car["Transmissão"] || "").toLowerCase().trim();
    if (!carTransmissao || carTransmissao !== transmissaoFiltro) {
      return false;
    }
  }

  const corFiltro = (filters.cor || "").trim().toLowerCase();
  if (corFiltro) {
    const carCor = (car["Cor"] || "").toLowerCase().trim();
    if (!carCor || carCor !== corFiltro) {
      return false;
    }
  }

  const motorFiltro = (filters.motor || "").trim();
  if (motorFiltro) {
    const carMotor = (car["Motor"] || "").trim();
    if (!carMotor || carMotor !== motorFiltro) {
      return false;
    }
  }

  const direcaoFiltro = (filters.direcao || "").trim().toLowerCase();
  if (direcaoFiltro) {
    const carDirecao = (car["Direção"] || "").toLowerCase().trim();
    if (!carDirecao || carDirecao !== direcaoFiltro) {
      return false;
    }
  }

  const tracaoFiltro = (filters.tracao || "").trim().toLowerCase();
  if (tracaoFiltro) {
    const carTracao = (car["Tração"] || "").toLowerCase().trim();
    if (!carTracao || carTracao !== tracaoFiltro) {
      return false;
    }
  }

  const versaoFiltro = (filters.versao || "").trim().toLowerCase();
  if (versaoFiltro) {
    const carVersao = (car["Versão"] || "").toLowerCase().trim();
    if (!carVersao || carVersao !== versaoFiltro) {
      return false;
    }
  }

  const tipoVeiculoFiltro = (filters.tipo_veiculo || "").trim().toLowerCase();
  if (tipoVeiculoFiltro) {
    const carTipoVeiculo = (car["Tipo de Veículo"] || "").toLowerCase().trim();
    if (!carTipoVeiculo || carTipoVeiculo !== tipoVeiculoFiltro) {
      return false;
    }
  }

  const situacaoFiltro = (filters.situacao || "").trim().toLowerCase();
  if (situacaoFiltro) {
    const carSituacao = (car["Situação"] || "").toLowerCase().trim();
    if (!carSituacao || carSituacao !== situacaoFiltro) {
      return false;
    }
  }

  if (filters.aceita_troca && !car["Aceita Troca"]) {
    return false;
  }

  if (filters.blindado && !car["Blindado"]) {
    return false;
  }

  if (filters.historico && !car["Histórico"]) {
    return false;
  }

  if (filters.vistoriado && !car["Vistoriado"]) {
    return false;
  }

  return true;
}

function getFallbackCars(filters: ScrapingFilters): CarData[] {
  const dataset = loadFallbackCars();
  if (!dataset.length) return [];
  return dataset.filter((car) => matchesFallbackFilters(car, filters));
}

export const handleScraping: RequestHandler = async (req, res) => {
  console.log(`[SCRAPING] Requisição recebida`);
  console.log(`[SCRAPING] Método: ${req.method}`);
  console.log(`[SCRAPING] Headers:`, req.headers);

  try {
    const filters: ScrapingFilters = req.body || {};
    console.log(`[SCRAPING] Filtros recebidos:`, filters);

    const pythonFilters = {
      cidade: filters.cidade || "belo-horizonte",
      cidade_uf: filters.cidadeUf || "mg-belo-horizonte",
      cidade_ml: filters.cidadeMl || "belo-horizonte-minas-gerais",
      cidade_codigo: fallbackCityCode(filters.cidade, filters.cidadeCodigo),
      ano_min: parseLocaleInteger(filters.anoMin) ?? 2014,
      ano_max:
        parseLocaleInteger(filters.anoMax) ?? new Date().getFullYear(),
      preco_min: parseLocaleInteger(filters.precoMin) ?? 0,
      preco_max: filters.precoMax
        ? parseLocaleInteger(filters.precoMax) ?? undefined
        : undefined,
      km_min:
        filters.kmMin !== undefined &&
        filters.kmMin !== null &&
        String(filters.kmMin).trim() !== ""
          ? parseLocaleInteger(filters.kmMin) ?? undefined
          : undefined,
      km_max:
        filters.kmMax !== undefined &&
        filters.kmMax !== null &&
        String(filters.kmMax).trim() !== ""
          ? parseLocaleInteger(filters.kmMax) ?? undefined
          : undefined,
      marca: filters.marca || "",
      modelo: filters.modelo || "",
      carroceria: filters.carroceria || "",
      historico: filters.historico || false,
      vistoriado: filters.vistoriado || false,
      combustivel: filters.combustivel || "",
      portas: filters.portas || "",
      transmissao: filters.transmissao || "",
      cor: filters.cor || "",
      motor: filters.motor || "",
      direcao: filters.direcao || "",
      tracao: filters.tracao || "",
      aceita_troca: filters.aceita_troca || false,
      blindado: filters.blindado || false,
      versao: filters.versao || "",
      tipo_veiculo: filters.tipo_veiculo || "",
      situacao: filters.situacao || "",
      portals: Array.isArray(filters.portals) ? filters.portals : [],
      capture_details: filters.captureDetails !== false,
      manual_captcha: filters.manualCaptcha === true,
      forbiddenWords: Array.isArray(filters.forbiddenWords) ? filters.forbiddenWords : [],
      zenrows_api_key:
        (filters as any).zenrowsApiKey ||
        process.env.ZENROWS_API_KEY ||
        undefined,
    };

    console.log("🚀 Iniciando scraping com filtros:", pythonFilters);
    console.log(
      "ZENROWS_API_KEY set?",
      Boolean(
        process.env.ZENROWS_API_KEY ||
          (filters as any).zenrowsApiKey ||
          (filters as any).zenrows_api_key,
      ),
    );

    // Resolve python script robustly from this file location and CWD
    let scriptPathCandidates: string[] = [];
    try {
      const { fileURLToPath } = await import("url");
      const { dirname } = await import("path");
      const here = dirname(fileURLToPath(import.meta.url));
      scriptPathCandidates.push(
        path.resolve(here, "../scraper/car_scraper.py"),
      );
      scriptPathCandidates.push(
        path.resolve(here, "../../scraper/car_scraper.py"),
      );
    } catch {}
    scriptPathCandidates.push(
      path.join(process.cwd(), "scraper", "car_scraper.py"),
    );

    let scriptPath =
      scriptPathCandidates.find((p) => fs.existsSync(p)) ||
      path.join(process.cwd(), "scraper", "car_scraper.py");
    const filtersJson = JSON.stringify(pythonFilters);

    const wantsStream =
      req.query.stream === "1" ||
      (req.headers.accept &&
        (req.headers.accept as string).includes("text/event-stream"));
    const wantsWorker = req.query.worker === "1";

    if (wantsWorker) {
      // Cloudflare Worker publish mode: spawn python in background and POST events to worker
      const publishBase = process.env.CF_WORKER_PUBLISH_URL;
      if (!publishBase) {
        res
          .status(400)
          .json({
            success: false,
            error: "CF_WORKER_PUBLISH_URL env var not set",
            message:
              "Set CF_WORKER_PUBLISH_URL pointing to your Cloudflare Worker publish endpoint (e.g. https://xyz.workers.dev)",
          });
        return;
      }

      // generate session id
      let sessionId: string;
      try {
        // Node 14.17+ has randomUUID
        const { randomUUID } = await import("crypto");
        sessionId = randomUUID();
      } catch (e) {
        sessionId =
          String(Date.now()) + "-" + Math.random().toString(36).slice(2, 8);
      }

      // Respond early with session id so client can connect via WebSocket to the Worker
      res
        .status(202)
        .json({
          success: true,
          sessionId,
          publishUrl: `${publishBase}/publish/${sessionId}`,
          connectUrl: `${publishBase}/connect/${sessionId}`,
        });

      // spawn python in background and forward its stdout to the worker
      (async () => {
        let child: ChildProcessWithoutNullStreams;
        try {
          child = await spawnPythonProcess(scriptPath, filtersJson);
        } catch (error) {
          console.error(
            "Nenhum interpretador Python disponível para spawn (worker mode).",
            error,
          );
          child = null as any;
        }

        if (!child) {
          console.error(
            "Nenhum interpretador Python disponível para spawn (worker mode).",
          );
          try {
            await fetch(`${publishBase}/publish/${sessionId}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                event: "error",
                data: "Nenhum interpretador Python disponível no servidor.",
              }),
            });
          } catch (e) {}
          return;
        }

        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");

        let stdoutBuffer = "";

        const doPublish = async (event: string, payload: any) => {
          try {
            const body = JSON.stringify({ event, data: payload });
            await fetch(`${publishBase}/publish/${sessionId}`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body,
            });
          } catch (e) {
            console.error("Erro enviando para Worker:", e);
          }
        };

        child.stdout.on("data", (chunk: string) => {
          stdoutBuffer += chunk;
          const lines = stdoutBuffer.split(/\r?\n/);
          stdoutBuffer = lines.pop() || "";
          for (const line of lines) {
            if (!line) continue;
            if (line.startsWith("EVENT_JSON:")) {
              const jsonPart = line.slice("EVENT_JSON:".length);
              try {
                const parsed = JSON.parse(jsonPart);
                doPublish("item", parsed);
              } catch {
                doPublish("item", jsonPart);
              }
            } else if (line.startsWith("EVENT_EXCEL_SAVED:")) {
              const fname = line.slice("EVENT_EXCEL_SAVED:".length);
              doPublish("excel_saved", fname);
            } else if (line.startsWith("RESULTADO_JSON:")) {
              const jsonPart = line.slice("RESULTADO_JSON:".length);
              try {
                const parsed = JSON.parse(jsonPart);
                doPublish("done", parsed);
              } catch {
                doPublish("done", jsonPart);
              }
            } else {
              doPublish("log", line);
            }
          }
        });

        child.stderr.on("data", (data: string) => {
          doPublish("log", data.toString());
        });

        child.on("close", (code: number) => {
          doPublish("process_exit", { code });
        });

        child.on("error", (err: Error) => {
          doPublish("error", String(err.message || err));
        });
      })();

      return;
    }

    if (wantsStream) {
      // Server-Sent Events (SSE) streaming mode
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders && res.flushHeaders();

      console.log("🌊 Iniciando streaming SSE para o cliente");

      let child: ChildProcessWithoutNullStreams | null = null;
      try {
        child = await spawnPythonProcess(scriptPath, filtersJson);
      } catch (err) {
        console.warn("Falha ao spawn python", err);
        child = null;
      }

      if (!child) {
        const errMsg = "Nenhum interpretador Python disponível para spawn.";
        console.error(errMsg);
        res.write(`event: error\ndata: ${JSON.stringify(errMsg)}\n\n`);
        res.end();
        return;
      }

      // Handle client disconnect
      res.on("close", () => {
        if (!res.writableEnded && child && !child.killed) {
          console.log("Cliente desconectou, finalizando processo Python.");
          child.kill();
        }
      });

      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");

      let stdoutBuffer = "";

      // Helper to send SSE
      const sendEvent = (event: string, data: any) => {
        try {
          const payload =
            typeof data === "string" ? data : JSON.stringify(data);
          res.write(`event: ${event}\ndata: ${payload}\n\n`);
        } catch (e) {
          // ignore
        }
      };

      child.stdout.on("data", (chunk: string) => {
        stdoutBuffer += chunk;
        let lines = stdoutBuffer.split(/\r?\n/);
        // keep last partial line in buffer
        stdoutBuffer = lines.pop() || "";

        for (const line of lines) {
          if (!line) continue;
          // Parse known prefixes
          if (line.startsWith("EVENT_JSON:")) {
            const jsonPart = line.slice("EVENT_JSON:".length);
            sendEvent("item", jsonPart);
          } else if (line.startsWith("EVENT_EXCEL_SAVED:")) {
            const fname = line.slice("EVENT_EXCEL_SAVED:".length);
            sendEvent("excel_saved", fname);
          } else if (line.startsWith("RESULTADO_JSON:")) {
            const jsonPart = line.slice("RESULTADO_JSON:".length);
            sendEvent("done", jsonPart);
            // Close connection gracefully
            res.end();
          } else {
            // Generic log lines
            sendEvent("log", line);
          }
        }
      });

      child.stderr.on("data", (data: string) => {
        sendEvent("log", data.toString());
      });

      child.on("close", (code: number) => {
        console.log("Processo Python finalizou com código", code);
        // Ensure client receives done if not already
        try {
          res.write(
            `event: process_exit\ndata: ${JSON.stringify({ code })}\n\n`,
          );
        } catch (e) {}
        res.end();
      });

      child.on("error", (err: Error) => {
        console.error("Erro ao iniciar processo Python:", err);
        sendEvent("error", String(err.message || err));
        res.end();
      });

      return;
    }

    try {
      const execution = await executePythonScript(scriptPath, filtersJson);
      const { stdout, stderr } = execution;

      if (stderr && stderr.trim()) {
        console.error("⚠️ Stderr do Python:", stderr);
      }

      console.log("📄 Stdout do Python:", stdout);

      const resultMatch = stdout.match(/RESULTADO_JSON:(.+)/s);
      if (!resultMatch) {
        throw new Error(
          "Nenhum resultado JSON encontrado no output do scraper.",
        );
      }

      const jsonResult = resultMatch[1].trim();
      const carData: CarData[] = JSON.parse(jsonResult);

      const filteredCars = carData.filter((car) => {
        return (
          car["Nome do Carro"] &&
          car["Nome do Carro"].trim() &&
          car["Valor"] &&
          car["Valor"].trim() &&
          car["Link"] &&
          car["Link"].trim() &&
          car["Link"] !== "#"
        );
      });

      console.log(
        `✅ Scraping concluído com ${filteredCars.length} carros válidos encontrados (${carData.length} registros processados)`,
      );

      res.json({
        success: true,
        data: filteredCars,
        count: filteredCars.length,
        message: `Scraping concluído com ${filteredCars.length} carros encontrados`,
      });
      return;
    } catch (pythonError) {
      console.error("❌ Falha ao executar scraping via Python:", pythonError);
      try {
        const fallbackCars = getFallbackCars(filters);
        if (fallbackCars.length > 0) {
          console.log(
            `ℹ️ Retornando ${fallbackCars.length} carros do conjunto offline.`,
          );
          res.json({
            success: true,
            data: fallbackCars,
            count: fallbackCars.length,
            message: "Resultados retornados a partir do conjunto offline.",
            fallback: true,
          });
          return;
        }
      } catch (fallbackError) {
        console.error("���️ Falha ao carregar dados de fallback:", fallbackError);
      }

      throw pythonError;
    }
  } catch (error) {
    console.error("❌ Erro no scraping:", error);

    if (error instanceof Error) {
      if (error.message.includes("timeout")) {
        res.status(408).json({
          success: false,
          error: "Timeout no scraping",
          message: "O scraping demorou mais que o esperado. Tente novamente.",
        });
      } else if (
        error.message.includes("Nenhum interpretador Python disponível") ||
        error.message.includes("ENOENT")
      ) {
        res.status(503).json({
          success: false,
          error: "PythonUnavailable",
          message:
            "Scraping indisponível: ambiente sem interpretador Python configurado.",
        });
      } else {
        res.status(500).json({
          success: false,
          error: "Erro interno do servidor",
          message: error.message,
        });
      }
    } else {
      res.status(500).json({
        success: false,
        error: "Erro desconhecido",
        message: "Falha inesperada no servidor",
      });
    }
  }
};
