/**
 * js/audio.js
 * Procedural Web Audio API sound effects & emergency ambient music
 * for Building Evacuation (G0990) - Phase 10.
 * Zero external audio assets required; handles browser autoplay restrictions gracefully.
 */
(function (global) {
  "use strict";

  const MUTE_STORAGE_KEY = "building_evac_g0990_muted_v1";
  const DEFAULT_MASTER_VOLUME = 0.32; // Moderate non-excessive volume

  class AudioSystem {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.unlocked = false;
      this.muted = this.loadMutePreference();

      this.musicIntervalId = null;
      this.musicPlaying = false;
      this.musicStep = 0;
      this.lastHazardSoundTime = 0;

      this.playedCounts = {
        click: 0,
        evacuate: 0,
        hazard: 0,
        win: 0,
        lose: 0
      };
    }

    loadMutePreference() {
      try {
        if (!global.localStorage) {
          return false;
        }
        return global.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
      } catch (err) {
        return false;
      }
    }

    saveMutePreference() {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(MUTE_STORAGE_KEY, String(this.muted));
        }
      } catch (err) {
        // Ignore storage restrictions
      }
    }

    ensureContext() {
      if (this.ctx) {
        return this.ctx;
      }
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) {
        return null;
      }

      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : DEFAULT_MASTER_VOLUME;
        this.masterGain.connect(this.ctx.destination);
        if (this.ctx.state === "running") {
          this.unlocked = true;
        }
      } catch (err) {
        this.ctx = null;
        this.masterGain = null;
      }
      return this.ctx;
    }

    /**
     * Unlocks Web Audio on the first user gesture to comply with browser autoplay policies.
     */
    unlock() {
      const ctx = this.ensureContext();
      if (!ctx) {
        return false;
      }

      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        try {
          const p = ctx.resume();
          if (p && typeof p.then === "function") {
            p.then(() => {
              this.unlocked = true;
            }).catch(() => {});
          }
        } catch (err) {
          // Ignore browser autoplay rejection before gesture
        }
      } else if (ctx.state === "running") {
        this.unlocked = true;
      }
      return true;
    }

    isMuted() {
      return this.muted;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      this.saveMutePreference();

      if (this.masterGain && this.ctx) {
        try {
          this.masterGain.gain.setTargetAtTime(
            this.muted ? 0 : DEFAULT_MASTER_VOLUME,
            this.ctx.currentTime,
            0.02
          );
        } catch (err) {
          this.masterGain.gain.value = this.muted ? 0 : DEFAULT_MASTER_VOLUME;
        }
      }

      if (this.muted) {
        this.stopMusic();
      }
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    canEmitAudio() {
      if (this.muted) {
        return false;
      }
      if (!this.ctx || !this.masterGain) {
        return false;
      }
      return this.ctx.state === "running";
    }

    playTone(options) {
      if (!this.canEmitAudio()) {
        return false;
      }

      const ctx = this.ctx;
      const now = ctx.currentTime + (options.delay || 0);
      const duration = options.duration || 0.1;
      const gainPeak = Math.min(0.35, options.gain || 0.14);

      try {
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();

        osc.type = options.type || "sine";
        osc.frequency.setValueAtTime(options.freqStart || 440, now);
        if (options.freqEnd && options.freqEnd !== options.freqStart) {
          osc.frequency.exponentialRampToValueAtTime(
            Math.max(30, options.freqEnd),
            now + duration
          );
        }

        gainNode.gain.setValueAtTime(0.0001, now);
        gainNode.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gainNode);
        gainNode.connect(this.masterGain);

        osc.onended = () => {
          try {
            osc.disconnect();
            gainNode.disconnect();
          } catch (e) {
            // Ignore already-disconnected nodes
          }
        };

        osc.start(now);
        osc.stop(now + duration + 0.02);
        return true;
      } catch (err) {
        return false;
      }
    }

    playClick() {
      this.playedCounts.click++;
      return this.playTone({
        type: "triangle",
        freqStart: 660,
        freqEnd: 880,
        duration: 0.055,
        gain: 0.12
      });
    }

    playEvacuate() {
      this.playedCounts.evacuate++;
      const a = this.playTone({
        type: "sine",
        freqStart: 523.25, // C5
        freqEnd: 523.25,
        duration: 0.12,
        gain: 0.18
      });
      const b = this.playTone({
        type: "triangle",
        freqStart: 783.99, // G5
        freqEnd: 783.99,
        duration: 0.2,
        delay: 0.09,
        gain: 0.2
      });
      return a || b;
    }

    playHazardWarning(kind) {
      const nowMs = Date.now();
      if (kind === "spread" && nowMs - this.lastHazardSoundTime < 1400) {
        return false;
      }
      this.lastHazardSoundTime = nowMs;
      this.playedCounts.hazard++;

      if (kind === "danger" || kind === "blocked") {
        const a = this.playTone({
          type: "sawtooth",
          freqStart: 360,
          freqEnd: 240,
          duration: 0.14,
          gain: 0.11
        });
        return a;
      }

      // Escalation / route-blocked warning two-tone alert
      const a = this.playTone({
        type: "triangle",
        freqStart: 587.33, // D5
        freqEnd: 587.33,
        duration: 0.1,
        gain: 0.14
      });
      const b = this.playTone({
        type: "triangle",
        freqStart: 440, // A4
        freqEnd: 440,
        duration: 0.14,
        delay: 0.11,
        gain: 0.14
      });
      return a || b;
    }

    playWin() {
      this.playedCounts.win++;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      let ok = false;
      notes.forEach((freq, idx) => {
        if (
          this.playTone({
            type: "triangle",
            freqStart: freq,
            freqEnd: freq,
            duration: idx === notes.length - 1 ? 0.34 : 0.13,
            delay: idx * 0.1,
            gain: 0.2
          })
        ) {
          ok = true;
        }
      });
      return ok;
    }

    playLose() {
      this.playedCounts.lose++;
      const notes = [392.0, 311.13, 246.94];
      let ok = false;
      notes.forEach((freq, idx) => {
        if (
          this.playTone({
            type: "sawtooth",
            freqStart: freq,
            freqEnd: freq * 0.92,
            duration: idx === notes.length - 1 ? 0.38 : 0.16,
            delay: idx * 0.15,
            gain: 0.12
          })
        ) {
          ok = true;
        }
      });
      return ok;
    }

    /**
     * Gentle tactical background pulse during active evacuation gameplay.
     */
    startMusic() {
      if (this.muted || this.musicPlaying) {
        return false;
      }
      this.musicPlaying = true;
      this.musicStep = 0;

      const bassPattern = [110.0, 110.0, 130.81, 98.0]; // A2, A2, C3, G2
      const pulseStep = () => {
        if (!this.musicPlaying || this.muted) {
          return;
        }
        const bassFreq = bassPattern[this.musicStep % bassPattern.length];
        this.playTone({
          type: "sine",
          freqStart: bassFreq,
          freqEnd: bassFreq,
          duration: 0.55,
          gain: 0.08
        });
        if (this.musicStep % 2 === 0) {
          this.playTone({
            type: "triangle",
            freqStart: bassFreq * 2,
            freqEnd: bassFreq * 1.98,
            duration: 0.18,
            delay: 0.25,
            gain: 0.045
          });
        }
        this.musicStep++;
      };

      if (this.musicIntervalId !== null) {
        global.clearInterval(this.musicIntervalId);
        this.musicIntervalId = null;
      }
      pulseStep();
      this.musicIntervalId = global.setInterval(pulseStep, 850);
      return true;
    }

    stopMusic() {
      this.musicPlaying = false;
      if (this.musicIntervalId !== null) {
        global.clearInterval(this.musicIntervalId);
        this.musicIntervalId = null;
      }
    }

    dispose() {
      this.stopMusic();
      if (this.ctx && typeof this.ctx.close === "function") {
        try {
          this.ctx.close();
        } catch (err) {
          // Ignore close errors
        }
      }
      this.ctx = null;
      this.masterGain = null;
      this.unlocked = false;
    }

    getStats() {
      return {
        muted: this.muted,
        unlocked: this.unlocked,
        musicPlaying: this.musicPlaying,
        playedCounts: Object.assign({}, this.playedCounts)
      };
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.AudioSystem = AudioSystem;
})(window);
