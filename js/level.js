/**
 * js/level.js
 * Level registry and architectural blueprint renderer for Building Evacuation (G0990).
 * Phase 1: Static single-screen floor plans for Level 1 and Level 2 (no hazard/gameplay logic).
 */
(function (global) {
  "use strict";

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;

  const LEVELS = {
    1: {
      id: 1,
      code: "LEVEL 1",
      name: "Sector A: Ground Lobby",
      difficulty: "Easy",
      description: "Open reception wing with dual perimeter exits and wide evacuation corridors.",
      walls: [
        // Outer perimeter walls
        { x: 40, y: 40, w: 880, h: 16 },
        { x: 40, y: 484, w: 880, h: 16 },
        { x: 40, y: 40, w: 16, h: 190 },
        { x: 40, y: 310, w: 16, h: 190 },
        { x: 904, y: 40, w: 16, h: 190 },
        { x: 904, y: 310, w: 16, h: 190 },
        // Interior lobby partitions (wide corridors for Easy difficulty)
        { x: 240, y: 120, w: 18, h: 130 },
        { x: 240, y: 310, w: 18, h: 110 },
        { x: 470, y: 140, w: 18, h: 260 },
        { x: 690, y: 110, w: 18, h: 140 },
        { x: 690, y: 310, w: 18, h: 120 }
      ],
      exits: [
        { id: "EXIT-W", x: 32, y: 230, w: 28, h: 80, label: "EXIT" },
        { id: "EXIT-E", x: 900, y: 230, w: 28, h: 80, label: "EXIT" }
      ],
      stagingZones: [
        { x: 145, y: 160, label: "ZONE A1" },
        { x: 360, y: 270, label: "LOBBY" },
        { x: 585, y: 180, label: "ZONE A2" },
        { x: 800, y: 370, label: "RECEPTION" }
      ],
      responderSpawn: { x: 480, y: 88 }
    },
    2: {
      id: 2,
      code: "LEVEL 2",
      name: "Sector B: East Wing Offices",
      difficulty: "Easy",
      description: "Partitioned office suites linked by central hallways and north-south emergency exits.",
      walls: [
        // Outer perimeter walls (with north & south exit openings)
        { x: 40, y: 40, w: 380, h: 16 },
        { x: 540, y: 40, w: 380, h: 16 },
        { x: 40, y: 484, w: 380, h: 16 },
        { x: 540, y: 484, w: 380, h: 16 },
        { x: 40, y: 40, w: 16, h: 460 },
        { x: 904, y: 40, w: 16, h: 460 },
        // Office suite dividers
        { x: 180, y: 56, w: 16, h: 154 },
        { x: 180, y: 330, w: 16, h: 154 },
        { x: 350, y: 130, w: 16, h: 280 },
        { x: 350, y: 262, w: 260, h: 16 },
        { x: 594, y: 130, w: 16, h: 280 },
        { x: 760, y: 56, w: 16, h: 154 },
        { x: 760, y: 330, w: 16, h: 154 }
      ],
      exits: [
        { id: "EXIT-N", x: 420, y: 32, w: 120, h: 28, label: "EXIT" },
        { id: "EXIT-S", x: 420, y: 480, w: 120, h: 28, label: "EXIT" }
      ],
      stagingZones: [
        { x: 112, y: 140, label: "SUITE 201" },
        { x: 112, y: 400, label: "SUITE 202" },
        { x: 832, y: 140, label: "SUITE 203" },
        { x: 832, y: 400, label: "SUITE 204" }
      ],
      responderSpawn: { x: 480, y: 200 }
    }
  };

  class LevelManager {
    constructor() {
      this.currentLevelId = 1;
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

    setCurrentLevel(levelId) {
      const target = this.getLevel(levelId);
      this.currentLevelId = target.id;
      return target;
    }

    getCurrentLevel() {
      return this.getLevel(this.currentLevelId);
    }

    /**
     * Renders the static architectural blueprint onto any 2D canvas context.
     * Scales smoothly from 960x540 logical units to the target width/height.
     */
    renderBlueprint(ctx, levelId, targetWidth, targetHeight, options) {
      const level = this.getLevel(levelId);
      const opts = Object.assign({ showGrid: true, showLabels: true }, options);

      const scaleX = targetWidth / LOGICAL_WIDTH;
      const scaleY = targetHeight / LOGICAL_HEIGHT;

      ctx.save();
      ctx.scale(scaleX, scaleY);

      // Dark charcoal floor background
      ctx.fillStyle = "#101419";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Subtle architectural blueprint grid
      if (opts.showGrid) {
        ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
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

      // Interior floor slab fill
      ctx.fillStyle = "rgba(29, 36, 46, 0.55)";
      ctx.fillRect(48, 48, LOGICAL_WIDTH - 96, LOGICAL_HEIGHT - 96);

      // Staging zone markers (non-interactive architectural labels)
      if (opts.showLabels) {
        level.stagingZones.forEach((zone) => {
          ctx.save();
          ctx.strokeStyle = "rgba(148, 163, 184, 0.2)";
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(zone.x - 42, zone.y - 20, 84, 40);
          ctx.setLineDash([]);
          ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
          ctx.font = "600 11px Consolas, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(zone.label, zone.x, zone.y);
          ctx.restore();
        });
      }

      // Structural walls
      level.walls.forEach((wall) => {
        ctx.fillStyle = "#475569";
        ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1;
        ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
      });

      // Safety Green Exits
      level.exits.forEach((exit) => {
        ctx.save();
        ctx.fillStyle = "rgba(34, 197, 94, 0.24)";
        ctx.fillRect(exit.x, exit.y, exit.w, exit.h);

        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(exit.x, exit.y, exit.w, exit.h);

        if (opts.showLabels) {
          ctx.fillStyle = "#4ade80";
          ctx.font = "700 11px Consolas, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(exit.label, exit.x + exit.w / 2, exit.y + exit.h / 2);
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
