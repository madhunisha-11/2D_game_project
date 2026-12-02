/**
 * js/hazard.js
 * Dynamic Fire & Smoke Hazard System for Building Evacuation (G0990) - Phase 4.
 * Supports gradual radius expansion, multi-stage corridor/room spreading,
 * dynamic hazard states, level-scaled challenge, and clean canvas animations.
 */
(function (global) {
  "use strict";

  const HAZARD_TYPES = Object.freeze({
    FIRE: "fire",
    SMOKE: "smoke"
  });

  const HAZARD_STATES = Object.freeze({
    EMERGING: "EMERGING",
    ACTIVE: "ACTIVE",
    SPREADING: "SPREADING",
    CONTAINED_MAX: "MAX"
  });

  class HazardNode {
    constructor(cfg) {
      this.id = cfg.id;
      this.type = cfg.type === HAZARD_TYPES.SMOKE ? HAZARD_TYPES.SMOKE : HAZARD_TYPES.FIRE;
      this.x = cfg.x;
      this.y = cfg.y;
      this.radius = cfg.initialRadius || 20;
      this.maxRadius = cfg.maxRadius || 56;
      this.spreadRate = cfg.spreadRate || 3.0; // px per second
      this.spreadDelay = typeof cfg.spreadDelay === "number" ? cfg.spreadDelay : 5.0;
      this.childrenConfig = Array.isArray(cfg.children) ? cfg.children : [];

      this.age = 0;
      this.hasSpawnedChildren = false;
      this.state = HAZARD_STATES.EMERGING;
      this.pulseOffset = (cfg.x * 0.03 + cfg.y * 0.05) % (Math.PI * 2);
      this.lastGridSyncRadius = this.radius;
    }

    update(dt) {
      this.age += dt;

      if (this.radius < this.maxRadius) {
        this.radius = Math.min(this.maxRadius, this.radius + this.spreadRate * dt);
      }

      if (this.age < 0.75) {
        this.state = HAZARD_STATES.EMERGING;
      } else if (this.radius >= this.maxRadius && (this.hasSpawnedChildren || this.childrenConfig.length === 0)) {
        this.state = HAZARD_STATES.CONTAINED_MAX;
      } else if (this.childrenConfig.length > 0 && !this.hasSpawnedChildren && this.age >= this.spreadDelay * 0.5) {
        this.state = HAZARD_STATES.SPREADING;
      } else {
        this.state = HAZARD_STATES.ACTIVE;
      }
    }

    shouldSpawnChildren() {
      return (
        !this.hasSpawnedChildren &&
        this.childrenConfig.length > 0 &&
        this.age >= this.spreadDelay
      );
    }

    render(ctx, timeSec) {
      const t = timeSec + this.pulseOffset;
      ctx.save();

      if (this.type === HAZARD_TYPES.FIRE) {
        this.renderFire(ctx, t);
      } else {
        this.renderSmoke(ctx, t);
      }

      ctx.restore();
    }

    renderFire(ctx, t) {
      const pulse = 1 + 0.05 * Math.sin(t * 5.5);

      // Outer danger zone boundary (dashed emergency red perimeter)
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(230, 57, 70, 0.24)";
      ctx.fill();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = "rgba(255, 77, 90, 0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner heat glow
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius * 0.66 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(245, 158, 11, 0.34)";
      ctx.fill();

      // Flickering flame core
      ctx.beginPath();
      ctx.arc(
        this.x + Math.sin(t * 7) * 1.5,
        this.y + Math.cos(t * 6) * 1.5,
        Math.max(7, this.radius * 0.34 * pulse),
        0,
        Math.PI * 2
      );
      ctx.fillStyle = "rgba(251, 146, 60, 0.82)";
      ctx.fill();

      // Bright core spark
      ctx.beginPath();
      ctx.arc(this.x, this.y, Math.max(4, this.radius * 0.16), 0, Math.PI * 2);
      ctx.fillStyle = "#fef08a";
      ctx.fill();

      if (this.radius >= 24) {
        ctx.fillStyle = "#fecaca";
        ctx.font = "700 9px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("FIRE", this.x, this.y + this.radius - 9);
      }
    }

    renderSmoke(ctx, t) {
      const driftX = Math.sin(t * 1.8) * 3;
      const driftY = Math.cos(t * 1.5) * 2.5;

      // Smoke danger boundary
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(71, 85, 105, 0.36)";
      ctx.fill();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(245, 158, 11, 0.72)";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle billowing smoke puffs
      ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
      ctx.beginPath();
      ctx.arc(this.x - this.radius * 0.22 + driftX, this.y - 3 + driftY, this.radius * 0.48, 0, Math.PI * 2);
      ctx.arc(this.x + this.radius * 0.2 - driftX, this.y + 4 - driftY, this.radius * 0.44, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(this.x + driftX * 0.5, this.y, this.radius * 0.36, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(30, 41, 59, 0.55)";
      ctx.fill();

      if (this.radius >= 24) {
        ctx.fillStyle = "#fde68a";
        ctx.font = "700 9px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("SMOKE", this.x, this.y + this.radius - 9);
      }
    }
  }

  class HazardManager {
    constructor() {
      this.hazards = [];
      this.maxNodes = 4;
      this.animTime = 0;
      this.gridDirty = false;
      this.nextIdSeq = 1;
    }

    initForLevel(level) {
      this.hazards = [];
      this.animTime = 0;
      this.nextIdSeq = 1;
      this.gridDirty = true;

      const config = level && level.hazardConfig ? level.hazardConfig : null;
      if (!config) {
        this.maxNodes = 0;
        return;
      }

      this.maxNodes = config.maxNodes || 4;
      const sources = Array.isArray(config.sources) ? config.sources : [];
      sources.forEach((src) => {
        this.addHazardNode(src);
      });
    }

    addHazardNode(cfg) {
      if (this.hazards.length >= this.maxNodes) {
        return null;
      }
      const node = new HazardNode(
        Object.assign({ id: `HZ-${this.nextIdSeq++}` }, cfg)
      );
      this.hazards.push(node);
      this.gridDirty = true;
      return node;
    }

    getHazards() {
      return this.hazards;
    }

    consumeGridDirty() {
      const dirty = this.gridDirty;
      this.gridDirty = false;
      return dirty;
    }

    isPointInHazard(x, y, margin) {
      const pad = margin || 0;
      for (let i = 0; i < this.hazards.length; i++) {
        const h = this.hazards[i];
        const r = h.radius + pad;
        const dx = x - h.x;
        const dy = y - h.y;
        if (dx * dx + dy * dy <= r * r) {
          return h;
        }
      }
      return null;
    }

    getSummary() {
      let fireCount = 0;
      let smokeCount = 0;
      let spreadingCount = 0;

      this.hazards.forEach((h) => {
        if (h.type === HAZARD_TYPES.FIRE) {
          fireCount++;
        } else {
          smokeCount++;
        }
        if (h.radius < h.maxRadius || (!h.hasSpawnedChildren && h.childrenConfig.length > 0)) {
          spreadingCount++;
        }
      });

      return {
        total: this.hazards.length,
        fireCount,
        smokeCount,
        spreadingCount,
        stateLabel: spreadingCount > 0 ? "SPREADING" : this.hazards.length > 0 ? "ACTIVE" : "NONE"
      };
    }

    update(dt) {
      this.animTime += dt;
      const spawnedQueue = [];

      for (let i = 0; i < this.hazards.length; i++) {
        const h = this.hazards[i];
        h.update(dt);

        if (Math.abs(h.radius - h.lastGridSyncRadius) >= 4) {
          h.lastGridSyncRadius = h.radius;
          this.gridDirty = true;
        }

        if (h.shouldSpawnChildren()) {
          h.hasSpawnedChildren = true;
          h.childrenConfig.forEach((childCfg) => {
            spawnedQueue.push(childCfg);
          });
        }
      }

      spawnedQueue.forEach((childCfg) => {
        this.addHazardNode(childCfg);
      });
    }

    render(ctx) {
      for (let i = 0; i < this.hazards.length; i++) {
        this.hazards[i].render(ctx, this.animTime);
      }
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.HAZARD_TYPES = HAZARD_TYPES;
  global.BuildingEvac.HAZARD_STATES = HAZARD_STATES;
  global.BuildingEvac.HazardNode = HazardNode;
  global.BuildingEvac.HazardManager = HazardManager;
})(window);
