/**
 * js/game.js
 * Core game state architecture, fixed-camera HTML5 Canvas rendering,
 * pointer coordinate mapping, and Phase 3 evacuation orchestration
 * for Building Evacuation (G0990).
 */
(function (global) {
  "use strict";

  const GAME_STATES = Object.freeze({
    LANDING: "LANDING",
    READY: "READY",
    ACTIVE: "ACTIVE",
    PAUSED: "PAUSED",
    COMPLETE: "COMPLETE",
    GAME_OVER: "GAME_OVER"
  });

  class GameEngine {
    constructor(options) {
      this.canvas = options.canvas;
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.levelManager = options.levelManager;
      this.playerManager = options.playerManager;
      this.hazardSystem = options.hazardSystem || null;
      this.onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : null;
      this.onHudUpdate = typeof options.onHudUpdate === "function" ? options.onHudUpdate : null;

      this.state = GAME_STATES.LANDING;
      this.selectedLevelId = 1;
      this.logicalSize = this.levelManager.getLogicalSize();

      this.rafId = null;
      this.lastFrameTime = 0;
      this.pulsePhase = 0;

      this.score = 0;
      this.timeLimit = 90;
      this.timeRemaining = 90;
      this.hazardWarningText = "";
      this.hazardWarningTimer = 0;

      this.clickRipples = [];
      this.blockedNotices = [];
      this.exitNotices = [];
      this.evacFlashes = [];
    }

    init() {
      this.selectLevel(this.selectedLevelId);
      this.configureCanvas();
      this.setState(GAME_STATES.LANDING);
    }

    configureCanvas() {
      if (!this.canvas || !this.ctx) {
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { width, height } = this.logicalSize;

      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    getState() {
      return this.state;
    }

    getScore() {
      return this.score;
    }

    getTimeRemaining() {
      return this.timeRemaining;
    }

    getDisplaySeconds(seconds) {
      return Math.max(0, Math.ceil(Number(Math.max(0, seconds).toFixed(3))));
    }

    formatTime(seconds) {
      const clamped = this.getDisplaySeconds(seconds);
      const mins = Math.floor(clamped / 60);
      const secs = clamped % 60;
      return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    }

    setHazardWarning(message, duration) {
      this.hazardWarningText = message || "";
      this.hazardWarningTimer = duration || 2.2;
    }

    setState(nextState) {
      if (!Object.prototype.hasOwnProperty.call(GAME_STATES, nextState)) {
        return;
      }

      this.state = nextState;

      const shouldRunLoop =
        this.state === GAME_STATES.READY ||
        this.state === GAME_STATES.ACTIVE ||
        this.state === GAME_STATES.COMPLETE ||
        this.state === GAME_STATES.GAME_OVER;

      if (shouldRunLoop) {
        this.startRenderLoop();
      } else {
        this.stopRenderLoop();
      }

      if (this.onStateChange) {
        this.onStateChange(this.state, this.levelManager.getCurrentLevel());
      }
      this.emitHudUpdate();
    }

    emitHudUpdate() {
      if (this.onHudUpdate && this.playerManager) {
        this.onHudUpdate({
          state: this.state,
          level: this.levelManager.getCurrentLevel(),
          units: this.playerManager.getUnits(),
          selectedUnits: this.playerManager.getSelectedUnits(),
          activeUnits: this.playerManager.getActiveUnits(),
          stats: this.playerManager.getStats(),
          hazardStats: this.hazardSystem ? this.hazardSystem.getStats() : null,
          hazardWarningText: this.hazardWarningText,
          score: this.score,
          timeLimit: this.timeLimit,
          timeRemaining: this.timeRemaining,
          formattedTime: this.formatTime(this.timeRemaining),
          selectAllMode: this.playerManager.isSelectAllMode()
        });
      }
    }

    selectLevel(levelId) {
      const level = this.levelManager.setCurrentLevel(levelId);
      this.selectedLevelId = level.id;
      this.score = 0;
      this.timeLimit = typeof level.timeLimit === "number" ? level.timeLimit : 90;
      this.timeRemaining = this.timeLimit;
      this.hazardWarningText = "";
      this.hazardWarningTimer = 0;
      this.clickRipples = [];
      this.blockedNotices = [];
      this.exitNotices = [];
      this.evacFlashes = [];

      if (this.hazardSystem) {
        this.hazardSystem.resetForLevel(level);
      }

      if (this.playerManager) {
        if (this.hazardSystem) {
          this.playerManager.setHazardSystem(this.hazardSystem);
        }
        this.playerManager.spawnForLevel(level);
      }

      if (this.state !== GAME_STATES.LANDING) {
        this.render();
      }
      this.emitHudUpdate();
      return level;
    }

    enterCanvasEnvironment() {
      this.configureCanvas();
      this.selectLevel(this.selectedLevelId);
      this.setState(GAME_STATES.ACTIVE);
    }

    resetCurrentLevel() {
      this.selectLevel(this.selectedLevelId);
      if (this.state !== GAME_STATES.LANDING) {
        this.setState(GAME_STATES.ACTIVE);
      }
    }

    returnToLanding() {
      this.setState(GAME_STATES.LANDING);
    }

    /**
     * Converts client pointer coordinates to fixed-camera logical canvas space (960x540)
     * and dispatches unit selection, exit assignment, pathfinding, or blocked-area feedback.
     */
    handleCanvasPointerDown(clientX, clientY, options) {
      if (!this.canvas || !this.playerManager || this.state !== GAME_STATES.ACTIVE) {
        return { type: "ignored" };
      }

      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return { type: "ignored" };
      }

      const x = ((clientX - rect.left) / rect.width) * this.logicalSize.width;
      const y = ((clientY - rect.top) / rect.height) * this.logicalSize.height;
      const level = this.levelManager.getCurrentLevel();

      const result = this.playerManager.handleCanvasClick(x, y, level, options);

      if (result.type === "move" || result.type === "exit_assigned") {
        const pt = result.target || { x, y };
        this.clickRipples.push({
          x: pt.x,
          y: pt.y,
          color: result.type === "exit_assigned" ? "#4ade80" : "#38bdf8",
          life: 0.5,
          maxLife: 0.5
        });
      } else if (result.type === "blocked" || result.type === "danger" || result.type === "route_blocked") {
        const label =
          result.type === "danger"
            ? "DANGER!"
            : result.type === "route_blocked"
            ? "ROUTE BLOCKED"
            : "BLOCKED";
        if (result.type === "danger") {
          this.setHazardWarning("DANGER ZONE — ENTRY BLOCKED", 2.0);
        } else if (result.type === "route_blocked") {
          this.setHazardWarning("ROUTE BLOCKED BY HAZARD", 2.2);
        }
        this.blockedNotices.push({
          x: result.x || x,
          y: result.y || y,
          label,
          life: 0.85,
          maxLife: 0.85
        });
      }

      this.emitHudUpdate();
      return result;
    }

    evacuateToNearestExit(options) {
      if (!this.playerManager || this.state !== GAME_STATES.ACTIVE) {
        return { type: "ignored", count: 0 };
      }
      const level = this.levelManager.getCurrentLevel();
      const result = this.playerManager.directToNearestExit(level, options);
      if (result.exit) {
        this.clickRipples.push({
          x: result.exit.x + result.exit.w / 2,
          y: result.exit.y + result.exit.h / 2,
          color: "#4ade80",
          life: 0.55,
          maxLife: 0.55
        });
      } else if (result.type === "route_blocked") {
        this.setHazardWarning("ALL EXIT ROUTES BLOCKED", 2.2);
        const active = this.playerManager.getTargetedUnits(options && options.commandAll);
        active.forEach((u) => {
          this.blockedNotices.push({
            x: u.x,
            y: u.y - 18,
            label: "ROUTE BLOCKED",
            life: 0.9,
            maxLife: 0.9
          });
        });
      }
      this.emitHudUpdate();
      return result;
    }

    toggleSelectAllUnits() {
      if (!this.playerManager || this.state !== GAME_STATES.ACTIVE) {
        return false;
      }
      const mode = this.playerManager.toggleSelectAll();
      this.emitHudUpdate();
      return mode;
    }

    selectUnitById(unitId) {
      if (!this.playerManager || this.state !== GAME_STATES.ACTIVE) {
        return null;
      }
      const selected = this.playerManager.selectUnitById(unitId);
      this.emitHudUpdate();
      return selected;
    }

    startRenderLoop() {
      if (this.rafId !== null) {
        return;
      }
      this.lastFrameTime = performance.now();
      const tick = (now) => {
        const dt = Math.min((now - this.lastFrameTime) / 1000, 0.05);
        this.lastFrameTime = now;

        this.update(dt);
        this.render();

        if (
          this.state === GAME_STATES.READY ||
          this.state === GAME_STATES.ACTIVE ||
          this.state === GAME_STATES.COMPLETE ||
          this.state === GAME_STATES.GAME_OVER
        ) {
          this.rafId = requestAnimationFrame(tick);
        }
      };
      this.rafId = requestAnimationFrame(tick);
    }

    stopRenderLoop() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    update(dt) {
      this.pulsePhase = (this.pulsePhase + dt * 2.4) % (Math.PI * 2);

      this.clickRipples = this.clickRipples
        .map((r) => ({ x: r.x, y: r.y, color: r.color, life: r.life - dt, maxLife: r.maxLife }))
        .filter((r) => r.life > 0);

      this.blockedNotices = this.blockedNotices
        .map((b) => ({ x: b.x, y: b.y, label: b.label, life: b.life - dt, maxLife: b.maxLife }))
        .filter((b) => b.life > 0);

      this.evacFlashes = this.evacFlashes
        .map((f) => ({ x: f.x, y: f.y, life: f.life - dt, maxLife: f.maxLife }))
        .filter((f) => f.life > 0);

      this.exitNotices = this.exitNotices
        .map((n) => ({
          x: n.x,
          y: n.y - dt * 18,
          text: n.text,
          life: n.life - dt,
          maxLife: n.maxLife
        }))
        .filter((n) => n.life > 0);

      if (this.hazardWarningTimer > 0) {
        this.hazardWarningTimer = Math.max(0, this.hazardWarningTimer - dt);
        if (this.hazardWarningTimer === 0 && this.hazardWarningText) {
          this.hazardWarningText = "";
          this.emitHudUpdate();
        }
      }

      if (this.state === GAME_STATES.ACTIVE && this.playerManager) {
        const level = this.levelManager.getCurrentLevel();
        const prevSelectedCount = this.playerManager.getSelectedUnits().length;
        const prevDisplaySecond = this.getDisplaySeconds(this.timeRemaining);
        let evacuatedThisFrame = false;
        let hazardsChanged = false;

        // Countdown timer update
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        const timerSecondChanged = this.getDisplaySeconds(this.timeRemaining) !== prevDisplaySecond;

        if (this.hazardSystem) {
          hazardsChanged = this.hazardSystem.update(dt);
          if (hazardsChanged) {
            this.playerManager.rerouteForHazards(level, {
              onRouteBlocked: (unit) => {
                this.setHazardWarning(`${unit.label} ROUTE BLOCKED`, 2.4);
                this.blockedNotices.push({
                  x: unit.x,
                  y: unit.y - 18,
                  label: "ROUTE BLOCKED",
                  life: 0.95,
                  maxLife: 0.95
                });
              }
            });
          }
        }

        this.playerManager.update(dt, level, this.logicalSize, {
          onUnitExited: (unit, exit) => {
            evacuatedThisFrame = true;
            const unitPoints = 200 + Math.floor(this.timeRemaining) * 2;
            this.score += unitPoints;

            const cx = exit.x + exit.w / 2;
            const cy = exit.y + exit.h / 2;
            this.evacFlashes.push({ x: cx, y: cy, life: 0.7, maxLife: 0.7 });
            this.exitNotices.push({
              x: cx,
              y: cy,
              text: `${unit.label} +${unitPoints}`,
              life: 1.5,
              maxLife: 1.5
            });
          }
        });

        const remaining = this.playerManager.getActiveUnits();
        if (remaining.length === 0) {
          const timeBonus = Math.floor(this.timeRemaining) * 10;
          this.score += timeBonus;
          this.setState(GAME_STATES.COMPLETE);
        } else if (this.timeRemaining <= 0) {
          this.setState(GAME_STATES.GAME_OVER);
        } else if (
          evacuatedThisFrame ||
          hazardsChanged ||
          timerSecondChanged ||
          this.playerManager.getSelectedUnits().length !== prevSelectedCount
        ) {
          this.emitHudUpdate();
        }
      }
    }

    render() {
      if (!this.ctx) {
        return;
      }

      const { width, height } = this.logicalSize;
      const level = this.levelManager.getCurrentLevel();
      const highlightedExitIds = this.playerManager
        ? this.playerManager.getAssignedExitIds()
        : [];

      this.ctx.clearRect(0, 0, width, height);

      // 1. Fixed-camera single-screen building layout
      this.levelManager.renderBlueprint(this.ctx, level.id, width, height, {
        showGrid: true,
        showLabels: true,
        pulsePhase: this.pulsePhase,
        highlightedExitIds
      });

      // 2. Spreading smoke and fire hazards
      if (this.hazardSystem) {
        this.hazardSystem.render(this.ctx);
      }

      // 3. Click ripples & evacuation exit flashes
      this.renderClickRipples();
      this.renderEvacFlashes();

      // 3. Player-controlled evacuation units & smoothed waypoint paths
      if (this.playerManager) {
        this.playerManager.render(this.ctx, this.pulsePhase);
      }

      // 4. Floating evacuation & blocked feedback labels
      this.renderExitNotices();
      this.renderBlockedNotices();

      // 5. Fixed tactical frame & sector clear overlay
      this.renderCanvasOverlay(level, width, height);
    }

    renderClickRipples() {
      const ctx = this.ctx;
      ctx.save();
      this.clickRipples.forEach((ripple) => {
        const progress = 1 - ripple.life / ripple.maxLife;
        const radius = 6 + progress * 18;
        const alpha = (1 - progress) * 0.8;
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = ripple.color || "#4ade80";
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      ctx.restore();
    }

    renderEvacFlashes() {
      const ctx = this.ctx;
      ctx.save();
      this.evacFlashes.forEach((flash) => {
        const progress = 1 - flash.life / flash.maxLife;
        const radius = 14 + progress * 38;
        const alpha = (1 - progress) * 0.75;
        ctx.beginPath();
        ctx.arc(flash.x, flash.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(74, 222, 128, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      });
      ctx.restore();
    }

    renderBlockedNotices() {
      const ctx = this.ctx;
      ctx.save();
      ctx.font = "700 10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      this.blockedNotices.forEach((b) => {
        const alpha = Math.min(1, b.life / (b.maxLife * 0.5));
        ctx.strokeStyle = `rgba(230, 57, 70, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x - 6, b.y - 6);
        ctx.lineTo(b.x + 6, b.y + 6);
        ctx.moveTo(b.x + 6, b.y - 6);
        ctx.lineTo(b.x - 6, b.y + 6);
        ctx.stroke();

        const text = b.label || "BLOCKED";
        const boxW = Math.max(64, text.length * 7 + 14);
        ctx.fillStyle = `rgba(12, 15, 19, ${(alpha * 0.92).toFixed(2)})`;
        ctx.fillRect(b.x - boxW / 2, b.y - 24, boxW, 16);
        ctx.fillStyle = `rgba(255, 77, 90, ${alpha.toFixed(2)})`;
        ctx.fillText(text, b.x, b.y - 16);
      });
      ctx.restore();
    }

    renderExitNotices() {
      const ctx = this.ctx;
      ctx.save();
      ctx.font = "700 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      this.exitNotices.forEach((notice) => {
        const alpha = Math.min(1, notice.life / (notice.maxLife * 0.45));
        ctx.fillStyle = `rgba(12, 15, 19, ${(alpha * 0.9).toFixed(2)})`;
        ctx.fillRect(notice.x - 52, notice.y - 12, 104, 24);
        ctx.strokeStyle = `rgba(34, 197, 94, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(notice.x - 52, notice.y - 12, 104, 24);
        ctx.fillStyle = `rgba(74, 222, 128, ${alpha.toFixed(2)})`;
        ctx.fillText(notice.text, notice.x, notice.y);
      });
      ctx.restore();
    }

    renderCanvasOverlay(level, width, height) {
      const ctx = this.ctx;
      ctx.save();

      // Corner tactical brackets
      const pad = 14;
      const arm = 18;
      ctx.strokeStyle = "rgba(230, 57, 70, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad, pad + arm);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + arm, pad);
      ctx.moveTo(width - pad - arm, pad);
      ctx.lineTo(width - pad, pad);
      ctx.lineTo(width - pad, pad + arm);
      ctx.moveTo(pad, height - pad - arm);
      ctx.lineTo(pad, height - pad);
      ctx.lineTo(pad + arm, height - pad);
      ctx.moveTo(width - pad - arm, height - pad);
      ctx.lineTo(width - pad, height - pad);
      ctx.lineTo(width - pad, height - pad - arm);
      ctx.stroke();

      if (this.state === GAME_STATES.COMPLETE && this.playerManager) {
        const stats = this.playerManager.getStats();
        const boxW = 480;
        const boxH = 84;
        const boxX = (width - boxW) / 2;
        const boxY = (height - boxH) / 2;

        ctx.fillStyle = "rgba(12, 15, 19, 0.94)";
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 2;
        ctx.strokeRect(boxX, boxY, boxW, boxH);

        ctx.fillStyle = "#4ade80";
        ctx.font = "700 15px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          `${level.code} EVACUATED — ${stats.evacuated}/${stats.total} SAFE | SCORE: ${this.score}`,
          width / 2,
          boxY + 28
        );

        ctx.fillStyle = "#cbd5e1";
        ctx.font = "600 11px Consolas, monospace";
        ctx.fillText(
          "Click RESET UNITS (R) to replay or BACK TO BRIEFING (ESC)",
          width / 2,
          boxY + 56
        );
      } else if (this.state === GAME_STATES.GAME_OVER && this.playerManager) {
        const stats = this.playerManager.getStats();
        const boxW = 480;
        const boxH = 84;
        const boxX = (width - boxW) / 2;
        const boxY = (height - boxH) / 2;

        ctx.fillStyle = "rgba(12, 15, 19, 0.94)";
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = "#e63946";
        ctx.lineWidth = 2;
        ctx.strokeRect(boxX, boxY, boxW, boxH);

        ctx.fillStyle = "#ff4d5a";
        ctx.font = "700 15px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          `TIME EXPIRED — ${stats.evacuated}/${stats.total} EVACUATED | SCORE: ${this.score}`,
          width / 2,
          boxY + 28
        );

        ctx.fillStyle = "#cbd5e1";
        ctx.font = "600 11px Consolas, monospace";
        ctx.fillText(
          "Click RESET UNITS (R) to retry or BACK TO BRIEFING (ESC)",
          width / 2,
          boxY + 56
        );
      }

      ctx.restore();
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.GAME_STATES = GAME_STATES;
  global.BuildingEvac.GameEngine = GameEngine;
})(window);
