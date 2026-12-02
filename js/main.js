/**
 * js/main.js
 * Application entry point for Building Evacuation (G0990).
 * Wires Landing UI, Level Preview canvases, GameEngine state transitions, and keyboard navigation.
 */
(function (global) {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    const NS = global.BuildingEvac;
    if (!NS || !NS.LevelManager || !NS.PlayerUnit || !NS.GameEngine) {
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

    const selectedLevelNameEl = document.getElementById("selected-level-name");
    const landingStateBadge = document.getElementById("landing-state-badge");
    const hudLevelTitle = document.getElementById("hud-level-title");
    const hudStateBadge = document.getElementById("hud-state-badge");
    const hudCanvasSize = document.getElementById("hud-canvas-size");

    const levelCards = Array.from(document.querySelectorAll(".level-card"));
    const previewCanvases = Array.from(document.querySelectorAll(".level-preview-canvas"));

    // Instantiate Core Modules
    const levelManager = new NS.LevelManager();
    const playerUnit = new NS.PlayerUnit({ role: "COORDINATOR" });

    const game = new NS.GameEngine({
      canvas: gameCanvas,
      levelManager: levelManager,
      playerUnit: playerUnit,
      onStateChange: syncScreenWithState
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
      if (hudLevelTitle) {
        hudLevelTitle.textContent = `${level.code} — ${level.name.toUpperCase()}`;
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
      }
      if (hudLevelTitle && currentLevel) {
        hudLevelTitle.textContent = `${currentLevel.code} — ${currentLevel.name.toUpperCase()}`;
      }
      if (hudCanvasSize) {
        const logical = levelManager.getLogicalSize();
        hudCanvasSize.textContent = `${logical.width} × ${logical.height}`;
      }
    }

    // Event Bindings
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

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && game.getState() !== NS.GAME_STATES.LANDING) {
        game.returnToLanding();
      }
    });

    window.addEventListener("resize", function () {
      game.configureCanvas();
      if (game.getState() === NS.GAME_STATES.READY) {
        game.render();
      }
    });

    // Boot Sequence
    renderLevelPreviews();
    game.init();
    updateLevelSelectionUI(levelManager.getCurrentLevel());

    // Expose read-only reference for debugging/verification
    global.BuildingEvac.instance = game;
  });
})(window);
