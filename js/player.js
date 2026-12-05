/**
 * js/player.js
 * Player-controlled evacuation units, A* pathfinding with line-of-sight smoothing,
 * blocked-area prevention, wall/character collisions, and evacuation tracking
 * for Building Evacuation (G0990) - Phase 3.
 */
(function (global) {
  "use strict";

  const DEFAULT_RADIUS = 13;
  const DEFAULT_SPEED = 205; // logical px per second (tuned for crisp, easy evacuation)
  const GRID_CELL_SIZE = 15; // 64 x 36 grid over 960 x 540
  const PATH_CLEARANCE = 13.5;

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

  /**
   * Pushes a circular unit out of an axis-aligned obstacle rectangle.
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

  function getLevelObstacles(level, hazardSystem, levelManager) {
    const walls = Array.isArray(level.walls) ? level.walls : [];
    const blocked = Array.isArray(level.blockedAreas) ? level.blockedAreas : [];
    const tempBlocked =
      levelManager && typeof levelManager.getActiveTemporaryBlocks === "function"
        ? levelManager.getActiveTemporaryBlocks(level)
        : [];
    const hazards =
      hazardSystem && typeof hazardSystem.getImpassableRects === "function"
        ? hazardSystem.getImpassableRects()
        : [];
    return walls.concat(blocked, tempBlocked, hazards);
  }

  /**
   * 2D Grid A* Pathfinder with corner-cutting prevention and line-of-sight string-pulling.
   */
  class Pathfinder {
    constructor(logicalWidth, logicalHeight, cellSize) {
      this.logicalWidth = logicalWidth || 960;
      this.logicalHeight = logicalHeight || 540;
      this.cellSize = cellSize || GRID_CELL_SIZE;
      this.levelManager = null;
      this.cols = Math.floor(this.logicalWidth / this.cellSize);
      this.rows = Math.floor(this.logicalHeight / this.cellSize);
      const total = this.cols * this.rows;
      this._gScore = new Float32Array(total);
      this._fScore = new Float32Array(total);
      this._cameFrom = new Int32Array(total);
      this._closed = new Uint8Array(total);
      this._inOpen = new Uint8Array(total);
      this._openList = [];
    }

    setLevelManager(levelManager) {
      this.levelManager = levelManager || null;
    }

    cellToWorld(col, row) {
      return {
        x: col * this.cellSize + this.cellSize / 2,
        y: row * this.cellSize + this.cellSize / 2
      };
    }

    worldToCell(x, y) {
      return {
        col: clamp(Math.floor(x / this.cellSize), 0, this.cols - 1),
        row: clamp(Math.floor(y / this.cellSize), 0, this.rows - 1)
      };
    }

    buildGrid(level, hazardSystem) {
      const obstacles = getLevelObstacles(level, hazardSystem, this.levelManager);
      const exits = Array.isArray(level.exits) ? level.exits : [];
      const b = level.bounds || { x: 40, y: 40, w: 880, h: 460 };
      const grid = new Array(this.rows);

      for (let r = 0; r < this.rows; r++) {
        grid[r] = new Array(this.cols);
        for (let c = 0; c < this.cols; c++) {
          const pt = this.cellToWorld(c, r);
          const inExit = exits.some((ex) => pointInRect(pt.x, pt.y, ex));
          const inInterior =
            pt.x >= b.x + 16 &&
            pt.x <= b.x + b.w - 16 &&
            pt.y >= b.y + 16 &&
            pt.y <= b.y + b.h - 16;

          if (!inInterior && !inExit) {
            grid[r][c] = false;
            continue;
          }

          let blocked = false;
          for (let i = 0; i < obstacles.length; i++) {
            if (circleIntersectsRect(pt.x, pt.y, PATH_CLEARANCE, obstacles[i])) {
              blocked = true;
              break;
            }
          }
          grid[r][c] = !blocked;
        }
      }
      return grid;
    }

    hasCenterClearance(ax, ay, bx, by, level, hazardSystem, precomputedObstacles) {
      if (!level) {
        return true;
      }
      const obstacles = precomputedObstacles || getLevelObstacles(level, hazardSystem, this.levelManager);
      const dist = Math.hypot(bx - ax, by - ay);
      const steps = Math.max(2, Math.ceil(dist / 6));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const px = ax + (bx - ax) * t;
        const py = ay + (by - ay) * t;
        for (let j = 0; j < obstacles.length; j++) {
          if (pointInRect(px, py, obstacles[j])) {
            return false;
          }
        }
      }
      return true;
    }

    findNearestWalkableCell(grid, col, row, maxRadius, originX, originY, level, hazardSystem) {
      if (grid[row] && grid[row][col]) {
        return { col, row };
      }

      const limit = maxRadius || 2;
      let best = null;
      let bestDistSq = Infinity;

      for (let dr = -limit; dr <= limit; dr++) {
        for (let dc = -limit; dc <= limit; dc++) {
          const nc = col + dc;
          const nr = row + dr;
          if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) {
            continue;
          }
          if (grid[nr][nc]) {
            if (typeof originX === "number" && typeof originY === "number" && level) {
              const pt = this.cellToWorld(nc, nr);
              if (!this.hasCenterClearance(originX, originY, pt.x, pt.y, level, hazardSystem)) {
                continue;
              }
            }
            const dSq = dc * dc + dr * dr;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              best = { col: nc, row: nr };
            }
          }
        }
      }
      return best;
    }

    hasLineOfSight(ax, ay, bx, by, level, hazardSystem, precomputedObstacles) {
      const obstacles = precomputedObstacles || getLevelObstacles(level, hazardSystem, this.levelManager);
      const dist = Math.hypot(bx - ax, by - ay);
      if (dist <= 4) {
        return true;
      }

      const step = 6;
      const count = Math.ceil(dist / step);
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const px = ax + (bx - ax) * t;
        const py = ay + (by - ay) * t;
        for (let j = 0; j < obstacles.length; j++) {
          if (circleIntersectsRect(px, py, PATH_CLEARANCE, obstacles[j])) {
            return false;
          }
        }
      }
      return true;
    }

    smoothPath(rawPoints, level, hazardSystem, precomputedObstacles) {
      if (rawPoints.length <= 2) {
        return rawPoints;
      }

      const obstacles = precomputedObstacles || getLevelObstacles(level, hazardSystem, this.levelManager);
      const smoothed = [rawPoints[0]];
      let anchorIdx = 0;

      while (anchorIdx < rawPoints.length - 1) {
        let furthest = anchorIdx + 1;
        for (let i = rawPoints.length - 1; i > anchorIdx + 1; i--) {
          if (
            this.hasLineOfSight(
              rawPoints[anchorIdx].x,
              rawPoints[anchorIdx].y,
              rawPoints[i].x,
              rawPoints[i].y,
              level,
              hazardSystem,
              obstacles
            )
          ) {
            furthest = i;
            break;
          }
        }
        smoothed.push(rawPoints[furthest]);
        anchorIdx = furthest;
      }

      return smoothed;
    }

    findPath(level, grid, startX, startY, goalX, goalY, hazardSystem) {
      const startCellRaw = this.worldToCell(startX, startY);
      const goalCellRaw = this.worldToCell(goalX, goalY);

      const startCell = this.findNearestWalkableCell(
        grid,
        startCellRaw.col,
        startCellRaw.row,
        2,
        startX,
        startY,
        level,
        hazardSystem
      );
      const goalCell = this.findNearestWalkableCell(
        grid,
        goalCellRaw.col,
        goalCellRaw.row,
        2,
        goalX,
        goalY,
        level,
        hazardSystem
      );

      if (!startCell || !goalCell) {
        return null;
      }

      const cachedObstacles = getLevelObstacles(level, hazardSystem, this.levelManager);

      if (startCell.col === goalCell.col && startCell.row === goalCell.row) {
        if (this.hasCenterClearance(startX, startY, goalX, goalY, level, hazardSystem, cachedObstacles)) {
          return [{ x: goalX, y: goalY }];
        }
      }

      // Fast direct line-of-sight check before running A*
      if (this.hasLineOfSight(startX, startY, goalX, goalY, level, hazardSystem, cachedObstacles)) {
        return [{ x: goalX, y: goalY }];
      }

      const gScore = this._gScore;
      const fScore = this._fScore;
      const cameFrom = this._cameFrom;
      const closed = this._closed;
      const inOpen = this._inOpen;
      const openList = this._openList;

      gScore.fill(Infinity);
      fScore.fill(Infinity);
      cameFrom.fill(-1);
      closed.fill(0);
      inOpen.fill(0);
      openList.length = 0;

      const key = (c, r) => r * this.cols + c;
      const startKey = key(startCell.col, startCell.row);
      const goalKey = key(goalCell.col, goalCell.row);

      gScore[startKey] = 0;
      fScore[startKey] = Math.hypot(goalCell.col - startCell.col, goalCell.row - startCell.row);

      openList.push(startKey);
      inOpen[startKey] = 1;

      const dirs = [
        [1, 0, 1],
        [-1, 0, 1],
        [0, 1, 1],
        [0, -1, 1],
        [1, 1, 1.4142],
        [1, -1, 1.4142],
        [-1, 1, 1.4142],
        [-1, -1, 1.4142]
      ];

      let found = false;

      while (openList.length > 0) {
        // Pick lowest fScore in openList
        let bestIdx = 0;
        let bestF = fScore[openList[0]];
        for (let i = 1; i < openList.length; i++) {
          const f = fScore[openList[i]];
          if (f < bestF) {
            bestF = f;
            bestIdx = i;
          }
        }

        const current = openList[bestIdx];
        openList.splice(bestIdx, 1);
        inOpen[current] = 0;

        if (current === goalKey) {
          found = true;
          break;
        }

        closed[current] = 1;
        const cc = current % this.cols;
        const cr = Math.floor(current / this.cols);

        for (let i = 0; i < dirs.length; i++) {
          const dc = dirs[i][0];
          const dr = dirs[i][1];
          const cost = dirs[i][2];
          const nc = cc + dc;
          const nr = cr + dr;

          if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) {
            continue;
          }
          if (!grid[nr][nc]) {
            continue;
          }

          // Prevent cutting corners diagonally through adjacent blocked cells
          if (dc !== 0 && dr !== 0) {
            if (!grid[cr][nc] || !grid[nr][cc]) {
              continue;
            }
          }

          const nKey = key(nc, nr);
          if (closed[nKey]) {
            continue;
          }

          const tentativeG = gScore[current] + cost;
          if (tentativeG < gScore[nKey]) {
            cameFrom[nKey] = current;
            gScore[nKey] = tentativeG;
            fScore[nKey] = tentativeG + Math.hypot(goalCell.col - nc, goalCell.row - nr);
            if (!inOpen[nKey]) {
              openList.push(nKey);
              inOpen[nKey] = 1;
            }
          }
        }
      }

      if (!found) {
        return null;
      }

      // Reconstruct world-space points
      const rawPoints = [];
      let trace = goalKey;
      while (trace !== -1 && trace !== startKey) {
        const tc = trace % this.cols;
        const tr = Math.floor(trace / this.cols);
        rawPoints.push(this.cellToWorld(tc, tr));
        trace = cameFrom[trace];
      }
      rawPoints.reverse();

      // Anchor smoothing from the unit's actual position to the exact goal point
      const fullChain = [{ x: startX, y: startY }].concat(rawPoints);
      fullChain[fullChain.length - 1] = { x: goalX, y: goalY };

      const smoothed = this.smoothPath(fullChain, level, hazardSystem, cachedObstacles);
      // Drop the starting position so index 0 is the first waypoint to move toward
      return smoothed.slice(1);
    }
  }

  function computePathLength(startX, startY, waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length === 0) {
      return Infinity;
    }
    let total = 0;
    let prevX = startX;
    let prevY = startY;
    for (let i = 0; i < waypoints.length; i++) {
      total += Math.hypot(waypoints[i].x - prevX, waypoints[i].y - prevY);
      prevX = waypoints[i].x;
      prevY = waypoints[i].y;
    }
    return total;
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
      this.waypoints = [];
      this.target = null;
      this.assignedExitId = null;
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
      this.setPath([{ x, y }], null);
    }

    setPath(waypoints, assignedExitId) {
      if (this.evacuated) {
        return;
      }
      this.waypoints = Array.isArray(waypoints) ? waypoints.map((pt) => ({ x: pt.x, y: pt.y })) : [];
      this.target = this.waypoints.length > 0 ? this.waypoints[0] : null;
      this.assignedExitId = assignedExitId || null;
      this.blockedTimer = 0;
    }

    clearTarget() {
      this.waypoints = [];
      this.target = null;
      this.assignedExitId = null;
      this.isMoving = false;
      this.blockedTimer = 0;
    }

    /**
     * Advances smoothly along the smoothed waypoint path.
     */
    stepMovement(dt) {
      if (this.evacuated || this.waypoints.length === 0) {
        this.target = null;
        this.isMoving = false;
        return;
      }

      let remainingStep = this.speed * dt;
      this.isMoving = true;

      while (remainingStep > 0 && this.waypoints.length > 0) {
        const currentTarget = this.waypoints[0];
        this.target = currentTarget;

        const dx = currentTarget.x - this.x;
        const dy = currentTarget.y - this.y;
        const dist = Math.hypot(dx, dy);
        const isFinal = this.waypoints.length === 1;
        const arrivalThreshold = isFinal ? 3.5 : 8;

        if (dist <= arrivalThreshold) {
          if (isFinal) {
            this.x = currentTarget.x;
            this.y = currentTarget.y;
            this.clearTarget();
            return;
          }
          this.waypoints.shift();
          continue;
        }

        const step = Math.min(remainingStep, dist);
        const nx = dx / dist;
        const ny = dy / dist;

        this.x += nx * step;
        this.y += ny * step;

        const targetAngle = Math.atan2(ny, nx);
        let angleDiff = targetAngle - this.angle;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        this.angle += angleDiff * Math.min(1, dt * 16);

        remainingStep -= step;
        break;
      }

      if (this.isMoving) {
        this.walkCycle = (this.walkCycle + dt * 12) % (Math.PI * 2);
      } else {
        this.walkCycle = 0;
      }
    }

    /**
     * Renders animated dashed waypoint path and destination marker.
     */
    renderTargetIndicator(ctx, pulsePhase) {
      if (this.evacuated || this.waypoints.length === 0) {
        return;
      }

      const isExitRoute = Boolean(this.assignedExitId);
      const finalPt = this.waypoints[this.waypoints.length - 1];

      ctx.save();
      ctx.strokeStyle = isExitRoute
        ? "rgba(74, 222, 128, 0.78)"
        : this.selected
        ? "rgba(56, 189, 248, 0.7)"
        : "rgba(148, 163, 184, 0.35)";
      ctx.lineWidth = isExitRoute || this.selected ? 2.2 : 1.5;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -(pulsePhase || 0) * 14;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      for (let i = 0; i < this.waypoints.length; i++) {
        ctx.lineTo(this.waypoints[i].x, this.waypoints[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;

      const ringR = 6 + 2.2 * Math.sin((pulsePhase || 0) * 2.4);
      ctx.beginPath();
      ctx.arc(finalPt.x, finalPt.y, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = isExitRoute ? "#4ade80" : this.selected ? "#38bdf8" : "#94a3b8";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(finalPt.x, finalPt.y, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = isExitRoute ? "#4ade80" : this.selected ? "#38bdf8" : "#cbd5e1";
      ctx.fill();
      ctx.restore();
    }

    /**
     * Renders the top-down character sprite with smooth walking sway/bob, stride feet,
     * safety vest, directional visor, pulsing selection halo, and ID badge.
     */
    render(ctx, pulsePhase) {
      if (this.evacuated) {
        return;
      }

      const phase = pulsePhase || 0;
      const stride = this.isMoving ? Math.sin(this.walkCycle) * 3.6 : 0;
      const torsoSway = this.isMoving ? Math.sin(this.walkCycle) * 0.09 : 0;
      const headBob = this.isMoving ? Math.abs(Math.sin(this.walkCycle)) * 0.9 : Math.sin(phase * 1.5) * 0.25;

      ctx.save();

      // Selection halo for active player-controlled unit(s)
      if (this.selected) {
        const haloRadius = this.radius + 6 + Math.sin(phase * 2.5) * 1.6;
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.x, this.y, haloRadius, 0, Math.PI * 2);
        ctx.strokeStyle = "#4ade80";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 3]);
        ctx.lineDashOffset = -phase * 8;
        ctx.stroke();
        ctx.restore();
      }

      // Ground shadow (subtly compresses during stride)
      ctx.beginPath();
      ctx.ellipse(
        this.x,
        this.y + 3.2,
        this.radius * (this.isMoving ? 0.95 : 0.9),
        this.radius * 0.72,
        0,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.fill();

      // Oriented character body with subtle walking sway
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.angle + torsoSway);

      // Stride feet & counter-swinging arms
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(stride, -5.8, 3.6, 0, Math.PI * 2);
      ctx.arc(-stride, 5.8, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(-stride * 0.65, -(this.radius * 0.88), 2.3, 0, Math.PI * 2);
      ctx.arc(stride * 0.65, this.radius * 0.88, 2.3, 0, Math.PI * 2);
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
      ctx.strokeStyle = "rgba(241, 245, 249, 0.88)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -this.radius * 0.65);
      ctx.lineTo(-2, this.radius * 0.65);
      ctx.stroke();

      // Head + directional visor facing forward (+X in rotated frame)
      ctx.beginPath();
      ctx.arc(2.2 + headBob * 0.5, 0, 6.2, 0, Math.PI * 2);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Directional facing visor
      ctx.beginPath();
      ctx.arc(6.0 + headBob * 0.5, 0, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();

      ctx.restore();

      // High-contrast Unit ID pill below character
      const tagW = Math.max(22, this.label.length * 7 + 8);
      const tagY = this.y + this.radius + 5;
      ctx.fillStyle = "rgba(12, 15, 19, 0.88)";
      ctx.fillRect(this.x - tagW / 2, tagY, tagW, 13);
      ctx.strokeStyle = this.selected ? "rgba(74, 222, 128, 0.85)" : "rgba(148, 163, 184, 0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(this.x - tagW / 2, tagY, tagW, 13);

      ctx.fillStyle = this.selected ? "#4ade80" : "#e2e8f0";
      ctx.font = "700 9.5px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.label, this.x, tagY + 6.5);

      ctx.restore();
    }
  }

  class PlayerManager {
    constructor(levelManager, hazardSystem) {
      this.levelManager = levelManager || null;
      this.hazardSystem = hazardSystem || null;
      this.pathfinder = new Pathfinder(960, 540, GRID_CELL_SIZE);
      this.pathfinder.setLevelManager(this.levelManager);
      this.units = [];
      this.selectAllMode = false;
      this.navGrid = null;
    }

    setHazardSystem(hazardSystem) {
      this.hazardSystem = hazardSystem;
    }

    refreshNavigation(level) {
      if (level) {
        this.navGrid = this.pathfinder.buildGrid(level, this.hazardSystem);
      }
    }

    spawnForLevel(level) {
      this.selectAllMode = false;
      this.refreshNavigation(level);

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

    getAssignedExitIds() {
      const ids = [];
      this.getActiveUnits().forEach((u) => {
        if (u.assignedExitId && !ids.includes(u.assignedExitId)) {
          ids.push(u.assignedExitId);
        }
      });
      return ids;
    }

    getStats() {
      const total = this.units.length;
      const evacuated = this.getEvacuatedUnits().length;
      return {
        total,
        evacuated,
        remaining: total - evacuated
      };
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

    getTargetedUnits(commandAll) {
      const active = this.getActiveUnits();
      if (active.length === 0) {
        return [];
      }
      if (commandAll || this.selectAllMode) {
        return active;
      }
      const selected = this.getSelectedUnits();
      if (selected.length > 0) {
        return selected;
      }
      this.ensureSelection();
      return this.getSelectedUnits();
    }

    isDestinationDangerous(x, y) {
      return Boolean(
        this.hazardSystem &&
          typeof this.hazardSystem.isPointDangerous === "function" &&
          this.hazardSystem.isPointDangerous(x, y, 4)
      );
    }

    isDestinationBlocked(level, x, y) {
      if (this.isDestinationDangerous(x, y)) {
        return true;
      }
      if (this.levelManager && typeof this.levelManager.isPointBlocked === "function") {
        return this.levelManager.isPointBlocked(level, x, y);
      }
      const obstacles = getLevelObstacles(level, this.hazardSystem, this.levelManager);
      return obstacles.some((obs) => pointInRect(x, y, obs));
    }

    findExitAt(level, x, y, isTouch) {
      if (this.levelManager && typeof this.levelManager.getExitAtPoint === "function") {
        return this.levelManager.getExitAtPoint(level, x, y, isTouch ? 16 : 6);
      }
      const exits = Array.isArray(level.exits) ? level.exits : [];
      return exits.find((ex) => pointInRect(x, y, ex)) || null;
    }

    /**
     * Handles mouse click or touch tap in logical canvas coordinates (960x540).
     * Supports unit selection, exit assignment, wall-aware pathfinding, and blocked-area rejection.
     */
    handleCanvasClick(x, y, level, options) {
      const opts = Object.assign({ commandAll: false, isTouch: false }, options);
      const active = this.getActiveUnits();
      if (active.length === 0) {
        return { type: "none" };
      }

      if (!this.navGrid && level) {
        this.refreshNavigation(level);
      }

      // 1. Click/Tap on an active character selects that character (generous touch hit target)
      if (!opts.commandAll) {
        const soleSelected = !this.selectAllMode && this.getSelectedUnits().length === 1;
        for (let i = active.length - 1; i >= 0; i--) {
          const unit = active[i];
          const hitPad = opts.isTouch && !(soleSelected && unit.selected) ? 24 : 10;
          const dist = Math.hypot(x - unit.x, y - unit.y);
          if (dist <= unit.radius + hitPad) {
            this.selectUnitById(unit.id);
            return { type: "selected", unit };
          }
        }
      }

      const targetsToMove = this.getTargetedUnits(opts.commandAll);
      if (targetsToMove.length === 0) {
        return { type: "none" };
      }

      // Reject clicks directly inside active fire or dense smoke
      if (this.isDestinationDangerous(x, y)) {
        return { type: "danger", x, y };
      }

      // 2. Check if user clicked directly on a green EXIT zone
      const clickedExit = level ? this.findExitAt(level, x, y, opts.isTouch) : null;
      if (clickedExit) {
        const exitCenterX = clickedExit.x + clickedExit.w / 2;
        const exitCenterY = clickedExit.y + clickedExit.h / 2;
        let routedCount = 0;

        targetsToMove.forEach((unit) => {
          const path = this.pathfinder.findPath(
            level,
            this.navGrid,
            unit.x,
            unit.y,
            exitCenterX,
            exitCenterY,
            this.hazardSystem
          );
          if (path && path.length > 0) {
            unit.setPath(path, clickedExit.id);
            routedCount++;
          }
        });

        if (routedCount === 0) {
          return { type: "route_blocked", x: exitCenterX, y: exitCenterY, exit: clickedExit };
        }

        return {
          type: "exit_assigned",
          exit: clickedExit,
          target: { x: exitCenterX, y: exitCenterY },
          count: routedCount
        };
      }

      // 3. Prevent sending people into walls, blocked areas, or out-of-bounds areas
      if (level && this.isDestinationBlocked(level, x, y)) {
        return { type: "blocked", x, y };
      }

      // 4. Route unit(s) smoothly around walls & hazards toward clicked destination
      if (targetsToMove.length === 1) {
        const unit = targetsToMove[0];
        const path = level
          ? this.pathfinder.findPath(
              level,
              this.navGrid,
              unit.x,
              unit.y,
              x,
              y,
              this.hazardSystem
            )
          : [{ x, y }];

        if (!path || path.length === 0) {
          return { type: "route_blocked", x, y };
        }
        unit.setPath(path, null);
      } else {
        const spreadRadius = 16;
        let routedCount = 0;
        targetsToMove.forEach((unit, idx) => {
          const theta = (idx / targetsToMove.length) * Math.PI * 2;
          let destX = clamp(x + Math.cos(theta) * spreadRadius, 56, 904);
          let destY = clamp(y + Math.sin(theta) * spreadRadius, 56, 484);

          if (level && this.isDestinationBlocked(level, destX, destY)) {
            destX = x;
            destY = y;
          }

          const path = level
            ? this.pathfinder.findPath(
                level,
                this.navGrid,
                unit.x,
                unit.y,
                destX,
                destY,
                this.hazardSystem
              )
            : [{ x: destX, y: destY }];

          if (path && path.length > 0) {
            unit.setPath(path, null);
            routedCount++;
          }
        });
        if (routedCount === 0) {
          return { type: "route_blocked", x, y };
        }
      }

      return { type: "move", target: { x, y }, count: targetsToMove.length };
    }

    /**
     * Routes the targeted unit(s) along the shortest safe path to their nearest emergency exit.
     */
    directToNearestExit(level, options) {
      const opts = Object.assign({ commandAll: false }, options);
      if (!level || !Array.isArray(level.exits) || level.exits.length === 0) {
        return { type: "none", count: 0 };
      }

      if (!this.navGrid) {
        this.refreshNavigation(level);
      }

      const targets = this.getTargetedUnits(opts.commandAll);
      let routedCount = 0;
      let lastExit = null;

      targets.forEach((unit) => {
        let bestExit = null;
        let bestPath = null;
        let bestLength = Infinity;

        level.exits.forEach((exit) => {
          const cx = exit.x + exit.w / 2;
          const cy = exit.y + exit.h / 2;
          const path = this.pathfinder.findPath(
            level,
            this.navGrid,
            unit.x,
            unit.y,
            cx,
            cy,
            this.hazardSystem
          );
          if (path && path.length > 0) {
            const len = computePathLength(unit.x, unit.y, path);
            if (len < bestLength) {
              bestLength = len;
              bestExit = exit;
              bestPath = path;
            }
          }
        });

        if (bestExit && bestPath) {
          unit.setPath(bestPath, bestExit.id);
          lastExit = bestExit;
          routedCount++;
        }
      });

      return { type: routedCount > 0 ? "exit_assigned" : "route_blocked", exit: lastExit, count: routedCount };
    }

    /**
     * Rebuilds navigation grid after hazard expansion and reroutes active paths around danger.
     */
    rerouteForHazards(level, callbacks) {
      if (!level) {
        return;
      }
      this.refreshNavigation(level);
      const onRouteBlocked =
        callbacks && typeof callbacks.onRouteBlocked === "function"
          ? callbacks.onRouteBlocked
          : null;

      const active = this.getActiveUnits();
      active.forEach((unit) => {
        if (!unit.waypoints || unit.waypoints.length === 0) {
          return;
        }

        // Check if any remaining segment of the unit's path now crosses an impassable hazard
        let pathCompromised = false;
        let prevX = unit.x;
        let prevY = unit.y;
        for (let i = 0; i < unit.waypoints.length; i++) {
          const wp = unit.waypoints[i];
          if (!this.pathfinder.hasLineOfSight(prevX, prevY, wp.x, wp.y, level, this.hazardSystem)) {
            pathCompromised = true;
            break;
          }
          prevX = wp.x;
          prevY = wp.y;
        }

        if (!pathCompromised) {
          return;
        }

        if (unit.assignedExitId && Array.isArray(level.exits)) {
          const assigned = level.exits.find((e) => e.id === unit.assignedExitId);
          if (assigned) {
            const rerouted = this.pathfinder.findPath(
              level,
              this.navGrid,
              unit.x,
              unit.y,
              assigned.x + assigned.w / 2,
              assigned.y + assigned.h / 2,
              this.hazardSystem
            );
            if (rerouted && rerouted.length > 0) {
              unit.setPath(rerouted, assigned.id);
              return;
            }
          }

          // Fallback to any reachable exit if assigned exit route is blocked by hazards
          let fallbackExit = null;
          let fallbackPath = null;
          let bestLen = Infinity;
          level.exits.forEach((exit) => {
            const path = this.pathfinder.findPath(
              level,
              this.navGrid,
              unit.x,
              unit.y,
              exit.x + exit.w / 2,
              exit.y + exit.h / 2,
              this.hazardSystem
            );
            if (path && path.length > 0) {
              const len = computePathLength(unit.x, unit.y, path);
              if (len < bestLen) {
                bestLen = len;
                fallbackExit = exit;
                fallbackPath = path;
              }
            }
          });

          if (fallbackExit && fallbackPath) {
            unit.setPath(fallbackPath, fallbackExit.id);
            return;
          }

          unit.clearTarget();
          if (onRouteBlocked) {
            onRouteBlocked(unit);
          }
          return;
        }

        // Floor waypoint reroute
        const finalPt = unit.waypoints[unit.waypoints.length - 1];
        if (!this.isDestinationBlocked(level, finalPt.x, finalPt.y)) {
          const rerouted = this.pathfinder.findPath(
            level,
            this.navGrid,
            unit.x,
            unit.y,
            finalPt.x,
            finalPt.y,
            this.hazardSystem
          );
          if (rerouted && rerouted.length > 0) {
            unit.setPath(rerouted, null);
            return;
          }
        }

        unit.clearTarget();
        if (onRouteBlocked) {
          onRouteBlocked(unit);
        }
      });
    }

    /**
     * Verifies whether every remaining active unit still has at least one safe exit path.
     */
    checkEvacuationPossible(level) {
      if (!level || !Array.isArray(level.exits) || level.exits.length === 0) {
        return { possible: false, trappedUnit: null };
      }
      if (!this.navGrid) {
        this.refreshNavigation(level);
      }

      const active = this.getActiveUnits();
      for (let i = 0; i < active.length; i++) {
        const unit = active[i];
        let hasExit = false;

        for (let j = 0; j < level.exits.length; j++) {
          const ex = level.exits[j];
          const path = this.pathfinder.findPath(
            level,
            this.navGrid,
            unit.x,
            unit.y,
            ex.x + ex.w / 2,
            ex.y + ex.h / 2,
            this.hazardSystem
          );
          if (path && path.length > 0) {
            hasExit = true;
            break;
          }
        }

        if (!hasExit) {
          return { possible: false, trappedUnit: unit };
        }
      }

      return { possible: true, trappedUnit: null };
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
     * Advances movement, resolves wall/blocked-area/character collisions, and checks exit zones.
     */
    update(dt, level, logicalSize, callbacks) {
      const active = this.getActiveUnits();
      const staticObstacles = getLevelObstacles(level, null, null);
      const tempObstacles =
        this.levelManager && typeof this.levelManager.getActiveTemporaryBlocks === "function"
          ? this.levelManager.getActiveTemporaryBlocks(level)
          : [];
      const hazardObstacles =
        this.hazardSystem && typeof this.hazardSystem.getImpassableRects === "function"
          ? this.hazardSystem.getImpassableRects()
          : [];
      const obstacles = staticObstacles.concat(tempObstacles, hazardObstacles);
      const exits = level.exits || [];
      const onExit = callbacks && typeof callbacks.onUnitExited === "function"
        ? callbacks.onUnitExited
        : null;

      const prevPositions = active.map((u) => ({ x: u.x, y: u.y }));

      // 1. Move each unit smoothly along its waypoints
      active.forEach((unit) => {
        unit.hitWallRecently = false;
        unit.stepMovement(dt);
      });

      // 2. Wall, blocked-area, hazard & building boundary collision resolution (pass 1)
      active.forEach((unit) => {
        this.constrainToEnvironment(unit, obstacles, staticObstacles, logicalSize);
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

      // 5. Re-apply wall, blocked-area & hazard constraints after separation & handle stalls
      active.forEach((unit, idx) => {
        if (unit.evacuated) {
          return;
        }
        this.constrainToEnvironment(unit, obstacles, staticObstacles, logicalSize);

        if (unit.target) {
          const moved = Math.hypot(unit.x - prevPositions[idx].x, unit.y - prevPositions[idx].y);
          const expectedStep = unit.speed * dt * 0.15;
          if (unit.hitWallRecently && moved < expectedStep) {
            unit.blockedTimer += dt;
            if (unit.blockedTimer >= 0.45) {
              unit.blockedTimer = 0;
              // Attempt automatic repath around doorway congestion before abandoning order
              let repathed = false;
              if (this.navGrid && unit.waypoints && unit.waypoints.length > 0) {
                const dest = unit.waypoints[unit.waypoints.length - 1];
                if (Math.hypot(dest.x - unit.x, dest.y - unit.y) > 8) {
                  const altPath = this.pathfinder.findPath(
                    level,
                    this.navGrid,
                    unit.x,
                    unit.y,
                    dest.x,
                    dest.y,
                    this.hazardSystem
                  );
                  if (altPath && altPath.length > 0) {
                    unit.setPath(altPath, unit.assignedExitId);
                    repathed = true;
                  }
                }
              }
              if (!repathed) {
                unit.clearTarget();
              }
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

    constrainToEnvironment(unit, obstacles, staticObstacles, logicalSize) {
      for (let i = 0; i < obstacles.length; i++) {
        if (resolveCircleRectCollision(unit, obstacles[i])) {
          unit.hitWallRecently = true;
        }
      }

      // Second pass on static walls so expanding hazards never push a unit into a wall
      if (staticObstacles && staticObstacles.length > 0) {
        for (let i = 0; i < staticObstacles.length; i++) {
          resolveCircleRectCollision(unit, staticObstacles[i]);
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
  global.BuildingEvac.Pathfinder = Pathfinder;
  global.BuildingEvac.PlayerUnit = PlayerUnit;
  global.BuildingEvac.PlayerManager = PlayerManager;
  global.BuildingEvac.CollisionHelpers = {
    circleIntersectsRect,
    resolveCircleRectCollision,
    resolveUnitPairCollision
  };
})(window);
