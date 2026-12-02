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

  const LEVELS = {
    1: {
      id: 1,
      code: "LEVEL 1",
      name: "Sector A: Ground Lobby",
      difficulty: "Easy",
      description: "Open reception wing with dual perimeter exits and wide evacuation corridors.",
      bounds: { x: 40, y: 40, w: 880, h: 460 },
      rooms: [
        { x: 56, y: 56, w: 184, h: 144, label: "LOUNGE", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 56, y: 354, w: 184, h: 130, label: "WAITING RM", tint: "rgba(167, 139, 250, 0.05)" },
        { x: 256, y: 56, w: 216, h: 134, label: "MEETING RM", tint: "rgba(56, 189, 248, 0.04)" },
        { x: 256, y: 364, w: 216, h: 120, label: "SECURITY", tint: "rgba(245, 158, 11, 0.04)" },
        { x: 488, y: 56, w: 202, h: 134, label: "CONFERENCE", tint: "rgba(45, 212, 191, 0.04)" },
        { x: 488, y: 364, w: 202, h: 120, label: "ADMIN", tint: "rgba(167, 139, 250, 0.04)" },
        { x: 706, y: 56, w: 198, h: 144, label: "RECEPTION", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 706, y: 354, w: 198, h: 130, label: "ARCHIVE", tint: "rgba(251, 113, 133, 0.04)" }
      ],
      corridors: [
        { x: 56, y: 214, w: 848, h: 126, label: "MAIN CORRIDOR" }
      ],
      walls: [
        // Outer perimeter walls (West & East exits at y: 225..315)
        { x: 40, y: 40, w: 880, h: 16 },
        { x: 40, y: 484, w: 880, h: 16 },
        { x: 40, y: 40, w: 16, h: 185 },
        { x: 40, y: 315, w: 16, h: 185 },
        { x: 904, y: 40, w: 16, h: 185 },
        { x: 904, y: 315, w: 16, h: 185 },

        // West wing partition & room dividers (wide 80px doorways)
        { x: 240, y: 56, w: 16, h: 104 },
        { x: 240, y: 240, w: 16, h: 90 },
        { x: 240, y: 410, w: 16, h: 74 },
        { x: 56, y: 200, w: 112, h: 14 },
        { x: 56, y: 340, w: 112, h: 14 },

        // Central lobby dividers (north, center & south corridors)
        { x: 472, y: 120, w: 16, h: 105 },
        { x: 472, y: 315, w: 16, h: 105 },
        { x: 256, y: 190, w: 130, h: 14 },
        { x: 560, y: 190, w: 130, h: 14 },
        { x: 256, y: 350, w: 130, h: 14 },
        { x: 560, y: 350, w: 130, h: 14 },

        // East wing partition & room dividers
        { x: 690, y: 56, w: 16, h: 104 },
        { x: 690, y: 240, w: 16, h: 90 },
        { x: 690, y: 410, w: 16, h: 74 },
        { x: 792, y: 200, w: 112, h: 14 },
        { x: 792, y: 340, w: 112, h: 14 }
      ],
      blockedAreas: [
        { x: 844, y: 438, w: 60, h: 46, label: "BLOCKED" }
      ],
      exits: [
        { id: "EXIT-W", x: 30, y: 225, w: 32, h: 90, label: "EXIT", side: "west" },
        { id: "EXIT-E", x: 898, y: 225, w: 32, h: 90, label: "EXIT", side: "east" }
      ],
      evacueeSpawns: [
        { id: "P1", label: "P1", role: "Visitor", color: "#38bdf8", x: 130, y: 125 },
        { id: "P2", label: "P2", role: "Staff", color: "#f59e0b", x: 130, y: 420 },
        { id: "P3", label: "P3", role: "Analyst", color: "#a78bfa", x: 345, y: 120 },
        { id: "P4", label: "P4", role: "Guard", color: "#2dd4bf", x: 610, y: 420 },
        { id: "P5", label: "P5", role: "Clerk", color: "#fb7185", x: 825, y: 125 }
      ],
      hazardConfig: {
        maxNodes: 4,
        sources: [
          {
            type: "fire",
            x: 585,
            y: 120,
            initialRadius: 22,
            maxRadius: 56,
            spreadRate: 3.0,
            spreadDelay: 5.0,
            children: [
              {
                type: "smoke",
                x: 520,
                y: 88,
                initialRadius: 18,
                maxRadius: 48,
                spreadRate: 2.8
              }
            ]
          },
          {
            type: "smoke",
            x: 355,
            y: 425,
            initialRadius: 22,
            maxRadius: 54,
            spreadRate: 2.8,
            spreadDelay: 6.5,
            children: [
              {
                type: "fire",
                x: 476,
                y: 452,
                initialRadius: 18,
                maxRadius: 46,
                spreadRate: 2.6
              }
            ]
          }
        ]
      },
      responderSpawn: { x: 130, y: 125 }
    },
    2: {
      id: 2,
      code: "LEVEL 2",
      name: "Sector B: East Wing Offices",
      difficulty: "Easy",
      description: "Partitioned office suites linked by central hallways and north-south emergency exits.",
      bounds: { x: 40, y: 40, w: 880, h: 460 },
      rooms: [
        { x: 56, y: 56, w: 174, h: 207, label: "SUITE 201", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 56, y: 277, w: 174, h: 207, label: "SUITE 202", tint: "rgba(167, 139, 250, 0.05)" },
        { x: 730, y: 56, w: 174, h: 207, label: "SUITE 203", tint: "rgba(45, 212, 191, 0.05)" },
        { x: 730, y: 277, w: 174, h: 207, label: "SUITE 204", tint: "rgba(251, 113, 133, 0.05)" }
      ],
      corridors: [
        { x: 246, y: 56, w: 468, h: 428, label: "CENTRAL HALLWAY" }
      ],
      walls: [
        // Outer perimeter walls (North & South exits at x: 420..540)
        { x: 40, y: 40, w: 380, h: 16 },
        { x: 540, y: 40, w: 380, h: 16 },
        { x: 40, y: 484, w: 380, h: 16 },
        { x: 540, y: 484, w: 380, h: 16 },
        { x: 40, y: 40, w: 16, h: 460 },
        { x: 904, y: 40, w: 16, h: 460 },

        // Left office suites (Suites 201 & 202)
        { x: 230, y: 56, w: 16, h: 94 },
        { x: 230, y: 230, w: 16, h: 80 },
        { x: 230, y: 390, w: 16, h: 94 },
        { x: 56, y: 263, w: 174, h: 14 },

        // Central atrium dividers & island
        { x: 340, y: 120, w: 16, h: 110 },
        { x: 340, y: 310, w: 16, h: 110 },
        { x: 604, y: 120, w: 16, h: 110 },
        { x: 604, y: 310, w: 16, h: 110 },
        { x: 446, y: 245, w: 68, h: 50 },

        // Right office suites (Suites 203 & 204)
        { x: 714, y: 56, w: 16, h: 94 },
        { x: 714, y: 230, w: 16, h: 80 },
        { x: 714, y: 390, w: 16, h: 94 },
        { x: 730, y: 263, w: 174, h: 14 }
      ],
      blockedAreas: [
        { x: 56, y: 438, w: 60, h: 46, label: "BLOCKED" }
      ],
      exits: [
        { id: "EXIT-N", x: 420, y: 30, w: 120, h: 32, label: "EXIT", side: "north" },
        { id: "EXIT-S", x: 420, y: 478, w: 120, h: 32, label: "EXIT", side: "south" }
      ],
      evacueeSpawns: [
        { id: "P1", label: "P1", role: "Manager", color: "#38bdf8", x: 135, y: 135 },
        { id: "P2", label: "P2", role: "Analyst", color: "#f59e0b", x: 165, y: 375 },
        { id: "P3", label: "P3", role: "Engineer", color: "#a78bfa", x: 815, y: 135 },
        { id: "P4", label: "P4", role: "Intern", color: "#2dd4bf", x: 815, y: 390 },
        { id: "P5", label: "P5", role: "Visitor", color: "#fb7185", x: 480, y: 160 }
      ],
      hazardConfig: {
        maxNodes: 7,
        sources: [
          {
            type: "fire",
            x: 480,
            y: 345,
            initialRadius: 24,
            maxRadius: 62,
            spreadRate: 4.8,
            spreadDelay: 3.2,
            children: [
              {
                type: "smoke",
                x: 398,
                y: 270,
                initialRadius: 20,
                maxRadius: 54,
                spreadRate: 4.4
              },
              {
                type: "fire",
                x: 480,
                y: 432,
                initialRadius: 18,
                maxRadius: 48,
                spreadRate: 4.2
              }
            ]
          },
          {
            type: "smoke",
            x: 292,
            y: 185,
            initialRadius: 20,
            maxRadius: 50,
            spreadRate: 4.4,
            spreadDelay: 3.8,
            children: [
              {
                type: "fire",
                x: 292,
                y: 280,
                initialRadius: 18,
                maxRadius: 46,
                spreadRate: 4.2
              }
            ]
          },
          {
            type: "fire",
            x: 660,
            y: 355,
            initialRadius: 20,
            maxRadius: 50,
            spreadRate: 4.4,
            spreadDelay: 4.0,
            children: [
              {
                type: "smoke",
                x: 660,
                y: 260,
                initialRadius: 18,
                maxRadius: 46,
                spreadRate: 4.2
              }
            ]
          }
        ]
      },
      responderSpawn: { x: 480, y: 160 }
    }
  };

  function pointInRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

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

    getObstacles(level) {
      const walls = Array.isArray(level.walls) ? level.walls : [];
      const blocked = Array.isArray(level.blockedAreas) ? level.blockedAreas : [];
      return walls.concat(blocked);
    }

    getExitAtPoint(level, x, y) {
      const exits = Array.isArray(level.exits) ? level.exits : [];
      for (let i = 0; i < exits.length; i++) {
        const ex = exits[i];
        // Slight padding makes clicking exit edges effortless
        if (pointInRect(x, y, { x: ex.x - 6, y: ex.y - 6, w: ex.w + 12, h: ex.h + 12 })) {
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

      // Corridors (slightly lighter slate pathing)
      if (Array.isArray(level.corridors)) {
        level.corridors.forEach((corridor) => {
          ctx.fillStyle = "rgba(148, 163, 184, 0.05)";
          ctx.fillRect(corridor.x, corridor.y, corridor.w, corridor.h);

          if (opts.showLabels) {
            ctx.fillStyle = "rgba(148, 163, 184, 0.25)";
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

      // Named rooms
      if (Array.isArray(level.rooms)) {
        level.rooms.forEach((room) => {
          ctx.fillStyle = room.tint || "rgba(148, 163, 184, 0.04)";
          ctx.fillRect(room.x, room.y, room.w, room.h);

          if (opts.showLabels) {
            ctx.fillStyle = "rgba(148, 163, 184, 0.42)";
            ctx.font = "600 11px Consolas, monospace";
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

      // Structural walls with crisp metallic bevel
      level.walls.forEach((wall) => {
        ctx.fillStyle = "#3f4c5e";
        ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
        ctx.fillStyle = "#52637a";
        ctx.fillRect(wall.x + 2, wall.y + 2, Math.max(0, wall.w - 4), Math.max(0, wall.h - 4));
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1;
        ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
      });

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
