import * as React from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, Gauge, CarFront, DoorOpen, CalendarDays, SlidersHorizontal } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export interface PreferenceRanking {
  quilometragem: number;
  potenciaMotor: number;
  portas: number;
  ano: number;
}

interface PreferenceRankingProps {
  ranking: PreferenceRanking;
  onRankingChange: (ranking: PreferenceRanking) => void;
}

const CRITERIA = [
  {
    key: "quilometragem" as const,
    label: "Quilometragem",
    description: "Quanto menor, melhor",
    icon: Gauge,
  },
  {
    key: "potenciaMotor" as const,
    label: "Potência do Motor",
    description: "Quanto maior, melhor",
    icon: CarFront,
  },
  {
    key: "portas" as const,
    label: "Portas",
    description: "Quantidade de portas",
    icon: DoorOpen,
  },
  {
    key: "ano" as const,
    label: "Ano",
    description: "Quanto mais recente, melhor",
    icon: CalendarDays,
  },
];

export function PreferenceRankingComponent({
  ranking,
  onRankingChange,
}: PreferenceRankingProps) {
  const totalWeight = Object.values(ranking).reduce((a, b) => a + b, 0);

  const handleWeightChange = (key: keyof PreferenceRanking, value: number) => {
    const newRanking = { ...ranking, [key]: value };
    onRankingChange(newRanking);
  };

  const resetToDefault = () => {
    onRankingChange({
      quilometragem: 4,
      potenciaMotor: 3,
      portas: 2,
      ano: 1,
    });
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <><SlidersHorizontal className="h-5 w-5 text-primary" /> Suas Preferências de Busca</>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Arraste os controles abaixo para definir a importância de cada
            critério. Quanto maior o valor, mais importante é o critério para
            encontrar o seu carro ideal.
          </AlertDescription>
        </Alert>

        <div className="space-y-6">
          {CRITERIA.map(({ key, label, description, icon }) => {
            const currentValue = ranking[key];
            const percentage =
              totalWeight > 0
                ? ((currentValue / totalWeight) * 100).toFixed(1)
                : "0";

            return (
              <div
                key={key}
                className="space-y-3 p-4 rounded-lg border border-border bg-muted/40"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      {React.createElement(icon, { className: "h-5 w-5" })}
                    </span>
                    <div>
                      <Label className="text-base font-semibold">{label}</Label>
                      <p className="text-sm text-muted-foreground">{description}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-blue-600">
                      {currentValue}
                    </div>
                    <div className="text-xs text-gray-500">{percentage}%</div>
                  </div>
                </div>

                <Slider
                  min={0}
                  max={5}
                  step={1}
                  value={[currentValue]}
                  onValueChange={(value) =>
                    handleWeightChange(key, value[0])
                  }
                  className="w-full"
                />

                <div className="flex gap-1">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <button
                      key={i}
                      onClick={() => handleWeightChange(key, i)}
                      className={`flex-1 py-1 px-2 text-xs font-medium rounded transition-colors ${
                        currentValue === i
                          ? "bg-blue-600 text-white"
                          : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                      }`}
                    >
                      {i}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t space-y-3">
          <div className="text-sm text-gray-600">
            <strong>Resumo do peso:</strong>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {CRITERIA.map(({ key, label }) => {
              const percentage =
                totalWeight > 0
                  ? ((ranking[key] / totalWeight) * 100).toFixed(0)
                  : "0";
              return (
                <div
                  key={key}
                  className="flex justify-between text-sm p-2 bg-gray-100 rounded"
                >
                  <span>{label}</span>
                  <span className="font-semibold">{percentage}%</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={resetToDefault} className="flex-1">
            Restaurar Padrão
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
