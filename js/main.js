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
    const levelSelectScreen = document.getElementById("level-select-screen");
    const gameScreen = document.getElementById("game-screen");
    const gameCanvas = document.getElementById("game-canvas");

    const playBtn = document.getElementById("play-btn");
    const openLevelSelectBtn = document.getElementById("open-level-select-btn");
    const playBtnSector = document.getElementById("play-btn-sector");
    const landingLockNotice = document.getElementById("landing-lock-notice");

    const levelSelectBackBtn = document.getElementById("level-select-back-btn");
    const levelSelectProgressPill = document.getElementById("level-select-progress-pill");
    const resetProgressBtn = document.getElementById("reset-progress-btn");
    const levelSelectNotice = document.getElementById("level-select-notice");

    const backToMenuBtn = document.getElementById("back-to-menu-btn");
    const hudLevelsBtn = document.getElementById("hud-levels-btn");
    const selectAllBtn = document.getElementById("select-all-btn");
    const nearestExitBtn = document.getElementById("nearest-exit-btn");
    const resetLevelBtn = document.getElementById("reset-level-btn");
    const reloadLevelBtn = document.getElementById("reload-level-btn");

    const selectedLevelNameEl = document.getElementById("selected-level-name");
    const landingStateBadge = document.getElementById("landing-state-badge");
    const hudLevelBadge = document.getElementById("hud-level-badge");
    const hudDifficultyPill = document.getElementById("hud-difficulty-pill");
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
    const endgameCampaignBanner = document.getElementById("endgame-campaign-banner");
    const endgameCampaignScore = document.getElementById("endgame-campaign-score");
    const endgameFinalScore = document.getElementById("endgame-final-score");
    const endgameFinalEvac = document.getElementById("endgame-final-evac");
    const endgameFinalTime = document.getElementById("endgame-final-time");
    const endgameNextBtn = document.getElementById("endgame-next-btn");
    const endgameRestartBtn = document.getElementById("endgame-restart-btn");
    const endgameLevelsBtn = document.getElementById("endgame-levels-btn");
    const endgameMenuBtn = document.getElementById("endgame-menu-btn");

    const levelIntroOverlay = document.getElementById("level-intro-overlay");
    const levelIntroBadge = document.getElementById("level-intro-badge");
    const levelIntroDifficulty = document.getElementById("level-intro-difficulty");
    const levelIntroTitle = document.getElementById("level-intro-title");
    const levelIntroDesc = document.getElementById("level-intro-desc");
    const levelIntroPeople = document.getElementById("level-intro-people");
    const levelIntroTime = document.getElementById("level-intro-time");
    const levelIntroHazards = document.getElementById("level-intro-hazards");
    const levelIntroStartBtn = document.getElementById("level-intro-start-btn");
    const levelIntroLevelsBtn = document.getElementById("level-intro-levels-btn");
    const levelIntroMenuBtn = document.getElementById("level-intro-menu-btn");

    const tutorialBanner = document.getElementById("tutorial-banner");
    const tutorialStepBadge = document.getElementById("tutorial-step-badge");
    const tutorialTipText = document.getElementById("tutorial-tip-text");
    const tutorialDismissBtn = document.getElementById("tutorial-dismiss-btn");

    let lastRosterKey = "";

    const levelCards = Array.from(document.querySelectorAll(".level-card"));
    const previewCanvases = Array.from(document.querySelectorAll(".level-preview-canvas"));
    const muteToggleButtons = Array.from(document.querySelectorAll("[data-mute-toggle]"));

    // Instantiate Core Modules
    const levelManager = new NS.LevelManager();
    const logicalSize = levelManager.getLogicalSize();
    const hazardSystem = NS.HazardSystem
      ? new NS.HazardSystem(logicalSize.width, logicalSize.height)
      : null;
    const playerManager = new NS.PlayerManager(levelManager, hazardSystem);
    const audioSystem = NS.AudioSystem ? new NS.AudioSystem() : null;

    const game = new NS.GameEngine({
      canvas: gameCanvas,
      levelManager: levelManager,
      playerManager: playerManager,
      hazardSystem: hazardSystem,
      audioSystem: audioSystem,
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

    function showLockMessage(el, message) {
      if (!el) {
        return;
      }
      el.textContent = message;
      el.hidden = false;
    }

    function clearLockMessages() {
      if (landingLockNotice) {
        landingLockNotice.hidden = true;
      }
      if (levelSelectNotice) {
        levelSelectNotice.hidden = true;
      }
    }

    function syncProgressionUI() {
      const levels = levelManager.getAllLevels();
      const progress = levelManager.getProgress();

      if (levelSelectProgressPill) {
        levelSelectProgressPill.textContent = `UNLOCKED: ${progress.unlockedLevels.length} / ${levels.length}`;
      }

      // Sync Landing Screen level preview cards with lock state
      levelCards.forEach((card) => {
        const cardLevelId = Number(card.getAttribute("data-level-id"));
        const unlocked = levelManager.isLevelUnlocked(cardLevelId);
        const completed = levelManager.isLevelCompleted(cardLevelId);
        const isSelected = cardLevelId === levelManager.getCurrentLevel().id;

        card.classList.toggle("level-card--locked", !unlocked);
        card.setAttribute("aria-disabled", String(!unlocked));

        const pill = card.querySelector(".level-card__pill");
        if (pill) {
          if (!unlocked) {
            pill.textContent = "LOCKED";
            pill.classList.remove("level-card__pill--green");
            pill.classList.add("level-card__pill--locked");
          } else if (isSelected) {
            pill.textContent = completed ? "ACTIVE ✓" : "ACTIVE";
            pill.classList.add("level-card__pill--green");
            pill.classList.remove("level-card__pill--locked");
          } else {
            pill.textContent = completed ? "CLEARED ✓" : "UNLOCKED";
            pill.classList.remove("level-card__pill--green", "level-card__pill--locked");
          }
        }
      });

      // Sync Dedicated Level Selection Screen cards
      levels.forEach((lvl) => {
        const unlocked = levelManager.isLevelUnlocked(lvl.id);
        const completed = levelManager.isLevelCompleted(lvl.id);
        const bestScore = levelManager.getBestScore(lvl.id);

        const cardEl = document.querySelector(`[data-select-level="${lvl.id}"]`);
        const statusEl = document.getElementById(`ls-status-${lvl.id}`);
        const descEl = document.getElementById(`ls-desc-${lvl.id}`);
        const bestEl = document.getElementById(`ls-best-${lvl.id}`);
        const lockMsgEl = document.getElementById(`ls-lock-msg-${lvl.id}`);
        const playEl = document.getElementById(`ls-play-${lvl.id}`);

        if (cardEl) {
          cardEl.classList.toggle("level-select-card--locked", !unlocked);
        }
        if (descEl) {
          descEl.textContent = lvl.description;
        }
        if (bestEl) {
          bestEl.textContent = `Best: ${bestScore}`;
        }
        if (statusEl) {
          statusEl.classList.toggle("level-card__pill--green", unlocked);
          statusEl.classList.toggle("level-card__pill--locked", !unlocked);
          statusEl.textContent = !unlocked ? "LOCKED" : completed ? "COMPLETED ✓" : "UNLOCKED";
        }
        if (lockMsgEl) {
          lockMsgEl.hidden = unlocked;
        }
        if (playEl) {
          playEl.disabled = !unlocked;
          playEl.textContent = unlocked ? `PLAY LEVEL ${lvl.id}` : "LOCKED";
        }
      });
    }

    function applyDifficultyBadge(el, difficulty, includePrefix) {
      if (!el || !difficulty) {
        return;
      }
      const norm = String(difficulty).toLowerCase();
      el.classList.remove("diff-pill--easy", "diff-pill--medium", "diff-pill--hard", "diff-pill--very-hard");
      if (norm === "very hard") {
        el.classList.add("diff-pill--very-hard");
      } else if (norm === "hard") {
        el.classList.add("diff-pill--hard");
      } else if (norm === "medium") {
        el.classList.add("diff-pill--medium");
      } else {
        el.classList.add("diff-pill--easy");
      }
      const upper = String(difficulty).toUpperCase();
      el.textContent = includePrefix ? `DIFFICULTY: ${upper}` : upper;
    }

    function updateLevelSelectionUI(level) {
      levelCards.forEach((card) => {
        const cardLevelId = Number(card.getAttribute("data-level-id"));
        const isSelected = level && cardLevelId === level.id;
        card.classList.toggle("level-card--selected", isSelected);
        card.setAttribute("aria-checked", String(isSelected));
      });

      if (level && playBtnSector) {
        playBtnSector.textContent = level.code;
      }
      if (level && selectedLevelNameEl) {
        selectedLevelNameEl.textContent = `${level.code.replace("LEVEL ", "Level ")} — ${level.name}`;
      }
      if (level && hudLevelBadge) {
        hudLevelBadge.textContent = level.code;
      }
      if (level && hudDifficultyPill) {
        applyDifficultyBadge(hudDifficultyPill, level.difficulty, false);
      }
      if (level && hudLevelTitle) {
        hudLevelTitle.textContent = level.name.toUpperCase();
      }
      syncProgressionUI();
    }

    function syncScreenWithState(state, currentLevel) {
      const isLanding = state === NS.GAME_STATES.LANDING;
      const isLevelSelect = state === NS.GAME_STATES.LEVEL_SELECT;
      const inCanvas = !isLanding && !isLevelSelect;

      if (landingScreen) {
        landingScreen.hidden = !isLanding;
      }
      if (levelSelectScreen) {
        levelSelectScreen.hidden = !isLevelSelect;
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
      if (hudDifficultyPill && currentLevel) {
        applyDifficultyBadge(hudDifficultyPill, currentLevel.difficulty, false);
      }
      if (hudLevelTitle && currentLevel) {
        hudLevelTitle.textContent = currentLevel.name.toUpperCase();
      }
      if (hudCanvasSize) {
        const logical = levelManager.getLogicalSize();
        hudCanvasSize.textContent = `${logical.width} × ${logical.height}`;
      }

      if (isLanding) {
        lastRosterKey = "";
        clearLockMessages();
        updateLevelSelectionUI(currentLevel);
      } else if (isLevelSelect) {
        lastRosterKey = "";
        syncProgressionUI();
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

    function syncMuteButtons() {
      const isMuted = audioSystem ? audioSystem.isMuted() : false;
      muteToggleButtons.forEach((btn) => {
        const labelEl = btn.querySelector(".btn__label");
        const nextText = isMuted ? "SOUND: MUTED" : "SOUND: ON";
        if (labelEl) {
          labelEl.textContent = nextText;
        } else {
          btn.textContent = nextText;
        }
        btn.classList.toggle("btn--muted", isMuted);
        btn.setAttribute("aria-pressed", String(isMuted));
      });
    }

    function syncHudControls(info) {
      if (hudLevelBadge && info.level) {
        hudLevelBadge.textContent = info.level.code;
      }
      if (hudDifficultyPill && info.level) {
        applyDifficultyBadge(hudDifficultyPill, info.level.difficulty, false);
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
        const zoneWord = hz.total === 1 ? "ZONE" : "ZONES";
        hudHazardBadge.textContent = `${hz.total} ${zoneWord} (${hz.severity})`;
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
      syncMuteButtons();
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
      if (levelIntroDifficulty) {
        applyDifficultyBadge(levelIntroDifficulty, info.level.difficulty, true);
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
        if (info.level.hazardBadgeLabel) {
          levelIntroHazards.textContent = info.level.hazardBadgeLabel;
        } else {
          const patterns = new Set(
            ((info.level.hazardConfig && info.level.hazardConfig.seeds) || []).map((s) => s.pattern || "radial")
          );
          levelIntroHazards.textContent = `${Math.max(1, patterns.size)} PATTERNS`;
        }
      }
      if (levelIntroStartBtn) {
        levelIntroStartBtn.textContent = `START ${info.level.code}`;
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

      const allLevels = levelManager.getAllLevels();
      const totalLevels = allLevels.length;
      const currentId = info.level ? info.level.id : 1;
      const nextId = currentId + 1;
      const isFinalCampaignVictory = isVictory && currentId === totalLevels;

      endgameOverlay.hidden = false;
      if (endgameCard) {
        endgameCard.classList.toggle("endgame-card--victory", isVictory);
        endgameCard.classList.toggle("endgame-card--grand-victory", isFinalCampaignVictory);
        endgameCard.classList.toggle("endgame-card--gameover", isGameOver);
      }

      if (endgameBadge) {
        endgameBadge.textContent = isVictory
          ? isFinalCampaignVictory
            ? `FINAL EMERGENCY CLEARED \u2022 ${totalLevels} / ${totalLevels}`
            : info.level && info.level.isTutorial
            ? "TUTORIAL COMPLETE"
            : "VICTORY"
          : "GAME OVER";
      }

      if (endgameTitle) {
        endgameTitle.textContent = isVictory
          ? isFinalCampaignVictory
            ? "Congratulations! You Completed All 5 Levels!"
            : info.level && info.level.isTutorial
            ? "FIRST EVACUATION COMPLETE"
            : "EVACUATION SUCCESSFUL"
          : "EVACUATION FAILED";
      }

      if (endgameReason) {
        if (isVictory) {
          if (isFinalCampaignVictory) {
            endgameReason.textContent = `Outstanding command! All ${info.stats.total} occupants escaped Sector E under extreme hazard conditions. All ${totalLevels} Building Evacuation sectors cleared!`;
          } else if (info.level && info.level.isTutorial) {
            endgameReason.textContent = `All ${info.stats.total} occupants safely evacuated! You are ready for Sector B (Level 2).`;
          } else if (nextId <= totalLevels) {
            endgameReason.textContent = `All ${info.stats.total} occupants safely evacuated from ${info.level.name}. Level ${nextId} is now unlocked!`;
          } else {
            endgameReason.textContent = `All ${info.stats.total} occupants safely evacuated from ${info.level.name}.`;
          }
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

      if (endgameCampaignBanner) {
        endgameCampaignBanner.hidden = !isFinalCampaignVictory;
        if (isFinalCampaignVictory && endgameCampaignScore) {
          const summary = info.campaignSummary || levelManager.getCampaignSummary();
          endgameCampaignScore.textContent = String(summary.totalBestScore || info.score || 0);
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
      if (endgameRestartBtn) {
        endgameRestartBtn.textContent = (isGameOver || isFinalCampaignVictory) ? "PLAY AGAIN" : "RESTART";
      }
      if (endgameLevelsBtn) {
        endgameLevelsBtn.hidden = isGameOver;
      }
      if (endgameNextBtn) {
        const hasNext =
          isVictory &&
          info.level &&
          nextId <= totalLevels &&
          levelManager.isLevelUnlocked(nextId);
        endgameNextBtn.hidden = !hasNext;
        if (hasNext) {
          endgameNextBtn.textContent = `NEXT LEVEL: LEVEL ${nextId}`;
        }
      }
      syncProgressionUI();
    }

    // Landing, Level Selection & Navigation Bindings
    levelCards.forEach((card) => {
      card.addEventListener("click", function () {
        const levelId = Number(card.getAttribute("data-level-id")) || 1;
        if (!levelManager.isLevelUnlocked(levelId)) {
          showLockMessage(landingLockNotice, `Level ${levelId} is locked — complete Level ${levelId - 1} to unlock.`);
          return;
        }
        clearLockMessages();
        const level = game.selectLevel(levelId);
        updateLevelSelectionUI(level);
      });
    });

    if (playBtn) {
      playBtn.addEventListener("click", function () {
        clearLockMessages();
        if (!game.enterCanvasEnvironment()) {
          const currId = levelManager.getCurrentLevel().id;
          showLockMessage(landingLockNotice, `Selected sector is locked. Complete Level ${Math.max(1, currId - 1)} first.`);
        }
      });
    }

    if (openLevelSelectBtn) {
      openLevelSelectBtn.addEventListener("click", function () {
        clearLockMessages();
        game.openLevelSelect();
      });
    }

    if (levelSelectBackBtn) {
      levelSelectBackBtn.addEventListener("click", function () {
        clearLockMessages();
        game.returnToLanding();
      });
    }

    if (resetProgressBtn) {
      resetProgressBtn.addEventListener("click", function () {
        levelManager.resetProgress();
        const fallbackLevel = game.selectLevel(1);
        updateLevelSelectionUI(fallbackLevel);
        showLockMessage(levelSelectNotice, "Progress reset — Levels 2–5 are locked until each prior level is completed.");
      });
    }

    document.querySelectorAll("[data-select-level]").forEach((card) => {
      card.addEventListener("click", function (event) {
        const levelId = Number(card.getAttribute("data-select-level")) || 1;
        if (!levelManager.isLevelUnlocked(levelId)) {
          event.preventDefault();
          showLockMessage(levelSelectNotice, `Sector ${levelId} is locked — complete Level ${levelId - 1} first.`);
          return;
        }
        if (event.target && event.target.closest("[data-launch-level]")) {
          return;
        }
        clearLockMessages();
        const level = game.selectLevel(levelId);
        updateLevelSelectionUI(level);
        game.enterCanvasEnvironment(levelId);
      });
    });

    document.querySelectorAll("[data-launch-level]").forEach((btn) => {
      btn.addEventListener("click", function () {
        const levelId = Number(btn.getAttribute("data-launch-level")) || 1;
        if (!levelManager.isLevelUnlocked(levelId)) {
          showLockMessage(levelSelectNotice, `Sector ${levelId} is locked — complete Level ${levelId - 1} first.`);
          return;
        }
        clearLockMessages();
        const level = game.selectLevel(levelId);
        updateLevelSelectionUI(level);
        game.enterCanvasEnvironment(levelId);
      });
    });

    if (backToMenuBtn) {
      backToMenuBtn.addEventListener("click", function () {
        game.returnToLanding();
      });
    }

    if (hudLevelsBtn) {
      hudLevelsBtn.addEventListener("click", function () {
        clearLockMessages();
        game.openLevelSelect();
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

    if (reloadLevelBtn) {
      reloadLevelBtn.addEventListener("click", function () {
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
        const currentLvl = levelManager.getCurrentLevel();
        const totalLevels = levelManager.getAllLevels().length;
        if (game.getState() === NS.GAME_STATES.COMPLETE && currentLvl && currentLvl.id === totalLevels) {
          levelManager.resetProgress();
          const level1 = game.selectLevel(1);
          updateLevelSelectionUI(level1);
          game.enterCanvasEnvironment(1);
          return;
        }
        game.resetCurrentLevel();
      });
    }

    if (endgameLevelsBtn) {
      endgameLevelsBtn.addEventListener("click", function () {
        clearLockMessages();
        game.openLevelSelect();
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

    if (levelIntroLevelsBtn) {
      levelIntroLevelsBtn.addEventListener("click", function () {
        clearLockMessages();
        game.openLevelSelect();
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

    // Canvas Pointer & Touch Controls
    if (gameCanvas) {
      let lastPointerHandledAt = 0;
      let lastTouchHandledAt = 0;

      gameCanvas.addEventListener("pointerdown", function (event) {
        const isTouch = event.pointerType === "touch";
        const isRightClick = event.button === 2;
        if (!isTouch && event.button !== 0 && !isRightClick) {
          return;
        }
        if (isTouch) {
          if (event.cancelable) {
            event.preventDefault();
          }
          if (Date.now() - lastTouchHandledAt < 350) {
            return;
          }
        }
        lastPointerHandledAt = Date.now();
        game.handleCanvasPointerDown(event.clientX, event.clientY, {
          commandAll: isRightClick || event.shiftKey,
          isTouch: isTouch
        });
      });

      gameCanvas.addEventListener(
        "touchstart",
        function (event) {
          if (event.cancelable) {
            event.preventDefault();
          }
          // Deduplicate if pointerdown already handled this touch interaction
          if (Date.now() - lastPointerHandledAt < 350) {
            return;
          }
          const touch = event.changedTouches && event.changedTouches[0];
          if (touch) {
            lastTouchHandledAt = Date.now();
            game.handleCanvasPointerDown(touch.clientX, touch.clientY, {
              commandAll: false,
              isTouch: true
            });
          }
        },
        { passive: false }
      );

      gameCanvas.addEventListener(
        "touchmove",
        function (event) {
          if (event.cancelable) {
            event.preventDefault();
          }
        },
        { passive: false }
      );

      gameCanvas.addEventListener("contextmenu", function (event) {
        event.preventDefault();
      });
    }

    // Unlock Web Audio on first user interaction (browser autoplay compliance)
    function unlockAudioOnGesture(event) {
      if (audioSystem && (!event || event.isTrusted)) {
        audioSystem.unlock();
      }
    }
    document.addEventListener("pointerdown", unlockAudioOnGesture, { once: true });
    document.addEventListener("keydown", unlockAudioOnGesture, { once: true });

    // Global UI button click sound (excluding mute toggles so mute remains silent)
    document.addEventListener("click", function (event) {
      const btn = event.target && event.target.closest ? event.target.closest("button") : null;
      if (!btn || btn.disabled || btn.hasAttribute("data-mute-toggle")) {
        return;
      }
      if (audioSystem) {
        if (event.isTrusted) {
          audioSystem.unlock();
        }
        audioSystem.playClick();
      }
    });

    muteToggleButtons.forEach((btn) => {
      btn.addEventListener("click", function (event) {
        if (audioSystem && event.isTrusted) {
          audioSystem.unlock();
        }
        const muted = game.toggleMute();
        if (!muted && audioSystem) {
          audioSystem.playClick();
        }
      });
    });

    // Keyboard Shortcuts
    document.addEventListener("keydown", function (event) {
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (event.key === "m" || event.key === "M") {
        if (audioSystem && event.isTrusted) {
          audioSystem.unlock();
        }
        const muted = game.toggleMute();
        if (!muted && audioSystem) {
          audioSystem.playClick();
        }
        return;
      }

      const st = game.getState();
      if (st === NS.GAME_STATES.LANDING) {
        return;
      }
      if (st === NS.GAME_STATES.LEVEL_SELECT) {
        if (event.key === "Escape") {
          game.returnToLanding();
        }
        return;
      }

      if (event.key === "Escape") {
        game.returnToLanding();
      } else if ((event.key === "r" || event.key === "R") && st !== NS.GAME_STATES.READY) {
        game.resetCurrentLevel();
      } else if (event.key === "a" || event.key === "A") {
        game.toggleSelectAllUnits();
      } else if (event.key === "e" || event.key === "E") {
        game.evacuateToNearestExit();
      } else if (event.key >= "1" && event.key <= "9") {
        game.selectUnitById(`P${event.key}`);
      }
    });

    document.addEventListener("visibilitychange", function () {
      if (!audioSystem) {
        return;
      }
      if (document.hidden) {
        audioSystem.stopMusic();
      } else {
        game.lastFrameTime = performance.now();
        if (game.getState() === NS.GAME_STATES.ACTIVE && !audioSystem.isMuted()) {
          audioSystem.startMusic();
        }
      }
    });

    window.addEventListener("pagehide", function () {
      game.stopRenderLoop();
      if (audioSystem) {
        audioSystem.stopMusic();
      }
    });

    function handleViewportChange() {
      game.configureCanvas();
      const st = game.getState();
      if (st !== NS.GAME_STATES.LANDING && st !== NS.GAME_STATES.LEVEL_SELECT) {
        game.render();
      }
    }
    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("orientationchange", handleViewportChange);

    // Boot Sequence
    renderLevelPreviews();
    game.init();
    updateLevelSelectionUI(levelManager.getCurrentLevel());
    syncMuteButtons();

    global.BuildingEvac.instance = game;
  });
})(window);
