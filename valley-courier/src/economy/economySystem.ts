import type { EconomySnapshot } from '../types/state';

export const ECONOMY_CONFIG = {
  startingMoney: 50,
  startingFoodCount: 1,
  fuelPackLiters: 25,
  fuelPackCost: 20,
  foodItemCost: 12,
  quickJobPay: 18,
} as const;

export interface ActionResult {
  readonly ok: boolean;
  readonly message: string;
}

export interface EconomySystem {
  readonly getSnapshot: () => EconomySnapshot;
  readonly getFoodCount: () => number;
  readonly addMoney: (amount: number) => void;
  readonly setMoney: (amount: number) => void;
  readonly setFoodCount: (count: number) => void;
  readonly trySpendMoney: (amount: number, reason: string) => ActionResult;
  readonly buyFood: () => ActionResult;
  readonly consumeFood: () => ActionResult;
}

export function createEconomySystem(): EconomySystem {
  let money: number = ECONOMY_CONFIG.startingMoney;
  let foodCount: number = ECONOMY_CONFIG.startingFoodCount;

  function addMoney(amount: number): void {
    if (amount < 0 || !Number.isFinite(amount)) {
      throw new Error(`addMoney requires a non-negative finite amount, received ${amount}`);
    }
    money += amount;
  }

  function setMoney(amount: number): void {
    if (amount < 0 || !Number.isFinite(amount)) {
      throw new Error(`setMoney requires a non-negative finite amount, received ${amount}`);
    }
    money = Math.floor(amount);
  }

  function setFoodCount(count: number): void {
    if (count < 0 || !Number.isFinite(count)) {
      throw new Error(`setFoodCount requires a non-negative finite count, received ${count}`);
    }
    foodCount = Math.floor(count);
  }

  function trySpendMoney(amount: number, reason: string): ActionResult {
    if (amount < 0 || !Number.isFinite(amount)) {
      throw new Error(`trySpendMoney requires a non-negative finite amount, received ${amount}`);
    }
    if (money < amount) {
      return {
        ok: false,
        message: `Not enough money — ${reason} costs $${amount}.`,
      };
    }
    money -= amount;
    return { ok: true, message: `Paid $${amount} for ${reason}.` };
  }

  function buyFood(): ActionResult {
    if (money < ECONOMY_CONFIG.foodItemCost) {
      return {
        ok: false,
        message: `Not enough money — food costs $${ECONOMY_CONFIG.foodItemCost}.`,
      };
    }
    money -= ECONOMY_CONFIG.foodItemCost;
    foodCount += 1;
    return {
      ok: true,
      message: `Bought 1 food for $${ECONOMY_CONFIG.foodItemCost} (enjoy it at home!).`,
    };
  }

  function consumeFood(): ActionResult {
    if (foodCount <= 0) {
      return {
        ok: false,
        message: 'No food at home — buy some at the Food Shop.',
      };
    }
    foodCount -= 1;
    return {
      ok: true,
      message: 'Enjoyed a warm meal at home!',
    };
  }

  return {
    getSnapshot: () => ({ money, foodCount }),
    getFoodCount: () => foodCount,
    addMoney,
    setMoney,
    setFoodCount,
    trySpendMoney,
    buyFood,
    consumeFood,
  };
}
