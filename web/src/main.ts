import "./style.css";
import { createGame, addLog, distance, livingZombies, resetCurrentTurn } from "./game/state";
import type { Difficulty, GameState, Position, Tool } from "./game/types";
import { checkVictory, endHumanTurn, moveHumanBy, performSelectedAction, selectTool } from "./game/rules";
import { CanvasRenderer } from "./render/canvasRenderer";
import { Hud, TOOL_SHORTCUTS } from "./ui/hud";

const canvas = document.querySelector<HTMLCanvasElement>("#game-canvas");
const hudRoot = document.querySelector<HTMLElement>("#hud");
const phaseSummaryNode = document.querySelector<HTMLElement>("#phase-summary");

if (!canvas || !hudRoot || !phaseSummaryNode) {
  throw new Error("Missing required DOM nodes.");
}

const phaseSummary = phaseSummaryNode;

let state: GameState = createGame("medium");
const renderer = new CanvasRenderer(canvas);
const hud = new Hud(hudRoot, {
  onSelectTool(tool: Tool) {
    selectTool(state, tool);
    render();
  },
  onEndTurn() {
    endHumanTurn(state);
    render();
  },
  onResetTurn() {
    if (!resetCurrentTurn(state)) addLog(state, "No turn reset is available right now.", "info");
    render();
  },
  onNewGame() {
    newGame(state.difficulty);
  },
});

function newGame(difficulty: Difficulty): void {
  state = createGame(difficulty);
  updateDifficultyButtons(difficulty);
  renderer.resize(state);
  render();
}

canvas.addEventListener("click", (event) => {
  const target = renderer.tileFromEvent(event);
  if (!target) return;
  const result = performSelectedAction(state, target);
  if (!result.ok) addLog(state, result.message, "info");
  checkVictory(state);
  render();
});

window.addEventListener("resize", () => {
  renderer.resize(state);
  render();
});

window.addEventListener("keydown", (event) => {
  const delta = arrowDelta(event.key);
  if (delta) {
    event.preventDefault();
    const result = moveHumanBy(state, delta.x, delta.y);
    if (!result.ok) addLog(state, result.message, "info");
    checkVictory(state);
    render();
    return;
  }

  const tool = toolForShortcut(event.key);
  if (tool) {
    event.preventDefault();
    selectTool(state, tool);
    render();
    return;
  }

  if (event.key === "Enter") {
    event.preventDefault();
    endHumanTurn(state);
    render();
    return;
  }

  if (event.key === " " || event.key === "Spacebar") {
    event.preventDefault();
    autoInteract();
    render();
    return;
  }

  if (event.key.toLowerCase() === "r") {
    event.preventDefault();
    if (!resetCurrentTurn(state)) addLog(state, "No turn reset is available right now.", "info");
    render();
    return;
  }

  if (event.key.toLowerCase() === "n") {
    event.preventDefault();
    newGame(state.difficulty);
  }
});

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-difficulty]")) {
  button.addEventListener("click", () => {
    const difficulty = button.dataset.difficulty as Difficulty;
    newGame(difficulty);
  });
}

function render(): void {
  phaseSummary.textContent = `${state.phase === "human" ? "Human turn" : state.phase === "zombie" ? "Zombie phase" : "Environment phase"} - ${state.message}`;
  renderer.render(state);
  hud.render(state);
}

function updateDifficultyButtons(difficulty: Difficulty): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-difficulty]")) {
    button.classList.toggle("active", button.dataset.difficulty === difficulty);
  }
}

function arrowDelta(key: string): { x: number; y: number } | null {
  switch (key) {
    case "ArrowUp":
      return { x: 0, y: -1 };
    case "ArrowDown":
      return { x: 0, y: 1 };
    case "ArrowLeft":
      return { x: -1, y: 0 };
    case "ArrowRight":
      return { x: 1, y: 0 };
    default:
      return null;
  }
}

function toolForShortcut(key: string): Tool | null {
  const entry = Object.entries(TOOL_SHORTCUTS).find(([, shortcut]) => shortcut === key);
  return entry ? (entry[0] as Tool) : null;
}

function autoInteract(): void {
  if (state.gameOver || state.gameWon || state.phase !== "human") {
    addLog(state, "Auto interact is only available on your turn.", "info");
    return;
  }

  const originalTool = state.selectedTool;
  const tool = originalTool === "move" ? "knife" : originalTool;

  if (tool === "mine" || tool === "icepick") {
    const result = performSelectedAction(state, state.human.pos);
    if (!result.ok) addLog(state, result.message, "info");
    checkVictory(state);
    return;
  }

  const target = findAutoTarget(tool);
  if (!target) {
    addLog(state, "No valid nearby interaction target.", "info");
    return;
  }

  if (tool !== originalTool) selectTool(state, tool);
  const result = performSelectedAction(state, target);
  if (!result.ok) addLog(state, result.message, "info");
  if (tool !== originalTool) selectTool(state, originalTool);
  checkVictory(state);
}

function findAutoTarget(tool: Tool): Position | null {
  const range = toolRange(tool);
  if (range <= 0) return null;

  const candidates = livingZombies(state)
    .filter((zombie) => distance(state.human.pos, zombie.pos) <= range)
    .filter((zombie) => isStraightLine(state.human.pos, zombie.pos))
    .sort((a, b) => {
      const distDiff = distance(state.human.pos, a.pos) - distance(state.human.pos, b.pos);
      if (distDiff !== 0) return distDiff;
      return clockwiseRank(a.pos) - clockwiseRank(b.pos);
    });

  return candidates[0]?.pos ?? null;
}

function toolRange(tool: Tool): number {
  switch (tool) {
    case "knife":
      return 1;
    case "pistol":
      return 7;
    case "shotgun":
      return 4;
    case "grenade":
      return 6;
    case "molotov":
      return 5;
    default:
      return 0;
  }
}

function clockwiseRank(pos: Position): number {
  const dx = Math.sign(pos.x - state.human.pos.x);
  const dy = Math.sign(pos.y - state.human.pos.y);
  const key = `${dx},${dy}`;
  const ranks: Record<string, number> = {
    "-1,0": 0,
    "0,-1": 1,
    "1,0": 2,
    "0,1": 3,
  };
  return ranks[key] ?? 4;
}

function isStraightLine(a: Position, b: Position): boolean {
  return a.x === b.x || a.y === b.y;
}

renderer.resize(state);
render();
