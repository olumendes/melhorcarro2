export interface VehicleInput {
  nome?: string;
  marca?: string;
  modelo?: string;
  versao?: string;
  ano?: string;
  valor?: string | number;
  km?: string;
  localizacao?: string;
  combustivel?: string;
  portas?: string;
  cambio?: string;
  cor?: string;
  motor?: string;
  potenciaMotor?: string;
  direcao?: string;
  tracao?: string;
  situacao?: string;
  descricao?: string;
  link?: string;
  imagem?: string;
  origem?: string;
  codigoFipe?: string;
  precoFipe?: string | number;
  fipeMesReferencia?: string;
  likes?: number;
  dislikes?: number;
  ignored?: boolean;
  tags?: string[];
  notas?: string;
}

export interface Vehicle {
  id: string;
  nome: string;
  marca: string;
  modelo: string;
  versao: string;
  ano: string;
  valor: string;
  valorCentavos: number | null;
  km: string;
  kmNum: number | null;
  localizacao: string;
  combustivel: string;
  portas: string;
  cambio: string;
  cor: string;
  motor: string;
  potenciaMotor: string;
  direcao: string;
  tracao: string;
  situacao: string;
  descricao: string;
  link: string;
  imagem: string;
  temFoto: boolean;
  origem: string;
  codigoFipe: string;
  precoFipe: string;
  precoFipeCentavos: number | null;
  fipeMesReferencia: string;
  likes: number;
  dislikes: number;
  ignored: boolean;
  tags: string[];
  notas: string;
  rankingPos: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PreferenceWeights {
  quilometragem: number;
  potenciaMotor: number;
  portas: number;
  ano: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isAdmin: boolean;
}

export interface AuthTenant {
  id: string;
  name: string;
  plan: string;
  subscriptionStatus: string;
  trialEndsAt: string | null;
}

export interface SessionInfo {
  user: AuthUser;
  tenant: AuthTenant;
  access: boolean;
}
