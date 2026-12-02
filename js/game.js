/**
 * js/game.js
 * Core game state architecture, fixed-camera HTML5 Canvas rendering,
 * pointer coordinate mapping, and Phase 2 unit/level orchestration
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
      this.onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : null;
      this.onHudUpdate = typeof options.onHudUpdate === "function" ? options.onHudUpdate : null;

      this.state = GAME_STATES.LANDING;
      this.selectedLevelId = 1;
      this.logicalSize = this.levelManager.getLogicalSize();

      this.rafId = null;
      this.lastFrameTime = 0;
      this.pulsePhase = 0;

      this.clickRipples = [];
      this.exitNotices = [];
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

    setState(nextState) {
      if (!Object.prototype.hasOwnProperty.call(GAME_STATES, nextState)) {
        return;
      }

      this.state = nextState;

      const shouldRunLoop =
        this.state === GAME_STATES.READY ||
        this.state === GAME_STATES.ACTIVE ||
        this.state === GAME_STATES.COMPLETE;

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
          selectedUnits: this.playerManager.getSelectedUnits(),
          activeUnits: this.playerManager.getActiveUnits(),
          selectAllMode: this.playerManager.isSelectAllMode()
        });
      }
    }

    selectLevel(levelId) {
      const level = this.levelManager.setCurrentLevel(levelId);
      this.selectedLevelId = level.id;
      this.clickRipples = [];
      this.exitNotices = [];

      if (this.playerManager) {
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
     * and dispatches selection or movement commands.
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

      const result = this.playerManager.handleCanvasClick(x, y, options);

      if (result.type === "move") {
        this.clickRipples.push({ x, y, life: 0.45, maxLife: 0.45 });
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
          this.state === GAME_STATES.COMPLETE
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

      // Update visual feedback timers
      this.clickRipples = this.clickRipples
        .map((r) => ({ x: r.x, y: r.y, life: r.life - dt, maxLife: r.maxLife }))
        .filter((r) => r.life > 0);

      this.exitNotices = this.exitNotices
        .map((n) => ({
          x: n.x,
          y: n.y - dt * 16,
          text: n.text,
          life: n.life - dt,
          maxLife: n.maxLife
        }))
        .filter((n) => n.life > 0);

      if (this.state === GAME_STATES.ACTIVE && this.playerManager) {
        const level = this.levelManager.getCurrentLevel();
        const prevSelectedCount = this.playerManager.getSelectedUnits().length;

        this.playerManager.update(dt, level, this.logicalSize, {
          onUnitExited: (unit, exit) => {
            this.exitNotices.push({
              x: exit.x + exit.w / 2,
              y: exit.y + exit.h / 2,
              text: `${unit.label} SAFE`,
              life: 1.35,
              maxLife: 1.35
            });
          }
        });

        const remaining = this.playerManager.getActiveUnits();
        if (remaining.length === 0) {
          this.setState(GAME_STATES.COMPLETE);
        } else if (this.playerManager.getSelectedUnits().length !== prevSelectedCount) {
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

      this.ctx.clearRect(0, 0, width, height);

      // 1. Fixed-camera single-screen building layout
      this.levelManager.renderBlueprint(this.ctx, level.id, width, height, {
        showGrid: true,
        showLabels: true,
        pulsePhase: this.pulsePhase
      });

      // 2. Click destination feedback ripples
      this.renderClickRipples();

      // 3. Player-controlled evacuation units & target indicators
      if (this.playerManager) {
        this.playerManager.render(this.ctx, this.pulsePhase);
      }

      // 4. Exit detection feedback notices
      this.renderExitNotices();

      // 5. Fixed tactical frame & completion overlay
      this.renderCanvasOverlay(level, width, height);
    }

    renderClickRipples() {
      const ctx = this.ctx;
      ctx.save();
      this.clickRipples.forEach((ripple) => {
        const progress = 1 - ripple.life / ripple.maxLife;
        const radius = 6 + progress * 16;
        const alpha = (1 - progress) * 0.75;
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(74, 222, 128, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      ctx.restore();
    }

    renderExitNotices() {
      const ctx = this.ctx;
      ctx.save();
      ctx.font = "700 12px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      this.exitNotices.forEach((notice) => {
        const alpha = Math.min(1, notice.life / (notice.maxLife * 0.45));
        ctx.fillStyle = `rgba(12, 15, 19, ${(alpha * 0.85).toFixed(2)})`;
        ctx.fillRect(notice.x - 42, notice.y - 12, 84, 24);
        ctx.strokeStyle = `rgba(34, 197, 94, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(notice.x - 42, notice.y - 12, 84, 24);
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

      if (this.state === GAME_STATES.COMPLETE) {
        const boxW = 430;
        const boxH = 66;
        const boxX = (width - boxW) / 2;
        const boxY = (height - boxH) / 2;

        ctx.fillStyle = "rgba(12, 15, 19, 0.92)";
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeStyle = "#22c55e";
        ctx.lineWidth = 2;
        ctx.strokeRect(boxX, boxY, boxW, boxH);

        ctx.fillStyle = "#4ade80";
        ctx.font = "700 15px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${level.code} CLEAR — ALL OCCUPANTS AT EXIT`, width / 2, boxY + 24);

        ctx.fillStyle = "#cbd5e1";
        ctx.font = "600 11px Consolas, monospace";
        ctx.fillText("Click RESET UNITS or press R to test again", width / 2, boxY + 46);
      }

      ctx.restore();
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.GAME_STATES = GAME_STATES;
  global.BuildingEvac.GameEngine = GameEngine;
})(window);
