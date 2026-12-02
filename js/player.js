/**
 * js/player.js
 * Player-controlled evacuation units, sprite rendering, mouse-click movement,
 * wall/character collision detection, and exit detection for Building Evacuation (G0990).
 * Phase 2: No spreading hazards, scoring, or timer logic.
 */
(function (global) {
  "use strict";

  const DEFAULT_RADIUS = 13;
  const DEFAULT_SPEED = 175; // logical px per second

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function circleIntersectsRect(cx, cy, radius, rect) {
    const closestX = clamp(cx, rect.x, rect.x + rect.w);
    const closestY = clamp(cy, rect.y, rect.y + rect.h);
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= radius * radius;
  }

  /**
   * Pushes a circular unit out of an axis-aligned wall rectangle.
   * Returns true if a collision occurred.
   */
  function resolveCircleRectCollision(unit, rect) {
    const closestX = clamp(unit.x, rect.x, rect.x + rect.w);
    const closestY = clamp(unit.y, rect.y, rect.y + rect.h);
    const dx = unit.x - closestX;
    const dy = unit.y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq >= unit.radius * unit.radius) {
      return false;
    }

    const dist = Math.sqrt(distSq);
    if (dist > 0.0001) {
      const overlap = unit.radius - dist;
      unit.x += (dx / dist) * overlap;
      unit.y += (dy / dist) * overlap;
      return true;
    }

    // Center is inside rectangle: push out along shallowest axis
    const leftPen = unit.x - rect.x;
    const rightPen = rect.x + rect.w - unit.x;
    const topPen = unit.y - rect.y;
    const bottomPen = rect.y + rect.h - unit.y;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

    if (minPen === leftPen) {
      unit.x = rect.x - unit.radius;
    } else if (minPen === rightPen) {
      unit.x = rect.x + rect.w + unit.radius;
    } else if (minPen === topPen) {
      unit.y = rect.y - unit.radius;
    } else {
      unit.y = rect.y + rect.h + unit.radius;
    }
    return true;
  }

  /**
   * Resolves overlap between two active circular character units.
   * Returns true if separation was applied.
   */
  function resolveUnitPairCollision(unitA, unitB) {
    const dx = unitB.x - unitA.x;
    const dy = unitB.y - unitA.y;
    const minDist = unitA.radius + unitB.radius + 2;
    const distSq = dx * dx + dy * dy;

    if (distSq >= minDist * minDist) {
      return false;
    }

    let dist = Math.sqrt(distSq);
    let nx = 1;
    let ny = 0;

    if (dist > 0.0001) {
      nx = dx / dist;
      ny = dy / dist;
    } else {
      dist = 0;
    }

    const overlap = (minDist - dist) * 0.5;
    unitA.x -= nx * overlap;
    unitA.y -= ny * overlap;
    unitB.x += nx * overlap;
    unitB.y += ny * overlap;
    return true;
  }

  class PlayerUnit {
    constructor(options) {
      const cfg = Object.assign(
        {
          id: "P1",
          label: "P1",
          role: "Evacuee",
          color: "#38bdf8",
          x: 480,
          y: 270,
          radius: DEFAULT_RADIUS,
          speed: DEFAULT_SPEED,
          selected: false
        },
        options
      );

      this.id = cfg.id;
      this.label = cfg.label;
      this.role = cfg.role;
      this.color = cfg.color;
      this.x = cfg.x;
      this.y = cfg.y;
      this.radius = cfg.radius;
      this.speed = cfg.speed;
      this.selected = Boolean(cfg.selected);

      this.angle = 0;
      this.walkCycle = 0;
      this.isMoving = false;
      this.target = null;
      this.evacuated = false;
      this.exitedVia = null;
      this.blockedTimer = 0;
      this.hitWallRecently = false;
    }

    setPosition(x, y) {
      this.x = x;
      this.y = y;
    }

    setTarget(x, y) {
      if (this.evacuated) {
        return;
      }
      this.target = { x, y };
      this.blockedTimer = 0;
    }

    clearTarget() {
      this.target = null;
      this.isMoving = false;
      this.blockedTimer = 0;
    }

    /**
     * Advances movement toward the assigned click target and tracks progress.
     */
    stepMovement(dt) {
      if (this.evacuated || !this.target) {
        this.isMoving = false;
        return;
      }

      const dx = this.target.x - this.x;
      const dy = this.target.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 3.5) {
        this.x = this.target.x;
        this.y = this.target.y;
        this.clearTarget();
        return;
      }

      const step = Math.min(this.speed * dt, dist);
      const nx = dx / dist;
      const ny = dy / dist;

      this.x += nx * step;
      this.y += ny * step;
      this.angle = Math.atan2(ny, nx);
      this.isMoving = true;
      this.walkCycle = (this.walkCycle + dt * 11) % (Math.PI * 2);
    }

    /**
     * Renders destination pathing indicator when selected and moving.
     */
    renderTargetIndicator(ctx, pulsePhase) {
      if (this.evacuated || !this.target) {
        return;
      }

      ctx.save();
      ctx.strokeStyle = this.selected
        ? "rgba(74, 222, 128, 0.55)"
        : "rgba(148, 163, 184, 0.32)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(this.target.x, this.target.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const ringR = 6 + 2 * Math.sin(pulsePhase * 2);
      ctx.beginPath();
      ctx.arc(this.target.x, this.target.y, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = this.selected ? "#4ade80" : "#94a3b8";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(this.target.x, this.target.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = this.selected ? "#4ade80" : "#cbd5e1";
      ctx.fill();
      ctx.restore();
    }

    /**
     * Renders the top-down character sprite with vest, shoulders, head, facing direction,
     * walking stride animation, selection ring, and ID badge.
     */
    render(ctx, pulsePhase) {
      if (this.evacuated) {
        return;
      }

      const phase = pulsePhase || 0;
      const stride = this.isMoving ? Math.sin(this.walkCycle) * 3.2 : 0;

      ctx.save();

      // Selection halo for active player-controlled unit(s)
      if (this.selected) {
        const haloRadius = this.radius + 6 + Math.sin(phase * 2) * 1.4;
        ctx.beginPath();
        ctx.arc(this.x, this.y, haloRadius, 0, Math.PI * 2);
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Ground shadow
      ctx.beginPath();
      ctx.ellipse(this.x, this.y + 3, this.radius * 0.92, this.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.fill();

      // Oriented character body
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle);

      // Stride feet
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(stride, -5.5, 3.6, 0, Math.PI * 2);
      ctx.arc(-stride, 5.5, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Shoulders / safety jacket
      ctx.fillStyle = this.color;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, this.radius * 0.68, this.radius * 0.94, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Hi-vis reflective shoulder stripe
      ctx.strokeStyle = "rgba(241, 245, 249, 0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -this.radius * 0.65);
      ctx.lineTo(-2, this.radius * 0.65);
      ctx.stroke();

      // Head + directional visor facing forward (+X in rotated frame)
      ctx.beginPath();
      ctx.arc(2.2, 0, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = "#f1f5f9";
      ctx.fill();
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Directional facing dot/visor
      ctx.beginPath();
      ctx.arc(6.0, 0, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();

      ctx.restore();

      // Unit ID pill below character
      ctx.fillStyle = this.selected ? "#4ade80" : "#cbd5e1";
      ctx.font = "700 10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(this.label, this.x, this.y + this.radius + 7);

      ctx.restore();
    }
  }

  class PlayerManager {
    constructor() {
      this.units = [];
      this.selectAllMode = false;
    }

    spawnForLevel(level) {
      this.selectAllMode = false;
      const spawns = Array.isArray(level.evacueeSpawns) ? level.evacueeSpawns : [];

      this.units = spawns.map((spawn, index) => {
        return new PlayerUnit({
          id: spawn.id,
          label: spawn.label,
          role: spawn.role,
          color: spawn.color,
          x: spawn.x,
          y: spawn.y,
          selected: index === 0
        });
      });

      return this.units;
    }

    getUnits() {
      return this.units;
    }

    getActiveUnits() {
      return this.units.filter((unit) => !unit.evacuated);
    }

    getEvacuatedUnits() {
      return this.units.filter((unit) => unit.evacuated);
    }

    getSelectedUnits() {
      return this.units.filter((unit) => !unit.evacuated && unit.selected);
    }

    isSelectAllMode() {
      return this.selectAllMode;
    }

    setSelectAllMode(enabled) {
      const active = this.getActiveUnits();
      this.selectAllMode = Boolean(enabled);

      if (this.selectAllMode) {
        active.forEach((unit) => {
          unit.selected = true;
        });
      } else {
        active.forEach((unit, idx) => {
          unit.selected = idx === 0;
        });
      }
      return this.selectAllMode;
    }

    toggleSelectAll() {
      return this.setSelectAllMode(!this.selectAllMode);
    }

    selectUnitById(unitId) {
      const target = this.units.find((u) => u.id === unitId && !u.evacuated);
      if (!target) {
        return null;
      }
      this.selectAllMode = false;
      this.units.forEach((u) => {
        u.selected = u.id === target.id;
      });
      return target;
    }

    ensureSelection() {
      const active = this.getActiveUnits();
      if (active.length === 0) {
        this.selectAllMode = false;
        return;
      }
      if (this.selectAllMode) {
        active.forEach((u) => {
          u.selected = true;
        });
        return;
      }
      const hasSelected = active.some((u) => u.selected);
      if (!hasSelected) {
        active[0].selected = true;
      }
    }

    /**
     * Handles mouse click in logical canvas coordinates (960x540).
     */
    handleCanvasClick(x, y, options) {
      const opts = Object.assign({ commandAll: false }, options);
      const active = this.getActiveUnits();
      if (active.length === 0) {
        return { type: "none" };
      }

      // 1. Check if the click targeted a specific character unit (unless commanding all)
      if (!opts.commandAll) {
        for (let i = active.length - 1; i >= 0; i--) {
          const unit = active[i];
          const dist = Math.hypot(x - unit.x, y - unit.y);
          if (dist <= unit.radius + 10) {
            this.selectUnitById(unit.id);
            return { type: "selected", unit };
          }
        }
      }

      // 2. Otherwise command selected unit(s) (or all units) to move to clicked destination
      let targetsToMove = opts.commandAll || this.selectAllMode
        ? active
        : this.getSelectedUnits();

      if (targetsToMove.length === 0) {
        this.ensureSelection();
        targetsToMove = this.getSelectedUnits();
      }

      if (targetsToMove.length === 1) {
        targetsToMove[0].setTarget(x, y);
      } else {
        // Spread multi-unit targets slightly around the clicked point to reduce crowding
        const spreadRadius = 18;
        targetsToMove.forEach((unit, idx) => {
          const theta = (idx / targetsToMove.length) * Math.PI * 2;
          const offsetX = Math.cos(theta) * spreadRadius;
          const offsetY = Math.sin(theta) * spreadRadius;
          unit.setTarget(
            clamp(x + offsetX, 24, 936),
            clamp(y + offsetY, 24, 516)
          );
        });
      }

      return { type: "move", target: { x, y }, count: targetsToMove.length };
    }

    checkExits(units, exits, onExit) {
      let someoneExited = false;
      units.forEach((unit) => {
        if (unit.evacuated) {
          return;
        }
        for (let i = 0; i < exits.length; i++) {
          const exit = exits[i];
          if (circleIntersectsRect(unit.x, unit.y, unit.radius * 0.75, exit)) {
            unit.evacuated = true;
            unit.exitedVia = exit.id;
            unit.selected = false;
            unit.clearTarget();
            someoneExited = true;
            if (onExit) {
              onExit(unit, exit);
            }
            break;
          }
        }
      });
      return someoneExited;
    }

    /**
     * Advances movement, resolves wall & character collisions, and checks exit zones.
     */
    update(dt, level, logicalSize, callbacks) {
      const active = this.getActiveUnits();
      const walls = level.walls || [];
      const exits = level.exits || [];
      const onExit = callbacks && typeof callbacks.onUnitExited === "function"
        ? callbacks.onUnitExited
        : null;

      // Record previous positions to detect wall-blocked stalls
      const prevPositions = active.map((u) => ({ x: u.x, y: u.y }));

      // 1. Move each unit toward its target
      active.forEach((unit) => {
        unit.hitWallRecently = false;
        unit.stepMovement(dt);
      });

      // 2. Wall & building boundary collision resolution (pass 1)
      active.forEach((unit) => {
        this.constrainToEnvironment(unit, walls, logicalSize);
      });

      // 3. Exit zone detection before teammate separation so arriving units aren't bumped back out
      let someoneExited = this.checkExits(active, exits, onExit);
      const remaining = active.filter((u) => !u.evacuated);

      // 4. Character-to-character collision separation among remaining units
      for (let i = 0; i < remaining.length; i++) {
        for (let j = i + 1; j < remaining.length; j++) {
          resolveUnitPairCollision(remaining[i], remaining[j]);
        }
      }

      // 5. Re-apply wall constraints after character separation & track wall-blocked stalls
      active.forEach((unit, idx) => {
        if (unit.evacuated) {
          return;
        }
        this.constrainToEnvironment(unit, walls, logicalSize);

        if (unit.target) {
          const moved = Math.hypot(unit.x - prevPositions[idx].x, unit.y - prevPositions[idx].y);
          const expectedStep = unit.speed * dt * 0.15;
          if (unit.hitWallRecently && moved < expectedStep) {
            unit.blockedTimer += dt;
            if (unit.blockedTimer >= 0.4) {
              unit.clearTarget();
            }
          } else {
            unit.blockedTimer = 0;
          }
        }
      });

      // 6. Second exit check in case separation nudged a unit into an exit
      if (this.checkExits(remaining, exits, onExit)) {
        someoneExited = true;
      }

      if (someoneExited) {
        this.ensureSelection();
      }
    }

    constrainToEnvironment(unit, walls, logicalSize) {
      for (let i = 0; i < walls.length; i++) {
        if (resolveCircleRectCollision(unit, walls[i])) {
          unit.hitWallRecently = true;
        }
      }

      const clampedX = clamp(unit.x, unit.radius, logicalSize.width - unit.radius);
      const clampedY = clamp(unit.y, unit.radius, logicalSize.height - unit.radius);
      if (clampedX !== unit.x || clampedY !== unit.y) {
        unit.x = clampedX;
        unit.y = clampedY;
        unit.hitWallRecently = true;
      }
    }

    render(ctx, pulsePhase) {
      const active = this.getActiveUnits();
      active.forEach((unit) => unit.renderTargetIndicator(ctx, pulsePhase));
      active.forEach((unit) => unit.render(ctx, pulsePhase));
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.PlayerUnit = PlayerUnit;
  global.BuildingEvac.PlayerManager = PlayerManager;
  global.BuildingEvac.CollisionHelpers = {
    circleIntersectsRect,
    resolveCircleRectCollision,
    resolveUnitPairCollision
  };
})(window);
