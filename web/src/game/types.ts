export type Terrain = "dirt" | "water" | "wall" | "fire" | "forest" | "ice";
export type ZombieType = "normal" | "fast" | "exploding" | "vampire" | "sick";
export type TurnPhase = "human" | "zombie" | "environment";
export type Tool = "move" | "knife" | "pistol" | "shotgun" | "grenade" | "molotov" | "mine" | "icepick";
export type Difficulty = "easy" | "medium" | "hard";
export type LogKind = "info" | "event" | "damage" | "good";

export interface Position {
  x: number;
  y: number;
}

export interface Human {
  pos: Position;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  pistolAmmo: number;
  shotgunAmmo: number;
  grenades: number;
  mines: number;
  molotovs: number;
  frozen: boolean;
  sickTurns: number;
}

export interface Zombie {
  id: number;
  type: ZombieType;
  pos: Position;
  hp: number;
  maxHp: number;
  burningTurns: number;
}

export interface Grenade {
  pos: Position;
  fuse: number;
}

export interface LogLine {
  text: string;
  kind: LogKind;
}

export interface GameConfig {
  width: number;
  height: number;
  turnLimit: number;
  humanHp: number;
  maxStamina: number;
  pistolAmmo: number;
  shotgunAmmo: number;
  grenades: number;
  mines: number;
  molotovs: number;
  zombies: Record<ZombieType, number>;
  terrainWeights: Record<Terrain, number>;
}

export interface GameState {
  config: GameConfig;
  difficulty: Difficulty;
  phase: TurnPhase;
  turn: number;
  selectedTool: Tool;
  grid: Terrain[][];
  mines: boolean[][];
  human: Human;
  zombies: Zombie[];
  grenades: Grenade[];
  logs: LogLine[];
  gameOver: boolean;
  gameWon: boolean;
  message: string;
  nextZombieId: number;
  turnResetsRemaining: number;
  turnStartSnapshot: TurnSnapshot | null;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}

export interface TurnSnapshot {
  phase: TurnPhase;
  turn: number;
  selectedTool: Tool;
  grid: Terrain[][];
  mines: boolean[][];
  human: Human;
  zombies: Zombie[];
  grenades: Grenade[];
  gameOver: boolean;
  gameWon: boolean;
  message: string;
  nextZombieId: number;
}

export const TERRAIN_LABEL: Record<Terrain, string> = {
  dirt: "Dirt",
  water: "Water",
  wall: "Wall",
  fire: "Fire",
  forest: "Forest",
  ice: "Ice",
};

export const ZOMBIE_LABEL: Record<ZombieType, string> = {
  normal: "Normal",
  fast: "Sprinter",
  exploding: "Exploder",
  vampire: "Vampire",
  sick: "Sick",
};
