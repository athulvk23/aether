import { describe, expect, it } from 'vitest'
import { BUILTIN_FOOD_DATABASE as foods } from '../database/foodCatalog.ts'
import { analyzeNaturalMealQuery } from '../database/nutritionAnalyzer.ts'

const read = (text: string) => analyzeNaturalMealQuery(text, foods)

describe('Quick log: meals typed in plain words', () => {
  it('reads counts, other names for a food and several foods at once', () => {
    const meal = read('3 boiled eggs + 2 phulka + dahi')!
    expect(meal.items.map(i => i.name)).toEqual([
      expect.stringMatching(/Boiled Egg/),
      expect.stringMatching(/Roti|Phulka/),
      expect.stringMatching(/Curd/),
    ])
    expect(meal.items[0]!.calories).toBeGreaterThan(225)
    expect(meal.items[0]!.calories).toBeLessThan(240)
    expect(meal.items[1]!.calories).toBeGreaterThan(215)
    expect(meal.items[1]!.calories).toBeLessThan(245)
    expect(meal.unmatched).toEqual([])
    expect(meal.totalCalories).toBe(meal.items.reduce((sum, i) => sum + i.calories, 0))
  })

  it('reads weights', () => {
    expect(read('200g paneer')!.items[0]).toMatchObject({ grams: 200, calories: 592 })
    expect(read('paneer 50 g')!.items[0]).toMatchObject({ grams: 50, calories: 148 })
  })

  it('says what it could not find instead of guessing', () => {
    expect(read('2 eggs, moon dust')!.unmatched).toEqual(['moon dust'])
    expect(read('moon dust')).toBeNull()
    expect(read('')).toBeNull()
    expect(read('0 eggs')).toBeNull()
    expect(read('99999 eggs')).toBeNull()
  })
})
