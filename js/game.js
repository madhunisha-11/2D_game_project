/**
 * js/game.js
 * Core game state architecture and HTML5 Canvas rendering environment
 * for Building Evacuation (G0990) - Phase 1 Foundation.
 */
(function (global) {
  "use strict";

  const GAME_STATES = Object.freeze({
    LANDING: "LANDING",
    READY: "READY",
    PAUSED: "PAUSED",
    COMPLETE: "COMPLETE",
    GAME_OVER: "GAME_OVER"
  });

  class GameEngine {
    constructor(options) {
      this.canvas = options.canvas;
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.levelManager = options.levelManager;
      this.playerUnit = options.playerUnit;
      this.onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : null;

      this.state = GAME_STATES.LANDING;
      this.selectedLevelId = 1;
      this.logicalSize = this.levelManager.getLogicalSize();

      this.rafId = null;
      this.lastFrameTime = 0;
      this.pulsePhase = 0;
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

      if (this.state === GAME_STATES.READY) {
        this.startRenderLoop();
      } else {
        this.stopRenderLoop();
      }

      if (this.onStateChange) {
        this.onStateChange(this.state, this.levelManager.getCurrentLevel());
      }
    }

    selectLevel(levelId) {
      const level = this.levelManager.setCurrentLevel(levelId);
      this.selectedLevelId = level.id;
      if (this.playerUnit && level.responderSpawn) {
        this.playerUnit.setPosition(level.responderSpawn.x, level.responderSpawn.y);
      }
      if (this.state === GAME_STATES.READY) {
        this.render();
      }
      return level;
    }

    enterCanvasEnvironment() {
      this.configureCanvas();
      this.selectLevel(this.selectedLevelId);
      this.setState(GAME_STATES.READY);
    }

    returnToLanding() {
      this.setState(GAME_STATES.LANDING);
    }

    startRenderLoop() {
      if (this.rafId !== null) {
        return;
      }
      this.lastFrameTime = performance.now();
      const tick = (now) => {
        const dt = Math.min((now - this.lastFrameTime) / 1000, 0.1);
        this.lastFrameTime = now;

        this.update(dt);
        this.render();

        if (this.state === GAME_STATES.READY) {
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

    /**
     * Phase 1 update only advances a subtle standby indicator pulse.
     * Actual evacuation, hazard, scoring, and timer mechanics belong to later phases.
     */
    update(dt) {
      this.pulsePhase = (this.pulsePhase + dt * 2.2) % (Math.PI * 2);
    }

    render() {
      if (!this.ctx) {
        return;
      }

      const { width, height } = this.logicalSize;
      const level = this.levelManager.getCurrentLevel();

      this.ctx.clearRect(0, 0, width, height);

      // 1. Render static sector architectural blueprint
      this.levelManager.renderBlueprint(this.ctx, level.id, width, height, {
        showGrid: true,
        showLabels: true
      });

      // 2. Render initial coordinator unit standby marker
      if (this.playerUnit) {
        this.playerUnit.render(this.ctx);
      }

      // 3. Render subtle HUD canvas frame & standby banner
      this.renderCanvasOverlay(level, width, height);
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
      // Top-left
      ctx.moveTo(pad, pad + arm);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + arm, pad);
      // Top-right
      ctx.moveTo(width - pad - arm, pad);
      ctx.lineTo(width - pad, pad);
      ctx.lineTo(width - pad, pad + arm);
      // Bottom-left
      ctx.moveTo(pad, height - pad - arm);
      ctx.lineTo(pad, height - pad);
      ctx.lineTo(pad + arm, height - pad);
      // Bottom-right
      ctx.moveTo(width - pad - arm, height - pad);
      ctx.lineTo(width - pad, height - pad);
      ctx.lineTo(width - pad, height - pad - arm);
      ctx.stroke();

      // Bottom standby status strip inside canvas
      const bannerW = 480;
      const bannerH = 30;
      const bannerX = (width - bannerW) / 2;
      const bannerY = height - 42;

      ctx.fillStyle = "rgba(12, 15, 19, 0.86)";
      ctx.fillRect(bannerX, bannerY, bannerW, bannerH);
      ctx.strokeStyle = "rgba(34, 197, 94, 0.45)";
      ctx.lineWidth = 1;
      ctx.strokeRect(bannerX, bannerY, bannerW, bannerH);

      const pulseAlpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.pulsePhase));
      ctx.beginPath();
      ctx.arc(bannerX + 18, bannerY + bannerH / 2, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(74, 222, 128, ${pulseAlpha.toFixed(2)})`;
      ctx.fill();

      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        `${level.code}: ${level.name.toUpperCase()}  |  CANVAS RENDERING READY`,
        bannerX + bannerW / 2 + 6,
        bannerY + bannerH / 2
      );

      ctx.restore();
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.GAME_STATES = GAME_STATES;
  global.BuildingEvac.GameEngine = GameEngine;
})(window);
