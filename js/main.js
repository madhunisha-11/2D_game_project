/**
 * js/main.js
 * Application entry point for Building Evacuation (G0990).
 * Wires Landing UI, Level Preview canvases, GameEngine state transitions,
 * mouse-click unit selection & exit routing, evacuation tracking HUD, and shortcuts.
 */
(function (global) {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    const NS = global.BuildingEvac;
    if (!NS || !NS.LevelManager || !NS.PlayerManager || !NS.GameEngine) {
      console.error("Building Evacuation (G0990): Core modules failed to load.");
      return;
    }

    // DOM References
    const landingScreen = document.getElementById("landing-screen");
    const gameScreen = document.getElementById("game-screen");
    const gameCanvas = document.getElementById("game-canvas");

    const playBtn = document.getElementById("play-btn");
    const playBtnSector = document.getElementById("play-btn-sector");
    const backToMenuBtn = document.getElementById("back-to-menu-btn");
    const selectAllBtn = document.getElementById("select-all-btn");
    const nearestExitBtn = document.getElementById("nearest-exit-btn");
    const resetLevelBtn = document.getElementById("reset-level-btn");

    const selectedLevelNameEl = document.getElementById("selected-level-name");
    const landingStateBadge = document.getElementById("landing-state-badge");
    const hudLevelBadge = document.getElementById("hud-level-badge");
    const hudLevelTitle = document.getElementById("hud-level-title");
    const hudStateBadge = document.getElementById("hud-state-badge");
    const hudSelectedBadge = document.getElementById("hud-selected-badge");
    const hudTimerCard = document.getElementById("hud-timer-card");
    const hudTimerValue = document.getElementById("hud-timer-value");
    const hudScoreValue = document.getElementById("hud-score-value");
    const hudTotalPeople = document.getElementById("hud-total-people");
    const hudEvacuatedPeople = document.getElementById("hud-evacuated-people");
    const hudRemainingPeople = document.getElementById("hud-remaining-people");
    const hudHazardCard = document.getElementById("hud-hazard-card");
    const hudHazardBadge = document.getElementById("hud-hazard-badge");
    const hudHazardWarning = document.getElementById("hud-hazard-warning");
    const hudUnitRoster = document.getElementById("hud-unit-roster");
    const hudCanvasSize = document.getElementById("hud-canvas-size");

    const endgameOverlay = document.getElementById("endgame-overlay");
    const endgameCard = document.getElementById("endgame-card");
    const endgameBadge = document.getElementById("endgame-badge");
    const endgameTitle = document.getElementById("endgame-title");
    const endgameReason = document.getElementById("endgame-reason");
    const endgameFinalScore = document.getElementById("endgame-final-score");
    const endgameFinalEvac = document.getElementById("endgame-final-evac");
    const endgameFinalTime = document.getElementById("endgame-final-time");
    const endgameNextBtn = document.getElementById("endgame-next-btn");
    const endgameRestartBtn = document.getElementById("endgame-restart-btn");
    const endgameMenuBtn = document.getElementById("endgame-menu-btn");

    const levelIntroOverlay = document.getElementById("level-intro-overlay");
    const levelIntroBadge = document.getElementById("level-intro-badge");
    const levelIntroTitle = document.getElementById("level-intro-title");
    const levelIntroDesc = document.getElementById("level-intro-desc");
    const levelIntroPeople = document.getElementById("level-intro-people");
    const levelIntroTime = document.getElementById("level-intro-time");
    const levelIntroHazards = document.getElementById("level-intro-hazards");
    const levelIntroStartBtn = document.getElementById("level-intro-start-btn");
    const levelIntroMenuBtn = document.getElementById("level-intro-menu-btn");

    const tutorialBanner = document.getElementById("tutorial-banner");
    const tutorialStepBadge = document.getElementById("tutorial-step-badge");
    const tutorialTipText = document.getElementById("tutorial-tip-text");
    const tutorialDismissBtn = document.getElementById("tutorial-dismiss-btn");

    let lastRosterKey = "";

    const levelCards = Array.from(document.querySelectorAll(".level-card"));
    const previewCanvases = Array.from(document.querySelectorAll(".level-preview-canvas"));

    // Instantiate Core Modules
    const levelManager = new NS.LevelManager();
    const logicalSize = levelManager.getLogicalSize();
    const hazardSystem = NS.HazardSystem
      ? new NS.HazardSystem(logicalSize.width, logicalSize.height)
      : null;
    const playerManager = new NS.PlayerManager(levelManager, hazardSystem);

    const game = new NS.GameEngine({
      canvas: gameCanvas,
      levelManager: levelManager,
      playerManager: playerManager,
      hazardSystem: hazardSystem,
      onStateChange: syncScreenWithState,
      onHudUpdate: syncHudControls
    });

    function renderLevelPreviews() {
      previewCanvases.forEach((canvas) => {
        const levelId = Number(canvas.getAttribute("data-preview-level")) || 1;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          return;
        }
        levelManager.renderBlueprint(ctx, levelId, canvas.width, canvas.height, {
          showGrid: true,
          showLabels: false
        });
      });
    }

    function updateLevelSelectionUI(level) {
      levelCards.forEach((card) => {
        const cardLevelId = Number(card.getAttribute("data-level-id"));
        const isSelected = cardLevelId === level.id;
        card.classList.toggle("level-card--selected", isSelected);
        card.setAttribute("aria-checked", String(isSelected));

        const pill = card.querySelector(".level-card__pill");
        if (pill) {
          pill.textContent = isSelected ? "ACTIVE" : "STANDBY";
          pill.classList.toggle("level-card__pill--green", isSelected);
        }
      });

      if (playBtnSector) {
        playBtnSector.textContent = level.code;
      }
      if (selectedLevelNameEl) {
        selectedLevelNameEl.textContent = `${level.code.replace("LEVEL ", "Level ")} — ${level.name}`;
      }
      if (hudLevelBadge) {
        hudLevelBadge.textContent = level.code;
      }
      if (hudLevelTitle) {
        hudLevelTitle.textContent = level.name.toUpperCase();
      }
    }

    function syncScreenWithState(state, currentLevel) {
      const inCanvas = state !== NS.GAME_STATES.LANDING;

      if (landingScreen) {
        landingScreen.hidden = inCanvas;
      }
      if (gameScreen) {
        gameScreen.hidden = !inCanvas;
      }
      if (landingStateBadge) {
        landingStateBadge.textContent = `STATE: ${state}`;
      }
      if (hudStateBadge) {
        hudStateBadge.textContent = `STATE: ${state}`;
        hudStateBadge.classList.toggle("hud-pill--danger", state === NS.GAME_STATES.GAME_OVER);
      }
      if (hudLevelBadge && currentLevel) {
        hudLevelBadge.textContent = currentLevel.code;
      }
      if (hudLevelTitle && currentLevel) {
        hudLevelTitle.textContent = currentLevel.name.toUpperCase();
      }
      if (hudCanvasSize) {
        const logical = levelManager.getLogicalSize();
        hudCanvasSize.textContent = `${logical.width} × ${logical.height}`;
      }
    }

    function renderUnitRoster(units) {
      if (!hudUnitRoster || !Array.isArray(units)) {
        return;
      }

      const rosterKey = units
        .map((u) => `${u.id}:${u.evacuated ? 1 : 0}:${u.selected ? 1 : 0}:${u.assignedExitId || ""}`)
        .join("|");

      if (rosterKey === lastRosterKey) {
        return;
      }
      lastRosterKey = rosterKey;

      hudUnitRoster.innerHTML = "";
      units.forEach((unit) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "unit-chip";
        if (unit.evacuated) {
          chip.classList.add("unit-chip--evacuated");
          chip.disabled = true;
          chip.textContent = `${unit.label} SAFE`;
        } else {
          if (unit.selected) {
            chip.classList.add("unit-chip--selected");
          }
          chip.textContent = unit.assignedExitId ? `${unit.label} → EXIT` : unit.label;
          chip.addEventListener("click", function () {
            game.selectUnitById(unit.id);
          });
        }
        hudUnitRoster.appendChild(chip);
      });
    }

    function syncHudControls(info) {
      if (hudLevelBadge && info.level) {
        hudLevelBadge.textContent = info.level.code;
      }
      if (hudLevelTitle && info.level) {
        hudLevelTitle.textContent = info.level.name.toUpperCase();
      }

      if (hudTimerValue && typeof info.formattedTime === "string") {
        hudTimerValue.textContent = info.formattedTime;
      }
      if (hudTimerCard && typeof info.timeRemaining === "number") {
        const sec = Math.ceil(info.timeRemaining);
        hudTimerCard.classList.toggle("hud-stat-card--warn", sec <= 25 && sec > 10);
        hudTimerCard.classList.toggle("hud-stat-card--critical", sec <= 10);
      }

      if (hudScoreValue && typeof info.score === "number") {
        hudScoreValue.textContent = String(info.score);
      }

      if (info.stats) {
        if (hudTotalPeople) {
          hudTotalPeople.textContent = String(info.stats.total);
        }
        if (hudEvacuatedPeople) {
          hudEvacuatedPeople.textContent = String(info.stats.evacuated);
        }
        if (hudRemainingPeople) {
          hudRemainingPeople.textContent = String(info.stats.remaining);
        }
      }

      if (hudHazardBadge && info.hazardStats) {
        const hz = info.hazardStats;
        hudHazardBadge.textContent = `${hz.total} ZONES (${hz.severity})`;
        hudHazardBadge.classList.toggle("hud-stat-card__value--amber", hz.severity === "LOW");
        hudHazardBadge.classList.toggle("hud-stat-card__value--orange", hz.severity === "MODERATE");
        hudHazardBadge.classList.toggle("hud-stat-card__value--red", hz.severity === "HIGH");
      }

      if (hudHazardCard && info.hazardStats) {
        const hz = info.hazardStats;
        const hasAlert = Boolean(info.hazardWarningText);
        hudHazardCard.classList.toggle("hud-stat-card--warn", hz.severity === "MODERATE" && !hasAlert);
        hudHazardCard.classList.toggle("hud-stat-card--critical", hz.severity === "HIGH" || hasAlert);
      }

      if (hudHazardWarning && info.hazardStats) {
        if (info.hazardWarningText) {
          hudHazardWarning.textContent = info.hazardWarningText;
        } else if (info.hazardStats.severity === "HIGH") {
          hudHazardWarning.textContent = "CRITICAL — ROUTES AT RISK";
        } else if (info.hazardStats.severity === "MODERATE") {
          hudHazardWarning.textContent = "WARNING — SPREADING";
        } else {
          hudHazardWarning.textContent = "MONITORING SPREAD";
        }
      }

      if (hudSelectedBadge) {
        if (info.activeUnits.length === 0) {
          hudSelectedBadge.textContent = "UNITS: ALL EVACUATED";
        } else if (info.selectAllMode) {
          hudSelectedBadge.textContent = `SELECTED: ALL (${info.activeUnits.length})`;
        } else if (info.selectedUnits.length > 0) {
          const u = info.selectedUnits[0];
          hudSelectedBadge.textContent = `SELECTED: ${u.label} (${u.role.toUpperCase()})`;
        } else {
          hudSelectedBadge.textContent = "SELECTED: NONE";
        }
      }

      if (selectAllBtn) {
        selectAllBtn.classList.toggle("btn--active", info.selectAllMode);
        selectAllBtn.textContent = info.selectAllMode ? "ALL SELECTED" : "SELECT ALL";
      }

      renderUnitRoster(info.units);
      syncTutorialBanner(info);
      syncLevelIntroOverlay(info);
      syncEndgameOverlay(info);
    }

    function syncLevelIntroOverlay(info) {
      if (!levelIntroOverlay) {
        return;
      }

      const showIntro =
        info.state === NS.GAME_STATES.READY &&
        info.level &&
        Boolean(info.level.hasIntro);

      levelIntroOverlay.hidden = !showIntro;
      if (!showIntro) {
        return;
      }

      if (levelIntroBadge) {
        levelIntroBadge.textContent = `${info.level.code} BRIEFING`;
      }
      if (levelIntroTitle) {
        levelIntroTitle.textContent = info.level.name.toUpperCase();
      }
      if (levelIntroDesc) {
        levelIntroDesc.textContent = info.level.introSummary || info.level.description;
      }
      if (levelIntroPeople && info.stats) {
        levelIntroPeople.textContent = String(info.stats.total);
      }
      if (levelIntroTime) {
        levelIntroTime.textContent = info.formattedTime || "01:10";
      }
      if (levelIntroHazards) {
        const patterns = new Set(
          ((info.level.hazardConfig && info.level.hazardConfig.seeds) || []).map((s) => s.pattern || "radial")
        );
        levelIntroHazards.textContent = `${Math.max(1, patterns.size)} PATTERNS`;
      }
    }

    function syncTutorialBanner(info) {
      if (!tutorialBanner) {
        return;
      }
      const tut = info.tutorial;
      if (!tut || !tut.active || !tut.step) {
        tutorialBanner.hidden = true;
        return;
      }

      tutorialBanner.hidden = false;
      if (tutorialStepBadge) {
        tutorialStepBadge.textContent = tut.step.tag;
      }
      if (tutorialTipText) {
        tutorialTipText.textContent = tut.step.message;
      }
    }

    function syncEndgameOverlay(info) {
      if (!endgameOverlay) {
        return;
      }

      const isVictory = info.state === NS.GAME_STATES.COMPLETE;
      const isGameOver = info.state === NS.GAME_STATES.GAME_OVER;

      if (!isVictory && !isGameOver) {
        endgameOverlay.hidden = true;
        return;
      }

      endgameOverlay.hidden = false;
      if (endgameCard) {
        endgameCard.classList.toggle("endgame-card--victory", isVictory);
        endgameCard.classList.toggle("endgame-card--gameover", isGameOver);
      }

      if (endgameBadge) {
        endgameBadge.textContent = isVictory
          ? info.level && info.level.isTutorial
            ? "TUTORIAL COMPLETE"
            : "VICTORY"
          : "GAME OVER";
      }

      if (endgameTitle) {
        endgameTitle.textContent = isVictory
          ? info.level && info.level.isTutorial
            ? "FIRST EVACUATION COMPLETE"
            : "EVACUATION SUCCESSFUL"
          : "EVACUATION FAILED";
      }

      if (endgameReason) {
        if (isVictory) {
          endgameReason.textContent =
            info.level && info.level.isTutorial
              ? `All ${info.stats.total} occupants safely evacuated! You are ready for Sector B (Level 2).`
              : `All ${info.stats.total} occupants safely evacuated from ${info.level.name}.`;
        } else if (info.endReason === "HAZARD_BLOCKED") {
          const trapped =
            info.endDetails && info.endDetails.trappedUnit
              ? ` (${info.endDetails.trappedUnit.label} trapped)`
              : "";
          endgameReason.textContent = `Spreading hazards blocked all safe evacuation routes${trapped}.`;
        } else {
          endgameReason.textContent = "Countdown timer reached 00:00 before all occupants exited.";
        }
      }

      if (endgameFinalScore) {
        endgameFinalScore.textContent = String(info.score || 0);
      }
      if (endgameFinalEvac && info.stats) {
        endgameFinalEvac.textContent = `${info.stats.evacuated} / ${info.stats.total}`;
      }
      if (endgameFinalTime) {
        endgameFinalTime.textContent = info.formattedTime || "00:00";
      }
      if (endgameNextBtn) {
        const hasNext = isVictory && info.level && info.level.id === 1;
        endgameNextBtn.hidden = !hasNext;
      }
    }

    // Landing & Navigation Bindings
    levelCards.forEach((card) => {
      card.addEventListener("click", function () {
        const levelId = Number(card.getAttribute("data-level-id")) || 1;
        const level = game.selectLevel(levelId);
        updateLevelSelectionUI(level);
      });
    });

    if (playBtn) {
      playBtn.addEventListener("click", function () {
        game.enterCanvasEnvironment();
      });
    }

    if (backToMenuBtn) {
      backToMenuBtn.addEventListener("click", function () {
        game.returnToLanding();
      });
    }

    if (selectAllBtn) {
      selectAllBtn.addEventListener("click", function () {
        game.toggleSelectAllUnits();
      });
    }

    if (nearestExitBtn) {
      nearestExitBtn.addEventListener("click", function () {
        game.evacuateToNearestExit();
      });
    }

    if (resetLevelBtn) {
      resetLevelBtn.addEventListener("click", function () {
        game.resetCurrentLevel();
      });
    }

    if (endgameNextBtn) {
      endgameNextBtn.addEventListener("click", function () {
        if (game.goToNextLevel()) {
          updateLevelSelectionUI(levelManager.getCurrentLevel());
        }
      });
    }

    if (endgameRestartBtn) {
      endgameRestartBtn.addEventListener("click", function () {
        game.resetCurrentLevel();
      });
    }

    if (endgameMenuBtn) {
      endgameMenuBtn.addEventListener("click", function () {
        game.returnToLanding();
      });
    }

    if (levelIntroStartBtn) {
      levelIntroStartBtn.addEventListener("click", function () {
        game.startFromIntro();
      });
    }

    if (levelIntroMenuBtn) {
      levelIntroMenuBtn.addEventListener("click", function () {
        game.returnToLanding();
      });
    }

    if (tutorialDismissBtn) {
      tutorialDismissBtn.addEventListener("click", function () {
        game.dismissTutorial();
      });
    }

    // Canvas Mouse-Click Controls
    if (gameCanvas) {
      gameCanvas.addEventListener("pointerdown", function (event) {
        const isRightClick = event.button === 2;
        if (event.button !== 0 && !isRightClick) {
          return;
        }
        game.handleCanvasPointerDown(event.clientX, event.clientY, {
          commandAll: isRightClick || event.shiftKey
        });
      });

      gameCanvas.addEventListener("contextmenu", function (event) {
        event.preventDefault();
      });
    }

    // Keyboard Shortcuts
    document.addEventListener("keydown", function (event) {
      if (game.getState() === NS.GAME_STATES.LANDING) {
        return;
      }

      if (event.key === "Escape") {
        game.returnToLanding();
      } else if (event.key === "r" || event.key === "R") {
        game.resetCurrentLevel();
      } else if (event.key === "a" || event.key === "A") {
        game.toggleSelectAllUnits();
      } else if (event.key === "e" || event.key === "E") {
        game.evacuateToNearestExit();
      } else if (event.key >= "1" && event.key <= "9") {
        game.selectUnitById(`P${event.key}`);
      }
    });

    window.addEventListener("resize", function () {
      game.configureCanvas();
      if (game.getState() !== NS.GAME_STATES.LANDING) {
        game.render();
      }
    });

    // Boot Sequence
    renderLevelPreviews();
    game.init();
    updateLevelSelectionUI(levelManager.getCurrentLevel());

    global.BuildingEvac.instance = game;
  });
})(window);
