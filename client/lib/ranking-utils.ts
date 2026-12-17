import { CarData } from './excel-utils';
import { extractYear, parseLocaleInteger } from '@shared/numbers';

export interface PreferenceRanking {
  quilometragem: number;
  potenciaMotor: number;
  portas: number;
  ano: number;
}

export interface ScoredCar extends CarData {
  score: number;
  scoreBreakdown: {
    kmScore: number;
    potenciaMotorScore: number;
    portasScore: number;
    anoScore: number;
  };
}

/**
 * First number in a spec, keeping Brazilian thousand separators intact.
 * "55.086 km" -> 55086. "1.6 16v" -> 16 (displacement), not 1616.
 */
function extractMeasurement(value: string): number {
  if (!value) return 0;
  const horsepower = value.match(/(\d+(?:[.,]\d+)?)\s*(cv|hp)\b/i);
  if (horsepower) {
    return Math.round(parseFloat(horsepower[1].replace(',', '.')));
  }
  const displacement = value.match(/(\d+[.,]\d+)/);
  if (displacement) {
    const liters = parseFloat(displacement[1].replace(',', '.'));
    if (liters > 0 && liters < 20) return Math.round(liters * 10);
  }
  return parseLocaleInteger(value) ?? 0;
}

function extractDoors(value: string): number {
  const match = String(value || '').match(/\d+/);
  if (!match) return 0;
  const doors = parseInt(match[0], 10);
  return doors > 0 && doors <= 6 ? doors : 0;
}

/**
 * Normalize a preference value to 0-100 scale
 * Lower is better for KM, higher is better for others
 */
function normalizeValue(value: number, type: 'km' | 'potenciaMotor' | 'portas' | 'ano', allValues: number[]): number {
  if (allValues.length === 0) return 50;

  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  // Um único valor, ou todos iguais, não é nem o melhor nem o pior.
  if (max === min) return 50;
  const range = max - min;

  if (type === 'km') {
    // For KM: lower is better, so invert the score
    return 100 - ((value - min) / range) * 100;
  } else {
    // For potenciaMotor, portas, ano: higher is better
    return ((value - min) / range) * 100;
  }
}

/**
 * Calculate comprehensive score for a car based on user preferences
 */
export function calculateCarScore(
  car: CarData,
  ranking: PreferenceRanking,
  allCars: CarData[],
): ScoredCar {
  // Extract values from all cars for normalization
  const allKMs = allCars
    .map((c) => extractMeasurement(c.km || ''))
    .filter((km) => km > 0);
  const allPotenciaMotor = allCars
    .map((c) => extractMeasurement(c.potenciaMotor || c.motor || ''))
    .filter((m) => m > 0);
  const allPortas = allCars
    .map((c) => extractDoors(c.portas || ''))
    .filter((p) => p > 0);
  const allAnos = allCars
    .map((c) => extractYear(c.ano) || extractYear(c.nome) || 0)
    .filter((a) => a > 0);

  // Missing values stay neutral. Treating them as 0 made an unknown km
  // score better than every real mileage.
  const carKm = extractMeasurement(car.km || '');
  const carPotenciaMotor = extractMeasurement(car.potenciaMotor || car.motor || '');
  const carPortas = extractDoors(car.portas || '');
  const carAno = extractYear(car.ano) || extractYear(car.nome) || 0;

  const kmScore = carKm > 0 && allKMs.length > 0 ? normalizeValue(carKm, 'km', allKMs) : 50;
  const potenciaMotorScore = carPotenciaMotor > 0 && allPotenciaMotor.length > 0 ? normalizeValue(carPotenciaMotor, 'potenciaMotor', allPotenciaMotor) : 50;
  const portasScore = carPortas > 0 && allPortas.length > 0 ? normalizeValue(carPortas, 'portas', allPortas) : 50;
  const anoScore = carAno > 0 && allAnos.length > 0 ? normalizeValue(carAno, 'ano', allAnos) : 50;

  const totalWeight = ranking.quilometragem + ranking.potenciaMotor + ranking.portas + ranking.ano;
  const weightedScore = totalWeight > 0
    ? (kmScore * ranking.quilometragem +
        potenciaMotorScore * ranking.potenciaMotor +
        portasScore * ranking.portas +
        anoScore * ranking.ano) /
      totalWeight
    : 0;

  return {
    ...car,
    score: Math.round(weightedScore),
    scoreBreakdown: {
      kmScore: Math.round(kmScore),
      potenciaMotorScore: Math.round(potenciaMotorScore),
      portasScore: Math.round(portasScore),
      anoScore: Math.round(anoScore),
    },
  };
}

/**
 * Score all cars and return sorted by score (highest first)
 */
export function scoreAndRankCars(
  cars: CarData[],
  ranking: PreferenceRanking,
): ScoredCar[] {
  return cars
    .map((car) => calculateCarScore(car, ranking, cars))
    .sort((a, b) => b.score - a.score);
}

/**
 * Get the best car (highest score)
 */
export function getBestCar(
  cars: CarData[],
  ranking: PreferenceRanking,
): ScoredCar | null {
  if (cars.length === 0) return null;
  const scored = scoreAndRankCars(cars, ranking);
  return scored[0];
}

/**
 * Load ranking from localStorage
 */
export function loadRankingFromStorage(): PreferenceRanking {
  try {
    const stored = localStorage.getItem('mc:preference-ranking:v1');
    if (stored) {
      const data = JSON.parse(stored);
      // Handle migration from old 'motor' key to 'potenciaMotor'
      if (data.motor !== undefined && data.potenciaMotor === undefined) {
        data.potenciaMotor = data.motor;
        delete data.motor;
      }
      return data;
    }
  } catch (e) {
    console.warn('Failed to load ranking from storage:', e);
  }
  // Default ranking
  return {
    quilometragem: 4,
    potenciaMotor: 3,
    portas: 2,
    ano: 1,
  };
}

/**
 * Save ranking to localStorage
 */
export function saveRankingToStorage(ranking: PreferenceRanking): void {
  try {
    localStorage.setItem('mc:preference-ranking:v1', JSON.stringify(ranking));
  } catch (e) {
    console.warn('Failed to save ranking to storage:', e);
  }
}
