import React from "react";
import {
  Search,
  Filter,
  Upload,
  Download,
  Car,
  MapPin,
  Calendar,
  DollarSign,
  Gauge,
  AlertCircle,
  ChevronDown,
  Moon,
  Sun,
  Trophy,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  exportToCSV,
  exportToExcel,
  parseExcelFile,
  generateMockData,
  type CarData,
} from "@/lib/excel-utils";
import { applyOlxDetail, inferFromName, withBlankFirst } from "@/lib/car-facts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type PreferenceRanking } from "@/components/PreferenceRanking";
import {
  loadRankingFromStorage,
  saveRankingToStorage,
  scoreAndRankCars,
  type ScoredCar,
} from "@/lib/ranking-utils";
import { extractYear, parseLocaleInteger, placeIncludes, isBeloHorizonteRegion } from "@shared/numbers";
import { locationFromCity } from "@shared/locations";

type SortOption = "price" | "year" | "km" | "none";
type SortDirection = "asc" | "desc";

const STORAGE_META_KEY = "mc:car-meta:v1";
const STORAGE_SETTINGS_KEY = "mc:user-settings:v1";
const AVAILABLE_PORTALS = [
  "OLX",
  "Webmotors",
  "Mercado Livre",
  "Localiza",
  "Unidas",
  "Seminovos",
];

// Basic model suggestions per brand (extendable)
const MODEL_OPTIONS: Record<string, string[]> = {
  volkswagen: [
    "Amarok",
    "Bora",
    "Brasilia",
    "Buggy",
    "Caravelle",
    "Corrado",
    "Crossfox",
    "Delivery Express",
    "Eos",
    "Eurovan",
    "Fox",
    "Fusca",
    "Gol",
    "Golf",
    "Grand Saveiro",
    "ID.4",
    "Jetta",
    "Karmann-Ghia",
    "Kombi",
    "Logus",
    "Nivus",
    "Parati",
    "Passat",
    "Pointer",
    "Polo",
    "Quantum",
    "Santana",
    "Saveiro",
    "Spacecross",
    "Spacefox",
    "T-Cross",
    "Taos",
    "Tera",
    "Tiguan",
    "Touareg",
    "Up!",
    "Variant",
    "Virtus",
    "Voyage",
  ],
  honda: ["Civic", "Fit", "City", "HR-V", "CR-V", "WR-V"],
  toyota: ["Corolla", "Hilux", "Yaris", "Etios", "Rav4"],
  ford: ["Ka", "Fiesta", "Focus", "EcoSport", "Ranger"],
  chevrolet: ["Onix", "Prisma", "Celta", "Spin", "S10"],
};

const KM_OPTIONS = [
  "",
  "0",
  "5000",
  "10000",
  "20000",
  "30000",
  "40000",
  "60000",
  "80000",
  "100000",
  "120000",
  "140000",
  "160000",
  "180000",
  "200000",
  "250000",
  "300000",
  "400000",
  "500000",
];

const COMBUSTIVEL_OPTIONS = [
  "",
  "Gasolina",
  "Álcool",
  "Diesel",
  "Flex",
  "Híbrido",
  "Elétrico",
  "Gasolina + Kit Gás",
  "Álcool + Kit Gás",
];
const PORTAS_OPTIONS = ["", "2", "3", "4", "5", "6"];
const TRANSMISSAO_OPTIONS = [
  "",
  "Manual",
  "Automático",
  "Semi-Automático",
  "Automatizado",
  "CVT",
];
const COR_OPTIONS = [
  "",
  "Branco",
  "Preto",
  "Prata",
  "Cinza",
  "Vermelho",
  "Azul",
  "Verde",
  "Marrom",
  "Dourado",
  "Bege",
];
const MOTOR_OPTIONS = [
  "",
  "1.0",
  "1.2",
  "1.3",
  "1.4",
  "1.5",
  "1.6",
  "1.7",
  "1.8",
  "1.9",
  "2.0",
  "2.2",
  "2.5",
  "3.0",
  "3.5",
  "4.0+",
];
const DIRECAO_OPTIONS = ["", "Elétrica", "Hidráulica", "Mecânica", "Assistida"];
const TRACAO_OPTIONS = ["", "Dianteira", "4x2", "4x4", "Integral", "Traseira"];
const VEICULO_OPTIONS = ["", "Carro", "Moto", "Caminhão"];
const SITUACAO_OPTIONS = ["", "Zero km", "Seminovo", "Usado"];

function readSearchReport(parsed: any, cars: any[]) {
  return {
    live: Boolean(parsed?.live),
    source: String(parsed?.source || (parsed?.live ? "live" : "empty")),
    scrapedAt: parsed?.scrapedAt || "",
    catalogAt: parsed?.catalogAt || "",
    totalOnSource: Number(parsed?.totalOnSource) || cars.length,
    sources: Array.isArray(parsed?.sources) ? parsed.sources : [],
  };
}

function formatCollectedAt(value: string) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "America/Sao_Paulo",
  }).format(date);
}

export default function Index() {
  const [carListings, setCarListings] = React.useState<CarData[]>([]);
  const [originalImportedData, setOriginalImportedData] = React.useState<
    CarData[]
  >([]);
  const colorOptions = React.useMemo(
    () => withBlankFirst([...COR_OPTIONS, ...originalImportedData.map((car) => car.cor || "")]),
    [originalImportedData],
  );
  const [olxLive, setOlxLive] = React.useState(false);
  const olxLiveRef = React.useRef(false);
  const [olxPcOnline, setOlxPcOnline] = React.useState<boolean | null>(null);
  const [detailStatus, setDetailStatus] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [searchReport, setSearchReport] = React.useState<{
    live: boolean;
    source: string;
    scrapedAt: string;
    catalogAt: string;
    totalOnSource: number;
    sources: Array<{
      portal: string;
      live: boolean;
      source: string;
      scrapedAt: string;
      catalogAt?: string;
      count: number;
      totalOnSource?: number;
      note?: string;
    }>;
  } | null>(null);
  const [loadingNow, setLoadingNow] = React.useState(() => Date.now());
  const [isDarkMode, setIsDarkMode] = React.useState(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);
  const wsRef = React.useRef<WebSocket | null>(null);
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [streamLogs, setStreamLogs] = React.useState<string[]>([]);
  const [wsConnected, setWsConnected] = React.useState(false);
  const [importError, setImportError] = React.useState<string | null>(null);
  const [loadingStats, setLoadingStats] = React.useState({
    carsFound: 0,
    isCollecting: true,
    startTime: null as number | null,
  });
  const [sortBy, setSortBy] = React.useState<SortOption>("none");
  const [sortDirection, setSortDirection] =
    React.useState<SortDirection>("asc");
  const [filters, setFilters] = React.useState({
    cidade: "belo-horizonte",
    cidadeUf: "mg-belo-horizonte",
    cidadeMl: "belo-horizonte-minas-gerais",
    cidadeCodigo: "2700",
    anoMin: "2014",
    anoMax: String(new Date().getFullYear()),
    precoMin: "0",
    precoMax: "",
    kmMin: "",
    kmMax: "",
    marca: "",
    modelo: "",
    carroceria: "",
    historico: false,
    vistoriado: false,
    combustivel: "",
    portas: "",
    transmissao: "",
    cor: "",
    motor: "",
    direcao: "",
    tracao: "",
    aceita_troca: false,
    blindado: false,
    versao: "",
    tipo_veiculo: "",
    situacao: "",
    captureDetails: false,
    manualCaptcha: false,
  });

  const [selectedSites, setSelectedSites] = React.useState<string[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [modelSuggestions, setModelSuggestions] = React.useState<string[]>([]);
  const [showModelSuggestions, setShowModelSuggestions] = React.useState(false);

  // Preference ranking state
  const [preferenceRanking, setPreferenceRanking] =
    React.useState<PreferenceRanking>(() => loadRankingFromStorage());
  const [bestCarId, setBestCarId] = React.useState<string | null>(null);
  const [scoredCars, setScoredCars] = React.useState<ScoredCar[]>([]);

  // Track current image index for each car with multiple photos
  const [imageIndexByCarId, setImageIndexByCarId] = React.useState<
    Record<string, number>
  >({});

  // Modal state for car details
  const [selectedCarForDetails, setSelectedCarForDetails] = React.useState<
    CarData | null
  >(null);

  // API base (set at build time via VITE_API_BASE_URL). If empty, uses relative path.
  const API_BASE = ((import.meta.env as any).VITE_API_BASE_URL || "").trim();
  const getApiUrl = (path: string) => {
    const base = API_BASE.replace(/\/$/, "");
    if (!base) return path.startsWith("/") ? path : `/${path}`;
    return path.startsWith("/") ? `${base}${path}` : `${base}/${path}`;
  };

  // Build payload for scraping API, omitting empty optional fields
  const buildFiltersPayload = () => {
    const payload: any = {
      cidade: filters.cidade,
      cidadeUf: filters.cidadeUf,
      cidadeMl: filters.cidadeMl,
      cidadeCodigo: filters.cidadeCodigo,
      anoMin: filters.anoMin,
      anoMax: filters.anoMax,
      precoMin: filters.precoMin,
      precoMax: filters.precoMax,
      marca: filters.marca,
      modelo: filters.modelo,
      carroceria: filters.carroceria,
      historico: filters.historico,
      vistoriado: filters.vistoriado,
      combustivel: filters.combustivel,
      portas: filters.portas,
      transmissao: filters.transmissao,
      cor: filters.cor,
      motor: filters.motor,
      direcao: filters.direcao,
      tracao: filters.tracao,
      aceita_troca: filters.aceita_troca,
      blindado: filters.blindado,
      versao: filters.versao,
      tipo_veiculo: filters.tipo_veiculo,
      situacao: filters.situacao,
      captureDetails: filters.captureDetails,
      manualCaptcha: filters.manualCaptcha,
      forbiddenWords: forbiddenWords,
      portals: selectedSites,
      olxLive: olxLiveRef.current,
      zenrowsApiKey:
        zenrowsKey && zenrowsKey.trim() ? zenrowsKey.trim() : undefined,
    };

    // Only include km filters if user provided values
    if (filters.kmMin && filters.kmMin.toString().trim() !== "")
      payload.kmMin = filters.kmMin;
    if (filters.kmMax && filters.kmMax.toString().trim() !== "")
      payload.kmMax = filters.kmMax;

    return payload;
  };

  // user settings and tags
  const [forbiddenWords, setForbiddenWords] = React.useState<string[]>([]);
  const [forbiddenInput, setForbiddenInput] = React.useState<string>("");
  const [ignoreForbidden, setIgnoreForbidden] = React.useState<boolean>(true);
  const [userTags, setUserTags] = React.useState<string[]>([]);
  const [zenrowsKey, setZenrowsKey] = React.useState<string>("");
  const [compareSet, setCompareSet] = React.useState<Record<string, boolean>>(
    {},
  );
  const [showCompareSheet, setShowCompareSheet] = React.useState(false);

  // metadata store: { [carId]: { likes, dislikes, tags } }
  const metaRef = React.useRef<
    Record<
      string,
      { likes: number; dislikes: number; tags: string[]; _last?: string }
    >
  >({});

  const settingsHydrated = React.useRef(false);
  const skipSettingsPersist = React.useRef(true);
  const skipThemePersist = React.useRef(true);

  React.useEffect(() => {
    try {
      const s = localStorage.getItem(STORAGE_META_KEY);
      if (s) metaRef.current = JSON.parse(s);
    } catch (e) {}
    try {
      const s2 = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (s2) {
        const parsed = JSON.parse(s2);
        if (Array.isArray(parsed.forbiddenWords))
          setForbiddenWords(parsed.forbiddenWords);
        if (Array.isArray(parsed.userTags)) setUserTags(parsed.userTags);
        if (typeof parsed.ignoreForbidden === "boolean")
          setIgnoreForbidden(parsed.ignoreForbidden);
        if (Array.isArray(parsed.selectedSites))
          setSelectedSites(parsed.selectedSites);
        if (typeof parsed.zenrowsKey === "string")
          setZenrowsKey(parsed.zenrowsKey);
      }
    } catch (e) {}

    // initialize forbiddenInput from loaded forbiddenWords
    setForbiddenInput(
      (prev) =>
        prev ||
        (localStorage.getItem(STORAGE_SETTINGS_KEY)
          ? (() => {
              try {
                const parsed = JSON.parse(
                  localStorage.getItem(STORAGE_SETTINGS_KEY) || "{}",
                );
                if (Array.isArray(parsed.forbiddenWords))
                  return parsed.forbiddenWords.join(", ");
              } catch (e) {}
              return "";
            })()
          : ""),
    );
    settingsHydrated.current = true;
  }, []);

  const persistMeta = () => {
    try {
      localStorage.setItem(STORAGE_META_KEY, JSON.stringify(metaRef.current));
    } catch (e) {}
  };
  const persistSettings = () => {
    try {
      localStorage.setItem(
        STORAGE_SETTINGS_KEY,
        JSON.stringify({
          forbiddenWords,
          userTags,
          ignoreForbidden,
          selectedSites,
          zenrowsKey,
        }),
      );
    } catch (e) {}
  };

  React.useEffect(() => {
    const dark = localStorage.getItem("mc:theme") === "dark";
    setIsDarkMode(dark);
    document.documentElement.classList.toggle("dark", dark);
  }, []);

  React.useEffect(() => {
    if (skipThemePersist.current) {
      skipThemePersist.current = false;
      return;
    }
    document.documentElement.classList.toggle("dark", isDarkMode);
    localStorage.setItem("mc:theme", isDarkMode ? "dark" : "light");
  }, [isDarkMode]);

  React.useEffect(() => {
    if (!isLoading) return;
    setLoadingNow(Date.now());
    const timer = window.setInterval(() => setLoadingNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isLoading]);

  React.useEffect(() => {
    if (skipSettingsPersist.current) {
      skipSettingsPersist.current = false;
      return;
    }
    if (!settingsHydrated.current) return;
    persistSettings();
  }, [forbiddenWords, userTags, ignoreForbidden, selectedSites, zenrowsKey]);

  // Handle preference ranking changes
  const handlePreferenceRankingChange = (ranking: PreferenceRanking) => {
    setPreferenceRanking(ranking);
    saveRankingToStorage(ranking);
    // Recalculate best car if we have results
    if (carListings.length > 0) {
      const scored = scoreAndRankCars(carListings, ranking);
      setScoredCars(scored);
      if (scored.length > 0) {
        setBestCarId(scored[0].id);
      }
    }
  };

  // Calculate scores whenever car listings change
  React.useEffect(() => {
    if (carListings.length === 0) {
      setScoredCars([]);
      setBestCarId(null);
      return;
    }
    const scored = scoreAndRankCars(carListings, preferenceRanking);
    setScoredCars(scored);
    setBestCarId(scored[0]?.id ?? null);
  }, [carListings, preferenceRanking]);

  const applyMetaToCar = (car: CarData): CarData => {
    const meta = metaRef.current[car.id];
    return {
      ...car,
      likes: meta?.likes ?? car.likes ?? 0,
      dislikes: meta?.dislikes ?? car.dislikes ?? 0,
      tags: meta?.tags ?? car.tags ?? [],
    };
  };

  // helper to deduplicate cars by ID (safety measure)
  const deduplicateCars = (cars: CarData[]): CarData[] => {
    const seen = new Set<string>();
    return cars.filter((car) => {
      if (seen.has(car.id)) return false;
      seen.add(car.id);
      return true;
    });
  };

  // helper to always set listings with metadata applied
  const setListingsWithMeta = (
    next: CarData[] | ((prev: CarData[]) => CarData[]),
  ) => {
    if (typeof next === "function") {
      setCarListings((prev) => {
        const computed = (next as any)(prev) as CarData[];
        const deduplicated = deduplicateCars(computed);
        return deduplicated.map(applyMetaToCar);
      });
    } else {
      const deduplicated = deduplicateCars(next as CarData[]);
      setCarListings(deduplicated.map(applyMetaToCar));
    }
  };

  const STORAGE_ARCHIVE_KEY = "mc:car-archive:v1";
  const archivedRef = React.useRef<Record<string, CarData>>({});
  const [archiveVersion, setArchiveVersion] = React.useState(0);
  const [activeTab, setActiveTab] = React.useState<
    "all" | "liked" | "disliked"
  >("all");

  const displayedListings = React.useMemo(() => {
    let listings: CarData[];

    if (activeTab === "all") {
      listings = scoredCars.length > 0 ? scoredCars : carListings;
    } else {
      const archived = Object.values(archivedRef.current || {});
      listings = archived
        .filter((car) =>
          activeTab === "liked"
            ? (metaRef.current[car.id]?.likes || 0) > 0
            : (metaRef.current[car.id]?.dislikes || 0) > 0,
        )
        .map((car) => applyMetaToCar(car))
        .sort((a, b) => {
          const aCount = metaRef.current[a.id]?.[activeTab === "liked" ? "likes" : "dislikes"] || 0;
          const bCount = metaRef.current[b.id]?.[activeTab === "liked" ? "likes" : "dislikes"] || 0;
          return bCount - aCount;
        });
    }

    return sortCarListings(listings, sortBy, sortDirection);
  }, [carListings, scoredCars, activeTab, archiveVersion, sortBy, sortDirection]);

  const persistArchived = () => {
    try {
      localStorage.setItem(
        STORAGE_ARCHIVE_KEY,
        JSON.stringify(archivedRef.current),
      );
    } catch (e) {}
  };
  const loadArchived = () => {
    try {
      const s = localStorage.getItem(STORAGE_ARCHIVE_KEY);
      if (s) archivedRef.current = JSON.parse(s);
    } catch (e) {}
  };
  React.useEffect(() => {
    loadArchived();
  }, []);

  const getCarById = (id: string): CarData | null => {
    const found =
      carListings.find((c) => c.id === id) ||
      originalImportedData.find((c) => c.id === id) ||
      archivedRef.current[id];
    return found || null;
  };

  const archiveCar = (car: CarData | null) => {
    if (!car) return;
    archivedRef.current[car.id] = car;
    persistArchived();
    setArchiveVersion((v) => v + 1);
    // remove from active listings
    setListingsWithMeta((prev) => prev.filter((c) => c.id !== car.id));
  };

  const unarchiveCar = (id: string) => {
    const car = archivedRef.current[id] || getCarById(id);
    if (archivedRef.current[id]) {
      delete archivedRef.current[id];
      persistArchived();
      setArchiveVersion((v) => v + 1);
    }
    if (!car) return;
    setListingsWithMeta((prev) => {
      if (prev.some((item) => item.id === id)) {
        return prev.map((item) => (item.id === id ? applyMetaToCar(item) : item));
      }
      return [...prev, applyMetaToCar(car)];
    });
  };

  const updateCarMeta = (
    id: string,
    updater: (m: {
      likes: number;
      dislikes: number;
      tags: string[];
      _last?: string;
    }) => void,
  ) => {
    const cur = metaRef.current[id] || { likes: 0, dislikes: 0, tags: [] };
    updater(cur);
    metaRef.current[id] = cur;
    persistMeta();
    setListingsWithMeta((prev) =>
      prev.map((c) => (c.id === id ? applyMetaToCar({ ...c }) : c)),
    );
  };

  const voteIsCleared = (m: { likes: number; dislikes: number }) =>
    (m.likes || 0) === 0 && (m.dislikes || 0) === 0;

  const toggleLike = (id: string) => {
    let restore = false;
    updateCarMeta(id, (m) => {
      if (m._last === "like") {
        m.likes = Math.max(0, m.likes - 1);
        m._last = undefined;
      } else {
        m.likes = (m.likes || 0) + 1;
        if (m._last === "dislike") m.dislikes = Math.max(0, m.dislikes - 1);
        m._last = "like";
      }
      restore = voteIsCleared(m);
    });
    if (restore) unarchiveCar(id);
    else archiveCar(getCarById(id));
  };
  const toggleDislike = (id: string) => {
    let restore = false;
    updateCarMeta(id, (m) => {
      if (m._last === "dislike") {
        m.dislikes = Math.max(0, m.dislikes - 1);
        m._last = undefined;
      } else {
        m.dislikes = (m.dislikes || 0) + 1;
        if (m._last === "like") m.likes = Math.max(0, m.likes - 1);
        m._last = "dislike";
      }
      restore = voteIsCleared(m);
    });
    if (restore) unarchiveCar(id);
    else archiveCar(getCarById(id));
  };

  const addTagToCar = (id: string, tag: string) => {
    updateCarMeta(id, (m) => {
      if (!m.tags) m.tags = [];
      if (!m.tags.includes(tag)) m.tags.push(tag);
    });
  };
  const removeTagFromCar = (id: string, tag: string) => {
    updateCarMeta(id, (m) => {
      m.tags = (m.tags || []).filter((t) => t !== tag);
    });
  };

  const addUserTag = (tag: string) => {
    const t = tag.trim();
    if (!t) return;
    if (!userTags.includes(t)) setUserTags((p) => [...p, t]);
  };

  const setForbiddenFromString = (s: string) => {
    const parts = s
      .split(/[\n,;]+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    setForbiddenWords(parts);
  };

  const getCarImages = (car: CarData): string[] => {
    if (car.imagens && car.imagens.length > 0) {
      return car.imagens;
    }
    return [car.imagem];
  };

  const getCurrentCarImage = (car: CarData): string => {
    const images = getCarImages(car);
    const currentIndex = imageIndexByCarId[car.id] || 0;
    const safeIndex = Math.min(currentIndex, images.length - 1);
    const imageUrl = images[safeIndex];
    return imageUrl || "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop";
  };

  const getImageSrc = (imageUrl: string): string => {
    try {
      const parsedUrl = new URL(imageUrl);
      if (parsedUrl.hostname === "img.olx.com.br" && parsedUrl.protocol === "https:") {
        return getApiUrl(`/api/image-proxy?url=${encodeURIComponent(imageUrl)}`);
      }
    } catch {
      return "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop";
    }
    return imageUrl;
  };

  const nextImage = (carId: string, totalImages: number) => {
    const current = imageIndexByCarId[carId] || 0;
    const next = (current + 1) % totalImages;
    setImageIndexByCarId((prev) => ({ ...prev, [carId]: next }));
  };

  const prevImage = (carId: string, totalImages: number) => {
    const current = imageIndexByCarId[carId] || 0;
    const prevIndex = (current - 1 + totalImages) % totalImages;
    setImageIndexByCarId((prev) => ({ ...prev, [carId]: prevIndex }));
  };

  // Keep the raw input (with commas) in sync with the parsed array only when input is empty
  React.useEffect(() => {
    if (!forbiddenInput || forbiddenInput.trim() === "") {
      setForbiddenInput(forbiddenWords.join(", "));
    }
  }, [forbiddenWords, forbiddenInput]);

  // Model suggestions: update suggestions when brand changes
  React.useEffect(() => {
    const brandKey = (filters.marca || "").trim().toLowerCase();
    if (!brandKey) {
      setModelSuggestions([]);
      setShowModelSuggestions(false);
      return;
    }
    const opts = MODEL_OPTIONS[brandKey] || [];
    setModelSuggestions(opts);
  }, [filters.marca]);

  const onModelInputChange = (value: string) => {
    setFilters((p) => ({ ...p, modelo: value }));
    // filter suggestions
    const q = value.trim().toLowerCase();
    const brandKey = (filters.marca || "").trim().toLowerCase();
    const opts = MODEL_OPTIONS[brandKey] || [];
    const filtered = q ? opts.filter((m) => m.toLowerCase().includes(q)) : opts;
    setModelSuggestions(filtered.slice(0, 50));
    setShowModelSuggestions(true);
  };

  const onSelectModelSuggestion = (model: string) => {
    setFilters((p) => ({ ...p, modelo: model }));
    setShowModelSuggestions(false);
    setModelSuggestions([]);
  };

  // Helper to test forbidden words; prefer parsed array, but fall back to raw input parsing
  const forbiddenTerms = (car: CarData): string[] => {
    const captured = Array.isArray(car.palavrasProibidas)
      ? car.palavrasProibidas
      : [];
    return captured.map((word) => String(word || "").trim()).filter((word) => word && word !== "[]");
  };

  const hasForbidden = (car: CarData) => {
    if (!ignoreForbidden) return false;

    const parseRaw = (s: string) =>
      (s || "")
        .split(/[\n,;]+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0);

    const effective =
      forbiddenWords && forbiddenWords.length > 0
        ? forbiddenWords
        : parseRaw(forbiddenInput);
    if (!effective || effective.length === 0) return false;

    const title = (car.nome || "").toLowerCase();
    const description = (car.descricao || "").toLowerCase();
    const captured = forbiddenTerms(car).join(" ").toLowerCase();

    return effective.some((w) => {
      const wordLower = w.toLowerCase();
      return (
        title.includes(wordLower) ||
        description.includes(wordLower) ||
        captured.includes(wordLower)
      );
    });
  };

  // Helper function to extract numeric value for sorting
  function extractNumericValue(value: unknown): number {
    if (value === null || value === undefined || value === "") return 0;
    const numbers = String(value).replace(/[^\d]/g, "");
    return numbers ? parseInt(numbers, 10) : 0;
  }

  // Sorting function
  function sortCarListings(
    cars: CarData[],
    sortBy: SortOption,
    direction: SortDirection,
  ): CarData[] {
    if (sortBy === "none") return cars;

    return [...cars].sort((a, b) => {
      let aValue: number;
      let bValue: number;

      switch (sortBy) {
        case "price":
          aValue = parseLocaleInteger(a.valor) ?? 0;
          bValue = parseLocaleInteger(b.valor) ?? 0;
          break;
        case "year":
          aValue = extractYear(a.ano) || extractYear(a.nome) || 0;
          bValue = extractYear(b.ano) || extractYear(b.nome) || 0;
          break;
        case "km":
          aValue = parseLocaleInteger(a.km) ?? 0;
          bValue = parseLocaleInteger(b.km) ?? 0;
          break;
        default:
          return 0;
      }

      if (direction === "asc") {
        return aValue - bValue;
      } else {
        return bValue - aValue;
      }
    });
  }

  React.useEffect(() => {
    if (!olxLive) return;
    let cancelled = false;
    const load = () => {
      fetch(getApiUrl("/api/olx-status"))
        .then((response) => response.json())
        .then((payload) => {
          if (!cancelled) setOlxPcOnline(Boolean(payload?.online));
        })
        .catch(() => {
          if (!cancelled) setOlxPcOnline(false);
        });
    };
    load();
    const timer = window.setInterval(load, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [olxLive]);

  const filterImportedData = (data: CarData[]) => {
    return data.filter((input) => {
      const inferred = inferFromName(input.nome);
      const car = {
        ...input,
        combustivel: input.combustivel || inferred.combustivel,
        transmissao: input.transmissao || input.cambio || inferred.transmissao,
        motor: input.motor || inferred.motor,
      };
      // Forbidden words
      if (hasForbidden(car)) return false;

      // Filter by selected capture sites
      if (selectedSites && selectedSites.length > 0) {
        if (!selectedSites.includes(car.portal)) return false;
      }

      // Filter by city/location (more flexible matching)
      if (
        filters.cidade &&
        filters.cidade.trim() &&
        !isBeloHorizonteRegion(filters.cidade)
      ) {
        if (!placeIncludes(car.localizacao, filters.cidade)) return false;
      }

      // Filter by year - extract year from multiple sources
      const carYear = extractYear(car.ano) || extractYear(car.nome) || 0;

      // Apply year filtering if we have valid years and filters
      if (carYear > 0) {
        const minYear = parseLocaleInteger(filters.anoMin) ?? 0;
        const maxYear = parseLocaleInteger(filters.anoMax) ?? 9999;

        if (carYear < minYear || carYear > maxYear) return false;
      }

      // Filter by price - always apply if prices are set
      if (filters.precoMin || filters.precoMax) {
        const carPrice = parseLocaleInteger(car.valor);
        if (carPrice !== null) {
          const minPrice = parseLocaleInteger(filters.precoMin) ?? 0;
          const maxPrice = filters.precoMax?.toString().trim()
            ? parseLocaleInteger(filters.precoMax) ?? Infinity
            : Infinity;
          if (carPrice < minPrice || carPrice > maxPrice) return false;
        }
      }

      // Filter by mileage (only apply if user set min/max)
      const kmMinSpecified =
        filters.kmMin && filters.kmMin.toString().trim() !== "";
      const kmMaxSpecified =
        filters.kmMax && filters.kmMax.toString().trim() !== "";
      if (kmMinSpecified || kmMaxSpecified) {
        const carKm = parseLocaleInteger(car.km);
        if (carKm !== null) {
          const minKm = kmMinSpecified
            ? parseLocaleInteger(filters.kmMin) ?? 0
            : 0;
          const maxKm = kmMaxSpecified
            ? parseLocaleInteger(filters.kmMax) ?? Infinity
            : Infinity;
          if (carKm < minKm || carKm > maxKm) return false;
        }
      }

      // Filter by brand (only if provided)
      if (filters.marca && filters.marca.trim()) {
        const brandMatch = car.nome
          .toLowerCase()
          .includes(filters.marca.toLowerCase());
        if (!brandMatch) return false;
      }

      if (filters.modelo && filters.modelo.trim()) {
        const modelMatch = car.nome
          .toLowerCase()
          .includes(filters.modelo.toLowerCase());
        if (!modelMatch) return false;
      }

      // Filter by body type (only if provided)
      if (filters.carroceria && filters.carroceria.trim()) {
        const bodyMatch = `${car.carroceria || ""} ${car.nome}`
          .toLowerCase()
          .includes(filters.carroceria.toLowerCase());
        if (!bodyMatch) return false;
      }

      // Filter by combustível
      if (filters.combustivel && filters.combustivel.trim()) {
        const carFuel = (car.combustivel || "").toLowerCase().trim();
        const filterFuel = filters.combustivel.toLowerCase().trim();
        if (!carFuel || carFuel !== filterFuel) return false;
      }

      // Filter by portas
      if (filters.portas && filters.portas.trim()) {
        const carDoors = (car.portas || "").toLowerCase().trim();
        const filterDoors = filters.portas.toLowerCase().trim();
        if (!carDoors || carDoors !== filterDoors) return false;
      }

      // Filter by transmissão
      if (filters.transmissao && filters.transmissao.trim()) {
        const carTransmission = (car.transmissao || "").toLowerCase().trim();
        const filterTransmission = filters.transmissao.toLowerCase().trim();
        if (!carTransmission || carTransmission !== filterTransmission)
          return false;
      }

      // Filter by cor
      if (filters.cor && filters.cor.trim()) {
        const carColor = (car.cor || "").toLowerCase().trim();
        const filterColor = filters.cor.toLowerCase().trim();
        if (!carColor || carColor !== filterColor) return false;
      }

      // Filter by motor
      if (filters.motor && filters.motor.trim()) {
        const carEngine = (car.motor || "").toLowerCase().trim();
        const filterEngine = filters.motor.toLowerCase().trim();
        if (!carEngine || carEngine !== filterEngine) return false;
      }

      // Filter by direção
      if (filters.direcao && filters.direcao.trim()) {
        const carSteering = (car.direcao || "").toLowerCase().trim();
        const filterSteering = filters.direcao.toLowerCase().trim();
        if (!carSteering || carSteering !== filterSteering) return false;
      }

      // Filter by controle de tração
      if (filters.tracao && filters.tracao.trim()) {
        const carTraction = (car.tracao || "").toLowerCase().trim();
        const filterTraction = filters.tracao.toLowerCase().trim();
        if (!carTraction || carTraction !== filterTraction) return false;
      }

      // Filter by versão
      if (filters.versao && filters.versao.trim()) {
        const carVersion = (car.versao || "").toLowerCase().trim();
        const filterVersion = filters.versao.toLowerCase().trim();
        if (!carVersion || carVersion !== filterVersion) return false;
      }

      // Filter by tipo de veículo
      if (filters.tipo_veiculo && filters.tipo_veiculo.trim()) {
        const carVehicleType = (car.tipo_veiculo || "").toLowerCase().trim();
        const filterVehicleType = filters.tipo_veiculo.toLowerCase().trim();
        if (!carVehicleType || carVehicleType !== filterVehicleType)
          return false;
      }

      // Filter by situação
      if (filters.situacao && filters.situacao.trim()) {
        const carSituacao = (car.situacao || "").toLowerCase().trim();
        const filterSituacao = filters.situacao.toLowerCase().trim();
        if (!carSituacao || carSituacao !== filterSituacao) return false;
      }

      // Filter by aceita troca
      if (filters.aceita_troca) {
        if (!car.aceita_troca) return false;
      }

      // Filter by blindado
      if (filters.blindado) {
        if (!car.blindado) return false;
      }

      // Filter by histórico veicular
      if (filters.historico) {
        if (!car.historico) return false;
      }

      // Filter by vistoriado
      if (filters.vistoriado) {
        if (!car.vistoriado) return false;
      }

      return true;
    });
  };

  const loadOlxDetails = async (cars: CarData[], captureDetails: boolean) => {
    if (!captureDetails) return;
    const targets = cars.filter((car) => car.portal === "OLX" && car.link.includes("olx.com.br")).slice(0, 24);
    if (!targets.length) return;
    if (!olxLiveRef.current) {
      setDetailStatus("Detalhes da OLX indisponíveis: marque OLX ao vivo com o PC ligado.");
      return;
    }
    setDetailStatus("Buscando a descrição e os dados de cada anúncio OLX no PC...");
    for (const car of targets) {
      try {
        const response = await fetch(getApiUrl("/api/olx-detail"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: car.link }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          setDetailStatus(payload.message || "Detalhes da OLX indisponíveis.");
          if (response.status === 503 || response.status === 409) return;
          continue;
        }
        setListingsWithMeta((prev) => prev.map((item) => (item.id === car.id ? applyOlxDetail(item, payload) : item)));
      } catch {
        setDetailStatus("Detalhes da OLX indisponíveis: o PC não respondeu.");
        return;
      }
    }
    setDetailStatus("Descrições e detalhes da OLX carregados.");
  };

  const handleSearch = async () => {
    // Validate portal requirements first
    const validation = validatePortalRequirements();
    if (!validation.valid) {
      setImportError(validation.message || "Requisitos de portal não atendidos");
      return;
    }

    setIsLoading(true);
    setImportError(null);
    setLoadingStats({ carsFound: 0, isCollecting: true, startTime: Date.now() });

    const filters = buildFiltersPayload();
    setStreamLogs([
      "🚀 Iniciando busca de carros...",
      `📍 Localização: ${filters.cidade || "Todas"}`,
      `💰 Preço: R$ ${filters.precoMin || "0"} - R$ ${filters.precoMax || "Sem limite"}`,
      `📅 Ano: ${filters.anoMin || "Qualquer"} - ${filters.anoMax || "Qualquer"}`,
      `🛣️ KM: ${filters.kmMin || "0"} - ${filters.kmMax || "Sem limite"}`,
      `🌐 Portais: ${(selectedSites || []).join(", ") || "Todos"}`,
      "⏳ Aguardando resposta do servidor..."
    ]);

    // If we have imported data, filter it instead of scraping new data
    if (originalImportedData.length > 0) {
      setSearchReport({
        live: false,
        source: "imported",
        scrapedAt: "",
        catalogAt: "",
        totalOnSource: originalImportedData.length,
        sources: [{
          portal: "Planilha importada",
          live: false,
          source: "imported",
          scrapedAt: "",
          count: originalImportedData.length,
          note: "Planilha importada neste navegador. Esta lista não veio de uma busca ao vivo.",
        }],
      });
      setStreamLogs((s) => [
        ...s,
        `📂 Filtrando ${originalImportedData.length} carros importados...`,
        "🔍 Aplicando filtros..."
      ]);
      setTimeout(() => {
        const filteredData =
          filterImportedData(originalImportedData).map(applyMetaToCar);
        const sortedData = sortCarListings(filteredData, sortBy, sortDirection);
        setListingsWithMeta(sortedData);
        setIsLoading(false);
        setLoadingStats({ carsFound: sortedData.length, isCollecting: false, startTime: null });
        setStreamLogs((s) => [...s, `✨ Filtragem concluída! ${sortedData.length} carros encontrados.`]);
      }, 500); // Shorter delay for filtering
      return;
    }

    // Choose mode: always use direct POST for Cloudflare Tunnel compatibility
    // Worker mode requires additional Durable Object setup and is not needed when using Tunnel
    const preferWorker = false; // Disabled for Tunnel deployment

    setIsLoading(true);
    setImportError(null);
    setListingsWithMeta([]);
    setStreamLogs([]);
    setSearchReport(null);
    setDetailStatus(null);
    setSessionId(null);

    if (!preferWorker) {
      // Dev: direct POST (non-stream) for reliability
      try {
        // Create a new AbortController for this request
        abortControllerRef.current = new AbortController();
        setStreamLogs((s) => [...s, "📡 Enviando requisição ao servidor..."]);

        const res = await fetch(getApiUrl("/api/scraping") + "?stream=1", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify(buildFiltersPayload()),
          signal: abortControllerRef.current.signal,
        });
        if (!res.ok) throw new Error(await res.text());
        if (!res.body) throw new Error("Servidor não forneceu o fluxo do scraping.");
        setStreamLogs((s) => [...s, "✅ Scraper iniciado; acompanhando a execução..."]);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let completedItems: any[] | null = null;
        let processError = "";
        const seenLinks = new Set<string>();
        const handleEvent = (block: string) => {
          const event = block.match(/^event: (.+)$/m)?.[1];
          const payload = block.match(/^data: (.*)$/m)?.[1] || "";
          if (event === "log") {
            setStreamLogs((s) => [...s, payload]);
            if (payload.includes("[ERRO]")) processError = payload;
          } else if (event === "item") {
            let car: any;
            try {
              car = JSON.parse(payload);
            } catch {
              return;
            }
            const mapped: CarData = {
              id: `scraped-live-${Date.now()}-${Math.random().toString(36).slice(2)}`,
              nome: car["Nome do Carro"] || car.nome || "",
              valor: car["Valor"] || car.valor || "",
              km: car["KM"] || car.km || "",
              localizacao: car["Localização"] || car.localizacao || "",
              portal: car["Portal"] || car.portal || "",
              link: car["Link"] || car.link || "",
              imagem: car["Imagem"] || car.imagem || "",
              ano: car["Ano"] || car.ano || undefined,
              info: car["Info"] || car.info || undefined,
              potenciaMotor: car["Potência do Motor"] || car.potenciaMotor || undefined,
              portas: car["Portas"] || car.portas || undefined,
              direcao: car["Direção"] || car.direcao || undefined,
              cambio: car["Câmbio"] || car.cambio || undefined,
              tipoDirecao: car["Tipo de Direção"] || car.tipoDirecao || undefined,
              combustivel: car["Combustível"] || car.combustivel || undefined,
              descricao: car["Descrição"] || car.descricao || undefined,
              palavrasProibidas: car["Palavras Proibidas"] || car.palavrasProibidas || [],
              likes: 0,
              dislikes: 0,
              tags: [],
            };
            if (mapped.nome && mapped.valor && mapped.link && filterImportedData([mapped]).length && !seenLinks.has(mapped.link)) {
              seenLinks.add(mapped.link);
              setListingsWithMeta((previous) => {
                return sortCarListings([...previous, applyMetaToCar(mapped)], sortBy, sortDirection);
              });
              setLoadingStats((s) => ({ ...s, carsFound: s.carsFound + 1 }));
            }
          } else if (event === "error") {
            processError = payload;
            setStreamLogs((s) => [...s, `❌ ${payload}`]);
          } else if (event === "meta" || event === "done") {
            const parsed = JSON.parse(payload);
            const cars = Array.isArray(parsed) ? parsed : parsed.cars || parsed.data || [];
            if (event === "done") completedItems = cars;
            if (!Array.isArray(parsed)) setSearchReport(readSearchReport(parsed, cars));
          } else if (event === "process_exit" && completedItems === null) {
            processError ||= `O processo terminou sem resultados: ${payload}`;
          }
        };
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
          let boundary: number;
          while ((boundary = buffer.indexOf("\n\n")) !== -1) {
            handleEvent(buffer.slice(0, boundary));
            buffer = buffer.slice(boundary + 2);
          }
        }
        if (completedItems === null) throw new Error(processError || "Scraper encerrado sem concluir a busca.");
        if (completedItems.length === 0 && processError) throw new Error(processError);
        const data = { data: completedItems };
        const items = (data?.data || []) as any[];
        setStreamLogs((s) => [...s, `📦 Processando ${items.length} carros...`]);
        const timestamp = Date.now();
        const mappedArr: CarData[] = items.map((car: any, idx: number) => ({
          id: `scraped-${timestamp}-${idx}`,
          nome: car["Nome do Carro"] || car.nome || `Carro ${idx + 1}`,
          valor: car["Valor"] || car.valor || "N/A",
          km: car["KM"] || car.km || "N/A",
          localizacao: car["Localização"] || car.localizacao || "N/A",
          portal: car["Portal"] || car.portal || "Scraped",
          link: car["Link"] || car.link || "#",
          imagem:
            car["Imagem"] ||
            car.imagem ||
            "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop",
          ano: car["Ano"] || car.ano || undefined,
          info: car["Info"] || car.info || undefined,
          potenciaMotor:
            car["Potência do Motor"] || car.potenciaMotor || undefined,
          portas: car["Portas"] || car.portas || undefined,
          direcao: car["Direção"] || car.direcao || undefined,
          cambio: car["Câmbio"] || car.cambio || undefined,
          tipoDirecao: car["Tipo de Direção"] || car.tipoDirecao || undefined,
          combustivel: car["Combustível"] || car.combustivel || undefined,
          descricao: car["Descrição"] || car.descricao || undefined,
          palavrasProibidas: (car["Palavras Proibidas"] ||
            car.palavrasProibidas ||
            []) as string[],
          likes: 0,
          dislikes: 0,
          tags: [],
        }));
        const filtered = filterImportedData(mappedArr).map(applyMetaToCar);
        const sorted = sortCarListings(filtered, sortBy, sortDirection);
        setListingsWithMeta(sorted);
        setLoadingStats({ carsFound: sorted.length, isCollecting: false, startTime: null });
        setStreamLogs((s) => [...s, `✨ Busca concluída! ${sorted.length} carros encontrados após filtros.`]);
        void loadOlxDetails(sorted, Boolean(filters.captureDetails));
      } catch (e: any) {
        // Don't show error if request was aborted by user
        if (e.name !== 'AbortError') {
          setImportError("Falha ao executar scraping");
          setStreamLogs((s) => [...s, `❌ Falha ao executar scraping: ${e.message}`]);
        } else {
          setStreamLogs((s) => [...s, "🛑 Busca cancelada pelo usuário"]);
        }
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Prod: try Worker-backed real-time scraping (Cloudflare Durable Object)
    try {
      const response = await fetch(getApiUrl("/api/scraping") + "?worker=1", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildFiltersPayload()),
      });

      if (!response.ok) {
        throw new Error(await response.text());
      }

      const payload = await response.json();
      if (!payload || !payload.sessionId || !payload.connectUrl) {
        throw new Error("Resposta inválida do servidor ao iniciar sessão");
      }

      setSessionId(payload.sessionId);
      let wsUrl = payload.connectUrl;
      if (wsUrl.startsWith("http://"))
        wsUrl = wsUrl.replace("http://", "ws://");
      else if (wsUrl.startsWith("https://"))
        wsUrl = wsUrl.replace("https://", "wss://");

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setStreamLogs((s) => [...s, "🔗 Conectado ao servidor de scraping"]);
      };

      ws.onmessage = (ev) => {
        try {
          const text = typeof ev.data === "string" ? ev.data : "";
          if (!text) return;
          let msg: any = null;
          try {
            msg = JSON.parse(text);
          } catch {}

          const eventName = msg && msg.event ? msg.event : null;
          const eventData =
            msg && msg.data !== undefined ? msg.data : msg || text;

          if (eventName === "item") {
            const car = eventData as any;
            setStreamLogs((s) => [...s, `✅ Carro encontrado: ${car["Nome do Carro"] || car.nome || "Sem nome"} - R$ ${car["Valor"] || car.valor || "N/A"}`]);
            const mapped: CarData = {
              id: `scraped-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              nome: car["Nome do Carro"] || car.nome || car["Nome"] || "Carro",
              valor: car["Valor"] || car.valor || car["Preço"] || "N/A",
              km: car["KM"] || car.km || "N/A",
              localizacao: car["Localização"] || car.localizacao || "N/A",
              portal: car["Portal"] || car.portal || "Scraped",
              link: car["Link"] || car.link || "#",
              imagem:
                car["Imagem"] ||
                car.imagem ||
                "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop",
              ano: car["Ano"] || car.ano || undefined,
              info: car["Info"] || car.info || undefined,
              potenciaMotor:
                car["Potência do Motor"] || car.potenciaMotor || undefined,
              portas: car["Portas"] || car.portas || undefined,
              direcao: car["Direção"] || car.direcao || undefined,
              cambio: car["Câmbio"] || car.cambio || undefined,
              tipoDirecao:
                car["Tipo de Direção"] || car.tipoDirecao || undefined,
              combustivel: car["Combustível"] || car.combustivel || undefined,
              descricao: car["Descrição"] || car.descricao || undefined,
              palavrasProibidas: (car["Palavras Proibidas"] ||
                car.palavrasProibidas ||
                []) as string[],
              likes: 0,
              dislikes: 0,
              tags: [],
            };

            // Apply the same complex filters used for imported data
            const passes = filterImportedData([mapped]);
            if (passes.length > 0) {
              setListingsWithMeta((prev) => {
                // Check if this car already exists to avoid duplicates
                const alreadyExists = prev.some((p) => p.id === mapped.id);
                if (alreadyExists) return prev;
                const updated = sortCarListings(
                  [...prev, applyMetaToCar(mapped)],
                  sortBy,
                  sortDirection,
                );
                // Update loading stats with new count
                setLoadingStats((s) => ({ ...s, carsFound: updated.length }));
                return updated;
              });
            }
          } else if (eventName === "done") {
            // 'done' event signals end of streaming - don't add again as items were streamed individually
            setStreamLogs((s) => [...s, "✨ Scraping concluído com sucesso!"]);
            setIsLoading(false);
            setLoadingStats((s) => ({ ...s, isCollecting: false }));
            try {
              ws.close();
            } catch (e) {}
          } else if (eventName === "error") {
            const errorMsg = eventData?.message || eventData || "Erro desconhecido";
            setStreamLogs((s) => [...s, `❌ Erro: ${errorMsg}`]);
            setIsLoading(false);
            setLoadingStats((s) => ({ ...s, isCollecting: false }));
          } else if (eventName === "process_exit") {
            const exitCode = eventData?.code || eventData || "desconhecido";
            setStreamLogs((s) => [...s, `⚠️ Processo encerrado com código: ${exitCode}`]);
            setIsLoading(false);
            setLoadingStats((s) => ({ ...s, isCollecting: false }));
          } else if (eventName === "log" || eventName === "message") {
            // Generic log messages from server
            const logMsg = typeof eventData === "string" ? eventData : JSON.stringify(eventData);
            setStreamLogs((s) => [...s, `📝 ${logMsg}`]);
          }
        } catch (err) {}
      };

      ws.onerror = () => {
        setImportError("Erro na conexão websocket");
        setStreamLogs((s) => [...s, "❌ Erro na conexão com o servidor"]);
        setIsLoading(false);
        setLoadingStats((s) => ({ ...s, isCollecting: false }));
      };

      ws.onclose = () => {
        setWsConnected(false);
      };
    } catch (error) {
      // Fallback: non-streaming POST
      setStreamLogs((s) => [...s, "⚠️ WebSocket não disponível, usando modo alternativo..."]);
      try {
        setStreamLogs((s) => [...s, "📡 Enviando requisição ao servidor..."]);
        const res = await fetch(getApiUrl("/api/scraping"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(buildFiltersPayload()),
        });
        if (!res.ok) throw new Error(await res.text());
        setStreamLogs((s) => [...s, "✅ Resposta recebida do servidor"]);
        const data = await res.json();
        const items = (data?.data || data?.cars || []) as any[];
        setSearchReport(readSearchReport(data, items));
        setStreamLogs((s) => [...s, `📦 Processando ${items.length} carros...`]);
        const timestamp = Date.now();
        const mappedArr: CarData[] = items.map((car: any, idx: number) => ({
          id: `scraped-fallback-${timestamp}-${idx}`,
          nome: car["Nome do Carro"] || car.nome || `Carro ${idx + 1}`,
          valor: car["Valor"] || car.valor || "N/A",
          km: car["KM"] || car.km || "N/A",
          localizacao: car["Localização"] || car.localizacao || "N/A",
          portal: car["Portal"] || car.portal || "Scraped",
          link: car["Link"] || car.link || "#",
          imagem:
            car["Imagem"] ||
            car.imagem ||
            "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop",
          ano: car["Ano"] || car.ano || undefined,
          info: car["Info"] || car.info || undefined,
          potenciaMotor:
            car["Potência do Motor"] || car.potenciaMotor || undefined,
          portas: car["Portas"] || car.portas || undefined,
          direcao: car["Direção"] || car.direcao || undefined,
          cambio: car["Câmbio"] || car.cambio || undefined,
          tipoDirecao: car["Tipo de Direção"] || car.tipoDirecao || undefined,
          combustivel: car["Combustível"] || car.combustivel || undefined,
          descricao: car["Descrição"] || car.descricao || undefined,
          palavrasProibidas: (car["Palavras Proibidas"] ||
            car.palavrasProibidas ||
            []) as string[],
          likes: 0,
          dislikes: 0,
          tags: [],
        }));
        const filtered = filterImportedData(mappedArr).map(applyMetaToCar);
        const sorted = sortCarListings(filtered, sortBy, sortDirection);
        setListingsWithMeta(sorted);
        setStreamLogs((s) => [...s, `✨ Busca concluída! ${sorted.length} carros encontrados após filtros.`]);
        void loadOlxDetails(sorted, Boolean(filters.captureDetails));
      } catch (e: any) {
        setImportError("Falha ao executar scraping");
        setStreamLogs((s) => [...s, `❌ Falha ao executar scraping: ${e.message}`]);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const stopStreaming = () => {
    // Abort the fetch request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    // Close WebSocket
    try {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    } catch (e) {}

    setIsLoading(false);
    setWsConnected(false);
    setLoadingStats((s) => ({ ...s, isCollecting: false }));
    setStreamLogs((s) => [...s, "🛑 Parada solicitada pelo usuário"]);
  };

  const handleImportExcel = () => {
    setImportError(null);
    // Better mobile compatibility
    if (fileInputRef.current) {
      // Reset the input value to allow selecting the same file again
      fileInputRef.current.value = "";

      // Use requestAnimationFrame to ensure the click happens after any state updates
      requestAnimationFrame(() => {
        fileInputRef.current?.click();
      });
    }
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setImportError(null);

    try {
      const importedCars = await parseExcelFile(file);
      setOriginalImportedData(importedCars);
      const sortedCars = sortCarListings(
        importedCars,
        sortBy,
        sortDirection,
      ).map(applyMetaToCar);
      setListingsWithMeta(sortedCars);
    } catch (error) {
      setImportError((error as Error).message);
    } finally {
      setIsLoading(false);
      // Reset file input to allow selecting the same file again
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleExport = (format: "csv" | "excel") => {
    if (carListings.length === 0) {
      setImportError("Nenhum dado para exportar. Realize uma busca primeiro.");
      return;
    }

    try {
      if (format === "csv") {
        exportToCSV(carListings);
      } else {
        exportToExcel(carListings);
      }
    } catch (error) {
      setImportError("Erro ao exportar dados: " + (error as Error).message);
    }
  };

  const getPortalColor = (portal: string) => {
    const colors: Record<string, string> = {
      OLX: "bg-purple-100 text-purple-800",
      Webmotors: "bg-blue-100 text-blue-800",
      "Mercado Livre": "bg-yellow-100 text-yellow-800",
      Localiza: "bg-red-100 text-red-800",
      Unidas: "bg-green-100 text-green-800",
      Seminovos: "bg-orange-100 text-orange-800",
    };
    return colors[portal] || "bg-gray-100 text-gray-800";
  };

  const validatePortalRequirements = (): { valid: boolean; message?: string } => {
    const filters = buildFiltersPayload();
    const selectedPortals = selectedSites || [];

    // Validate Unidas and Localiza require minimum price of 50000
    if (selectedPortals.includes("Unidas") || selectedPortals.includes("Localiza")) {
      const minPrice = parseLocaleInteger(filters.precoMin) ?? 0;
      if (minPrice < 50000) {
        return {
          valid: false,
          message: "Unidas e Localiza requerem um Preço Mínimo de R$ 50.000",
        };
      }
    }

  
    return { valid: true };
  };

  const toggleCompare = (id: string) => {
    setCompareSet((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  };

  const openCompare = () => {
    if (Object.keys(compareSet).length < 2) return;
    setShowCompareSheet(true);
  };
  const closeCompare = () => setShowCompareSheet(false);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-slate-950 dark:to-slate-900 transition-colors">
      {/* Header */}
      <header className="bg-white/95 dark:bg-slate-900/95 shadow-sm border-b backdrop-blur">
        <div className="container mx-auto px-3 sm:px-4 py-3 sm:py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 sm:space-x-3">
              <div className="p-1.5 sm:p-2 bg-blue-600 rounded-lg">
                <Car className="h-5 w-5 sm:h-6 sm:w-6 text-white" />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
                MelhorCarro
              </h1>
            </div>
            <div className="flex items-center space-x-1 sm:space-x-2">
              <label
                htmlFor="file-upload-input"
                className={`inline-flex items-center justify-center space-x-1 sm:space-x-2 px-2 sm:px-3 py-2 text-sm font-medium rounded-md border border-input bg-background hover:bg-accent hover:text-accent-foreground transition-colors ${
                  isLoading
                    ? "pointer-events-none opacity-50 cursor-not-allowed"
                    : "cursor-pointer"
                }`}
              >
                {isLoading ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-600"></div>
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Importar Excel/CSV</span>
                <span className="sm:hidden">Importar</span>
              </label>
              <Button asChild variant="outline" size="sm">
                <Link to="/ranking" className="flex items-center gap-2">
                  <Trophy className="h-4 w-4" />
                  <span>Ranking</span>
                </Link>
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setIsDarkMode((dark) => !dark)}
                aria-label={isDarkMode ? "Ativar modo claro" : "Ativar modo escuro"}
                title={isDarkMode ? "Modo claro" : "Modo escuro"}
              >
                {isDarkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={carListings.length === 0}
                    className="flex items-center space-x-1 sm:space-x-2 px-2 sm:px-3"
                  >
                    <Download className="h-4 w-4" />
                    <span className="hidden sm:inline">Exportar</span>
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onClick={() => handleExport("csv")}>
                    <Download className="h-4 w-4 mr-2" />
                    Exportar como CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleExport("excel")}>
                    <Download className="h-4 w-4 mr-2" />
                    Exportar como Excel
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        {/* Error Alert */}
        {importError && (
          <Alert className="mb-4 sm:mb-6 border-red-200 bg-red-50">
            <AlertCircle className="h-4 w-4 text-red-600" />
            <AlertDescription className="text-red-800">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <span>{importError}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0 text-red-600 hover:text-red-800 self-start sm:ml-2"
                  onClick={() => setImportError(null)}
                >
                  Fechar
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col lg:flex-row gap-4 lg:gap-8">
          {/* Filters Sidebar */}
          <div className="hidden lg:block w-80 flex-shrink-0">
            <Card className="sticky top-4 max-h-[calc(100vh-120px)] overflow-y-auto">
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center space-x-2 text-lg">
                  <Filter className="h-5 w-5" />
                  <span>Filtros de Busca</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6 pb-8">
                <div className="space-y-3">
                  <Label>Localização</Label>
                  <Input
                    placeholder="Cidade"
                    value={filters.cidade}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        ...locationFromCity(e.target.value),
                      }))
                    }
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Ano Mínimo</Label>
                    <Input
                      placeholder="2014"
                      value={filters.anoMin}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          anoMin: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Ano Máximo</Label>
                    <Input
                      placeholder="2025"
                      value={filters.anoMax}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          anoMax: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Preço Mínimo</Label>
                    <Input
                      placeholder="R$ 0"
                      value={filters.precoMin}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          precoMin: e.target.value,
                        }))
                      }
                    />
                    {(selectedSites.includes("Localiza") || selectedSites.includes("Unidas")) && (
                      <div className={`text-xs rounded p-2 ${(parseLocaleInteger(filters.precoMin) ?? 0) >= 50000 ? "bg-green-50 text-green-700 border border-green-200" : "bg-yellow-50 text-yellow-700 border border-yellow-200"}`}>
                        {(parseLocaleInteger(filters.precoMin) ?? 0) >= 50000 ? (
                          <>✅ Preço mínimo válido para Localiza/Unidas</>
                        ) : (
                          <>⚠️ Mínimo R$ 50.000 necessário para Localiza/Unidas</>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>Preço Máximo</Label>
                    <Input
                      placeholder="R$ 20.000"
                      value={filters.precoMax}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          precoMax: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>KM Mínimo</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.kmMin}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          kmMin: e.target.value,
                        }))
                      }
                    >
                      {KM_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt === ""
                            ? "Km mínimo"
                            : Number(opt).toLocaleString("pt-BR")}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label>KM Máximo</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.kmMax}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          kmMax: e.target.value,
                        }))
                      }
                    >
                      {KM_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt === ""
                            ? "Km até"
                            : Number(opt).toLocaleString("pt-BR")}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-3">
                  <Label>Marca</Label>
                  <Input
                    placeholder="Ex: Honda, Toyota..."
                    value={filters.marca}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, marca: e.target.value }))
                    }
                  />
                </div>

                <div className="space-y-3 relative">
                  <Label>Modelo</Label>
                  <Input
                    placeholder="Procure por modelo"
                    value={filters.modelo}
                    disabled={!filters.marca.trim()}
                    onChange={(e) => onModelInputChange(e.target.value)}
                    onFocus={() => {
                      if (
                        (
                          MODEL_OPTIONS[
                            (filters.marca || "").trim().toLowerCase()
                          ] || []
                        ).length > 0
                      )
                        setShowModelSuggestions(true);
                    }}
                    onBlur={() =>
                      setTimeout(() => setShowModelSuggestions(false), 150)
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        const first =
                          modelSuggestions && modelSuggestions.length
                            ? modelSuggestions[0]
                            : null;
                        if (first) onSelectModelSuggestion(first);
                        else {
                          const q = (filters.modelo || "").trim();
                          const brandKey = (filters.marca || "")
                            .trim()
                            .toLowerCase();
                          const opts = MODEL_OPTIONS[brandKey] || [];
                          const exact = opts.find(
                            (m) => m.toLowerCase() === q.toLowerCase(),
                          );
                          if (exact) onSelectModelSuggestion(exact);
                        }
                      }
                    }}
                  />

                  {showModelSuggestions &&
                    modelSuggestions &&
                    modelSuggestions.length > 0 && (
                      <ul className="absolute z-50 left-0 right-0 bg-card border rounded mt-1 max-h-56 overflow-auto">
                        {modelSuggestions.map((m) => (
                          <li
                            key={m}
                            className="p-2 hover:bg-muted cursor-pointer"
                            onMouseDown={(ev) => {
                              ev.preventDefault();
                              onSelectModelSuggestion(m);
                            }}
                          >
                            {m}
                          </li>
                        ))}
                      </ul>
                    )}
                </div>

                <div className="space-y-3">
                  <Label>Carroceria</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.carroceria}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        carroceria: e.target.value,
                      }))
                    }
                  >
                    <option value="">Todas</option>
                    <option>Buggy</option>
                    <option>Caminhão Leve</option>
                    <option>Conversível</option>
                    <option>Coupé</option>
                    <option>Hatch</option>
                    <option>Perua</option>
                    <option>Pick-up</option>
                    <option>Sedã</option>
                    <option>SUV</option>
                    <option>Van/Utilitário</option>
                  </select>
                </div>

                <div className="space-y-3">
                  <Label>Tipo de Veículo</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.tipo_veiculo}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        tipo_veiculo: e.target.value,
                      }))
                    }
                  >
                    {VEICULO_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "Todos"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <Label>Versão</Label>
                  <Input
                    placeholder="Ex: GLi, XLS, etc..."
                    value={filters.versao}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        versao: e.target.value,
                      }))
                    }
                  />
                </div>

                <div className="space-y-3">
                  <Label>Combustível</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.combustivel}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        combustivel: e.target.value,
                      }))
                    }
                  >
                    {COMBUSTIVEL_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "Todos"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <Label>Transmissão</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.transmissao}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        transmissao: e.target.value,
                      }))
                    }
                  >
                    {TRANSMISSAO_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "Todas"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <Label>Motor</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.motor}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        motor: e.target.value,
                      }))
                    }
                  >
                    {MOTOR_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "Todos"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <Label>Cor</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.cor}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        cor: e.target.value,
                      }))
                    }
                  >
                    {colorOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "Todas"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <Label>Portas</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.portas}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        portas: e.target.value,
                      }))
                    }
                  >
                    {PORTAS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "Todas"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <Label>Direção</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.direcao}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        direcao: e.target.value,
                      }))
                    }
                  >
                    {DIRECAO_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "Todas"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <Label>Controle de Tração</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.tracao}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        tracao: e.target.value,
                      }))
                    }
                  >
                    {TRACAO_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "Todas"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-3">
                  <Label>Situação</Label>
                  <select
                    className="w-full border rounded p-2 text-sm bg-background"
                    value={filters.situacao}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        situacao: e.target.value,
                      }))
                    }
                  >
                    {SITUACAO_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt || "Todas"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="historico"
                    checked={filters.historico}
                    onCheckedChange={(c) =>
                      setFilters((prev) => ({
                        ...prev,
                        historico: Boolean(c),
                      }))
                    }
                  />
                  <Label htmlFor="historico">Histórico Veicular</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="vistoriado"
                    checked={filters.vistoriado}
                    onCheckedChange={(c) =>
                      setFilters((prev) => ({
                        ...prev,
                        vistoriado: Boolean(c),
                      }))
                    }
                  />
                  <Label htmlFor="vistoriado">Vistoriado</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="aceita_troca"
                    checked={filters.aceita_troca}
                    onCheckedChange={(c) =>
                      setFilters((prev) => ({
                        ...prev,
                        aceita_troca: Boolean(c),
                      }))
                    }
                  />
                  <Label htmlFor="aceita_troca">Aceita Troca</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="blindado"
                    checked={filters.blindado}
                    onCheckedChange={(c) =>
                      setFilters((prev) => ({
                        ...prev,
                        blindado: Boolean(c),
                      }))
                    }
                  />
                  <Label htmlFor="blindado">Blindado</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="captureDetails"
                    checked={filters.captureDetails}
                    onCheckedChange={(c) =>
                      setFilters((prev) => ({
                        ...prev,
                        captureDetails: Boolean(c),
                      }))
                    }
                  />
                  <Label htmlFor="captureDetails">
                    Capturar Detalhes Completos
                  </Label>
                </div>

                <div className="flex items-start space-x-2">
                  <Checkbox
                    id="manualCaptcha"
                    checked={filters.manualCaptcha}
                    onCheckedChange={(c) =>
                      setFilters((prev) => ({
                        ...prev,
                        manualCaptcha: Boolean(c),
                      }))
                    }
                  />
                  <Label htmlFor="manualCaptcha" className="leading-5">
                    Resolver CAPTCHA manualmente (abre o navegador)
                  </Label>
                </div>

                <div className="space-y-3">
                  <Label>Sites de captura</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {AVAILABLE_PORTALS.map((p) => (
                      <label
                        key={p}
                        className="flex items-center space-x-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={selectedSites.includes(p)}
                          onChange={(e) => {
                            if (e.target.checked)
                              setSelectedSites((s) =>
                                Array.from(new Set([...s, p])),
                              );
                            else
                              setSelectedSites((s) => s.filter((x) => x !== p));
                          }}
                        />
                        <span>{p}</span>
                        {(p === "Localiza" || p === "Unidas") && (
                          <span className="text-xs text-amber-600">💰 50k+</span>
                        )}
                        {p === "Webmotors" && (
                          <span className="text-xs text-blue-600">🔑 API</span>
                        )}
                      </label>
                    ))}
                  </div>
                  {(selectedSites.includes("Localiza") || selectedSites.includes("Unidas")) && (
                    <div className="bg-amber-50 border border-amber-200 rounded p-2 text-xs text-amber-800">
                      💡 Localiza e Unidas requerem Preço Mínimo ≥ R$ 50.000
                    </div>
                  )}
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      data-testid="olx-live"
                      checked={olxLive}
                      onChange={(event) => {
                        const enabled = event.target.checked;
                        olxLiveRef.current = enabled;
                        setOlxLive(enabled);
                        if (enabled && selectedSites.length > 0 && !selectedSites.includes("OLX")) {
                          setSelectedSites((sites) => Array.from(new Set([...sites, "OLX"])));
                        }
                      }}
                    />
                    <span>
                      OLX ao vivo
                      <span className="block text-xs text-slate-500">
                        {olxLive
                          ? olxPcOnline
                            ? "PC ligado. A próxima busca consulta a OLX agora."
                            : olxPcOnline === false
                              ? "PC offline. A busca usa o cache, com o horário da coleta."
                              : "Verificando o PC..."
                          : "Desligado: usa o cache coletado no PC."}
                      </span>
                    </span>
                  </label>
                </div>

                <div
                  data-orientation="horizontal"
                  role="none"
                  className="shrink-0 bg-border h-[1px] w-full"
                />

                {/* tags and forbidden words */}
                <div className="space-y-3">
                  <Label>Palavras proibidas (separadas por vírgula)</Label>
                  <textarea
                    className="w-full border rounded p-2 text-sm"
                    value={forbiddenInput}
                    onChange={(e) => setForbiddenInput(e.target.value)}
                    onBlur={() => setForbiddenFromString(forbiddenInput)}
                    placeholder="ex: seminovo, leilão, batido"
                  />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="ignoreForbidden"
                        checked={ignoreForbidden}
                        onCheckedChange={(c) => setIgnoreForbidden(Boolean(c))}
                      />
                      <Label htmlFor="ignoreForbidden">
                        Ignorar anúncios com palavras proibidas
                      </Label>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setForbiddenWords([]);
                        setForbiddenInput("");
                        setSelectedSites([]);
                      }}
                    >
                      Limpar
                    </Button>
                  </div>
                </div>

                <div className="space-y-3">
                  <Label>ZenRows API Key (opcional — pode ser usada para qualquer portal)</Label>
                  <Input
                    type="password"
                    placeholder="Chave da ZenRows para usar como proxy/renderer"
                    value={zenrowsKey}
                    onChange={(e) => setZenrowsKey(e.target.value)}
                  />
                </div>

                {(() => {
                  const validation = validatePortalRequirements();
                  return !validation.valid ? (
                    <div className="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-800">
                      <p className="font-semibold mb-1">❌ Requisitos não atendidos:</p>
                      <p>{validation.message}</p>
                    </div>
                  ) : (
                    selectedSites.length > 0 && (
                      <div className="bg-green-50 border border-green-200 rounded p-3 text-sm text-green-800">
                        <p className="font-semibold">✅ Portais validados com sucesso</p>
                      </div>
                    )
                  );
                })()}

                <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-3">
                  <Button
                    onClick={handleSearch}
                    className="w-full"
                    disabled={isLoading || !validatePortalRequirements().valid}
                  >
                    {isLoading ? (
                      <div className="flex items-center space-x-2">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                        <span>
                          {originalImportedData.length > 0
                            ? "Filtrando..."
                            : "Executando Scraping..."}
                        </span>
                      </div>
                    ) : (
                      <>
                        <Search className="h-4 w-4 mr-2" />
                        {originalImportedData.length > 0
                          ? "Buscar Carros em Dados Importados"
                          : "Executar Scraping"}
                      </>
                    )}
                  </Button>

                  {isLoading && (
                    <Button
                      variant="destructive"
                      className="mt-3 sm:mt-0 w-full sm:w-auto"
                      onClick={stopStreaming}
                    >
                      ⛔ Parar
                    </Button>
                  )}
                </div>

                <Separator className="my-6" />

                {/* Preference Ranking - Inside scrollable card */}
                {filters.captureDetails ? (
                  <div className="space-y-4">
                    <h3 className="font-semibold text-lg flex items-center gap-2">
                      🎯 Suas Preferências
                    </h3>
                  <div className="space-y-3">
                    {[
                      {
                        key: "quilometragem" as const,
                        label: "Quilometragem",
                        icon: "🛣️",
                        description: "Quanto menor, melhor",
                      },
                      {
                        key: "potenciaMotor" as const,
                        label: "Potência do Motor",
                        icon: "🏎️",
                        description: "Quanto maior, melhor",
                      },
                      {
                        key: "portas" as const,
                        label: "Portas",
                        icon: "🚪",
                        description: "Quantidade de portas",
                      },
                      {
                        key: "ano" as const,
                        label: "Ano",
                        icon: "📅",
                        description: "Quanto mais recente, melhor",
                      },
                    ].map(({ key, label, icon, description }) => (
                      <div
                        key={key}
                        className="p-3 rounded-lg border border-gray-200 bg-gray-50"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <label className="font-medium text-sm">
                            <span className="text-lg mr-2">{icon}</span>
                            {label}
                          </label>
                          <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-bold">
                            {preferenceRanking[key]}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 mb-2">
                          {description}
                        </p>
                        <div className="flex gap-1">
                          {Array.from({ length: 6 }).map((_, i) => (
                            <button
                              key={i}
                              onClick={() =>
                                handlePreferenceRankingChange({
                                  ...preferenceRanking,
                                  [key]: i,
                                })
                              }
                              className={`flex-1 py-1 text-xs font-medium rounded transition-colors ${
                                preferenceRanking[key] === i
                                  ? "bg-blue-600 text-white"
                                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                              }`}
                            >
                              {i}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                ) : (
                  <div className="p-4 rounded-lg bg-amber-50 border border-amber-200">
                    <p className="text-sm text-amber-800">
                      ✅ Marque <strong>"Capturar Detalhes Completos"</strong> para usar as preferências de ranking
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Mobile Filter Sheet */}
          <div className="lg:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" className="mb-4 w-full sm:w-auto">
                  <Filter className="h-4 w-4 mr-2" />
                  Filtros de Busca
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-full sm:w-80 max-w-sm">
                <SheetHeader>
                  <SheetTitle>Filtros de Busca</SheetTitle>
                </SheetHeader>
                <div className="space-y-4 mt-6 h-full overflow-y-auto pb-6">
                  <div className="space-y-3">
                    <Label>Localização</Label>
                    <Input
                      placeholder="Cidade"
                      value={filters.cidade}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          ...locationFromCity(e.target.value),
                        }))
                      }
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label>Ano Mínimo</Label>
                      <Input
                        placeholder="2014"
                        value={filters.anoMin}
                        onChange={(e) =>
                          setFilters((p) => ({ ...p, anoMin: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Ano Máximo</Label>
                      <Input
                        placeholder="2025"
                        value={filters.anoMax}
                        onChange={(e) =>
                          setFilters((p) => ({ ...p, anoMax: e.target.value }))
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label>Preço Mínimo</Label>
                      <Input
                        placeholder="R$ 0"
                        value={filters.precoMin}
                        onChange={(e) =>
                          setFilters((p) => ({
                            ...p,
                            precoMin: e.target.value,
                          }))
                        }
                      />
                      {(selectedSites.includes("Localiza") || selectedSites.includes("Unidas")) && (
                        <div className={`text-xs rounded p-2 ${(parseLocaleInteger(filters.precoMin) ?? 0) >= 50000 ? "bg-green-50 text-green-700 border border-green-200" : "bg-yellow-50 text-yellow-700 border border-yellow-200"}`}>
                          {(parseLocaleInteger(filters.precoMin) ?? 0) >= 50000 ? (
                            <>✅ Preço mínimo válido para Localiza/Unidas</>
                          ) : (
                            <>⚠️ Mínimo R$ 50.000 necessário para Localiza/Unidas</>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label>Preço Máximo</Label>
                      <Input
                        placeholder="R$ 20.000"
                        value={filters.precoMax}
                        onChange={(e) =>
                          setFilters((p) => ({
                            ...p,
                            precoMax: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label>KM Mínimo</Label>
                      <select
                        className="w-full border rounded p-2 text-sm bg-background"
                        value={filters.kmMin}
                        onChange={(e) =>
                          setFilters((p) => ({ ...p, kmMin: e.target.value }))
                        }
                      >
                        {KM_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt === ""
                              ? "Km mínimo"
                              : Number(opt).toLocaleString("pt-BR")}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label>KM Máximo</Label>
                      <select
                        className="w-full border rounded p-2 text-sm bg-background"
                        value={filters.kmMax}
                        onChange={(e) =>
                          setFilters((p) => ({ ...p, kmMax: e.target.value }))
                        }
                      >
                        {KM_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt === ""
                              ? "Km até"
                              : Number(opt).toLocaleString("pt-BR")}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <Label>Marca</Label>
                    <Input
                      placeholder="Ex: Honda, Toyota..."
                      value={filters.marca}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, marca: e.target.value }))
                      }
                    />
                  </div>

                  <div className="space-y-3 relative">
                    <Label>Modelo</Label>
                    <Input
                      placeholder="Procure por modelo"
                      value={filters.modelo}
                      disabled={!filters.marca.trim()}
                      onChange={(e) => onModelInputChange(e.target.value)}
                      onFocus={() => {
                        if (
                          (
                            MODEL_OPTIONS[
                              (filters.marca || "").trim().toLowerCase()
                            ] || []
                          ).length > 0
                        )
                          setShowModelSuggestions(true);
                      }}
                      onBlur={() =>
                        setTimeout(() => setShowModelSuggestions(false), 150)
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const first =
                            modelSuggestions && modelSuggestions.length
                              ? modelSuggestions[0]
                              : null;
                          if (first) onSelectModelSuggestion(first);
                          else {
                            const q = (filters.modelo || "").trim();
                            const brandKey = (filters.marca || "")
                              .trim()
                              .toLowerCase();
                            const opts = MODEL_OPTIONS[brandKey] || [];
                            const exact = opts.find(
                              (m) => m.toLowerCase() === q.toLowerCase(),
                            );
                            if (exact) onSelectModelSuggestion(exact);
                          }
                        }
                      }}
                    />
                    {showModelSuggestions &&
                      modelSuggestions &&
                      modelSuggestions.length > 0 && (
                        <ul className="absolute z-50 left-0 right-0 bg-card border rounded mt-1 max-h-56 overflow-auto">
                          {modelSuggestions.map((m) => (
                            <li
                              key={m}
                              className="p-2 hover:bg-muted cursor-pointer"
                              onMouseDown={(ev) => {
                                ev.preventDefault();
                                onSelectModelSuggestion(m);
                              }}
                            >
                              {m}
                            </li>
                          ))}
                        </ul>
                      )}
                  </div>

                  <div className="space-y-3">
                    <Label>Carroceria</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.carroceria}
                      onChange={(e) =>
                        setFilters((p) => ({
                          ...p,
                          carroceria: e.target.value,
                        }))
                      }
                    >
                      <option value="">Todas</option>
                      <option>Buggy</option>
                      <option>Caminhão Leve</option>
                      <option>Conversível</option>
                      <option>Coupé</option>
                      <option>Hatch</option>
                      <option>Perua</option>
                      <option>Pick-up</option>
                      <option>Sedã</option>
                      <option>SUV</option>
                      <option>Van/Utilitário</option>
                    </select>
                  </div>

                  <div className="space-y-3">
                    <Label>Tipo de Veículo</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.tipo_veiculo}
                      onChange={(e) =>
                        setFilters((p) => ({
                          ...p,
                          tipo_veiculo: e.target.value,
                        }))
                      }
                    >
                      {VEICULO_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || "Todos"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    <Label>Versão</Label>
                    <Input
                      placeholder="Ex: GLi, XLS, etc..."
                      value={filters.versao}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, versao: e.target.value }))
                      }
                    />
                  </div>

                  <div className="space-y-3">
                    <Label>Combustível</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.combustivel}
                      onChange={(e) =>
                        setFilters((p) => ({
                          ...p,
                          combustivel: e.target.value,
                        }))
                      }
                    >
                      {COMBUSTIVEL_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || "Todos"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    <Label>Transmissão</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.transmissao}
                      onChange={(e) =>
                        setFilters((p) => ({
                          ...p,
                          transmissao: e.target.value,
                        }))
                      }
                    >
                      {TRANSMISSAO_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || "Todas"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    <Label>Motor</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.motor}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, motor: e.target.value }))
                      }
                    >
                      {MOTOR_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || "Todos"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    <Label>Cor</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.cor}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, cor: e.target.value }))
                      }
                    >
                      {colorOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || "Todas"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    <Label>Portas</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.portas}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, portas: e.target.value }))
                      }
                    >
                      {PORTAS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || "Todas"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    <Label>Direção</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.direcao}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, direcao: e.target.value }))
                      }
                    >
                      {DIRECAO_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || "Todas"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    <Label>Controle de Tração</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.tracao}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, tracao: e.target.value }))
                      }
                    >
                      {TRACAO_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || "Todas"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    <Label>Situação</Label>
                    <select
                      className="w-full border rounded p-2 text-sm bg-background"
                      value={filters.situacao}
                      onChange={(e) =>
                        setFilters((p) => ({ ...p, situacao: e.target.value }))
                      }
                    >
                      {SITUACAO_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt || "Todas"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="historico_mobile"
                      checked={filters.historico}
                      onCheckedChange={(c) =>
                        setFilters((p) => ({ ...p, historico: Boolean(c) }))
                      }
                    />
                    <Label htmlFor="historico_mobile">Histórico Veicular</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="vistoriado_mobile"
                      checked={filters.vistoriado}
                      onCheckedChange={(c) =>
                        setFilters((p) => ({ ...p, vistoriado: Boolean(c) }))
                      }
                    />
                    <Label htmlFor="vistoriado_mobile">Vistoriado</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="aceita_troca_mobile"
                      checked={filters.aceita_troca}
                      onCheckedChange={(c) =>
                        setFilters((p) => ({ ...p, aceita_troca: Boolean(c) }))
                      }
                    />
                    <Label htmlFor="aceita_troca_mobile">Aceita Troca</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="blindado_mobile"
                      checked={filters.blindado}
                      onCheckedChange={(c) =>
                        setFilters((p) => ({ ...p, blindado: Boolean(c) }))
                      }
                    />
                    <Label htmlFor="blindado_mobile">Blindado</Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="captureDetails_mobile"
                      checked={filters.captureDetails}
                      onCheckedChange={(c) =>
                        setFilters((p) => ({
                          ...p,
                          captureDetails: Boolean(c),
                        }))
                      }
                    />
                    <Label htmlFor="captureDetails_mobile">
                      Capturar Detalhes Completos
                    </Label>
                  </div>

                  <div className="flex items-start space-x-2">
                    <Checkbox
                      id="manualCaptcha_mobile"
                      checked={filters.manualCaptcha}
                      onCheckedChange={(c) =>
                        setFilters((p) => ({
                          ...p,
                          manualCaptcha: Boolean(c),
                        }))
                      }
                    />
                    <Label htmlFor="manualCaptcha_mobile" className="leading-5">
                      Resolver CAPTCHA manualmente (abre o navegador)
                    </Label>
                  </div>

                  <div className="space-y-3">
                    <Label>Sites de captura</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {AVAILABLE_PORTALS.map((p) => (
                        <label
                          key={p}
                          className="flex items-center space-x-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={selectedSites.includes(p)}
                            onChange={(e) => {
                              if (e.target.checked)
                                setSelectedSites((s) =>
                                  Array.from(new Set([...s, p])),
                                );
                              else
                                setSelectedSites((s) =>
                                  s.filter((x) => x !== p),
                                );
                            }}
                          />
                          <span>{p}</span>
                          {(p === "Localiza" || p === "Unidas") && (
                            <span className="text-xs text-amber-600">💰 50k+</span>
                          )}
                          {p === "Webmotors" && (
                            <span className="text-xs text-blue-600">🔑 API</span>
                          )}
                        </label>
                      ))}
                    </div>
                    {(selectedSites.includes("Localiza") || selectedSites.includes("Unidas")) && (
                      <div className="bg-amber-50 border border-amber-200 rounded p-2 text-xs text-amber-800">
                        💡 Localiza e Unidas requerem Preço Mínimo ≥ R$ 50.000
                      </div>
                    )}
                    <label className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        data-testid="olx-live-mobile"
                        checked={olxLive}
                        onChange={(event) => {
                          const enabled = event.target.checked;
                          olxLiveRef.current = enabled;
                          setOlxLive(enabled);
                          if (enabled && selectedSites.length > 0 && !selectedSites.includes("OLX")) {
                            setSelectedSites((sites) => Array.from(new Set([...sites, "OLX"])));
                          }
                        }}
                      />
                      <span>
                        OLX ao vivo
                        <span className="block text-xs text-slate-500">
                          {olxLive
                            ? olxPcOnline
                              ? "PC ligado. A próxima busca consulta a OLX agora."
                              : olxPcOnline === false
                                ? "PC offline. A busca usa o cache, com o horário da coleta."
                                : "Verificando o PC..."
                            : "Desligado: usa o cache coletado no PC."}
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="space-y-3">
                  <Label>ZenRows API Key (opcional — pode ser usada para qualquer portal)</Label>
                  <Input
                    type="password"
                    placeholder="Chave da ZenRows para usar como proxy/renderer"
                    value={zenrowsKey}
                    onChange={(e) => setZenrowsKey(e.target.value)}
                  />
                </div>

                  {(() => {
                    const validation = validatePortalRequirements();
                    return !validation.valid ? (
                      <div className="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-800">
                        <p className="font-semibold mb-1">❌ Requisitos não atendidos:</p>
                        <p>{validation.message}</p>
                      </div>
                    ) : (
                      selectedSites.length > 0 && (
                        <div className="bg-green-50 border border-green-200 rounded p-3 text-sm text-green-800">
                          <p className="font-semibold">✅ Portais validados com sucesso</p>
                        </div>
                      )
                    );
                  })()}

                  <div className="space-y-3">
                    <Label>Palavras proibidas (separadas por vírgula)</Label>
                    <textarea
                      className="w-full border rounded p-2 text-sm"
                      value={forbiddenInput}
                      onChange={(e) => setForbiddenInput(e.target.value)}
                      onBlur={() => setForbiddenFromString(forbiddenInput)}
                      placeholder="ex: seminovo, leilão, batido"
                    />
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="ignoreForbiddenMobile"
                          checked={ignoreForbidden}
                          onCheckedChange={(c) =>
                            setIgnoreForbidden(Boolean(c))
                          }
                        />
                        <Label htmlFor="ignoreForbiddenMobile">
                          Ignorar anúncios com palavras proibidas
                        </Label>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => {
                          setForbiddenWords([]);
                          setForbiddenInput("");
                          setSelectedSites([]);
                        }}
                      >
                        Limpar
                      </Button>
                    </div>
                  </div>

                  {filters.captureDetails ? (
                  <div className="border-t pt-4">
                    <Label className="text-base font-semibold mb-3 block">
                      🎯 Suas Preferências
                    </Label>
                    <div className="space-y-3">
                      {[
                        {
                          key: "quilometragem" as const,
                          label: "Quilometragem",
                          icon: "🛣️",
                        },
                        { key: "potenciaMotor" as const, label: "Potência do Motor", icon: "🏎️" },
                        { key: "portas" as const, label: "Portas", icon: "🚪" },
                        { key: "ano" as const, label: "Ano", icon: "📅" },
                      ].map(({ key, label, icon }) => (
                        <div key={key} className="space-y-1">
                          <div className="flex justify-between items-center text-sm">
                            <label className="font-medium">
                              {icon} {label}
                            </label>
                            <span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-bold">
                              {preferenceRanking[key]}
                            </span>
                          </div>
                          <div className="flex gap-1">
                            {Array.from({ length: 6 }).map((_, i) => (
                              <button
                                key={i}
                                onClick={() =>
                                  handlePreferenceRankingChange({
                                    ...preferenceRanking,
                                    [key]: i,
                                  })
                                }
                                className={`flex-1 py-1 text-xs font-medium rounded transition-colors ${preferenceRanking[key] === i ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700 hover:bg-gray-300"}`}
                              >
                                {i}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  ) : (
                  <div className="border-t pt-4 p-4 rounded-lg bg-amber-50 border border-amber-200">
                    <p className="text-sm text-amber-800">
                      ✅ Marque <strong>"Capturar Detalhes Completos"</strong> para usar as preferências de ranking
                    </p>
                  </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-3">
                    <Button
                      onClick={handleSearch}
                      className="w-full"
                      disabled={isLoading || !validatePortalRequirements().valid}
                    >
                      <Search className="h-4 w-4 mr-2" />
                      {originalImportedData.length > 0
                        ? "Filtrar"
                        : "Executar Scraping"}
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>

          {/* Main Content (listings) */}
          <div className="flex-1">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex space-x-2">
                <button
                  className={`px-3 py-1 rounded ${activeTab === "all" ? "bg-blue-600 text-white" : "bg-gray-100"}`}
                  onClick={() => setActiveTab("all")}
                >
                  Todos{" "}
                  <span className="ml-1 text-sm">({carListings.length})</span>
                </button>
                <button
                  className={`px-3 py-1 rounded ${activeTab === "liked" ? "bg-green-600 text-white" : "bg-gray-100"}`}
                  onClick={() => setActiveTab("liked")}
                >
                  Curtidos{" "}
                  <span className="ml-1 text-sm">
                    (
                    {
                      Object.values(archivedRef.current).filter(
                        (c) => (metaRef.current[c.id]?.likes || 0) > 0,
                      ).length
                    }
                    )
                  </span>
                </button>
                <button
                  className={`px-3 py-1 rounded ${activeTab === "disliked" ? "bg-red-600 text-white" : "bg-gray-100"}`}
                  onClick={() => setActiveTab("disliked")}
                >
                  Descartados{" "}
                  <span className="ml-1 text-sm">
                    (
                    {
                      Object.values(archivedRef.current).filter(
                        (c) => (metaRef.current[c.id]?.dislikes || 0) > 0,
                      ).length
                    }
                    )
                  </span>
                </button>
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  variant={sortBy === "price" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSortBy("price")}
                >
                  Preço
                </Button>
                <Button
                  variant={sortBy === "year" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSortBy("year")}
                >
                  Ano
                </Button>
                <Button
                  variant={sortBy === "km" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSortBy("km")}
                >
                  KM
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setSortDirection((d) => (d === "asc" ? "desc" : "asc"))
                  }
                >
                  {sortDirection === "asc" ? "Asc" : "Desc"}
                </Button>
              </div>
            </div>
            {searchReport?.sources?.length ? (
              <div className="mb-4 space-y-1" data-testid="search-source">
                {searchReport.sources.map((source) => (
                  <p
                    key={source.portal}
                    data-testid={`source-${source.portal}`}
                    className={source.live ? "text-xs text-slate-500" : "rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"}
                  >
                    {source.live
                      ? `${source.portal} · ao vivo agora · ${formatCollectedAt(source.scrapedAt)} · ${source.count}${source.totalOnSource ? ` de ${source.totalOnSource}` : ""}`
                      : source.source === "olx-cache"
                        ? `${source.portal} · coletado ${formatCollectedAt(source.scrapedAt)} · ${source.count} anúncios. Não é uma busca ao vivo.`
                        : `${source.portal} · ${source.note || "não é uma busca ao vivo"}${source.scrapedAt ? ` · consultado ${formatCollectedAt(source.scrapedAt)}` : ""}`}
                  </p>
                ))}
              </div>
            ) : null}
            {detailStatus && (
              <p data-testid="detail-status" className="mb-4 text-sm text-slate-600">
                {detailStatus}
              </p>
            )}

            {/* Loading State with Tips */}
            {isLoading && displayedListings.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 px-4 min-h-[400px]">
                <div className="w-full max-w-md">
                  <div className="flex justify-center mb-8">
                    <div className="relative w-24 h-24">
                      <div className="absolute inset-0 rounded-full border-4 border-gray-200"></div>
                      <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-blue-600 animate-spin"></div>
                      <div className="absolute inset-3 rounded-full border-4 border-transparent border-b-blue-400 animate-spin" style={{ animationDirection: 'reverse' }}></div>
                    </div>
                  </div>

                  <h2 className="text-2xl font-bold text-center mb-2 text-gray-900">
                    🔍 Coletando Carros
                  </h2>
                  <p className="text-center text-gray-600 mb-6">
                    {loadingStats.carsFound > 0 ? (
                      <>Encontrados: <span className="font-bold text-blue-600">{loadingStats.carsFound}</span> carros</>
                    ) : (
                      <>Iniciando busca em múltiplos portais...</>
                    )}
                  </p>

                  {loadingStats.startTime && (
                    <p className="text-center text-sm text-gray-500 mb-6">
                      ⏱️ Tempo decorrido: {Math.floor((loadingNow - loadingStats.startTime) / 1000)}s
                    </p>
                  )}

                  <div className="bg-blue-50 rounded-lg p-4 mb-6 border border-blue-200">
                    <h3 className="font-semibold text-sm text-blue-900 mb-3">💡 Dicas Úteis:</h3>
                    <ul className="space-y-2 text-sm text-blue-800">
                      <li className="flex items-start gap-2">
                        <span className="flex-shrink-0 mt-1">✓</span>
                        <span>Verifique se os filtros estão corretos antes de iniciar</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="flex-shrink-0 mt-1">✓</span>
                        <span>A busca pode levar alguns minutos dependendo do portal</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="flex-shrink-0 mt-1">✓</span>
                        <span>Resultados serão filtrados pelo preço máximo definido</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="flex-shrink-0 mt-1">✓</span>
                        <span>Use o botão "Parar" para interromper a coleta</span>
                      </li>
                    </ul>
                  </div>

                  <div className="bg-amber-50 rounded-lg p-4 border border-amber-200 mb-6">
                    <h3 className="font-semibold text-sm text-amber-900 mb-2">🔄 O que está acontecendo:</h3>
                    <ul className="space-y-1 text-sm text-amber-800">
                      <li>• Varrendo múltiplos portais de vendas</li>
                      <li>• Aplicando seus filtros (preço, ano, km, etc)</li>
                      <li>• Removendo duplicatas</li>
                      <li>• Compilando resultados...</li>
                    </ul>
                  </div>

                  {/* Detailed logs section */}
                  <div className="bg-gray-900 rounded-lg p-4 border border-gray-700 font-mono text-xs">
                    <h3 className="font-semibold text-gray-300 mb-3 text-sm">📋 Log Detalhado ({streamLogs.length} eventos):</h3>
                    <div className="bg-gray-950 rounded p-3 h-48 overflow-y-auto space-y-1 scrollbar-thin scrollbar-thumb-gray-700 scrollbar-track-gray-800" ref={(el) => {
                      if (el) el.scrollTop = el.scrollHeight;
                    }}>
                      {streamLogs.length === 0 ? (
                        <div className="text-gray-500 text-center pt-20">
                          Aguardando logs...
                        </div>
                      ) : (
                        streamLogs.map((log, idx) => (
                          <div key={idx} className="text-gray-300 break-words leading-relaxed">
                            <span className="text-gray-600 mr-2">•</span>
                            <span>{log}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Empty state when no loading and no results */}
            {!isLoading && displayedListings.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 px-4">
                <p className="text-gray-500 text-lg">
                  {originalImportedData.length > 0
                    ? "Nenhum carro encontrado com os filtros selecionados"
                    : "Clique em 'Executar Scraping' para começar a busca"}
                </p>
              </div>
            )}

            {/* Results grid */}
            {displayedListings.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {displayedListings.map((car) => {
                const isBestCar = bestCarId === car.id;
                const carScore = scoredCars.find((sc) => sc.id === car.id);
                return (
                  <Card
                    key={car.id}
                    className={`overflow-hidden hover:shadow-lg transition-shadow cursor-pointer ${isBestCar ? "border-2 border-green-500 shadow-lg" : ""}`}
                    onDoubleClick={() => setSelectedCarForDetails(car)}
                  >
                    <div className="relative">
                      {(() => {
                        const images = getCarImages(car);
                        return (
                          <>
                            <img
                              key={imageIndexByCarId[car.id] || 0}
                              src={getImageSrc(getCurrentCarImage(car))}
                              alt={car.nome}
                              className="w-full h-40 sm:h-48 object-cover"
                              loading="lazy"
                              onError={(e) => {
                                const img = e.target as HTMLImageElement;
                                if (!img.src.includes("unsplash.com")) {
                                  img.src =
                                    "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop";
                                }
                              }}
                            />
                            {images.length > 1 && (
                              <>
                                <button
                                  className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-1 rounded-full transition-colors"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    prevImage(car.id, images.length);
                                  }}
                                  aria-label="Previous image"
                                >
                                  ❮
                                </button>
                                <button
                                  className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-1 rounded-full transition-colors"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    nextImage(car.id, images.length);
                                  }}
                                  aria-label="Next image"
                                >
                                  ❯
                                </button>
                                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-black/60 text-white text-xs px-2 py-1 rounded">
                                  {(imageIndexByCarId[car.id] || 0) + 1}/{images.length}
                                </div>
                              </>
                            )}
                          </>
                        );
                      })()}
                      <Badge
                        className={`absolute top-2 sm:top-3 right-2 sm:right-3 text-xs sm:text-sm ${getPortalColor(car.portal)}`}
                      >
                        {car.portal}
                      </Badge>
                      {isBestCar && (
                        <div className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-green-500 text-white px-2 py-1 rounded text-xs sm:text-sm font-semibold">
                          🏆 Melhor Match
                        </div>
                      )}
                    </div>
                    <CardContent className="p-3 sm:p-4">
                      <h3 className="font-semibold text-base sm:text-lg mb-1 text-gray-900 line-clamp-2">
                        {car.nome}
                      </h3>
                      <p className="text-xs text-gray-500 mb-2">Dê duplo clique para ver todos os detalhes</p>

                      {car.descricao && (
                        <p className="text-sm text-gray-600 mb-3 line-clamp-3 bg-gray-50 p-2 rounded">
                          {car.descricao}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex items-center space-x-3 flex-wrap">
                          <div className="flex items-center text-sm text-gray-700">
                            <DollarSign className="h-4 w-4 sm:h-5 sm:w-5 mr-1" />
                            <span className="truncate">{car.valor}</span>
                          </div>
                          <div className="flex items-center text-sm text-gray-700">
                            <Gauge className="h-3 w-3 sm:h-4 sm:w-4 mr-2" />
                            <span className="truncate">{car.km}</span>
                          </div>
                          <div className="flex items-center text-sm text-gray-700">
                            <MapPin className="h-3 w-3 sm:h-4 sm:w-4 mr-2" />
                            <span className="whitespace-normal break-words">
                              {car.localizacao}
                            </span>
                          </div>
                          {car.motor && (
                            <div className="flex items-center text-sm text-gray-700 bg-blue-50 px-2 py-1 rounded">
                              <span className="font-semibold">
                                ⚙️ Motor {car.motor}
                              </span>
                            </div>
                          )}
                          {car.portas && (
                            <div className="flex items-center text-sm text-gray-700 bg-purple-50 px-2 py-1 rounded">
                              <span className="font-semibold">
                                🚪 Portas {car.portas}
                              </span>
                            </div>
                          )}
                          {car.ano && (
                            <div className="flex items-center text-sm text-gray-700 bg-orange-50 px-2 py-1 rounded">
                              <span className="font-semibold">
                                📅 {car.ano}
                              </span>
                            </div>
                          )}
                          {car.combustivel && (
                            <div className="flex items-center text-sm text-gray-700 bg-yellow-50 px-2 py-1 rounded">
                              <span className="font-semibold">
                                ⛽ {car.combustivel}
                              </span>
                            </div>
                          )}
                          {car.cambio && (
                            <div className="flex items-center text-sm text-gray-700 bg-indigo-50 px-2 py-1 rounded">
                              <span className="font-semibold">
                                ⚡ {car.cambio}
                              </span>
                            </div>
                          )}
                          {car.potenciaMotor && (
                            <div className="flex items-center text-sm text-gray-700 bg-cyan-50 px-2 py-1 rounded">
                              <span className="font-semibold">
                                🏎️ {car.potenciaMotor}
                              </span>
                            </div>
                          )}
                          {car.cor && (
                            <div className="flex items-center text-sm text-gray-700 bg-yellow-50 px-2 py-1 rounded">
                              <span className="font-semibold">🎨 {car.cor}</span>
                            </div>
                          )}
                          {car.direcao && (
                            <div className="flex items-center text-sm text-gray-700 bg-pink-50 px-2 py-1 rounded">
                              <span className="font-semibold">
                                🎯 {car.direcao}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center space-x-2">
                          <button
                            className="px-2 py-1 rounded bg-green-50 text-green-700 text-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLike(car.id);
                            }}
                          >
                            👍 {car.likes || 0}
                          </button>
                          <button
                            className="px-2 py-1 rounded bg-red-50 text-red-700 text-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleDislike(car.id);
                            }}
                          >
                            👎 {car.dislikes || 0}
                          </button>
                        </div>
                      </div>

                      {Array.isArray(car.palavrasProibidas) &&
                        car.palavrasProibidas.length > 0 && (
                          <div className="mb-3 p-2 bg-red-50 rounded border border-red-200">
                            <div className="text-xs font-semibold text-red-800 mb-1">
                              ⚠️ Palavras Proibidas Encontradas:
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {car.palavrasProibidas.map((word) => (
                                <Badge
                                  key={word}
                                  className="bg-red-200 text-red-800 text-xs"
                                >
                                  {word}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        )}

                      {isBestCar && carScore && (
                        <div className="mb-3 p-2 bg-green-50 rounded text-sm">
                          <div className="font-semibold text-green-800 mb-1">
                            Pontuação: {carScore.score}/100
                          </div>
                          <div className="grid grid-cols-2 gap-1 text-xs text-green-700">
                            <div>🛣️ KM: {carScore.scoreBreakdown.kmScore}</div>
                            <div>
                              🏎️ Potência: {carScore.scoreBreakdown.potenciaMotorScore}
                            </div>
                            <div>
                              🚪 Portas: {carScore.scoreBreakdown.portasScore}
                            </div>
                            <div>
                              📅 Ano: {carScore.scoreBreakdown.anoScore}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-2 flex-wrap">
                          {(car.tags || []).map((t) => (
                            <Badge key={t} className="text-sm">
                              {t}{" "}
                              <span
                                className="ml-1 cursor-pointer"
                                onClick={() => removeTagFromCar(car.id, t)}
                              >
                                ✕
                              </span>
                            </Badge>
                          ))}
                        </div>

                        <div className="flex items-center space-x-2">
                          <select
                            className="border rounded p-1 text-sm"
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (!v) return;
                              if (v === "__add__") {
                                const name = prompt("Nova tag:");
                                const val = (name || "").trim();
                                if (val) {
                                  if (!userTags.includes(val))
                                    setUserTags((p) => [...p, val]);
                                  addTagToCar(car.id, val);
                                }
                                (e.target as HTMLSelectElement).selectedIndex =
                                  0;
                                return;
                              }
                              addTagToCar(car.id, v);
                              (e.target as HTMLSelectElement).selectedIndex = 0;
                            }}
                          >
                            <option value="">Adicionar tag</option>
                            {userTags.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                            <option value="__add__">+ Nova tag…</option>
                          </select>
                          <label
                            className="flex items-center space-x-2 text-sm"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(compareSet[car.id])}
                              onChange={() => toggleCompare(car.id)}
                            />
                            <span>Comparar</span>
                          </label>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
            )}

            {/* Compare button and sheet (controlled) */}
            <div>
              <Button
                className="fixed bottom-4 right-4 z-50"
                onClick={openCompare}
                disabled={Object.keys(compareSet).length < 2}
              >
                Comparar ({Object.keys(compareSet).length})
              </Button>

              <Sheet open={showCompareSheet} onOpenChange={setShowCompareSheet}>
                <SheetContent side="bottom" className="w-full h-3/4">
                  <SheetHeader>
                    <SheetTitle>Comparar Carros</SheetTitle>
                    <SheetDescription>
                      Comparação lado a lado dos anúncios selecionados.
                    </SheetDescription>
                  </SheetHeader>
                  <div className="p-4 overflow-auto h-full">
                    <div className="flex gap-4 overflow-x-auto items-start">
                      {Array.from(
                        new Map([
                          ...carListings.map((c) => [c.id, c] as const),
                          ...Object.values(archivedRef.current || {}).map(
                            (c) => [c.id, c] as const,
                          ),
                        ]).values(),
                      )
                        .filter((c) => compareSet[c.id])
                        .map((c) => (
                          <div key={c.id} className="min-w-[260px] max-w-sm">
                            <Card
                              className="cursor-pointer"
                              onClick={() =>
                                window.open(c.link || "#", "_blank")
                              }
                            >
                              {(() => {
                                const images = getCarImages(c);
                                return (
                                  <div className="relative">
                                    <img
                                      key={imageIndexByCarId[c.id] || 0}
                                      src={getImageSrc(getCurrentCarImage(c))}
                                      alt={c.nome}
                                      className="w-full h-36 object-cover"
                                      loading="lazy"
                                      onError={(e) => {
                                        const img = e.target as HTMLImageElement;
                                        if (!img.src.includes("unsplash.com")) {
                                          img.src =
                                            "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop";
                                        }
                                      }}
                                    />
                                    {images.length > 1 && (
                                      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 bg-black/60 text-white text-xs px-2 py-1 rounded">
                                        {(imageIndexByCarId[c.id] || 0) + 1}/{images.length}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                              <CardContent>
                                <h4 className="font-semibold">{c.nome}</h4>
                                <p>Valor: {c.valor}</p>
                                <p>KMs: {c.km}</p>
                                <p>Local: {c.localizacao}</p>
                                <p>Ano: {c.ano}</p>
                                <div className="flex gap-2 mt-2">
                                  {(c.tags || []).map((t) => (
                                    <Badge key={t}>{t}</Badge>
                                  ))}
                                </div>
                                <div className="mt-3 flex items-center gap-2">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleCompare(c.id);
                                    }}
                                  >
                                    Remover
                                  </Button>
                                </div>
                              </CardContent>
                            </Card>
                          </div>
                        ))}
                    </div>

                    <div className="mt-4 flex items-center justify-end space-x-2">
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setCompareSet({});
                          setShowCompareSheet(false);
                        }}
                      >
                        Limpar
                      </Button>
                      <Button onClick={() => setShowCompareSheet(false)}>
                        Fechar
                      </Button>
                    </div>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>

          {/* Right column removed per request (Logs de Streaming removed) */}
        </div>
      </div>

      {/* Hidden file input for Excel/CSV import */}
      <input
        ref={fileInputRef}
        id="file-upload-input"
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleFileUpload}
        className="hidden"
        aria-label="Importar arquivo Excel ou CSV"
      />

      {/* Car Details Modal */}
      {selectedCarForDetails && (
        <Sheet
          open={!!selectedCarForDetails}
          onOpenChange={(open) => {
            if (!open) setSelectedCarForDetails(null);
          }}
        >
          <SheetContent side="right" className="w-full sm:max-w-2xl h-full overflow-y-auto">
            <SheetHeader>
              <SheetTitle className="text-2xl">{selectedCarForDetails.nome}</SheetTitle>
              <SheetDescription>{selectedCarForDetails.portal}</SheetDescription>
            </SheetHeader>

            <div className="mt-6 space-y-6">
              {/* Images Carousel */}
              {(() => {
                const images = getCarImages(selectedCarForDetails);
                return (
                  <div className="space-y-3">
                    <h3 className="font-semibold text-lg">Fotos</h3>
                    <div className="relative bg-gray-100 rounded-lg overflow-hidden">
                      <img
                        key={imageIndexByCarId[selectedCarForDetails.id] || 0}
                        src={getImageSrc(getCurrentCarImage(selectedCarForDetails))}
                        alt={selectedCarForDetails.nome}
                        className="w-full h-96 object-cover"
                        loading="lazy"
                        onError={(e) => {
                          const img = e.target as HTMLImageElement;
                          if (!img.src.includes("unsplash.com")) {
                            img.src =
                              "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=400&h=300&fit=crop";
                          }
                        }}
                      />
                      {images.length > 1 && (
                        <>
                          <button
                            className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-2 rounded-full transition-colors"
                            onClick={() =>
                              prevImage(selectedCarForDetails.id, images.length)
                            }
                          >
                            ❮
                          </button>
                          <button
                            className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-2 rounded-full transition-colors"
                            onClick={() =>
                              nextImage(selectedCarForDetails.id, images.length)
                            }
                          >
                            ❯
                          </button>
                          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 bg-black/60 text-white text-sm px-3 py-2 rounded">
                            {(imageIndexByCarId[selectedCarForDetails.id] || 0) + 1}/{images.length}
                          </div>
                        </>
                      )}
                    </div>
                    {images.length > 1 && (
                      <div className="flex gap-2 overflow-x-auto">
                        {images.map((img, idx) => (
                          <button
                            key={idx}
                            className={`flex-shrink-0 w-20 h-20 rounded border-2 transition-colors ${
                              idx === (imageIndexByCarId[selectedCarForDetails.id] || 0)
                                ? "border-blue-500"
                                : "border-gray-300"
                            }`}
                            onClick={() =>
                              setImageIndexByCarId((prev) => ({
                                ...prev,
                                [selectedCarForDetails.id]: idx,
                              }))
                            }
                          >
                            <img
                              src={getImageSrc(img)}
                              alt={`Foto ${idx + 1}`}
                              className="w-full h-full object-cover rounded"
                              onError={(e) => {
                                const imgEl = e.target as HTMLImageElement;
                                imgEl.src =
                                  "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=100&h=100&fit=crop";
                              }}
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Main Info */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <p className="text-sm text-gray-600">Valor</p>
                  <p className="text-2xl font-bold text-green-600">
                    {selectedCarForDetails.valor}
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-sm text-gray-600">KM</p>
                  <p className="text-2xl font-bold">{selectedCarForDetails.km}</p>
                </div>
              </div>

              {/* Location and Basic Info */}
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-gray-600 mb-1">Localização</p>
                  <p className="font-semibold">{selectedCarForDetails.localizacao}</p>
                </div>

                {selectedCarForDetails.ano && (
                  <div>
                    <p className="text-sm text-gray-600 mb-1">Ano</p>
                    <p className="font-semibold">{selectedCarForDetails.ano}</p>
                  </div>
                )}
              </div>

              {/* Description */}
              {selectedCarForDetails.descricao && (
                <div>
                  <p className="text-sm text-gray-600 mb-2">Descrição</p>
                  <p className="text-sm bg-gray-50 p-3 rounded whitespace-pre-wrap">
                    {selectedCarForDetails.descricao}
                  </p>
                </div>
              )}

              {selectedCarForDetails.info && (
                <div>
                  <p className="text-sm text-gray-600 mb-2">Informações do anúncio</p>
                  <p className="text-sm bg-gray-50 p-3 rounded whitespace-pre-wrap">
                    {selectedCarForDetails.info}
                  </p>
                </div>
              )}

              {/* Technical Specifications */}
              <div className="space-y-3">
                <h3 className="font-semibold text-lg">Especificações Técnicas</h3>
                <div className="grid grid-cols-2 gap-3">
                  {selectedCarForDetails.combustivel && (
                    <div className="bg-blue-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Combustível</p>
                      <p className="font-semibold">{selectedCarForDetails.combustivel}</p>
                    </div>
                  )}
                  {selectedCarForDetails.portas && (
                    <div className="bg-purple-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Portas</p>
                      <p className="font-semibold">{selectedCarForDetails.portas}</p>
                    </div>
                  )}
                  {selectedCarForDetails.cambio && (
                    <div className="bg-indigo-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Câmbio</p>
                      <p className="font-semibold">{selectedCarForDetails.cambio}</p>
                    </div>
                  )}
                  {selectedCarForDetails.motor && (
                    <div className="bg-cyan-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Motor</p>
                      <p className="font-semibold">{selectedCarForDetails.motor}</p>
                    </div>
                  )}
                  {selectedCarForDetails.potenciaMotor && (
                    <div className="bg-cyan-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Potência</p>
                      <p className="font-semibold">
                        {selectedCarForDetails.potenciaMotor}
                      </p>
                    </div>
                  )}
                  {selectedCarForDetails.direcao && (
                    <div className="bg-pink-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Direção</p>
                      <p className="font-semibold">{selectedCarForDetails.direcao}</p>
                    </div>
                  )}
                  {selectedCarForDetails.cor && (
                    <div className="bg-yellow-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Cor</p>
                      <p className="font-semibold">{selectedCarForDetails.cor}</p>
                    </div>
                  )}
                  {selectedCarForDetails.versao && (
                    <div className="bg-green-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Versão</p>
                      <p className="font-semibold">{selectedCarForDetails.versao}</p>
                    </div>
                  )}
                  {selectedCarForDetails.transmissao && (
                    <div className="bg-indigo-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Transmissão</p>
                      <p className="font-semibold">{selectedCarForDetails.transmissao}</p>
                    </div>
                  )}
                  {selectedCarForDetails.tipoDirecao && (
                    <div className="bg-pink-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Tipo de direção</p>
                      <p className="font-semibold">{selectedCarForDetails.tipoDirecao}</p>
                    </div>
                  )}
                  {selectedCarForDetails.tracao && (
                    <div className="bg-orange-50 p-3 rounded">
                      <p className="text-xs text-gray-600">Tração</p>
                      <p className="font-semibold">{selectedCarForDetails.tracao}</p>
                    </div>
                  )}
                  {selectedCarForDetails.situacao && (
                    <div className="bg-gray-100 p-3 rounded">
                      <p className="text-xs text-gray-600">Situação</p>
                      <p className="font-semibold">{selectedCarForDetails.situacao}</p>
                    </div>
                  )}
                  {selectedCarForDetails.tipo_veiculo && (
                    <div className="bg-gray-100 p-3 rounded">
                      <p className="text-xs text-gray-600">Tipo de veículo</p>
                      <p className="font-semibold">{selectedCarForDetails.tipo_veiculo}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Link */}
              {selectedCarForDetails.link && selectedCarForDetails.link !== "#" && (
                <Button
                  onClick={() => {
                    if (/^https?:\/\//i.test(selectedCarForDetails.link)) {
                      window.open(
                        selectedCarForDetails.link,
                        "_blank",
                        "noopener,noreferrer",
                      );
                    }
                  }}
                  className="w-full"
                  size="lg"
                >
                  Abrir no {selectedCarForDetails.portal}
                </Button>
              )}
            </div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
