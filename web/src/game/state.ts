import type { Difficulty, GameConfig, GameState, LogKind, Position, Terrain, TurnSnapshot, Zombie, ZombieType } from "./types";

const DEFAULT_SIZE = 15;

export const DIFFICULTIES: Record<Difficulty, GameConfig> = {
  easy: {
    width: DEFAULT_SIZE,
    height: DEFAULT_SIZE,
    turnLimit: 55,
    humanHp: 9,
    maxStamina: 6,
    pistolAmmo: 18,
    shotgunAmmo: 8,
    grenades: 4,
    mines: 4,
    molotovs: 3,
    zombies: { normal: 5, fast: 1, exploding: 1, vampire: 0, sick: 0 },
    terrainWeights: { dirt: 58, water: 8, wall: 8, fire: 0, forest: 20, ice: 6 },
  },
  medium: {
    width: DEFAULT_SIZE,
    height: DEFAULT_SIZE,
    turnLimit: 50,
    humanHp: 7,
    maxStamina: 5,
    pistolAmmo: 15,
    shotgunAmmo: 6,
    grenades: 3,
    mines: 3,
    molotovs: 3,
    zombies: { normal: 7, fast: 3, exploding: 2, vampire: 1, sick: 1 },
    terrainWeights: { dirt: 53, water: 10, wall: 12, fire: 0, forest: 16, ice: 9 },
  },
  hard: {
    width: DEFAULT_SIZE,
    height: DEFAULT_SIZE,
    turnLimit: 45,
    humanHp: 6,
    maxStamina: 5,
    pistolAmmo: 12,
    shotgunAmmo: 4,
    grenades: 2,
    mines: 2,
    molotovs: 2,
    zombies: { normal: 8, fast: 4, exploding: 3, vampire: 2, sick: 2 },
    terrainWeights: { dirt: 46, water: 12, wall: 15, fire: 0, forest: 14, ice: 13 },
  },
};

export function createGame(difficulty: Difficulty = "medium"): GameState {
  const config = cloneConfig(DIFFICULTIES[difficulty]);
  const grid = generateGrid(config);
  const mines = makeMatrix(config.width, config.height, false);
  const humanPos = { x: Math.floor(config.width / 2), y: Math.floor(config.height / 2) };
  clearSpawnZone(grid, humanPos);

  const state: GameState = {
    config,
    difficulty,
    phase: "human",
    turn: 1,
    selectedTool: "move",
    grid,
    mines,
    human: {
      pos: humanPos,
      hp: config.humanHp,
      maxHp: config.humanHp,
      stamina: config.maxStamina,
      maxStamina: config.maxStamina,
      pistolAmmo: config.pistolAmmo,
      shotgunAmmo: config.shotgunAmmo,
      grenades: config.grenades,
      mines: config.mines,
      molotovs: config.molotovs,
      frozen: false,
      sickTurns: 0,
    },
    zombies: [],
    grenades: [],
    logs: [],
    gameOver: false,
    gameWon: false,
    message: "Survive and eliminate every zombie.",
    nextZombieId: 1,
    turnResetsRemaining: 2,
    turnStartSnapshot: null,
  };

  spawnZombies(state);
  markTurnStart(state);
  addLog(state, `New ${difficulty} operation started.`, "event");
  addLog(state, "Choose an action, click a tile, or move with arrow keys.", "info");
  return state;
}

export function addLog(state: GameState, text: string, kind: LogKind = "info"): void {
  state.logs.unshift({ text, kind });
  state.logs = state.logs.slice(0, 80);
}

export function inBounds(state: GameState, pos: Position): boolean {
  return pos.x >= 0 && pos.y >= 0 && pos.x < state.config.width && pos.y < state.config.height;
}

export function samePos(a: Position, b: Position): boolean {
  return a.x === b.x && a.y === b.y;
}

export function distance(a: Position, b: Position): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function getCell(state: GameState, x: number, y: number): Terrain | undefined {
  if (!inBounds(state, { x, y })) return undefined;
  return state.grid[x]?.[y];
}

export function setCell(state: GameState, pos: Position, terrain: Terrain): void {
  if (inBounds(state, pos)) state.grid[pos.x][pos.y] = terrain;
}

export function livingZombies(state: GameState): Zombie[] {
  return state.zombies.filter((zombie) => zombie.hp > 0);
}

export function zombieAt(state: GameState, pos: Position): Zombie | undefined {
  return state.zombies.find((zombie) => zombie.hp > 0 && samePos(zombie.pos, pos));
}

export function isBlocked(state: GameState, pos: Position): boolean {
  return !inBounds(state, pos) || getCell(state, pos.x, pos.y) === "wall" || Boolean(zombieAt(state, pos));
}

export function markTurnStart(state: GameState): void {
  state.turnStartSnapshot = makeTurnSnapshot(state);
}

export function resetCurrentTurn(state: GameState): boolean {
  if (state.phase !== "human" || state.gameOver || state.gameWon || state.turnResetsRemaining <= 0 || !state.turnStartSnapshot) {
    return false;
  }

  const resetsRemaining = state.turnResetsRemaining - 1;
  const logs = [...state.logs];
  restoreTurnSnapshot(state, state.turnStartSnapshot);
  state.turnResetsRemaining = resetsRemaining;
  state.logs = logs;
  addLog(state, `Turn ${state.turn} reset. ${state.turnResetsRemaining} reset(s) left.`, "event");
  markTurnStart(state);
  return true;
}

function cloneConfig(config: GameConfig): GameConfig {
  return {
    ...config,
    zombies: { ...config.zombies },
    terrainWeights: { ...config.terrainWeights },
  };
}

function makeTurnSnapshot(state: GameState): TurnSnapshot {
  return {
    phase: state.phase,
    turn: state.turn,
    selectedTool: state.selectedTool,
    grid: cloneMatrix(state.grid),
    mines: cloneMatrix(state.mines),
    human: structuredClone(state.human),
    zombies: structuredClone(state.zombies),
    grenades: structuredClone(state.grenades),
    gameOver: state.gameOver,
    gameWon: state.gameWon,
    message: state.message,
    nextZombieId: state.nextZombieId,
  };
}

function restoreTurnSnapshot(state: GameState, snapshot: TurnSnapshot): void {
  state.phase = snapshot.phase;
  state.turn = snapshot.turn;
  state.selectedTool = snapshot.selectedTool;
  state.grid = cloneMatrix(snapshot.grid);
  state.mines = cloneMatrix(snapshot.mines);
  state.human = structuredClone(snapshot.human);
  state.zombies = structuredClone(snapshot.zombies);
  state.grenades = structuredClone(snapshot.grenades);
  state.gameOver = snapshot.gameOver;
  state.gameWon = snapshot.gameWon;
  state.message = snapshot.message;
  state.nextZombieId = snapshot.nextZombieId;
}

function cloneMatrix<T>(matrix: T[][]): T[][] {
  return matrix.map((column) => [...column]);
}

function makeMatrix<T>(width: number, height: number, value: T): T[][] {
  return Array.from({ length: width }, () => Array.from({ length: height }, () => value));
}

function generateGrid(config: GameConfig): Terrain[][] {
  const entries = Object.entries(config.terrainWeights) as Array<[Terrain, number]>;
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  const grid = makeMatrix<Terrain>(config.width, config.height, "dirt");

  for (let x = 0; x < config.width; x += 1) {
    for (let y = 0; y < config.height; y += 1) {
      if (x === 0 || y === 0 || x === config.width - 1 || y === config.height - 1) {
        grid[x][y] = Math.random() < 0.18 ? "wall" : "dirt";
        continue;
      }

      let roll = Math.random() * total;
      for (const [terrain, weight] of entries) {
        roll -= weight;
        if (roll <= 0) {
          grid[x][y] = terrain === "fire" ? "dirt" : terrain;
          break;
        }
      }
    }
  }

  return grid;
}

function clearSpawnZone(grid: Terrain[][], center: Position): void {
  for (let x = center.x - 2; x <= center.x + 2; x += 1) {
    for (let y = center.y - 2; y <= center.y + 2; y += 1) {
      if (grid[x]?.[y]) grid[x][y] = "dirt";
    }
  }
}

function spawnZombies(state: GameState): void {
  const spawnable: Position[] = [];
  for (let x = 0; x < state.config.width; x += 1) {
    for (let y = 0; y < state.config.height; y += 1) {
      const pos = { x, y };
      if (distance(pos, state.human.pos) <= 4) continue;
      if (getCell(state, x, y) === "wall") continue;
      spawnable.push(pos);
    }
  }

  for (const [type, count] of Object.entries(state.config.zombies) as Array<[ZombieType, number]>) {
    for (let i = 0; i < count && spawnable.length > 0; i += 1) {
      const index = Math.floor(Math.random() * spawnable.length);
      const [pos] = spawnable.splice(index, 1);
      state.zombies.push(makeZombie(state, type, pos));
    }
  }
}

function makeZombie(state: GameState, type: ZombieType, pos: Position): Zombie {
  const hpByType: Record<ZombieType, number> = {
    normal: 2,
    fast: 1,
    exploding: 2,
    vampire: 3,
    sick: 2,
  };
  return {
    id: state.nextZombieId++,
    type,
    pos,
    hp: hpByType[type],
    maxHp: hpByType[type],
    burningTurns: 0,
  };
}
