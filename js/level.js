/**
 * js/level.js
 * Level registry, architectural blueprint renderer, and blocked-area/exit queries
 * for Building Evacuation (G0990).
 * Phase 3: Static building layouts, rooms, corridors, walls, blocked utility zones,
 * and animated emergency exit indicators (no spreading hazards).
 */
(function (global) {
  "use strict";

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;
  const PROGRESS_STORAGE_KEY = "building_evac_g0990_progress_v1";

  const LEVELS = {
    1: {
      id: 1,
      code: "LEVEL 1",
      name: "Sector A: Ground Lobby (Tutorial)",
      difficulty: "Easy",
      isTutorial: true,
      timeLimit: 120,
      description: "Beginner tutorial sector with 4 simple rooms, a wide corridor, 3 occupants, and 1 spreading hazard.",
      bounds: { x: 40, y: 40, w: 880, h: 460 },
      rooms: [
        { x: 56, y: 56, w: 416, h: 130, label: "LOUNGE", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 488, y: 56, w: 416, h: 130, label: "STORAGE", tint: "rgba(245, 158, 11, 0.05)" },
        { x: 56, y: 354, w: 416, h: 130, label: "RECEPTION", tint: "rgba(167, 139, 250, 0.05)" },
        { x: 488, y: 354, w: 416, h: 130, label: "SECURITY", tint: "rgba(45, 212, 191, 0.05)" }
      ],
      corridors: [
        { x: 56, y: 200, w: 848, h: 140, label: "MAIN CORRIDOR" }
      ],
      walls: [
        // Outer perimeter walls (wide West & East exits at y: 220..320)
        { x: 40, y: 40, w: 880, h: 16 },
        { x: 40, y: 484, w: 880, h: 16 },
        { x: 40, y: 40, w: 16, h: 180 },
        { x: 40, y: 320, w: 16, h: 180 },
        { x: 904, y: 40, w: 16, h: 180 },
        { x: 904, y: 320, w: 16, h: 180 },

        // North room dividers (LOUNGE & STORAGE with wide 100px doorways)
        { x: 472, y: 56, w: 16, h: 144 },
        { x: 56, y: 186, w: 184, h: 14 },
        { x: 340, y: 186, w: 132, h: 14 },
        { x: 488, y: 186, w: 132, h: 14 },
        { x: 720, y: 186, w: 184, h: 14 },

        // South room dividers (RECEPTION & SECURITY with wide 100px doorways)
        { x: 472, y: 340, w: 16, h: 144 },
        { x: 56, y: 340, w: 184, h: 14 },
        { x: 340, y: 340, w: 132, h: 14 },
        { x: 488, y: 340, w: 132, h: 14 },
        { x: 720, y: 340, w: 184, h: 14 }
      ],
      blockedAreas: [
        { x: 844, y: 438, w: 60, h: 46, label: "BLOCKED" }
      ],
      exits: [
        { id: "EXIT-W", x: 30, y: 220, w: 32, h: 100, label: "EXIT", side: "west" },
        { id: "EXIT-E", x: 898, y: 220, w: 32, h: 100, label: "EXIT", side: "east" }
      ],
      evacueeSpawns: [
        { id: "P1", label: "P1", role: "Visitor", color: "#38bdf8", x: 165, y: 120 },
        { id: "P2", label: "P2", role: "Staff", color: "#f59e0b", x: 185, y: 415 },
        { id: "P3", label: "P3", role: "Guard", color: "#2dd4bf", x: 760, y: 415 }
      ],
      hazardConfig: {
        spreadInterval: 3.5,
        spreadPerStep: 1,
        maxCells: 22,
        smokeBlockThreshold: 0.50,
        smokeToFireTime: 6.0,
        seeds: [
          { x: 660, y: 105, type: "fire" }
        ]
      },
      responderSpawn: { x: 165, y: 120 }
    },
    2: {
      id: 2,
      code: "LEVEL 2",
      name: "Sector B: Research & Ops Wing",
      difficulty: "Easy",
      isTutorial: false,
      hasIntro: true,
      introSummary: "Multi-loop research wing with 6 occupants, blocked south-west passage, and balanced Corridor + Room hazard patterns.",
      timeLimit: 95,
      description: "Multi-corridor lab & office loop with 6 occupants, blocked passage, and balanced hazard patterns.",
      bounds: { x: 40, y: 40, w: 880, h: 460 },
      rooms: [
        { x: 56, y: 56, w: 208, h: 140, label: "LAB A", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 56, y: 344, w: 208, h: 140, label: "SERVER RM", tint: "rgba(167, 139, 250, 0.05)" },
        { x: 374, y: 162, w: 228, h: 102, label: "CONTROL RM", tint: "rgba(245, 158, 11, 0.05)" },
        { x: 374, y: 278, w: 228, h: 100, label: "ARCHIVE", tint: "rgba(45, 212, 191, 0.05)" },
        { x: 696, y: 56, w: 208, h: 140, label: "EXEC SUITE", tint: "rgba(251, 113, 133, 0.05)" },
        { x: 696, y: 344, w: 208, h: 140, label: "MED BAY", tint: "rgba(34, 197, 94, 0.05)" }
      ],
      corridors: [
        { x: 280, y: 56, w: 400, h: 92, label: "NORTH CORRIDOR" },
        { x: 358, y: 392, w: 322, h: 92, label: "SOUTH CORRIDOR" },
        { x: 56, y: 210, w: 302, h: 120, label: "WEST CROSSWAY" },
        { x: 618, y: 210, w: 286, h: 120, label: "EAST CROSSWAY" }
      ],
      walls: [
        // Outer perimeter walls (North Exit at x: 420..540, East Exit at y: 220..320)
        { x: 40, y: 40, w: 380, h: 16 },
        { x: 540, y: 40, w: 380, h: 16 },
        { x: 40, y: 484, w: 880, h: 16 },
        { x: 40, y: 40, w: 16, h: 460 },
        { x: 904, y: 40, w: 16, h: 180 },
        { x: 904, y: 320, w: 16, h: 180 },

        // Left Wing: LAB A & SERVER RM (with alternate North & Crossway doors)
        { x: 56, y: 196, w: 136, h: 14 },
        { x: 264, y: 56, w: 16, h: 72 },
        { x: 56, y: 330, w: 136, h: 14 },
        { x: 264, y: 330, w: 16, h: 154 },

        // Central Atrium Loop: CONTROL RM & ARCHIVE
        { x: 358, y: 148, w: 16, h: 82 },
        { x: 358, y: 310, w: 16, h: 82 },
        { x: 602, y: 148, w: 16, h: 82 },
        { x: 602, y: 310, w: 16, h: 82 },
        { x: 358, y: 148, w: 84, h: 14 },
        { x: 522, y: 148, w: 96, h: 14 },
        { x: 358, y: 378, w: 84, h: 14 },
        { x: 522, y: 378, w: 96, h: 14 },
        { x: 374, y: 264, w: 72, h: 14 },
        { x: 522, y: 264, w: 80, h: 14 },

        // Right Wing: EXEC SUITE & MED BAY
        { x: 680, y: 56, w: 16, h: 72 },
        { x: 768, y: 196, w: 136, h: 14 },
        { x: 768, y: 330, w: 136, h: 14 },
        { x: 680, y: 412, w: 16, h: 72 }
      ],
      blockedAreas: [
        { x: 280, y: 414, w: 78, h: 70, label: "BLOCKED" }
      ],
      exits: [
        { id: "EXIT-N", x: 420, y: 30, w: 120, h: 32, label: "EXIT", side: "north" },
        { id: "EXIT-E", x: 898, y: 220, w: 32, h: 100, label: "EXIT", side: "east" }
      ],
      evacueeSpawns: [
        { id: "P1", label: "P1", role: "Manager", color: "#38bdf8", x: 155, y: 125 },
        { id: "P2", label: "P2", role: "Analyst", color: "#f59e0b", x: 155, y: 415 },
        { id: "P3", label: "P3", role: "Engineer", color: "#a78bfa", x: 482, y: 210 },
        { id: "P4", label: "P4", role: "Medic", color: "#2dd4bf", x: 795, y: 415 },
        { id: "P5", label: "P5", role: "Director", color: "#fb7185", x: 795, y: 120 },
        { id: "P6", label: "P6", role: "Tech", color: "#eab308", x: 482, y: 328 }
      ],
      hazardConfig: {
        spreadInterval: 2.2,
        spreadPerStep: 2,
        maxCells: 48,
        smokeBlockThreshold: 0.46,
        smokeToFireTime: 4.8,
        seeds: [
          { x: 315, y: 105, type: "fire", pattern: "corridor" },
          { x: 645, y: 270, type: "smoke", pattern: "radial" },
          { x: 860, y: 95, type: "fire", pattern: "radial" }
        ]
      },
      responderSpawn: { x: 482, y: 210 }
    }
  };

  function pointInRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  class LevelManager {
    constructor() {
      this.currentLevelId = 1;
      this.progress = this.loadProgress();
      this.blueprintCache = new Map();
    }

    getDefaultProgress() {
      return {
        unlockedLevels: [1],
        completedLevels: [],
        bestScores: {}
      };
    }

    loadProgress() {
      const fallback = this.getDefaultProgress();
      try {
        if (!global.localStorage) {
          return fallback;
        }
        const raw = global.localStorage.getItem(PROGRESS_STORAGE_KEY);
        if (!raw) {
          return fallback;
        }
        const parsed = JSON.parse(raw);
        const unlocked = Array.isArray(parsed.unlockedLevels)
          ? Array.from(new Set([1].concat(parsed.unlockedLevels.map(Number).filter((id) => Boolean(LEVELS[id])))))
          : [1];
        const completed = Array.isArray(parsed.completedLevels)
          ? Array.from(new Set(parsed.completedLevels.map(Number).filter((id) => Boolean(LEVELS[id]))))
          : [];
        const bestScores = parsed.bestScores && typeof parsed.bestScores === "object"
          ? parsed.bestScores
          : {};
        return {
          unlockedLevels: unlocked,
          completedLevels: completed,
          bestScores: bestScores
        };
      } catch (err) {
        return fallback;
      }
    }

    saveProgress() {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(this.progress));
        }
      } catch (err) {
        // Ignore storage quota or private-mode access errors gracefully
      }
    }

    getProgress() {
      return {
        unlockedLevels: this.progress.unlockedLevels.slice(),
        completedLevels: this.progress.completedLevels.slice(),
        bestScores: Object.assign({}, this.progress.bestScores)
      };
    }

    isLevelUnlocked(levelId) {
      const id = Number(levelId);
      return this.progress.unlockedLevels.includes(id);
    }

    isLevelCompleted(levelId) {
      const id = Number(levelId);
      return this.progress.completedLevels.includes(id);
    }

    getBestScore(levelId) {
      const id = Number(levelId);
      return Number(this.progress.bestScores[id]) || 0;
    }

    unlockLevel(levelId) {
      const id = Number(levelId);
      if (!LEVELS[id]) {
        return false;
      }
      if (!this.progress.unlockedLevels.includes(id)) {
        this.progress.unlockedLevels.push(id);
        this.saveProgress();
        return true;
      }
      return false;
    }

    recordCompletion(levelId, score) {
      const id = Number(levelId);
      if (!LEVELS[id]) {
        return;
      }
      if (!this.progress.completedLevels.includes(id)) {
        this.progress.completedLevels.push(id);
      }
      const prevBest = this.getBestScore(id);
      if (typeof score === "number" && score > prevBest) {
        this.progress.bestScores[id] = score;
      }
      if (LEVELS[id + 1]) {
        this.unlockLevel(id + 1);
      }
      this.saveProgress();
    }

    resetProgress() {
      this.progress = this.getDefaultProgress();
      if (!this.isLevelUnlocked(this.currentLevelId)) {
        this.currentLevelId = 1;
      }
      this.saveProgress();
      return this.getProgress();
    }

    getLogicalSize() {
      return { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT };
    }

    getAllLevels() {
      return Object.values(LEVELS);
    }

    getLevel(levelId) {
      return LEVELS[levelId] || LEVELS[1];
    }

    setCurrentLevel(levelId, options) {
      const opts = Object.assign({ enforceLock: true }, options);
      const target = this.getLevel(levelId);
      if (opts.enforceLock && !this.isLevelUnlocked(target.id)) {
        return null;
      }
      this.currentLevelId = target.id;
      return target;
    }

    getCurrentLevel() {
      return this.getLevel(this.currentLevelId);
    }

    getObstacles(level) {
      const walls = Array.isArray(level.walls) ? level.walls : [];
      const blocked = Array.isArray(level.blockedAreas) ? level.blockedAreas : [];
      return walls.concat(blocked);
    }

    getExitAtPoint(level, x, y, pad) {
      const exits = Array.isArray(level.exits) ? level.exits : [];
      const margin = typeof pad === "number" ? pad : 6;
      for (let i = 0; i < exits.length; i++) {
        const ex = exits[i];
        // Slight padding makes clicking/tapping exit edges effortless
        if (pointInRect(x, y, { x: ex.x - margin, y: ex.y - margin, w: ex.w + margin * 2, h: ex.h + margin * 2 })) {
          return ex;
        }
      }
      return null;
    }

    isPointBlocked(level, x, y) {
      if (this.getExitAtPoint(level, x, y)) {
        return false;
      }

      const b = level.bounds || { x: 40, y: 40, w: 880, h: 460 };
      if (x < b.x + 16 || x > b.x + b.w - 16 || y < b.y + 16 || y > b.y + b.h - 16) {
        return true;
      }

      const obstacles = this.getObstacles(level);
      for (let i = 0; i < obstacles.length; i++) {
        if (pointInRect(x, y, obstacles[i])) {
          return true;
        }
      }
      return false;
    }

    /**
     * Draws the static floorplan base layers (floor, grid, corridors, rooms, blocked zones, walls)
     * in logical 960x540 space.
     */
    drawStaticBlueprintLayer(ctx, level, opts) {
      // Dark charcoal outer background
      ctx.fillStyle = "#101419";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Subtle architectural blueprint grid
      if (opts.showGrid) {
        ctx.strokeStyle = "rgba(148, 163, 184, 0.07)";
        ctx.lineWidth = 1;
        const gridStep = 40;
        ctx.beginPath();
        for (let x = gridStep; x < LOGICAL_WIDTH; x += gridStep) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, LOGICAL_HEIGHT);
        }
        for (let y = gridStep; y < LOGICAL_HEIGHT; y += gridStep) {
          ctx.moveTo(0, y);
          ctx.lineTo(LOGICAL_WIDTH, y);
        }
        ctx.stroke();
      }

      // Base interior floor slab
      ctx.fillStyle = "#161c24";
      ctx.fillRect(48, 48, LOGICAL_WIDTH - 96, LOGICAL_HEIGHT - 96);

      // Corridors (slightly lighter slate pathing with subtle tactical centerline)
      if (Array.isArray(level.corridors)) {
        level.corridors.forEach((corridor) => {
          ctx.fillStyle = "rgba(148, 163, 184, 0.06)";
          ctx.fillRect(corridor.x, corridor.y, corridor.w, corridor.h);

          ctx.save();
          ctx.strokeStyle = "rgba(148, 163, 184, 0.09)";
          ctx.lineWidth = 1;
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          if (corridor.w >= corridor.h) {
            const midY = corridor.y + corridor.h / 2;
            ctx.moveTo(corridor.x + 12, midY);
            ctx.lineTo(corridor.x + corridor.w - 12, midY);
          } else {
            const midX = corridor.x + corridor.w / 2;
            ctx.moveTo(midX, corridor.y + 12);
            ctx.lineTo(midX, corridor.y + corridor.h - 12);
          }
          ctx.stroke();
          ctx.restore();

          if (opts.showLabels) {
            ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
            ctx.font = "700 11px Consolas, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(
              corridor.label,
              corridor.x + corridor.w / 2,
              corridor.y + corridor.h / 2
            );
          }
        });
      }

      // Named rooms with crisp inset blueprint framing
      if (Array.isArray(level.rooms)) {
        level.rooms.forEach((room) => {
          ctx.fillStyle = room.tint || "rgba(148, 163, 184, 0.04)";
          ctx.fillRect(room.x, room.y, room.w, room.h);
          ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
          ctx.lineWidth = 1;
          ctx.strokeRect(room.x + 1.5, room.y + 1.5, Math.max(0, room.w - 3), Math.max(0, room.h - 3));

          if (opts.showLabels) {
            ctx.fillStyle = "rgba(203, 213, 225, 0.45)";
            ctx.font = "700 11px Consolas, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(room.label, room.x + room.w / 2, room.y + 20);
          }
        });
      }

      // Static blocked utility areas (impassable non-hazard zones)
      if (Array.isArray(level.blockedAreas)) {
        level.blockedAreas.forEach((area) => {
          ctx.save();
          ctx.fillStyle = "rgba(230, 57, 70, 0.14)";
          ctx.fillRect(area.x, area.y, area.w, area.h);

          ctx.beginPath();
          ctx.rect(area.x, area.y, area.w, area.h);
          ctx.clip();
          ctx.strokeStyle = "rgba(230, 57, 70, 0.32)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let d = -area.h; d < area.w + area.h; d += 10) {
            ctx.moveTo(area.x + d, area.y);
            ctx.lineTo(area.x + d - area.h, area.y + area.h);
          }
          ctx.stroke();
          ctx.restore();

          ctx.save();
          ctx.strokeStyle = "rgba(230, 57, 70, 0.65)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(area.x + 0.5, area.y + 0.5, area.w - 1, area.h - 1);
          if (opts.showLabels) {
            ctx.fillStyle = "#fca5a5";
            ctx.font = "700 9px Consolas, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(area.label || "BLOCKED", area.x + area.w / 2, area.y + area.h / 2);
          }
          ctx.restore();
        });
      }

      // Structural walls with subtle drop shadow & crisp metallic bevel
      level.walls.forEach((wall) => {
        ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
        ctx.fillRect(wall.x + 2, wall.y + 2, wall.w, wall.h);
        ctx.fillStyle = "#3f4c5e";
        ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
        ctx.fillStyle = "#52637a";
        ctx.fillRect(wall.x + 2, wall.y + 2, Math.max(0, wall.w - 4), Math.max(0, wall.h - 4));
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1;
        ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
      });
    }

    /**
     * Retrieves or builds the cached offscreen static blueprint layer for fast 60fps rendering.
     */
    getStaticBlueprintCanvas(level, scaleX, scaleY, opts) {
      if (typeof document === "undefined" || typeof document.createElement !== "function") {
        return null;
      }
      const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
      const pixelW = Math.max(1, Math.round(LOGICAL_WIDTH * scaleX * dpr));
      const pixelH = Math.max(1, Math.round(LOGICAL_HEIGHT * scaleY * dpr));
      const cacheKey = `${level.id}:${opts.showGrid ? 1 : 0}:${opts.showLabels ? 1 : 0}:${pixelW}x${pixelH}`;

      let cached = this.blueprintCache.get(cacheKey);
      if (!cached) {
        try {
          const off = document.createElement("canvas");
          off.width = pixelW;
          off.height = pixelH;
          const offCtx = off.getContext("2d");
          if (!offCtx) {
            return null;
          }
          offCtx.setTransform(scaleX * dpr, 0, 0, scaleY * dpr, 0, 0);
          this.drawStaticBlueprintLayer(offCtx, level, opts);
          cached = off;
          this.blueprintCache.set(cacheKey, cached);
        } catch (err) {
          return null;
        }
      }
      return cached;
    }

    /**
     * Renders the single-screen architectural floorplan onto any 2D canvas context.
     * Scales smoothly from 960x540 logical units to the target width/height.
     */
    renderBlueprint(ctx, levelId, targetWidth, targetHeight, options) {
      const level = this.getLevel(levelId);
      const opts = Object.assign(
        { showGrid: true, showLabels: true, pulsePhase: 0, highlightedExitIds: null },
        options
      );

      const scaleX = targetWidth / LOGICAL_WIDTH;
      const scaleY = targetHeight / LOGICAL_HEIGHT;

      ctx.save();
      ctx.scale(scaleX, scaleY);

      const cachedStatic = this.getStaticBlueprintCanvas(level, scaleX, scaleY, opts);
      if (cachedStatic) {
        ctx.drawImage(cachedStatic, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      } else {
        this.drawStaticBlueprintLayer(ctx, level, opts);
      }

      // Safety Green Exits with clear beacon indicators
      const glow = 0.18 + 0.12 * Math.sin(opts.pulsePhase || 0);
      level.exits.forEach((exit) => {
        const isHighlighted =
          Array.isArray(opts.highlightedExitIds) && opts.highlightedExitIds.includes(exit.id);

        ctx.save();

        // Outer green floor aura
        ctx.fillStyle = isHighlighted
          ? "rgba(74, 222, 128, 0.36)"
          : `rgba(34, 197, 94, ${glow.toFixed(2)})`;
        ctx.fillRect(exit.x - 6, exit.y - 6, exit.w + 12, exit.h + 12);

        // Exit pad
        ctx.fillStyle = isHighlighted ? "rgba(34, 197, 94, 0.48)" : "rgba(34, 197, 94, 0.34)";
        ctx.fillRect(exit.x, exit.y, exit.w, exit.h);

        ctx.strokeStyle = isHighlighted ? "#86efac" : "#22c55e";
        ctx.lineWidth = isHighlighted ? 3 : 2.5;
        ctx.strokeRect(exit.x, exit.y, exit.w, exit.h);

        if (opts.showLabels) {
          ctx.fillStyle = "#dcfce7";
          ctx.font = "700 11px Consolas, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(exit.label, exit.x + exit.w / 2, exit.y + exit.h / 2);

          // Animated safety-green directional chevrons pointing toward each exit
          const chevronShift = ((opts.pulsePhase || 0) * 4.5) % 10;
          const cx = exit.x + exit.w / 2;
          const cy = exit.y + exit.h / 2;
          ctx.strokeStyle = isHighlighted
            ? "rgba(134, 239, 172, 0.9)"
            : "rgba(74, 222, 128, 0.55)";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          if (exit.side === "west") {
            const ax = exit.x + exit.w + 14 - chevronShift * 0.5;
            ctx.moveTo(ax + 5, cy - 6);
            ctx.lineTo(ax, cy);
            ctx.lineTo(ax + 5, cy + 6);
          } else if (exit.side === "east") {
            const ax = exit.x - 14 + chevronShift * 0.5;
            ctx.moveTo(ax - 5, cy - 6);
            ctx.lineTo(ax, cy);
            ctx.lineTo(ax - 5, cy + 6);
          } else if (exit.side === "north") {
            const ay = exit.y + exit.h + 12 - chevronShift * 0.5;
            ctx.moveTo(cx - 6, ay + 5);
            ctx.lineTo(cx, ay);
            ctx.lineTo(cx + 6, ay + 5);
          } else if (exit.side === "south") {
            const ay = exit.y - 12 + chevronShift * 0.5;
            ctx.moveTo(cx - 6, ay - 5);
            ctx.lineTo(cx, ay);
            ctx.lineTo(cx + 6, ay - 5);
          }
          ctx.stroke();
        }

        ctx.restore();
      });

      ctx.restore();
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.LevelManager = LevelManager;
  global.BuildingEvac.LEVEL_LOGICAL_SIZE = { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT };
})(window);
