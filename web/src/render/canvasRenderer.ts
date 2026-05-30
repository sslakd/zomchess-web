import type { GameState, Position, Terrain, ZombieType } from "../game/types";
import { getCell, livingZombies } from "../game/state";

const TERRAIN_COLOR: Record<Terrain, string> = {
  dirt: "#514d43",
  water: "#3d5960",
  wall: "#202426",
  fire: "#7a4739",
  forest: "#3f5746",
  ice: "#87999d",
};

const TERRAIN_GLYPH: Record<Terrain, string> = {
  dirt: "",
  water: "~",
  wall: "",
  fire: "",
  forest: "",
  ice: "",
};

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cellSize = 32;
  private pixelRatio = 1;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context is unavailable.");
    this.canvas = canvas;
    this.ctx = ctx;
  }

  resize(state: GameState): void {
    const rect = this.canvas.getBoundingClientRect();
    const size = Math.max(320, Math.floor(Math.min(rect.width, window.innerHeight - 110 || rect.width)));
    this.pixelRatio = window.devicePixelRatio || 1;
    this.canvas.width = Math.floor(size * this.pixelRatio);
    this.canvas.height = Math.floor(size * this.pixelRatio);
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
    this.ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    this.cellSize = size / Math.max(state.config.width, state.config.height);
  }

  render(state: GameState): void {
    const ctx = this.ctx;
    const width = state.config.width * this.cellSize;
    const height = state.config.height * this.cellSize;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = "#15191a";
    ctx.fillRect(0, 0, width, height);

    this.drawTerrain(state);
    this.drawMarkers(state);
    this.drawEntities(state);
    this.drawOverlay(state);
  }

  tileFromEvent(event: MouseEvent): Position | undefined {
    const rect = this.canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * (this.canvas.width / this.pixelRatio / this.cellSize));
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * (this.canvas.height / this.pixelRatio / this.cellSize));
    return { x, y };
  }

  private drawTerrain(state: GameState): void {
    const ctx = this.ctx;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let x = 0; x < state.config.width; x += 1) {
      for (let y = 0; y < state.config.height; y += 1) {
        const terrain = getCell(state, x, y) ?? "dirt";
        const px = x * this.cellSize;
        const py = y * this.cellSize;
        ctx.fillStyle = TERRAIN_COLOR[terrain];
        ctx.fillRect(px, py, this.cellSize, this.cellSize);
        ctx.strokeStyle = "rgba(238, 245, 233, 0.08)";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, this.cellSize - 1, this.cellSize - 1);

        this.drawTerrainTexture(terrain, px, py);

        const glyph = TERRAIN_GLYPH[terrain];
        if (glyph) {
          ctx.fillStyle = "rgba(235, 244, 239, 0.42)";
          ctx.font = `${Math.max(11, this.cellSize * 0.34)}px ui-sans-serif, system-ui`;
          ctx.fillText(glyph, px + this.cellSize / 2, py + this.cellSize / 2);
        }
      }
    }
  }

  private drawMarkers(state: GameState): void {
    const ctx = this.ctx;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let x = 0; x < state.config.width; x += 1) {
      for (let y = 0; y < state.config.height; y += 1) {
        if (state.mines[x]?.[y]) this.drawBadge("M", x, y, "#e2554f", "#fff3ef");
      }
    }
    for (const grenade of state.grenades) {
      this.drawBadge(String(grenade.fuse), grenade.pos.x, grenade.pos.y, "#d1a344", "#18130a");
    }
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
  }

  private drawEntities(state: GameState): void {
    for (const zombie of livingZombies(state)) {
      const hpRatio = zombie.hp / zombie.maxHp;
      this.drawZombieIcon(zombie.type, zombie.pos.x, zombie.pos.y, hpRatio);
      this.drawHealthBar(zombie.pos, hpRatio, "#d77b59");
    }

    this.drawHumanIcon(state.human.pos.x, state.human.pos.y);
    this.drawHealthBar(state.human.pos, state.human.hp / state.human.maxHp, "#78d096");
  }

  private drawOverlay(state: GameState): void {
    if (!state.gameOver && !state.gameWon) return;
    const ctx = this.ctx;
    const width = state.config.width * this.cellSize;
    const height = state.config.height * this.cellSize;
    ctx.fillStyle = "rgba(0, 0, 0, 0.58)";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = state.gameWon ? "#adf3bf" : "#ffb3a9";
    ctx.font = `700 ${Math.max(24, this.cellSize * 0.9)}px ui-sans-serif, system-ui`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.gameWon ? "VICTORY" : "DEFEAT", width / 2, height / 2 - 16);
    ctx.font = `500 ${Math.max(13, this.cellSize * 0.38)}px ui-sans-serif, system-ui`;
    ctx.fillStyle = "#edf5f0";
    ctx.fillText(state.message, width / 2, height / 2 + 22);
  }

  private drawTerrainTexture(terrain: Terrain, px: number, py: number): void {
    const ctx = this.ctx;
    const s = this.cellSize;
    ctx.save();
    ctx.lineWidth = Math.max(1, s * 0.035);

    if (terrain === "forest") {
      ctx.strokeStyle = "rgba(222, 238, 217, 0.16)";
      ctx.beginPath();
      ctx.moveTo(px + s * 0.5, py + s * 0.22);
      ctx.lineTo(px + s * 0.28, py + s * 0.58);
      ctx.lineTo(px + s * 0.72, py + s * 0.58);
      ctx.closePath();
      ctx.stroke();
    } else if (terrain === "fire") {
      ctx.fillStyle = "rgba(238, 177, 105, 0.32)";
      ctx.beginPath();
      ctx.ellipse(px + s * 0.5, py + s * 0.56, s * 0.18, s * 0.27, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (terrain === "ice") {
      ctx.strokeStyle = "rgba(235, 249, 255, 0.28)";
      ctx.beginPath();
      ctx.moveTo(px + s * 0.24, py + s * 0.32);
      ctx.lineTo(px + s * 0.76, py + s * 0.68);
      ctx.moveTo(px + s * 0.7, py + s * 0.28);
      ctx.lineTo(px + s * 0.35, py + s * 0.74);
      ctx.stroke();
    } else if (terrain === "wall") {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
      ctx.beginPath();
      ctx.moveTo(px + s * 0.18, py + s * 0.38);
      ctx.lineTo(px + s * 0.82, py + s * 0.38);
      ctx.moveTo(px + s * 0.18, py + s * 0.62);
      ctx.lineTo(px + s * 0.82, py + s * 0.62);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawHumanIcon(x: number, y: number): void {
    const ctx = this.ctx;
    const cx = x * this.cellSize + this.cellSize / 2;
    const cy = y * this.cellSize + this.cellSize / 2;
    const r = this.cellSize;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(241, 223, 155, 0.35)";
    ctx.shadowBlur = r * 0.16;

    ctx.fillStyle = "#f1df9b";
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.22, r * 0.13, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#f1df9b";
    ctx.lineWidth = Math.max(3, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.08);
    ctx.lineTo(cx, cy + r * 0.18);
    ctx.moveTo(cx - r * 0.18, cy + r * 0.02);
    ctx.lineTo(cx + r * 0.18, cy + r * 0.02);
    ctx.moveTo(cx, cy + r * 0.18);
    ctx.lineTo(cx - r * 0.16, cy + r * 0.36);
    ctx.moveTo(cx, cy + r * 0.18);
    ctx.lineTo(cx + r * 0.16, cy + r * 0.36);
    ctx.stroke();
    ctx.restore();
  }

  private drawZombieIcon(type: ZombieType, x: number, y: number, hpRatio: number): void {
    const ctx = this.ctx;
    const cx = x * this.cellSize + this.cellSize / 2;
    const cy = y * this.cellSize + this.cellSize / 2;
    const s = this.cellSize;
    const fill = hpRatio > 0.5 ? "#8ebc84" : "#c98864";

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = s * 0.08;

    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.04, s * 0.29, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#111716";
    ctx.beginPath();
    ctx.arc(cx - s * 0.1, cy - s * 0.08, s * 0.035, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.1, cy - s * 0.08, s * 0.035, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#111716";
    ctx.lineWidth = Math.max(1.5, s * 0.045);
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.11, cy + s * 0.08);
    ctx.lineTo(cx + s * 0.11, cy + s * 0.08);
    ctx.stroke();

    if (type === "fast") {
      ctx.strokeStyle = "#d9f5ef";
      ctx.lineWidth = Math.max(2, s * 0.055);
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.38, cy - s * 0.18);
      ctx.lineTo(cx - s * 0.2, cy - s * 0.18);
      ctx.moveTo(cx - s * 0.42, cy);
      ctx.lineTo(cx - s * 0.22, cy);
      ctx.stroke();
    } else if (type === "exploding") {
      ctx.strokeStyle = "#ffd37a";
      ctx.lineWidth = Math.max(2, s * 0.055);
      for (let i = 0; i < 8; i += 1) {
        const angle = (Math.PI * 2 * i) / 8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * s * 0.34, cy + Math.sin(angle) * s * 0.34);
        ctx.lineTo(cx + Math.cos(angle) * s * 0.44, cy + Math.sin(angle) * s * 0.44);
        ctx.stroke();
      }
    } else if (type === "vampire") {
      ctx.fillStyle = "#f4ece8";
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.08, cy + s * 0.11);
      ctx.lineTo(cx - s * 0.03, cy + s * 0.22);
      ctx.lineTo(cx + s * 0.02, cy + s * 0.11);
      ctx.moveTo(cx + s * 0.08, cy + s * 0.11);
      ctx.lineTo(cx + s * 0.03, cy + s * 0.22);
      ctx.lineTo(cx - s * 0.02, cy + s * 0.11);
      ctx.fill();
    } else if (type === "sick") {
      ctx.fillStyle = "rgba(176, 222, 102, 0.9)";
      ctx.beginPath();
      ctx.arc(cx + s * 0.24, cy - s * 0.24, s * 0.07, 0, Math.PI * 2);
      ctx.arc(cx - s * 0.22, cy + s * 0.22, s * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawBadge(label: string, x: number, y: number, fill: string, text: string): void {
    const ctx = this.ctx;
    const size = this.cellSize * 0.42;
    const px = x * this.cellSize + this.cellSize - size - 3;
    const py = y * this.cellSize + 3;
    ctx.fillStyle = fill;
    ctx.fillRect(px, py, size, size);
    ctx.fillStyle = text;
    ctx.font = `800 ${Math.max(10, this.cellSize * 0.24)}px ui-sans-serif, system-ui`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, px + size / 2, py + size / 2);
  }

  private drawHealthBar(pos: Position, ratio: number, color: string): void {
    const ctx = this.ctx;
    const w = this.cellSize * 0.62;
    const h = Math.max(3, this.cellSize * 0.08);
    const x = pos.x * this.cellSize + (this.cellSize - w) / 2;
    const y = pos.y * this.cellSize + this.cellSize - h - 3;
    ctx.fillStyle = "rgba(0,0,0,0.44)";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, ratio)) * w, h);
  }
}
