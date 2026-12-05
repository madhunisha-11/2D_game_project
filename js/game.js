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
    LEVEL_SELECT: "LEVEL_SELECT",
    READY: "READY",
    ACTIVE: "ACTIVE",
    PAUSED: "PAUSED",
    COMPLETE: "COMPLETE",
    GAME_OVER: "GAME_OVER"
  });

  const TUTORIAL_STEPS = [
    {
      step: 1,
      total: 4,
      tag: "STEP 1 / 4 • SELECT",
      message: "Click any person (P1, P2, or P3) on the floor — or in the Occupants bar — to select them."
    },
    {
      step: 2,
      total: 4,
      tag: "STEP 2 / 4 • MOVE & EXIT",
      message: "Click the floor to guide them through doorways, or click a green EXIT zone (or press E) to evacuate!"
    },
    {
      step: 3,
      total: 4,
      tag: "STEP 3 / 4 • HAZARD",
      message: "Watch the single spreading fire in STORAGE! Units automatically route around danger zones."
    },
    {
      step: 4,
      total: 4,
      tag: "STEP 4 / 4 • FINISH",
      message: "Great work! Guide the remaining people to the nearest green EXIT before time runs out."
    }
  ];

  class GameEngine {
    constructor(options) {
      this.canvas = options.canvas;
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.levelManager = options.levelManager;
      this.playerManager = options.playerManager;
      this.hazardSystem = options.hazardSystem || null;
      this.audioSystem = options.audioSystem || null;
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
      this.elapsedTime = 0;
      this.lastTempBlockKey = "";
      this.hazardWarningText = "";
      this.hazardWarningTimer = 0;
      this.lastHazardSeverity = "LOW";
      this.gameEnded = false;
      this.endReason = null;
      this.endDetails = null;
      this.tutorialStepIndex = 0;
      this.tutorialDismissed = false;
      this.tutorialFlags = { selected: false, moved: false, exitedOne: false };

      this.clickRipples = [];
      this.blockedNotices = [];
      this.exitNotices = [];
      this.evacFlashes = [];
      this.evacParticles = [];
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

    toggleMute() {
      if (!this.audioSystem) {
        return false;
      }
      const muted = this.audioSystem.toggleMute();
      if (!muted && this.state === GAME_STATES.ACTIVE) {
        this.audioSystem.startMusic();
      }
      this.emitHudUpdate();
      return muted;
    }

    getEndReason() {
      return this.endReason;
    }

    isGameEnded() {
      return this.gameEnded;
    }

    getTutorialInfo() {
      const level = this.levelManager.getCurrentLevel();
      if (!level || !level.isTutorial) {
        return { active: false, stepIndex: 0, step: null };
      }
      const stepData = TUTORIAL_STEPS[this.tutorialStepIndex] || TUTORIAL_STEPS[TUTORIAL_STEPS.length - 1];
      return {
        active: !this.tutorialDismissed && this.state === GAME_STATES.ACTIVE,
        dismissed: this.tutorialDismissed,
        stepIndex: this.tutorialStepIndex,
        step: stepData
      };
    }

    dismissTutorial() {
      this.tutorialDismissed = true;
      this.emitHudUpdate();
    }

    advanceTutorialForAction(actionType) {
      const level = this.levelManager.getCurrentLevel();
      if (!level || !level.isTutorial) {
        return;
      }

      if (actionType === "selected") {
        this.tutorialFlags.selected = true;
        if (this.tutorialStepIndex < 1) {
          this.tutorialStepIndex = 1;
        }
      } else if (actionType === "move" || actionType === "exit_assigned") {
        this.tutorialFlags.selected = true;
        this.tutorialFlags.moved = true;
        if (this.tutorialStepIndex < 2) {
          this.tutorialStepIndex = 2;
        }
      } else if (actionType === "evacuated") {
        this.tutorialFlags.exitedOne = true;
        if (this.tutorialStepIndex < 3) {
          this.tutorialStepIndex = 3;
        }
      }
    }

    endGame(nextState, reason, details) {
      if (this.gameEnded || this.state !== GAME_STATES.ACTIVE) {
        return false;
      }

      this.gameEnded = true;
      this.endReason = reason || null;
      this.endDetails = details || null;

      if (nextState === GAME_STATES.COMPLETE && this.levelManager) {
        const currentLevel = this.levelManager.getCurrentLevel();
        if (currentLevel && typeof this.levelManager.recordCompletion === "function") {
          this.levelManager.recordCompletion(currentLevel.id, this.score);
        }
      }

      this.setState(nextState);
      if (this.audioSystem) {
        if (nextState === GAME_STATES.COMPLETE) {
          this.audioSystem.playWin();
        } else if (nextState === GAME_STATES.GAME_OVER) {
          this.audioSystem.playLose();
        }
      }
      this.render();
      return true;
    }

    setState(nextState) {
      if (!Object.prototype.hasOwnProperty.call(GAME_STATES, nextState)) {
        return;
      }

      this.state = nextState;

      const shouldRunLoop =
        this.state === GAME_STATES.READY ||
        this.state === GAME_STATES.ACTIVE;

      if (shouldRunLoop) {
        this.startRenderLoop();
      } else {
        this.stopRenderLoop();
      }

      if (this.audioSystem) {
        if (this.state === GAME_STATES.ACTIVE) {
          this.audioSystem.startMusic();
        } else {
          this.audioSystem.stopMusic();
        }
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
          selectAllMode: this.playerManager.isSelectAllMode(),
          gameEnded: this.gameEnded,
          endReason: this.endReason,
          endDetails: this.endDetails,
          tutorial: this.getTutorialInfo(),
          audioStats: this.audioSystem ? this.audioSystem.getStats() : null,
          progress: typeof this.levelManager.getProgress === "function"
            ? this.levelManager.getProgress()
            : null,
          campaignSummary: typeof this.levelManager.getCampaignSummary === "function"
            ? this.levelManager.getCampaignSummary()
            : null
        });
      }
    }

    selectLevel(levelId) {
      const level = this.levelManager.setCurrentLevel(levelId, { enforceLock: true });
      if (!level) {
        return null;
      }
      this.selectedLevelId = level.id;
      this.score = 0;
      this.timeLimit = typeof level.timeLimit === "number" ? level.timeLimit : 90;
      this.timeRemaining = this.timeLimit;
      this.elapsedTime = 0;
      if (typeof this.levelManager.setElapsedTime === "function") {
        this.levelManager.setElapsedTime(0);
      }
      this.lastTempBlockKey =
        typeof this.levelManager.getActiveTemporaryBlocks === "function"
          ? this.levelManager.getActiveTemporaryBlocks(level, 0).map((r) => r.id).join("|")
          : "";
      this.hazardWarningText = "";
      this.hazardWarningTimer = 0;
      this.lastHazardSeverity = "LOW";
      this.gameEnded = false;
      this.endReason = null;
      this.endDetails = null;
      this.tutorialStepIndex = 0;
      this.tutorialDismissed = false;
      this.tutorialFlags = { selected: false, moved: false, exitedOne: false };
      this.clickRipples = [];
      this.blockedNotices = [];
      this.exitNotices = [];
      this.evacFlashes = [];
      this.evacParticles = [];

      if (this.hazardSystem) {
        this.hazardSystem.resetForLevel(level);
      }

      if (this.playerManager) {
        if (this.hazardSystem) {
          this.playerManager.setHazardSystem(this.hazardSystem);
        }
        this.playerManager.spawnForLevel(level);
      }

      if (this.state !== GAME_STATES.LANDING && this.state !== GAME_STATES.LEVEL_SELECT) {
        this.render();
      }
      this.emitHudUpdate();
      return level;
    }

    enterCanvasEnvironment(optionalLevelId) {
      const targetId = typeof optionalLevelId === "number" ? optionalLevelId : this.selectedLevelId;
      if (!this.levelManager.isLevelUnlocked(targetId)) {
        return false;
      }
      this.configureCanvas();
      const level = this.selectLevel(targetId);
      if (!level) {
        return false;
      }
      if (level.hasIntro) {
        this.setState(GAME_STATES.READY);
      } else {
        this.setState(GAME_STATES.ACTIVE);
      }
      return true;
    }

    openLevelSelect() {
      this.setState(GAME_STATES.LEVEL_SELECT);
    }

    startFromIntro() {
      if (this.state === GAME_STATES.READY) {
        this.setState(GAME_STATES.ACTIVE);
      }
    }

    goToNextLevel() {
      const levels = this.levelManager.getAllLevels();
      const next = levels.find((l) => l.id === this.selectedLevelId + 1);
      if (!next || !this.levelManager.isLevelUnlocked(next.id)) {
        return false;
      }
      this.selectedLevelId = next.id;
      return this.enterCanvasEnvironment(next.id);
    }

    resetCurrentLevel() {
      if (!this.selectLevel(this.selectedLevelId)) {
        return false;
      }
      if (this.state !== GAME_STATES.LANDING && this.state !== GAME_STATES.LEVEL_SELECT) {
        this.setState(GAME_STATES.ACTIVE);
      }
      return true;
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

      if (result.type === "selected") {
        this.advanceTutorialForAction("selected");
        if (this.audioSystem) {
          this.audioSystem.playClick();
        }
      } else if (result.type === "move" || result.type === "exit_assigned") {
        this.advanceTutorialForAction(result.type);
        if (this.audioSystem) {
          this.audioSystem.playClick();
        }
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
          if (this.audioSystem) {
            this.audioSystem.playHazardWarning("danger");
          }
        } else if (result.type === "route_blocked") {
          this.setHazardWarning("ROUTE BLOCKED BY HAZARD", 2.2);
          if (this.audioSystem) {
            this.audioSystem.playHazardWarning("route_blocked");
          }
        } else if (this.audioSystem) {
          this.audioSystem.playHazardWarning("blocked");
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
      if (result.type === "exit_assigned") {
        this.advanceTutorialForAction("exit_assigned");
        if (this.audioSystem) {
          this.audioSystem.playClick();
        }
      }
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
        if (this.audioSystem) {
          this.audioSystem.playHazardWarning("route_blocked");
        }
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
      this.advanceTutorialForAction("selected");
      this.emitHudUpdate();
      return mode;
    }

    selectUnitById(unitId) {
      if (!this.playerManager || this.state !== GAME_STATES.ACTIVE) {
        return null;
      }
      const selected = this.playerManager.selectUnitById(unitId);
      if (selected) {
        this.advanceTutorialForAction("selected");
      }
      this.emitHudUpdate();
      return selected;
    }

    startRenderLoop() {
      if (this.rafId !== null) {
        return;
      }
      this.lastFrameTime = performance.now();
      const tick = (now) => {
        const dt = Math.max(0, Math.min((now - this.lastFrameTime) / 1000, 0.05));
        this.lastFrameTime = now;

        this.update(dt);
        this.render();

        if (this.state === GAME_STATES.READY || this.state === GAME_STATES.ACTIVE) {
          this.rafId = requestAnimationFrame(tick);
        } else {
          this.rafId = null;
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
     * Advances and prunes a timed visual effect list in place without frame allocations.
     */
    tickEffectsInPlace(list, dt, stepFn) {
      for (let i = list.length - 1; i >= 0; i--) {
        const item = list[i];
        item.life -= dt;
        if (item.life <= 0) {
          list.splice(i, 1);
        } else if (stepFn) {
          stepFn(item);
        }
      }
    }

    update(dt) {
      if (this.gameEnded || this.state !== GAME_STATES.ACTIVE || !this.playerManager) {
        return;
      }

      this.pulsePhase = (this.pulsePhase + dt * 2.4) % (Math.PI * 2);

      this.tickEffectsInPlace(this.clickRipples, dt);
      this.tickEffectsInPlace(this.blockedNotices, dt);
      this.tickEffectsInPlace(this.evacFlashes, dt);
      this.tickEffectsInPlace(this.evacParticles, dt, (p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      });
      this.tickEffectsInPlace(this.exitNotices, dt, (n) => {
        n.y -= dt * 18;
      });

      if (this.hazardWarningTimer > 0) {
        this.hazardWarningTimer = Math.max(0, this.hazardWarningTimer - dt);
        if (this.hazardWarningTimer === 0 && this.hazardWarningText) {
          this.hazardWarningText = "";
          this.emitHudUpdate();
        }
      }

      const level = this.levelManager.getCurrentLevel();
      const prevSelectedCount = this.playerManager.getSelectedUnits().length;
      const prevDisplaySecond = this.getDisplaySeconds(this.timeRemaining);
      let evacuatedThisFrame = false;
      let hazardsChanged = false;
      let tempBlocksChanged = false;

      // Countdown timer & elapsed mission time update
      this.elapsedTime += dt;
      if (typeof this.levelManager.setElapsedTime === "function") {
        this.levelManager.setElapsedTime(this.elapsedTime);
      }
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      const timerSecondChanged = this.getDisplaySeconds(this.timeRemaining) !== prevDisplaySecond;

      if (typeof this.levelManager.getActiveTemporaryBlocks === "function") {
        const currTempKey = this.levelManager
          .getActiveTemporaryBlocks(level, this.elapsedTime)
          .map((r) => r.id)
          .join("|");
        if (currTempKey !== this.lastTempBlockKey) {
          this.lastTempBlockKey = currTempKey;
          tempBlocksChanged = true;
          this.setHazardWarning("TEMP ROUTE SHUTTERS SHIFTED", 2.4);
          if (this.audioSystem) {
            this.audioSystem.playHazardWarning("spread");
          }
        }
      }

      if (this.hazardSystem) {
        hazardsChanged = this.hazardSystem.update(dt);
        const dynEvent =
          typeof this.hazardSystem.consumeDynamicEvent === "function"
            ? this.hazardSystem.consumeDynamicEvent()
            : null;
        if (dynEvent === "ZONE_ACTIVE") {
          this.setHazardWarning("DANGER POCKET IGNITED — REROUTE", 2.5);
          if (this.audioSystem) {
            this.audioSystem.playHazardWarning("spread");
          }
        } else if (dynEvent === "ZONE_VENTED") {
          this.setHazardWarning("DANGER POCKET VENTED — PATH CLEAR", 2.2);
        } else if (dynEvent === "PATTERN_SHIFT") {
          this.setHazardWarning("HAZARD SPREAD PATTERN SHIFTED", 2.4);
          if (this.audioSystem) {
            this.audioSystem.playHazardWarning("spread");
          }
        }
        if (hazardsChanged) {
          const hzStats = this.hazardSystem.getStats();
          if (hzStats.severity !== this.lastHazardSeverity) {
            this.lastHazardSeverity = hzStats.severity;
            if ((hzStats.severity === "MODERATE" || hzStats.severity === "HIGH") && this.audioSystem) {
              this.audioSystem.playHazardWarning("spread");
            }
          }
        }
      }

      if (hazardsChanged || tempBlocksChanged) {
        this.playerManager.rerouteForHazards(level, {
          onRouteBlocked: (unit) => {
            this.setHazardWarning(`${unit.label} ROUTE BLOCKED`, 2.4);
            if (this.audioSystem) {
              this.audioSystem.playHazardWarning("route_blocked");
            }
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

      this.playerManager.update(dt, level, this.logicalSize, {
        onUnitExited: (unit, exit) => {
          evacuatedThisFrame = true;
          this.advanceTutorialForAction("evacuated");
          if (this.audioSystem) {
            this.audioSystem.playEvacuate();
          }
          const unitPoints = 250 + Math.floor(this.timeRemaining) * 3;
          this.score += unitPoints;

          const cx = exit.x + exit.w / 2;
          const cy = exit.y + exit.h / 2;
          this.evacFlashes.push({ x: cx, y: cy, life: 0.75, maxLife: 0.75 });
          for (let p = 0; p < 10; p++) {
            const ang = (p / 10) * Math.PI * 2;
            const spd = 48 + (p % 3) * 22;
            this.evacParticles.push({
              x: cx,
              y: cy,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color: p % 2 === 0 ? "#4ade80" : "#86efac",
              life: 0.65,
              maxLife: 0.65
            });
          }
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
        const completionBonus = 500;
        const timeBonus = Math.floor(this.timeRemaining) * 12;
        this.score += completionBonus + timeBonus;
        this.endGame(GAME_STATES.COMPLETE, "ALL_EVACUATED");
        return;
      }

      if (this.timeRemaining <= 0) {
        this.endGame(GAME_STATES.GAME_OVER, "TIMEOUT");
        return;
      }

      if ((hazardsChanged || tempBlocksChanged) && typeof this.playerManager.checkEvacuationPossible === "function") {
        const feasibility = this.playerManager.checkEvacuationPossible(level);
        if (!feasibility.possible) {
          this.setHazardWarning("EVACUATION IMPOSSIBLE — TRAPPED", 2.5);
          this.endGame(GAME_STATES.GAME_OVER, "HAZARD_BLOCKED", {
            trappedUnit: feasibility.trappedUnit
          });
          return;
        }
      }

      if (
        evacuatedThisFrame ||
        hazardsChanged ||
        tempBlocksChanged ||
        timerSecondChanged ||
        this.playerManager.getSelectedUnits().length !== prevSelectedCount
      ) {
        this.emitHudUpdate();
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

      // 1b. Temporary blocked corridor shutters (if any)
      if (typeof this.levelManager.drawTemporaryBlockedRoutes === "function") {
        this.levelManager.drawTemporaryBlockedRoutes(this.ctx, level, this.elapsedTime, this.pulsePhase);
      }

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

      // 5. Fixed tactical frame & tutorial cue overlays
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
        const radius = 14 + progress * 42;
        const alpha = (1 - progress) * 0.8;
        ctx.beginPath();
        ctx.arc(flash.x, flash.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(74, 222, 128, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(flash.x, flash.y, radius * 0.58, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(134, 239, 172, ${(alpha * 0.7).toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });

      this.evacParticles.forEach((p) => {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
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

      // Corner tactical brackets with animated emergency beacon LEDs
      const pad = 14;
      const arm = 18;
      const hzSeverity = this.hazardSystem ? this.hazardSystem.getStats().severity : "LOW";
      const isUrgent = hzSeverity === "HIGH" || this.timeRemaining <= 15;
      const beaconPulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.pulsePhase * (isUrgent ? 3.2 : 1.5)));

      ctx.strokeStyle = `rgba(230, 57, 70, ${(0.5 + beaconPulse * 0.4).toFixed(2)})`;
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

      const corners = [
        [pad, pad],
        [width - pad, pad],
        [pad, height - pad],
        [width - pad, height - pad]
      ];
      ctx.fillStyle = `rgba(255, 77, 90, ${beaconPulse.toFixed(2)})`;
      corners.forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], isUrgent ? 3.6 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      });

      // Subtle on-canvas tutorial pointer cues during Level 1 tutorial
      if (
        level &&
        level.isTutorial &&
        !this.tutorialDismissed &&
        this.state === GAME_STATES.ACTIVE
      ) {
        ctx.font = "700 10px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        if (this.tutorialStepIndex === 0 && this.playerManager) {
          const active = this.playerManager.getActiveUnits();
          if (active[0]) {
            const ux = active[0].x;
            const uy = active[0].y - 26;
            ctx.fillStyle = "rgba(12, 15, 19, 0.88)";
            ctx.fillRect(ux - 54, uy - 10, 108, 18);
            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 1;
            ctx.strokeRect(ux - 54, uy - 10, 108, 18);
            ctx.fillStyle = "#7dd3fc";
            ctx.fillText("CLICK TO SELECT", ux, uy - 1);
          }
        } else if (this.tutorialStepIndex === 1 && Array.isArray(level.exits) && level.exits[0]) {
          const ex = level.exits[0];
          const tx = ex.x + ex.w + 58;
          const ty = ex.y + ex.h / 2;
          ctx.fillStyle = "rgba(12, 15, 19, 0.9)";
          ctx.fillRect(tx - 46, ty - 10, 92, 20);
          ctx.strokeStyle = "#22c55e";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(tx - 46, ty - 10, 92, 20);
          ctx.fillStyle = "#4ade80";
          ctx.fillText("<- CLICK EXIT", tx, ty);
        } else if (this.tutorialStepIndex === 2) {
          ctx.fillStyle = "rgba(12, 15, 19, 0.88)";
          ctx.fillRect(604, 60, 116, 18);
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 1;
          ctx.strokeRect(604, 60, 116, 18);
          ctx.fillStyle = "#fbbf24";
          ctx.fillText("SPREADING HAZARD", 662, 69);
        }
      }

      ctx.restore();
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.GAME_STATES = GAME_STATES;
  global.BuildingEvac.GameEngine = GameEngine;
})(window);
