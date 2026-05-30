import type { GameState, Tool } from "../game/types";
import { livingZombies } from "../game/state";

export interface HudCallbacks {
  onSelectTool(tool: Tool): void;
  onEndTurn(): void;
  onResetTurn(): void;
  onNewGame(): void;
}

export const TOOL_SHORTCUTS: Record<Tool, string> = {
  move: "1",
  knife: "2",
  pistol: "3",
  shotgun: "4",
  grenade: "5",
  molotov: "6",
  mine: "7",
  icepick: "8",
};

const TOOLS: Array<{ id: Tool; label: string; count: (state: GameState) => string; disabled: (state: GameState) => boolean }> = [
  { id: "move", label: "Move", count: () => "", disabled: () => false },
  { id: "knife", label: "Knife", count: () => "inf", disabled: () => false },
  { id: "pistol", label: "Pistol", count: (s) => String(s.human.pistolAmmo), disabled: (s) => s.human.pistolAmmo <= 0 },
  { id: "shotgun", label: "Shotgun", count: (s) => String(s.human.shotgunAmmo), disabled: (s) => s.human.shotgunAmmo <= 0 },
  { id: "grenade", label: "Grenade", count: (s) => String(s.human.grenades), disabled: (s) => s.human.grenades <= 0 },
  { id: "molotov", label: "Molotov", count: (s) => String(s.human.molotovs), disabled: (s) => s.human.molotovs <= 0 },
  { id: "mine", label: "Mine", count: (s) => String(s.human.mines), disabled: (s) => s.human.mines <= 0 },
  { id: "icepick", label: "Ice Pick", count: () => "", disabled: () => false },
];

export class Hud {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
  }

  render(state: GameState): void {
    const zombiesAlive = livingZombies(state).length;
    this.root.innerHTML = `
      ${state.gameOver || state.gameWon ? `<div class="status-banner">${state.message}</div>` : ""}
      <section class="panel">
        <h2 class="panel-title">Operation</h2>
        <div class="stats-grid">
          ${stat("Turn", `${state.turn}/${state.config.turnLimit}`)}
          ${stat("Phase", labelPhase(state.phase))}
          ${stat("Zombies", String(zombiesAlive))}
          ${stat("Tool", labelTool(state.selectedTool))}
          ${stat("Resets", String(state.turnResetsRemaining))}
        </div>
      </section>

      <section class="panel">
        <h2 class="panel-title">Human</h2>
        <div class="stats-grid">
          ${stat("HP", `${state.human.hp}/${state.human.maxHp}`)}
          ${stat("Stamina", `${state.human.stamina}/${state.human.maxStamina}`)}
          ${stat("Pistol", String(state.human.pistolAmmo))}
          ${stat("Shotgun", String(state.human.shotgunAmmo))}
          ${stat("Grenades", String(state.human.grenades))}
          ${stat("Mines", String(state.human.mines))}
        </div>
      </section>

      <section class="panel">
        <h2 class="panel-title">Actions</h2>
        <div class="tools">
          ${TOOLS.map((tool) => toolButton(tool, state)).join("")}
        </div>
        <div class="shortcut-row">
          <span><kbd>Arrows</kbd> move</span>
          <span><kbd>Space</kbd> interact</span>
          <span><kbd>Enter</kbd> end</span>
          <span><kbd>R</kbd> reset</span>
          <span><kbd>N</kbd> new</span>
        </div>
      </section>

      <section class="panel">
        <div class="action-row">
          <button class="action-button primary" data-action="end-turn" ${state.phase !== "human" || state.gameOver || state.gameWon ? "disabled" : ""}>End Turn <kbd>Enter</kbd></button>
          <button class="action-button" data-action="reset-turn" ${state.phase !== "human" || state.gameOver || state.gameWon || state.turnResetsRemaining <= 0 ? "disabled" : ""}>Reset <kbd>R</kbd></button>
          <button class="action-button" data-action="new-game">New <kbd>N</kbd></button>
        </div>
      </section>

      <section class="panel">
        <h2 class="panel-title">Legend</h2>
        <div class="legend-grid">
          ${legendSwatch("#514d43", "Dirt", "normal move")}
          ${legendSwatch("#3d5960", "Water", "cost 2")}
          ${legendSwatch("#202426", "Wall", "blocked")}
          ${legendSwatch("#7a4739", "Fire", "burns")}
          ${legendSwatch("#3f5746", "Forest", "can burn")}
          ${legendSwatch("#87999d", "Ice", "ice pick")}
          ${legendIcon("person", "Human", "yellow figure")}
          ${legendIcon("zombie", "Zombie", "green face")}
          ${legendIcon("fast", "Fast", "speed marks")}
          ${legendIcon("exploding", "Exploder", "blast rays")}
          ${legendIcon("vampire", "Vampire", "fangs")}
          ${legendIcon("sick", "Sick", "green spots")}
          ${legendBadge("M", "Mine", "red badge")}
          ${legendBadge("1", "Grenade", "fuse badge")}
        </div>
      </section>

      <section class="panel">
        <h2 class="panel-title">Radar Log</h2>
        <div class="log">
          ${state.logs.map((line) => `<p class="log-line ${line.kind}">${escapeHtml(line.text)}</p>`).join("")}
        </div>
      </section>
    `;

    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-tool]")) {
      button.addEventListener("click", () => this.callbacks.onSelectTool(button.dataset.tool as Tool));
    }
    this.root.querySelector<HTMLButtonElement>("[data-action='end-turn']")?.addEventListener("click", this.callbacks.onEndTurn);
    this.root.querySelector<HTMLButtonElement>("[data-action='reset-turn']")?.addEventListener("click", this.callbacks.onResetTurn);
    this.root.querySelector<HTMLButtonElement>("[data-action='new-game']")?.addEventListener("click", this.callbacks.onNewGame);
  }
}

function stat(label: string, value: string): string {
  return `
    <div class="stat">
      <div class="stat-label">${label}</div>
      <div class="stat-value">${escapeHtml(value)}</div>
    </div>
  `;
}

function toolButton(
  tool: { id: Tool; label: string; count: (state: GameState) => string; disabled: (state: GameState) => boolean },
  state: GameState,
): string {
  const disabled = tool.disabled(state) || state.phase !== "human" || state.gameOver || state.gameWon;
  const active = state.selectedTool === tool.id ? " active" : "";
  const count = tool.count(state);
  return `<button class="tool-button${active}" data-tool="${tool.id}" ${disabled ? "disabled" : ""}><kbd>${TOOL_SHORTCUTS[tool.id]}</kbd> ${tool.label}${count ? ` (${count})` : ""}</button>`;
}

function labelPhase(phase: GameState["phase"]): string {
  if (phase === "human") return "Human";
  if (phase === "zombie") return "Zombie";
  return "Environment";
}

function labelTool(tool: Tool): string {
  return tool
    .replace("icepick", "Ice Pick")
    .replace(/^\w/, (char) => char.toUpperCase());
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return entities[char] ?? char;
  });
}

function legendSwatch(color: string, label: string, note: string): string {
  return `
    <div class="legend-item">
      <span class="legend-swatch" style="background:${color}"></span>
      <span><strong>${label}</strong><small>${note}</small></span>
    </div>
  `;
}

function legendBadge(label: string, title: string, note: string): string {
  return `
    <div class="legend-item">
      <span class="legend-badge">${label}</span>
      <span><strong>${title}</strong><small>${note}</small></span>
    </div>
  `;
}

function legendIcon(kind: string, title: string, note: string): string {
  return `
    <div class="legend-item">
      <span class="legend-icon ${kind}"></span>
      <span><strong>${title}</strong><small>${note}</small></span>
    </div>
  `;
}
