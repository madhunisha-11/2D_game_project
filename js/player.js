/**
 * js/player.js
 * Player / Coordinator unit foundation for Building Evacuation (G0990).
 * Phase 1: Initializes standby marker state and static canvas rendering only.
 * No evacuation, movement, or hazard interaction logic is implemented in Phase 1.
 */
(function (global) {
  "use strict";

  class PlayerUnit {
    constructor(options) {
      const cfg = Object.assign(
        {
          x: 480,
          y: 270,
          radius: 14,
          role: "COORDINATOR",
          status: "STANDBY"
        },
        options
      );

      this.x = cfg.x;
      this.y = cfg.y;
      this.radius = cfg.radius;
      this.role = cfg.role;
      this.status = cfg.status;
    }

    setPosition(x, y) {
      this.x = x;
      this.y = y;
    }

    /**
     * Draws a clean tactical coordinator beacon on the initialized canvas.
     */
    render(ctx) {
      ctx.save();

      // Outer safety ring
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 6, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(34, 197, 94, 0.38)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Core emblem circle
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = "#171c24";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#22c55e";
      ctx.stroke();

      // Center indicator dot
      ctx.beginPath();
      ctx.arc(this.x, this.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#4ade80";
      ctx.fill();

      // Role tag
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "700 10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(this.role, this.x, this.y + this.radius + 9);

      ctx.restore();
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.PlayerUnit = PlayerUnit;
})(window);
