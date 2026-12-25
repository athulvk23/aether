import type { FoodItem } from './types.ts'

export interface AnalyzedMealItem {
  name: string
  servings: number
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number
  grams?: number
}

export interface AnalyzedMeal {
  items: AnalyzedMealItem[]
  /** Words that matched nothing, so the person can see what was left out. */
  unmatched: string[]
  totalCalories: number
  totalProteinG: number
  totalCarbsG: number
  totalFatG: number
}

const NUMBER_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5 }
const SAME_FOOD: Record<string, string> = { chapati: 'roti', phulka: 'roti', dahi: 'curd', chawal: 'rice', doodh: 'milk', anda: 'egg', yoghurt: 'yogurt' }
const FILLER = new Set(['of', 'the', 'with', 'some', 'cup', 'bowl', 'plate', 'glass', 'piece', 'pc', 'scoop', 'serving', 'slice', 'x'])
/** More than this in one line is almost certainly a typing slip. */
const MAX_AMOUNT = 5000

const round1 = (n: number) => Math.round(n * 10) / 10

function normalize(word: string): string {
  const single = word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word
  return SAME_FOOD[single] ?? single
}

function wordsOf(text: string): string[] {
  return (text.toLowerCase().match(/[a-z]+/g) ?? []).map(normalize)
}

/** How many pieces one serving holds: "2 eggs (100g)" is 2, "1 bowl (150g)" is 1. */
function piecesPerServing(food: FoodItem): number {
  const count = Number(food.servingLabel.match(/^\s*(\d+(?:\.\d+)?)\s*(?!\d|g\b|ml\b)[a-z]/i)?.[1])
  return count > 0 ? count : 1
}

function findFood(words: string[], foods: FoodItem[]): FoodItem | null {
  let best: FoodItem | null = null
  let bestScore = 0
  for (const food of foods) {
    const name = wordsOf(food.name)
    const hits = words.filter(w => name.includes(w)).length
    if (hits === 0 || hits < words.length / 2) continue
    // Prefer every word matching, then the plainest food: "paneer" is paneer, not paneer tikka.
    // Notes in brackets do not make a food less plain.
    const plain = new Set(wordsOf(food.name.split('(')[0]!))
    const score = hits / words.length - plain.size * 0.02 + (name[0] === words[0] ? 0.03 : 0)
    if (score > bestScore) {
      best = food
      bestScore = score
    }
  }
  return best
}

/** Reads a meal written in plain words, such as "3 boiled eggs + 2 roti + 200g curd". */
export function analyzeNaturalMealQuery(query: string, foods: FoodItem[]): AnalyzedMeal | null {
  const items: AnalyzedMealItem[] = []
  const unmatched: string[] = []

  for (const part of query.split(/[+,;\n]|\band\b/i)) {
    const text = part.trim().toLowerCase()
    if (!text) continue
    const amount = text.match(/^(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|half)\b\s*/) ?? text.match(/^(\d+(?:\.\d+)?)(?=g|ml|kg)/)
    const weight = text.match(/(\d+(?:\.\d+)?)\s*(g|gm|gram|grams|ml|kg)\b/)
    const words = wordsOf(text.replace(weight?.[0] ?? '', ' ').replace(amount?.[0] ?? '', ' ')).filter(w => !FILLER.has(w))
    const food = words.length > 0 ? findFood(words, foods) : null
    if (!food) {
      unmatched.push(part.trim())
      continue
    }

    let servings: number
    if (weight && food.baseGrams) {
      servings = (Number(weight[1]) * (weight[2] === 'kg' ? 1000 : 1)) / food.baseGrams
    } else {
      const count = amount && !weight ? (NUMBER_WORDS[amount[1]!] ?? Number(amount[1])) : piecesPerServing(food)
      servings = count / piecesPerServing(food)
    }
    if (!(servings > 0) || servings * (food.baseGrams ?? 100) > MAX_AMOUNT) {
      unmatched.push(part.trim())
      continue
    }

    items.push({
      name: food.name,
      servings: Math.round(servings * 100) / 100,
      calories: Math.round(food.calories * servings),
      proteinG: round1(food.proteinG * servings),
      carbsG: round1(food.carbsG * servings),
      fatG: round1(food.fatG * servings),
      fiberG: round1((food.fiberG ?? 0) * servings),
      ...(food.baseGrams ? { grams: Math.round(food.baseGrams * servings) } : {}),
    })
  }

  if (items.length === 0) return null
  const total = (key: 'calories' | 'proteinG' | 'carbsG' | 'fatG') => round1(items.reduce((sum, i) => sum + i[key], 0))
  return { items, unmatched, totalCalories: total('calories'), totalProteinG: total('proteinG'), totalCarbsG: total('carbsG'), totalFatG: total('fatG') }
}
