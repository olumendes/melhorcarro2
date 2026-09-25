# 🏆 Implementação de Ranking de Preferências

## ✅ Concluído

### 1. Scraper Python
- ✅ Extração de "Motor" dos anúncios OLX
- ✅ Campo "Motor" adicionado ao payload do scraper
- Arquivo: `server/scraper/car_scraper.py` (linhas 378-430)

### 2. Componentes React
- ✅ `PreferenceRankingComponent` - Modal para reordenar preferências
  - Drag-and-drop para reordenar
  - Visualização de peso de cada item
  - Reset para valores padrão
  - Arquivo: `client/components/PreferenceRanking.tsx`

### 3. Funções de Scoring
- ✅ `ranking-utils.ts` - Lógica de cálculo de score
  - `calculateCarScore()` - Calcula score individual do carro
  - `scoreAndRankCars()` - Classifica todos os carros
  - `getBestCar()` - Retorna o melhor carro
  - `loadRankingFromStorage()` / `saveRankingToStorage()` - Persistência
  - Arquivo: `client/lib/ranking-utils.ts`

---

## 📋 Próximos Passos - Integração no Index.tsx

### 1. Adicionar Estado de Ranking
```typescript
const [preferenceRanking, setPreferenceRanking] = React.useState<PreferenceRanking>(
  loadRankingFromStorage()
);
const [showRankingModal, setShowRankingModal] = React.useState(false);
const [bestCar, setBestCar] = React.useState<ScoredCar | null>(null);
```

### 2. Aplicar Score quando carregar dados
```typescript
// Após setListingsWithMeta(sortedData):
const scored = scoreAndRankCars(sortedData, preferenceRanking);
const best = getBestCar(sortedData, preferenceRanking);
setBestCar(best);
```

### 3. Salvar ranking quando mudar
```typescript
const handleRankingChange = (newRanking: PreferenceRanking) => {
  setPreferenceRanking(newRanking);
  saveRankingToStorage(newRanking);
  // Re-score current cars
  if (carListings.length > 0) {
    const best = getBestCar(carListings, newRanking);
    setBestCar(best);
  }
};
```

### 4. Adicionar botão para abrir modal
```typescript
<Button 
  variant="outline" 
  onClick={() => setShowRankingModal(true)}
  className="gap-2"
>
  <Sliders className="h-4 w-4" />
  Preferências
</Button>
```

### 5. Renderizar componente modal
```typescript
<PreferenceRankingComponent
  ranking={preferenceRanking}
  onRankingChange={handleRankingChange}
  isOpen={showRankingModal}
  onOpenChange={setShowRankingModal}
/>
```

### 6. Destacar melhor carro no card
```typescript
// No card, adicionar:
{bestCar?.id === car.id && (
  <div className="absolute top-2 right-2 bg-green-500 text-white px-3 py-1 rounded-full text-sm font-semibold flex items-center gap-1">
    <Award className="h-4 w-4" />
    Melhor Match ({bestCar.score}%)
  </div>
)}
```

### 7. Exibir motor no card
```typescript
{car.motor && (
  <div className="text-sm text-gray-600">
    <span className="font-semibold">Motor:</span> {car.motor}
  </div>
)}
```

---

## 📂 Arquivos Criados

| Arquivo | Descrição |
|---------|-----------|
| `client/components/PreferenceRanking.tsx` | Modal de ranking com drag-drop |
| `client/lib/ranking-utils.ts` | Funções de scoring e preferências |
| `server/scraper/car_scraper.py` | Scraper atualizado com motor |

---

## 🎯 Fluxo Completo

```
1. Usuário clica "Buscar Carros"
   ↓
2. Scraper executa e captura Motor dos anúncios OLX
   ↓
3. Carros são exibidos na lista
   ↓
4. Sistema calcula score de cada carro baseado em:
   - Ranking de preferências do usuário (armazenado em localStorage)
   - Normalização de valores (KM, Motor, Portas, Ano)
   - Peso de cada preferência
   ↓
5. Melhor carro é destacado com badge "Melhor Match (XX%)"
   ↓
6. Usuário pode abrir "Preferências" para reordenar importância
   ↓
7. Scores são recalculados instantaneamente
```

---

## 🧪 Teste Manual

### Passo 1: Verificar motor no scraping
1. Abrir DevTools (F12)
2. Ir para Network tab
3. Fazer scraping
4. Verificar resposta em POST /api/scraping
5. Procurar por campo "Motor" em cada carro

### Passo 2: Testar ranking
1. Clicar no botão "Preferências"
2. Reordenar itens (quilometragem → motor → ano → portas)
3. Fechor modal
4. Verificar se "Melhor Match" mudar

### Passo 3: Verificar persistência
1. Reordenar ranking
2. Fechar página
3. Voltar
4. Verificar se ranking foi mantido

---

## 📊 Score Breakdown

Para cada carro:
- `kmScore`: 0-100 (baseado em quilometragem vs. todos os carros)
- `motorScore`: 0-100 (baseado em motor vs. todos os carros)
- `portasScore`: 0-100 (baseado em portas vs. todos os carros)
- `anoScore`: 0-100 (baseado em ano vs. todos os carros)

Score final = (km × peso_km + motor × peso_motor + portas × peso_portas + ano × peso_ano) / total_pesos

Exemplo:
- Preferência: Quilometragem(4) > Motor(3) > Portas(2) > Ano(1)
- Se carro tem: km(80) motor(60) portas(50) ano(70)
- Score = (80×4 + 60×3 + 50×2 + 70×1) / 10 = 71%

---

## ⚙️ Configuração

### Valores Padrão
```typescript
{
  quilometragem: 4,  // Mais importante
  motor: 3,
  portas: 2,
  ano: 1             // Menos importante
}
```

Pode ser customizado pelo usuário reordenando na modal.

---

**Status:** 70% Implementado (faltam ajustes em Index.tsx)  
**Próximo:** Integração final em client/pages/Index.tsx
