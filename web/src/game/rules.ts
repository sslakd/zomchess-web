import type { ActionResult, GameState, Position, Terrain, Tool, Zombie, ZombieType } from "./types";
import {
  addLog,
  distance,
  getCell,
  inBounds,
  livingZombies,
  markTurnStart,
  samePos,
  setCell,
  zombieAt,
} from "./state";

const TERRAIN_COST: Record<Terrain, number> = {
  dirt: 1,
  water: 2,
  wall: Number.POSITIVE_INFINITY,
  fire: 1,
  forest: 1,
  ice: 1,
};

const ZOMBIE_DAMAGE: Record<ZombieType, number> = {
  normal: 1,
  fast: 1,
  exploding: 1,
  vampire: 1,
  sick: 1,
};

export function selectTool(state: GameState, tool: Tool): void {
  state.selectedTool = tool;
}

export function performSelectedAction(state: GameState, target: Position): ActionResult {
  if (state.gameOver || state.gameWon) return fail("This operation is already complete.");
  if (state.phase !== "human") return fail("Wait for the human turn.");
  if (!inBounds(state, target)) return fail("Target is outside the map.");

  switch (state.selectedTool) {
    case "move":
      return moveHuman(state, target);
    case "knife":
      return knife(state, target);
    case "pistol":
      return shootPistol(state, target);
    case "shotgun":
      return shootShotgun(state, target);
    case "grenade":
      return throwGrenade(state, target);
    case "molotov":
      return throwMolotov(state, target);
    case "mine":
      return placeMine(state);
    case "icepick":
      return useIcePick(state);
  }
}

export function moveHumanBy(state: GameState, dx: number, dy: number): ActionResult {
  if (state.gameOver || state.gameWon) return fail("This operation is already complete.");
  if (state.phase !== "human") return fail("Wait for the human turn.");
  return moveHuman(state, { x: state.human.pos.x + dx, y: state.human.pos.y + dy });
}

export function endHumanTurn(state: GameState): void {
  if (state.gameOver || state.gameWon || state.phase !== "human") return;
  state.phase = "zombie";
  addLog(state, "Zombie phase begins.", "event");
  runZombieTurn(state);
  if (!state.gameOver && !state.gameWon) {
    state.phase = "environment";
    runEnvironmentTurn(state);
  }
  if (!state.gameOver && !state.gameWon) {
    state.turn += 1;
    state.phase = "human";
    rollStamina(state);
    markTurnStart(state);
    addLog(state, `Turn ${state.turn}. Stamina refreshed to ${state.human.stamina}.`, "good");
  }
  checkVictory(state);
}

export function checkVictory(state: GameState): void {
  if (state.human.hp <= 0) {
    state.gameOver = true;
    state.message = "You were overwhelmed.";
    addLog(state, "Defeat: HP reached 0.", "damage");
    return;
  }
  if (state.turn > state.config.turnLimit) {
    state.gameOver = true;
    state.message = "The operation ran out of time.";
    addLog(state, "Defeat: turn limit exceeded.", "damage");
    return;
  }
  if (livingZombies(state).length === 0) {
    state.gameWon = true;
    state.message = "Area cleared. Victory.";
    addLog(state, "Victory: all zombies eliminated.", "good");
  }
}

export function movementCost(state: GameState, pos: Position): number {
  const terrain = getCell(state, pos.x, pos.y);
  return terrain ? TERRAIN_COST[terrain] : Number.POSITIVE_INFINITY;
}

function moveHuman(state: GameState, target: Position): ActionResult {
  if (distance(state.human.pos, target) !== 1) return fail("Move to one adjacent tile.");
  if (zombieAt(state, target)) return fail("A zombie blocks that tile.");
  const terrain = getCell(state, target.x, target.y);
  if (!terrain || terrain === "wall") return fail("That tile is blocked.");
  const cost = movementCost(state, target);
  if (state.human.stamina < cost) return fail(`Need ${cost} stamina.`);

  state.human.stamina -= cost;
  state.human.pos = { ...target };
  addLog(state, `Moved to (${target.x}, ${target.y}).`, "info");

  if (terrain === "fire") {
    damageHuman(state, 1, "You stepped through fire.");
  }
  if (terrain === "ice" && Math.random() < 0.35) {
    addLog(state, "The ice is slick, but you keep your footing.", "event");
  }
  triggerMineAt(state, target, false);
  checkVictory(state);
  return ok("Moved.");
}

function knife(state: GameState, target: Position): ActionResult {
  if (state.human.stamina < 1) return fail("Need 1 stamina.");
  if (distance(state.human.pos, target) > 1) return fail("Knife only hits adjacent tiles.");
  const zombie = zombieAt(state, target);
  if (!zombie) return fail("No zombie there.");
  state.human.stamina -= 1;
  damageZombie(state, zombie, 2, "Knife");
  checkVictory(state);
  return ok("Knife attack.");
}

function shootPistol(state: GameState, target: Position): ActionResult {
  if (state.human.stamina < 1) return fail("Need 1 stamina.");
  if (state.human.pistolAmmo <= 0) return fail("No pistol ammo.");
  if (!isStraightLine(state.human.pos, target)) return fail("Pistol can only target horizontal or vertical tiles.");
  if (distance(state.human.pos, target) > 7) return fail("Pistol target is too far.");
  const zombie = zombieAt(state, target);
  if (!zombie) return fail("No zombie there.");
  state.human.stamina -= 1;
  state.human.pistolAmmo -= 1;
  damageZombie(state, zombie, 2, "Pistol");
  checkVictory(state);
  return ok("Pistol fired.");
}

function shootShotgun(state: GameState, target: Position): ActionResult {
  if (state.human.stamina < 2) return fail("Need 2 stamina.");
  if (state.human.shotgunAmmo <= 0) return fail("No shotgun shells.");
  if (!isStraightLine(state.human.pos, target)) return fail("Shotgun can only target horizontal or vertical tiles.");
  if (distance(state.human.pos, target) > 4) return fail("Shotgun target is too far.");
  state.human.stamina -= 2;
  state.human.shotgunAmmo -= 1;

  const blast = cellsAround(target, 1).filter((pos) => inBounds(state, pos));
  let hits = 0;
  for (const pos of blast) {
    const zombie = zombieAt(state, pos);
    if (zombie) {
      hits += 1;
      damageZombie(state, zombie, samePos(pos, target) ? 3 : 1, "Shotgun");
    }
  }
  addLog(state, hits > 0 ? `Shotgun hit ${hits} target(s).` : "Shotgun blast hit nothing.", hits > 0 ? "damage" : "info");
  checkVictory(state);
  return ok("Shotgun fired.");
}

function throwGrenade(state: GameState, target: Position): ActionResult {
  if (state.human.stamina < 2) return fail("Need 2 stamina.");
  if (state.human.grenades <= 0) return fail("No grenades.");
  if (!isStraightLine(state.human.pos, target)) return fail("Grenade can only target horizontal or vertical tiles.");
  if (distance(state.human.pos, target) > 6) return fail("Grenade target is too far.");
  if (getCell(state, target.x, target.y) === "wall") return fail("Cannot throw into a wall.");
  state.human.stamina -= 2;
  state.human.grenades -= 1;
  state.grenades.push({ pos: { ...target }, fuse: 1 });
  addLog(state, `Grenade armed at (${target.x}, ${target.y}).`, "event");
  return ok("Grenade thrown.");
}

function throwMolotov(state: GameState, target: Position): ActionResult {
  if (state.human.stamina < 2) return fail("Need 2 stamina.");
  if (state.human.molotovs <= 0) return fail("No molotovs.");
  if (!isStraightLine(state.human.pos, target)) return fail("Molotov can only target horizontal or vertical tiles.");
  if (distance(state.human.pos, target) > 5) return fail("Molotov target is too far.");
  const terrain = getCell(state, target.x, target.y);
  if (!terrain || terrain === "wall" || terrain === "water") return fail("Molotov fizzles there.");
  state.human.stamina -= 2;
  state.human.molotovs -= 1;
  setCell(state, target, "fire");
  addLog(state, `Molotov ignited (${target.x}, ${target.y}).`, "event");
  const zombie = zombieAt(state, target);
  if (zombie) damageZombie(state, zombie, 1, "Molotov impact");
  checkVictory(state);
  return ok("Molotov thrown.");
}

function placeMine(state: GameState): ActionResult {
  if (state.human.stamina < 1) return fail("Need 1 stamina.");
  if (state.human.mines <= 0) return fail("No mines.");
  const pos = state.human.pos;
  if (state.mines[pos.x][pos.y]) return fail("A mine is already here.");
  state.human.stamina -= 1;
  state.human.mines -= 1;
  state.mines[pos.x][pos.y] = true;
  addLog(state, `Mine placed at (${pos.x}, ${pos.y}).`, "event");
  return ok("Mine placed.");
}

function useIcePick(state: GameState): ActionResult {
  if (state.human.stamina < 1) return fail("Need 1 stamina.");
  const pos = state.human.pos;
  if (getCell(state, pos.x, pos.y) !== "ice") return fail("Stand on ice to use the ice pick.");
  state.human.stamina -= 1;
  setCell(state, pos, "water");
  addLog(state, "Ice pick broke the ice into water.", "event");
  return ok("Ice broken.");
}

function runZombieTurn(state: GameState): void {
  for (const zombie of livingZombies(state)) {
    if (state.gameOver) return;
    if (zombie.burningTurns > 0) {
      zombie.burningTurns -= 1;
      damageZombie(state, zombie, 1, "Fire");
      if (zombie.hp <= 0) continue;
    }
    const moves = zombie.type === "fast" ? 2 : 1;
    for (let step = 0; step < moves; step += 1) {
      if (distance(zombie.pos, state.human.pos) <= 1) {
        zombieAttack(state, zombie);
        break;
      }
      const next = bestZombieStep(state, zombie);
      if (!next) break;
      zombie.pos = next;
      triggerMineAt(state, zombie.pos, true);
      if (zombie.hp <= 0) break;
      if (getCell(state, zombie.pos.x, zombie.pos.y) === "fire") {
        zombie.burningTurns = Math.max(zombie.burningTurns, 2);
      }
      if (distance(zombie.pos, state.human.pos) <= 1) {
        zombieAttack(state, zombie);
        break;
      }
    }
  }
  checkVictory(state);
}

function runEnvironmentTurn(state: GameState): void {
  for (const grenade of state.grenades) grenade.fuse -= 1;
  const exploding = state.grenades.filter((grenade) => grenade.fuse <= 0);
  state.grenades = state.grenades.filter((grenade) => grenade.fuse > 0);
  for (const grenade of exploding) explodeAt(state, grenade.pos, 2, 3, "Grenade");

  const fires: Position[] = [];
  for (let x = 0; x < state.config.width; x += 1) {
    for (let y = 0; y < state.config.height; y += 1) {
      if (getCell(state, x, y) === "fire") fires.push({ x, y });
    }
  }
  for (const fire of fires) {
    if (samePos(fire, state.human.pos)) damageHuman(state, 1, "Fire burned you.");
    for (const zombie of livingZombies(state)) {
      if (samePos(zombie.pos, fire)) zombie.burningTurns = Math.max(zombie.burningTurns, 1);
    }
    for (const neighbor of orthogonal(fire)) {
      if (getCell(state, neighbor.x, neighbor.y) === "forest" && Math.random() < 0.18) {
        setCell(state, neighbor, "fire");
        addLog(state, "Forest fire spread.", "event");
      }
    }
    if (Math.random() < 0.16) setCell(state, fire, "dirt");
  }
  checkVictory(state);
}

function rollStamina(state: GameState): void {
  const min = state.human.sickTurns > 0 ? 1 : 2;
  if (state.human.sickTurns > 0) {
    state.human.sickTurns -= 1;
    addLog(state, "Sickness weakens your stamina roll.", "damage");
  }
  state.human.stamina = randomInt(min, state.human.maxStamina);
}

function bestZombieStep(state: GameState, zombie: Zombie): Position | undefined {
  const candidates = cellsAround(zombie.pos, 1)
    .filter((pos) => !samePos(pos, zombie.pos))
    .filter((pos) => inBounds(state, pos))
    .filter((pos) => getCell(state, pos.x, pos.y) !== "wall")
    .filter((pos) => !zombieAt(state, pos))
    .filter((pos) => !samePos(pos, state.human.pos));

  candidates.sort((a, b) => distance(a, state.human.pos) - distance(b, state.human.pos));
  return candidates[0];
}

function zombieAttack(state: GameState, zombie: Zombie): void {
  const damage = ZOMBIE_DAMAGE[zombie.type];
  damageHuman(state, damage, `${zombieName(zombie)} attacked.`);
  if (zombie.type === "vampire" && zombie.hp > 0) {
    zombie.hp = Math.min(zombie.maxHp, zombie.hp + 1);
    addLog(state, "Vampire restored 1 HP.", "damage");
  }
  if (zombie.type === "sick") {
    state.human.sickTurns = Math.max(state.human.sickTurns, 2);
    addLog(state, "Sick carrier infected you.", "damage");
  }
}

function damageHuman(state: GameState, amount: number, reason: string): void {
  state.human.hp = Math.max(0, state.human.hp - amount);
  addLog(state, `${reason} (-${amount} HP)`, "damage");
  checkVictory(state);
}

function damageZombie(state: GameState, zombie: Zombie, amount: number, source: string): void {
  zombie.hp = Math.max(0, zombie.hp - amount);
  addLog(state, `${source} hit ${zombieName(zombie)} for ${amount}.`, "damage");
  if (zombie.hp <= 0) {
    addLog(state, `${zombieName(zombie)} destroyed.`, "good");
    if (zombie.type === "exploding") explodeAt(state, zombie.pos, 1, 1, "Exploder");
  }
}

function explodeAt(state: GameState, center: Position, radius: number, damage: number, source: string): void {
  addLog(state, `${source} exploded at (${center.x}, ${center.y}).`, "event");
  for (const pos of cellsAround(center, radius)) {
    if (!inBounds(state, pos)) continue;
    if (samePos(pos, state.human.pos)) damageHuman(state, damage, `${source} blast`);
    const zombie = zombieAt(state, pos);
    if (zombie) {
      zombie.hp = Math.max(0, zombie.hp - damage);
      addLog(state, `${source} blast hit ${zombieName(zombie)} for ${damage}.`, "damage");
    }
    if (getCell(state, pos.x, pos.y) === "wall") setCell(state, pos, "dirt");
  }
}

function triggerMineAt(state: GameState, pos: Position, zombieTriggered: boolean): void {
  if (!state.mines[pos.x]?.[pos.y]) return;
  state.mines[pos.x][pos.y] = false;
  explodeAt(state, pos, 1, zombieTriggered ? 3 : 2, "Mine");
}

function cellsAround(center: Position, radius: number): Position[] {
  const cells: Position[] = [];
  for (let dx = -radius; dx <= radius; dx += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      if (Math.abs(dx) + Math.abs(dy) > radius) continue;
      cells.push({ x: center.x + dx, y: center.y + dy });
    }
  }
  return cells;
}

function isStraightLine(a: Position, b: Position): boolean {
  return a.x === b.x || a.y === b.y;
}

function orthogonal(center: Position): Position[] {
  return [
    { x: center.x + 1, y: center.y },
    { x: center.x - 1, y: center.y },
    { x: center.x, y: center.y + 1 },
    { x: center.x, y: center.y - 1 },
  ];
}

function zombieName(zombie: Zombie): string {
  return `${zombie.type} #${zombie.id}`;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function ok(message: string): ActionResult {
  return { ok: true, message };
}

function fail(message: string): ActionResult {
  return { ok: false, message };
}
