/**
 * js/hazards.js
 * Dynamic spreading fire & smoke hazard system for Building Evacuation (G0990).
 * Phase 4: Gradual room/corridor spread, danger zone blocking, visual animations,
 * and level-scaled hazard difficulty (no scoring logic).
 */
(function (global) {
  "use strict";

  const HAZARD_CELL_SIZE = 30; // Exact 2x2 multiple of 15px Pathfinder grid

  const HAZARD_TYPES = Object.freeze({
    SMOKE: "smoke",
    FIRE: "fire"
  });

  const HAZARD_PATTERNS = Object.freeze({
    RADIAL: "radial",
    CORRIDOR: "corridor"
  });

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function pointInRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  function circleIntersectsRect(cx, cy, radius, rect) {
    const closestX = clamp(cx, rect.x, rect.x + rect.w);
    const closestY = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= radius * radius;
  }

  class HazardCell {
    constructor(col, row, cellSize, type, options) {
      const cfg = Object.assign(
        {
          intensity: type === HAZARD_TYPES.FIRE ? 0.65 : 0.25,
          smokeBlockThreshold: 0.42,
          smokeToFireTime: 5.0
        },
        options
      );

      this.col = col;
      this.row = row;
      this.key = `${col},${row}`;
      this.x = col * cellSize;
      this.y = row * cellSize;
      this.w = cellSize;
      this.h = cellSize;
      this.cx = this.x + cellSize / 2;
      this.cy = this.y + cellSize / 2;

      this.type = type;
      this.pattern = cfg.pattern || HAZARD_PATTERNS.RADIAL;
      this.intensity = cfg.intensity;
      this.smokeBlockThreshold = cfg.smokeBlockThreshold;
      this.smokeToFireTime = cfg.smokeToFireTime;
      this.age = 0;
      this.seed = (col * 37 + row * 17) % 100;
    }

    isImpassable() {
      return this.type === HAZARD_TYPES.FIRE || this.intensity >= this.smokeBlockThreshold;
    }

    getStateLabel() {
      if (this.type === HAZARD_TYPES.FIRE) {
        return "FIRE";
      }
      return this.isImpassable() ? "DENSE_SMOKE" : "SMOKE_HAZE";
    }
  }

  class HazardSystem {
    constructor(logicalWidth, logicalHeight) {
      this.logicalWidth = logicalWidth || 960;
      this.logicalHeight = logicalHeight || 540;
      this.cellSize = HAZARD_CELL_SIZE;
      this.cols = Math.floor(this.logicalWidth / this.cellSize);
      this.rows = Math.floor(this.logicalHeight / this.cellSize);

      this.cells = new Map();
      this.level = null;
      this.config = null;
      this.spreadTimer = 0;
      this.animTime = 0;
      this.gridDirty = false;
    }

    resetForLevel(level) {
      this.level = level;
      this.cells.clear();
      this.spreadTimer = 0;
      this.animTime = 0;
      this.gridDirty = false;

      const defaults = {
        spreadInterval: 2.8,
        maxCells: 36,
        smokeBlockThreshold: 0.48,
        smokeToFireTime: 5.8,
        spreadPerStep: 1,
        seeds: []
      };

      this.config = Object.assign({}, defaults, level && level.hazardConfig ? level.hazardConfig : {});

      this.config.seeds.forEach((seed) => {
        const col = clamp(Math.floor(seed.x / this.cellSize), 0, this.cols - 1);
        const row = clamp(Math.floor(seed.y / this.cellSize), 0, this.rows - 1);
        this.addOrUpgradeCell(col, row, seed.type || HAZARD_TYPES.FIRE, {
          pattern: seed.pattern || HAZARD_PATTERNS.RADIAL,
          intensity: seed.type === HAZARD_TYPES.SMOKE ? 0.50 : 0.72
        });
      });

      this.gridDirty = true;
    }

    setPatternOverride(patternName) {
      if (!this.config || !patternName) {
        return;
      }
      this.cells.forEach((cell) => {
        cell.pattern = patternName;
      });
    }

    addOrUpgradeCell(col, row, type, overrides) {
      const key = `${col},${row}`;
      const existing = this.cells.get(key);
      if (existing) {
        if (existing.type === HAZARD_TYPES.SMOKE && type === HAZARD_TYPES.FIRE) {
          existing.type = HAZARD_TYPES.FIRE;
          existing.intensity = Math.max(existing.intensity, 0.7);
          this.gridDirty = true;
        }
        return existing;
      }

      const cell = new HazardCell(col, row, this.cellSize, type, {
        pattern: overrides && overrides.pattern ? overrides.pattern : HAZARD_PATTERNS.RADIAL,
        intensity: overrides && typeof overrides.intensity === "number"
          ? overrides.intensity
          : type === HAZARD_TYPES.FIRE
          ? 0.65
          : 0.22,
        smokeBlockThreshold: this.config ? this.config.smokeBlockThreshold : 0.42,
        smokeToFireTime: this.config ? this.config.smokeToFireTime : 5.2
      });

      this.cells.set(key, cell);
      if (cell.isImpassable()) {
        this.gridDirty = true;
      }
      return cell;
    }

    isCellValidForSpread(col, row) {
      if (col < 0 || col >= this.cols || row < 0 || row >= this.rows || !this.level) {
        return false;
      }

      const cx = col * this.cellSize + this.cellSize / 2;
      const cy = row * this.cellSize + this.cellSize / 2;
      const b = this.level.bounds || { x: 40, y: 40, w: 880, h: 460 };

      // Keep inside building interior bounds
      if (cx < b.x + 18 || cx > b.x + b.w - 18 || cy < b.y + 18 || cy > b.y + b.h - 18) {
        return false;
      }

      // Do not spawn inside structural walls or static blocked areas
      const walls = Array.isArray(this.level.walls) ? this.level.walls : [];
      for (let i = 0; i < walls.length; i++) {
        if (pointInRect(cx, cy, walls[i])) {
          return false;
        }
      }
      const blocked = Array.isArray(this.level.blockedAreas) ? this.level.blockedAreas : [];
      for (let i = 0; i < blocked.length; i++) {
        if (pointInRect(cx, cy, blocked[i])) {
          return false;
        }
      }

      // Keep actual green exit pads clear so exits remain visible targets
      const exits = Array.isArray(this.level.exits) ? this.level.exits : [];
      for (let i = 0; i < exits.length; i++) {
        if (circleIntersectsRect(cx, cy, 18, exits[i])) {
          return false;
        }
      }

      return true;
    }

    /**
     * Checks if a candidate cell can spread across from a parent cell without tunneling through a wall.
     */
    canSpreadBetween(fromCell, toCol, toRow) {
      if (!this.isCellValidForSpread(toCol, toRow)) {
        return false;
      }
      const toCx = toCol * this.cellSize + this.cellSize / 2;
      const toCy = toRow * this.cellSize + this.cellSize / 2;
      const midX = (fromCell.cx + toCx) / 2;
      const midY = (fromCell.cy + toCy) / 2;

      const walls = Array.isArray(this.level.walls) ? this.level.walls : [];
      for (let i = 0; i < walls.length; i++) {
        if (pointInRect(midX, midY, walls[i])) {
          return false;
        }
      }
      return true;
    }

    update(dt) {
      if (!this.level || !this.config) {
        return false;
      }

      this.animTime += dt;
      let changedImpassable = this.gridDirty;
      this.gridDirty = false;

      // 1. Dynamically update each active smoke/fire cell state
      this.cells.forEach((cell) => {
        const wasImpassable = cell.isImpassable();
        cell.age += dt;

        if (cell.type === HAZARD_TYPES.SMOKE) {
          cell.intensity = Math.min(1, cell.intensity + dt * 0.16);
          if (cell.age >= cell.smokeToFireTime) {
            cell.type = HAZARD_TYPES.FIRE;
            cell.intensity = Math.max(cell.intensity, 0.72);
          }
        } else {
          cell.intensity = Math.min(1, cell.intensity + dt * 0.14);
        }

        if (!wasImpassable && cell.isImpassable()) {
          changedImpassable = true;
        }
      });

      // 2. Gradually spread hazards from mature fire/dense-smoke cells
      this.spreadTimer += dt;
      if (this.spreadTimer >= this.config.spreadInterval) {
        this.spreadTimer -= this.config.spreadInterval;
        if (this.performSpreadStep()) {
          changedImpassable = true;
        }
      }

      return changedImpassable;
    }

    performSpreadStep() {
      if (this.cells.size >= this.config.maxCells) {
        return false;
      }

      const candidates = [];
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ];

      this.cells.forEach((cell) => {
        if (cell.type !== HAZARD_TYPES.FIRE && !cell.isImpassable()) {
          return;
        }
        dirs.forEach((d) => {
          const nc = cell.col + d[0];
          const nr = cell.row + d[1];
          const nKey = `${nc},${nr}`;
          if (!this.cells.has(nKey) && this.canSpreadBetween(cell, nc, nr)) {
            let patternBoost = 0;
            if (cell.pattern === HAZARD_PATTERNS.CORRIDOR) {
              // Corridor surge prioritizes horizontal corridor sweeps & fast expansion
              patternBoost = d[0] !== 0 ? 3 : 0;
            } else {
              // Radial pattern prioritizes balanced 4-way room & crossway expansion
              patternBoost = 1;
            }

            candidates.push({
              col: nc,
              row: nr,
              pattern: cell.pattern,
              sourceType: cell.type,
              priority: (cell.type === HAZARD_TYPES.FIRE ? 2 : 1) + patternBoost,
              seed: (nc * 13 + nr * 29 + Math.floor(this.animTime * 10)) % 97
            });
          }
        });
      });

      if (candidates.length === 0) {
        return false;
      }

      // Group by pattern so competing hazard patterns advance in parallel without starving each other
      const buckets = new Map();
      candidates.forEach((cand) => {
        if (!buckets.has(cand.pattern)) {
          buckets.set(cand.pattern, []);
        }
        buckets.get(cand.pattern).push(cand);
      });

      const bucketLists = Array.from(buckets.values());
      bucketLists.forEach((list) => {
        list.sort((a, b) => b.priority - a.priority || a.seed - b.seed);
      });

      const picks = [];
      const seenKeys = new Set();
      const targetCount = this.config.spreadPerStep || 1;
      let round = 0;

      while (picks.length < targetCount) {
        let addedInRound = false;
        for (let b = 0; b < bucketLists.length && picks.length < targetCount; b++) {
          const list = bucketLists[b];
          while (list.length > 0) {
            const candidate = list.shift();
            const cKey = `${candidate.col},${candidate.row}`;
            if (!seenKeys.has(cKey)) {
              seenKeys.add(cKey);
              picks.push(candidate);
              addedInRound = true;
              break;
            }
          }
        }
        round++;
        if (!addedInRound || round > targetCount + 2) {
          break;
        }
      }

      let impassableAdded = false;
      for (let i = 0; i < picks.length; i++) {
        if (this.cells.size >= this.config.maxCells) {
          break;
        }
        const pick = picks[i];
        // Fire spreads as warning smoke ahead of the flame front before sealing paths
        const newCell = this.addOrUpgradeCell(pick.col, pick.row, HAZARD_TYPES.SMOKE, {
          pattern: pick.pattern,
          intensity: pick.sourceType === HAZARD_TYPES.FIRE ? 0.36 : 0.22
        });
        if (newCell.isImpassable()) {
          impassableAdded = true;
        }
      }

      return impassableAdded;
    }

    getCells() {
      return Array.from(this.cells.values());
    }

    getImpassableRects() {
      const rects = [];
      this.cells.forEach((cell) => {
        if (cell.isImpassable()) {
          rects.push(cell);
        }
      });
      return rects;
    }

    isPointDangerous(x, y, radius) {
      const r = radius || 0;
      for (const cell of this.cells.values()) {
        if (!cell.isImpassable()) {
          continue;
        }
        if (r > 0 ? circleIntersectsRect(x, y, r, cell) : pointInRect(x, y, cell)) {
          return true;
        }
      }
      return false;
    }

    getStats() {
      let fireCount = 0;
      let smokeCount = 0;
      let blockedCells = 0;

      this.cells.forEach((cell) => {
        if (cell.type === HAZARD_TYPES.FIRE) {
          fireCount++;
        } else {
          smokeCount++;
        }
        if (cell.isImpassable()) {
          blockedCells++;
        }
      });

      const total = this.cells.size;
      let severity = "LOW";
      if (total >= 24 || fireCount >= 12) {
        severity = "HIGH";
      } else if (total >= 10 || fireCount >= 5) {
        severity = "MODERATE";
      }

      return { total, fireCount, smokeCount, blockedCells, severity };
    }

    /**
     * Renders billowing smoke clouds, heating precursors, flickering flame tongues,
     * and rising ember sparks while keeping 60fps Canvas performance smooth.
     */
    render(ctx) {
      if (this.cells.size === 0) {
        return;
      }

      const t = this.animTime;
      ctx.save();

      // Pass 1: Danger zone floor overlays & multi-puff drifting smoke clouds
      this.cells.forEach((cell) => {
        if (cell.isImpassable()) {
          const borderPulse = 0.35 + 0.15 * Math.sin(t * 4.5 + cell.seed);
          ctx.fillStyle =
            cell.type === HAZARD_TYPES.FIRE
              ? "rgba(230, 57, 70, 0.24)"
              : "rgba(100, 116, 139, 0.24)";
          ctx.fillRect(cell.x, cell.y, cell.w, cell.h);

          ctx.strokeStyle =
            cell.type === HAZARD_TYPES.FIRE
              ? `rgba(239, 68, 68, ${(borderPulse + 0.1).toFixed(2)})`
              : `rgba(245, 158, 11, ${borderPulse.toFixed(2)})`;
          ctx.lineWidth = 1;
          ctx.strokeRect(cell.x + 0.5, cell.y + 0.5, cell.w - 1, cell.h - 1);
        }

        // Pre-ignition heat shimmer under mature smoke
        if (cell.type === HAZARD_TYPES.SMOKE && cell.age > cell.smokeToFireTime * 0.55) {
          const heatAlpha = 0.12 + 0.1 * Math.sin(t * 6 + cell.seed);
          ctx.fillStyle = `rgba(249, 115, 22, ${heatAlpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(cell.cx, cell.cy, 9, 0, Math.PI * 2);
          ctx.fill();
        }

        // Layered billowing smoke puffs
        const driftX = Math.sin(t * 1.9 + cell.seed) * 4.2;
        const driftY = Math.cos(t * 1.5 + cell.seed * 0.7) * 3.0;
        const swirlR = Math.sin(t * 2.3 + cell.seed) * 1.4;
        const smokeAlpha =
          cell.type === HAZARD_TYPES.SMOKE
            ? 0.26 + cell.intensity * 0.42
            : 0.2;
        const smokeR =
          cell.type === HAZARD_TYPES.SMOKE
            ? 8 + cell.intensity * 7 + swirlR
            : 12 + swirlR * 0.7;

        ctx.fillStyle = `rgba(148, 163, 184, ${smokeAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cell.cx + driftX, cell.cy + driftY, Math.max(4, smokeR), 0, Math.PI * 2);
        ctx.arc(cell.cx - driftX * 0.75, cell.cy - driftY * 0.8, Math.max(3, smokeR * 0.76), 0, Math.PI * 2);
        ctx.arc(cell.cx + driftY * 0.5, cell.cy - 4 + driftX * 0.4, Math.max(3, smokeR * 0.62), 0, Math.PI * 2);
        ctx.fill();
      });

      // Pass 2: Active fire cores, curved flickering flames & rising ember sparks
      this.cells.forEach((cell) => {
        if (cell.type !== HAZARD_TYPES.FIRE) {
          return;
        }

        const flicker = Math.sin(t * 9.0 + cell.seed) * 2.0;
        const swayX = Math.cos(t * 6.5 + cell.seed) * 2.4;
        const outerR = 9 + cell.intensity * 4.5 + flicker * 0.55;

        // Warm ember halo
        ctx.fillStyle = "rgba(249, 115, 22, 0.28)";
        ctx.beginPath();
        ctx.arc(cell.cx, cell.cy, outerR + 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Outer flame tongue
        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.moveTo(cell.cx - outerR * 0.85, cell.cy + outerR * 0.55);
        ctx.quadraticCurveTo(cell.cx - outerR, cell.cy - outerR * 0.2, cell.cx + swayX, cell.cy - outerR * 1.18);
        ctx.quadraticCurveTo(cell.cx + outerR, cell.cy - outerR * 0.2, cell.cx + outerR * 0.85, cell.cy + outerR * 0.55);
        ctx.arc(cell.cx, cell.cy + outerR * 0.2, outerR * 0.85, 0, Math.PI, false);
        ctx.fill();

        // Mid flame tongue
        ctx.fillStyle = "#f97316";
        ctx.beginPath();
        ctx.arc(cell.cx - swayX * 0.35, cell.cy - 0.5, outerR * 0.66, 0, Math.PI * 2);
        ctx.fill();

        // Hot core
        ctx.fillStyle = "#fde047";
        ctx.beginPath();
        ctx.arc(cell.cx + swayX * 0.2, cell.cy - 1.5, Math.max(3, outerR * 0.34), 0, Math.PI * 2);
        ctx.fill();

        // Two subtle rising ember sparks
        for (let s = 0; s < 2; s++) {
          const sparkPhase = (t * 1.4 + cell.seed * 0.13 + s * 0.5) % 1;
          const sx = cell.cx + Math.sin(t * 4 + cell.seed + s * 2) * 5;
          const sy = cell.cy - sparkPhase * 15;
          const sAlpha = (1 - sparkPhase) * 0.85;
          ctx.fillStyle = `rgba(253, 224, 71, ${sAlpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.restore();
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.HAZARD_TYPES = HAZARD_TYPES;
  global.BuildingEvac.HAZARD_PATTERNS = HAZARD_PATTERNS;
  global.BuildingEvac.HazardSystem = HazardSystem;
})(window);
