/**
 * js/level.js
 * Level registry, architectural blueprint renderer, and blocked-area/exit queries
 * for Building Evacuation (G0990).
 * Phase 3: Static building layouts, rooms, corridors, walls, blocked utility zones,
 * and animated emergency exit indicators (no spreading hazards).
 */
(function (global) {
  "use strict";

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;
  const PROGRESS_STORAGE_KEY = "building_evac_g0990_progress_v1";

  const LEVELS = {
    1: {
      id: 1,
      code: "LEVEL 1",
      name: "Sector A: Ground Lobby (Tutorial)",
      difficulty: "Easy",
      isTutorial: true,
      timeLimit: 120,
      description: "Beginner tutorial sector with 4 simple rooms, a wide corridor, 3 occupants, and 1 spreading hazard.",
      bounds: { x: 40, y: 40, w: 880, h: 460 },
      rooms: [
        { x: 56, y: 56, w: 416, h: 130, label: "LOUNGE", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 488, y: 56, w: 416, h: 130, label: "STORAGE", tint: "rgba(245, 158, 11, 0.05)" },
        { x: 56, y: 354, w: 416, h: 130, label: "RECEPTION", tint: "rgba(167, 139, 250, 0.05)" },
        { x: 488, y: 354, w: 416, h: 130, label: "SECURITY", tint: "rgba(45, 212, 191, 0.05)" }
      ],
      corridors: [
        { x: 56, y: 200, w: 848, h: 140, label: "MAIN CORRIDOR" }
      ],
      walls: [
        // Outer perimeter walls (wide West & East exits at y: 220..320)
        { x: 40, y: 40, w: 880, h: 16 },
        { x: 40, y: 484, w: 880, h: 16 },
        { x: 40, y: 40, w: 16, h: 180 },
        { x: 40, y: 320, w: 16, h: 180 },
        { x: 904, y: 40, w: 16, h: 180 },
        { x: 904, y: 320, w: 16, h: 180 },

        // North room dividers (LOUNGE & STORAGE with wide 100px doorways)
        { x: 472, y: 56, w: 16, h: 144 },
        { x: 56, y: 186, w: 184, h: 14 },
        { x: 340, y: 186, w: 132, h: 14 },
        { x: 488, y: 186, w: 132, h: 14 },
        { x: 720, y: 186, w: 184, h: 14 },

        // South room dividers (RECEPTION & SECURITY with wide 100px doorways)
        { x: 472, y: 340, w: 16, h: 144 },
        { x: 56, y: 340, w: 184, h: 14 },
        { x: 340, y: 340, w: 132, h: 14 },
        { x: 488, y: 340, w: 132, h: 14 },
        { x: 720, y: 340, w: 184, h: 14 }
      ],
      blockedAreas: [
        { x: 844, y: 438, w: 60, h: 46, label: "BLOCKED" }
      ],
      exits: [
        { id: "EXIT-W", x: 30, y: 220, w: 32, h: 100, label: "EXIT", side: "west" },
        { id: "EXIT-E", x: 898, y: 220, w: 32, h: 100, label: "EXIT", side: "east" }
      ],
      evacueeSpawns: [
        { id: "P1", label: "P1", role: "Visitor", color: "#38bdf8", x: 165, y: 120 },
        { id: "P2", label: "P2", role: "Staff", color: "#f59e0b", x: 185, y: 415 },
        { id: "P3", label: "P3", role: "Guard", color: "#2dd4bf", x: 760, y: 415 }
      ],
      hazardConfig: {
        spreadInterval: 3.5,
        spreadPerStep: 1,
        maxCells: 22,
        smokeBlockThreshold: 0.50,
        smokeToFireTime: 6.0,
        seeds: [
          { x: 660, y: 105, type: "fire" }
        ]
      },
      responderSpawn: { x: 165, y: 120 }
    },
    2: {
      id: 2,
      code: "LEVEL 2",
      name: "Sector B: Research & Ops Wing",
      difficulty: "Easy",
      isTutorial: false,
      hasIntro: true,
      introSummary: "Multi-loop research wing with 6 occupants, blocked south-west passage, and balanced Corridor + Room hazard patterns.",
      timeLimit: 95,
      description: "Multi-corridor lab & office loop with 6 occupants, blocked passage, and balanced hazard patterns.",
      bounds: { x: 40, y: 40, w: 880, h: 460 },
      rooms: [
        { x: 56, y: 56, w: 208, h: 140, label: "LAB A", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 56, y: 344, w: 208, h: 140, label: "SERVER RM", tint: "rgba(167, 139, 250, 0.05)" },
        { x: 374, y: 162, w: 228, h: 102, label: "CONTROL RM", tint: "rgba(245, 158, 11, 0.05)" },
        { x: 374, y: 278, w: 228, h: 100, label: "ARCHIVE", tint: "rgba(45, 212, 191, 0.05)" },
        { x: 696, y: 56, w: 208, h: 140, label: "EXEC SUITE", tint: "rgba(251, 113, 133, 0.05)" },
        { x: 696, y: 344, w: 208, h: 140, label: "MED BAY", tint: "rgba(34, 197, 94, 0.05)" }
      ],
      corridors: [
        { x: 280, y: 56, w: 400, h: 92, label: "NORTH CORRIDOR" },
        { x: 358, y: 392, w: 322, h: 92, label: "SOUTH CORRIDOR" },
        { x: 56, y: 210, w: 302, h: 120, label: "WEST CROSSWAY" },
        { x: 618, y: 210, w: 286, h: 120, label: "EAST CROSSWAY" }
      ],
      walls: [
        // Outer perimeter walls (North Exit at x: 420..540, East Exit at y: 220..320)
        { x: 40, y: 40, w: 380, h: 16 },
        { x: 540, y: 40, w: 380, h: 16 },
        { x: 40, y: 484, w: 880, h: 16 },
        { x: 40, y: 40, w: 16, h: 460 },
        { x: 904, y: 40, w: 16, h: 180 },
        { x: 904, y: 320, w: 16, h: 180 },

        // Left Wing: LAB A & SERVER RM (with alternate North & Crossway doors)
        { x: 56, y: 196, w: 136, h: 14 },
        { x: 264, y: 56, w: 16, h: 72 },
        { x: 56, y: 330, w: 136, h: 14 },
        { x: 264, y: 330, w: 16, h: 154 },

        // Central Atrium Loop: CONTROL RM & ARCHIVE
        { x: 358, y: 148, w: 16, h: 82 },
        { x: 358, y: 310, w: 16, h: 82 },
        { x: 602, y: 148, w: 16, h: 82 },
        { x: 602, y: 310, w: 16, h: 82 },
        { x: 358, y: 148, w: 84, h: 14 },
        { x: 522, y: 148, w: 96, h: 14 },
        { x: 358, y: 378, w: 84, h: 14 },
        { x: 522, y: 378, w: 96, h: 14 },
        { x: 374, y: 264, w: 72, h: 14 },
        { x: 522, y: 264, w: 80, h: 14 },

        // Right Wing: EXEC SUITE & MED BAY
        { x: 680, y: 56, w: 16, h: 72 },
        { x: 768, y: 196, w: 136, h: 14 },
        { x: 768, y: 330, w: 136, h: 14 },
        { x: 680, y: 412, w: 16, h: 72 }
      ],
      blockedAreas: [
        { x: 280, y: 414, w: 78, h: 70, label: "BLOCKED" }
      ],
      exits: [
        { id: "EXIT-N", x: 420, y: 30, w: 120, h: 32, label: "EXIT", side: "north" },
        { id: "EXIT-E", x: 898, y: 220, w: 32, h: 100, label: "EXIT", side: "east" }
      ],
      evacueeSpawns: [
        { id: "P1", label: "P1", role: "Manager", color: "#38bdf8", x: 155, y: 125 },
        { id: "P2", label: "P2", role: "Analyst", color: "#f59e0b", x: 155, y: 415 },
        { id: "P3", label: "P3", role: "Engineer", color: "#a78bfa", x: 482, y: 210 },
        { id: "P4", label: "P4", role: "Medic", color: "#2dd4bf", x: 795, y: 415 },
        { id: "P5", label: "P5", role: "Director", color: "#fb7185", x: 795, y: 120 },
        { id: "P6", label: "P6", role: "Tech", color: "#eab308", x: 482, y: 328 }
      ],
      hazardConfig: {
        spreadInterval: 2.2,
        spreadPerStep: 2,
        maxCells: 48,
        smokeBlockThreshold: 0.46,
        smokeToFireTime: 4.8,
        seeds: [
          { x: 315, y: 105, type: "fire", pattern: "corridor" },
          { x: 645, y: 270, type: "smoke", pattern: "radial" },
          { x: 860, y: 95, type: "fire", pattern: "radial" }
        ]
      },
      responderSpawn: { x: 482, y: 210 }
    },
    3: {
      id: 3,
      code: "LEVEL 3",
      name: "Sector C: Medical & Atrium Complex",
      difficulty: "Medium",
      isTutorial: false,
      hasIntro: true,
      hazardBadgeLabel: "SHIFTING",
      introSummary: "Rising Danger: 8 occupants across interconnected medical wings with 3 exits and shifting hazard patterns.",
      timeLimit: 80,
      description: "Rising Danger: 8 occupants, 3 exits, multiple fire & smoke zones, and shifting hazard patterns.",
      bounds: { x: 40, y: 40, w: 880, h: 460 },
      rooms: [
        { x: 56, y: 56, w: 208, h: 154, label: "TRIAGE", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 280, y: 56, w: 126, h: 154, label: "ISOLATION", tint: "rgba(245, 158, 11, 0.05)" },
        { x: 554, y: 56, w: 170, h: 154, label: "PHARMACY", tint: "rgba(167, 139, 250, 0.05)" },
        { x: 740, y: 56, w: 164, h: 154, label: "ICU WARD", tint: "rgba(251, 113, 133, 0.05)" },
        { x: 56, y: 328, w: 238, h: 156, label: "DIAGNOSTICS", tint: "rgba(45, 212, 191, 0.05)" },
        { x: 310, y: 328, w: 300, h: 156, label: "IMAGING", tint: "rgba(234, 179, 8, 0.05)" },
        { x: 776, y: 328, w: 128, h: 156, label: "RECOVERY", tint: "rgba(34, 197, 94, 0.05)" }
      ],
      corridors: [
        { x: 420, y: 56, w: 120, h: 168, label: "NORTH ATRIUM" },
        { x: 56, y: 224, w: 848, h: 90, label: "MAIN CORRIDOR" },
        { x: 626, y: 328, w: 134, h: 156, label: "SOUTH HALL" }
      ],
      walls: [
        // Outer perimeter walls (North Exit 420..540, West Exit 220..320, South Exit 640..760)
        { x: 40, y: 40, w: 380, h: 16 },
        { x: 540, y: 40, w: 380, h: 16 },
        { x: 40, y: 484, w: 600, h: 16 },
        { x: 760, y: 484, w: 160, h: 16 },
        { x: 40, y: 40, w: 16, h: 180 },
        { x: 40, y: 320, w: 16, h: 180 },
        { x: 904, y: 40, w: 16, h: 460 },

        // North wing vertical dividers
        { x: 264, y: 56, w: 16, h: 64 },
        { x: 264, y: 190, w: 16, h: 20 },
        { x: 406, y: 56, w: 14, h: 68 },
        { x: 406, y: 194, w: 14, h: 30 },
        { x: 540, y: 56, w: 14, h: 74 },
        { x: 540, y: 200, w: 14, h: 24 },
        { x: 724, y: 56, w: 16, h: 68 },
        { x: 724, y: 194, w: 16, h: 30 },

        // North corridor partitions (wide 74px+ doorways)
        { x: 56, y: 210, w: 68, h: 14 },
        { x: 200, y: 210, w: 120, h: 14 },
        { x: 394, y: 210, w: 26, h: 14 },
        { x: 540, y: 210, w: 70, h: 14 },
        { x: 684, y: 210, w: 102, h: 14 },
        { x: 860, y: 210, w: 44, h: 14 },

        // South corridor partitions
        { x: 56, y: 314, w: 80, h: 14 },
        { x: 212, y: 314, w: 152, h: 14 },
        { x: 440, y: 314, w: 186, h: 14 },
        { x: 760, y: 314, w: 48, h: 14 },
        { x: 880, y: 314, w: 24, h: 14 },

        // South wing vertical dividers
        { x: 294, y: 328, w: 16, h: 68 },
        { x: 294, y: 466, w: 16, h: 18 },
        { x: 610, y: 328, w: 16, h: 70 },
        { x: 610, y: 468, w: 16, h: 16 },
        { x: 760, y: 328, w: 16, h: 70 },
        { x: 760, y: 468, w: 16, h: 16 }
      ],
      blockedAreas: [
        { x: 538, y: 436, w: 72, h: 48, label: "BLOCKED" }
      ],
      exits: [
        { id: "EXIT-N", x: 420, y: 30, w: 120, h: 32, label: "EXIT", side: "north" },
        { id: "EXIT-W", x: 30, y: 220, w: 32, h: 100, label: "EXIT", side: "west" },
        { id: "EXIT-S", x: 640, y: 478, w: 120, h: 32, label: "EXIT", side: "south" }
      ],
      evacueeSpawns: [
        { id: "P1", label: "P1", role: "Nurse", color: "#38bdf8", x: 145, y: 125 },
        { id: "P2", label: "P2", role: "Patient", color: "#f59e0b", x: 345, y: 130 },
        { id: "P3", label: "P3", role: "Tech", color: "#a78bfa", x: 640, y: 125 },
        { id: "P4", label: "P4", role: "Doctor", color: "#2dd4bf", x: 825, y: 125 },
        { id: "P5", label: "P5", role: "Analyst", color: "#fb7185", x: 155, y: 405 },
        { id: "P6", label: "P6", role: "Surgeon", color: "#eab308", x: 380, y: 405 },
        { id: "P7", label: "P7", role: "Orderly", color: "#60a5fa", x: 565, y: 380 },
        { id: "P8", label: "P8", role: "Medic", color: "#34d399", x: 840, y: 405 }
      ],
      hazardConfig: {
        spreadInterval: 2.0,
        spreadPerStep: 2,
        maxCells: 52,
        smokeBlockThreshold: 0.45,
        smokeToFireTime: 4.5,
        patternShiftInterval: 9.0,
        seeds: [
          { x: 225, y: 268, type: "fire", pattern: "corridor" },
          { x: 705, y: 268, type: "smoke", pattern: "corridor" },
          { x: 465, y: 435, type: "fire", pattern: "radial" }
        ]
      },
      responderSpawn: { x: 480, y: 180 }
    },
    4: {
      id: 4,
      code: "LEVEL 4",
      name: "Sector D: High-Bay Logistics Wing",
      difficulty: "Hard",
      isTutorial: false,
      hasIntro: true,
      hazardBadgeLabel: "TEMP BLOCKS",
      introSummary: "Critical Evacuation: 10 occupants, 3 exits, simultaneous multi-wing hazards, and cyclic temporary blocked shutters.",
      timeLimit: 72,
      description: "Critical Evacuation: 10 occupants, 3 exits, simultaneous hazards, and temporary blocked corridor routes.",
      bounds: { x: 40, y: 40, w: 880, h: 460 },
      rooms: [
        { x: 56, y: 56, w: 170, h: 120, label: "LOADING NW", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 240, y: 56, w: 174, h: 120, label: "TURBINE N", tint: "rgba(245, 158, 11, 0.05)" },
        { x: 546, y: 56, w: 176, h: 120, label: "REACTOR E", tint: "rgba(167, 139, 250, 0.05)" },
        { x: 736, y: 56, w: 168, h: 120, label: "CARGO NE", tint: "rgba(251, 113, 133, 0.05)" },
        { x: 56, y: 346, w: 170, h: 138, label: "COOLING SW", tint: "rgba(45, 212, 191, 0.05)" },
        { x: 240, y: 346, w: 174, h: 138, label: "BATTERY BAY", tint: "rgba(234, 179, 8, 0.05)" },
        { x: 546, y: 346, w: 176, h: 138, label: "STAGING S", tint: "rgba(96, 165, 250, 0.05)" },
        { x: 736, y: 346, w: 168, h: 138, label: "EXIT BAY SE", tint: "rgba(34, 197, 94, 0.05)" }
      ],
      corridors: [
        { x: 428, y: 56, w: 104, h: 428, label: "CENTRAL SPINE" },
        { x: 56, y: 190, w: 848, h: 142, label: "MID CONCOURSE" }
      ],
      walls: [
        // Outer perimeter walls (West Exit y:78..168, North Exit x:430..530, East Exit y:372..462)
        { x: 40, y: 40, w: 390, h: 16 },
        { x: 530, y: 40, w: 390, h: 16 },
        { x: 40, y: 484, w: 880, h: 16 },
        { x: 40, y: 40, w: 16, h: 38 },
        { x: 40, y: 168, w: 16, h: 332 },
        { x: 904, y: 40, w: 16, h: 332 },
        { x: 904, y: 462, w: 16, h: 38 },

        // Upper tier divider (y=176)
        { x: 56, y: 176, w: 94, h: 14 },
        { x: 226, y: 176, w: 94, h: 14 },
        { x: 392, y: 176, w: 36, h: 14 },
        { x: 532, y: 176, w: 92, h: 14 },
        { x: 698, y: 176, w: 120, h: 14 },
        { x: 888, y: 176, w: 16, h: 14 },

        // Lower tier divider (y=332)
        { x: 56, y: 332, w: 74, h: 14 },
        { x: 204, y: 332, w: 106, h: 14 },
        { x: 384, y: 332, w: 44, h: 14 },
        { x: 532, y: 332, w: 94, h: 14 },
        { x: 700, y: 332, w: 104, h: 14 },
        { x: 878, y: 332, w: 26, h: 14 },

        // Column x=226
        { x: 226, y: 56, w: 14, h: 52 },
        { x: 226, y: 266, w: 14, h: 66 },
        { x: 226, y: 346, w: 14, h: 64 },

        // Column x=414 (Central Spine West)
        { x: 414, y: 56, w: 14, h: 56 },
        { x: 414, y: 266, w: 14, h: 66 },
        { x: 414, y: 420, w: 14, h: 64 },

        // Column x=532 (Central Spine East)
        { x: 532, y: 56, w: 14, h: 56 },
        { x: 532, y: 266, w: 14, h: 66 },
        { x: 532, y: 420, w: 14, h: 64 },

        // Column x=722
        { x: 722, y: 56, w: 14, h: 52 },
        { x: 722, y: 190, w: 14, h: 66 },
        { x: 722, y: 346, w: 14, h: 64 }
      ],
      blockedAreas: [
        { x: 248, y: 266, w: 70, h: 52, label: "BLOCKED" }
      ],
      tempBlockedRoutes: [
        { id: "GATE-A", x: 428, y: 112, w: 104, h: 18, label: "TEMP BLOCKED", cycle: 28, closedStart: 0, closedEnd: 12 },
        { id: "GATE-B", x: 722, y: 410, w: 14, h: 74, label: "TEMP BLOCKED", cycle: 28, closedStart: 9, closedEnd: 20 },
        { id: "GATE-C", x: 150, y: 176, w: 76, h: 14, label: "TEMP BLOCKED", cycle: 28, closedStart: 15, closedEnd: 25 }
      ],
      exits: [
        { id: "EXIT-W", x: 30, y: 78, w: 32, h: 90, label: "EXIT", side: "west" },
        { id: "EXIT-N", x: 430, y: 30, w: 100, h: 32, label: "EXIT", side: "north" },
        { id: "EXIT-E", x: 898, y: 372, w: 32, h: 90, label: "EXIT", side: "east" }
      ],
      evacueeSpawns: [
        { id: "P1", label: "P1", role: "Loader", color: "#38bdf8", x: 110, y: 115 },
        { id: "P2", label: "P2", role: "Tech", color: "#f59e0b", x: 325, y: 115 },
        { id: "P3", label: "P3", role: "Operator", color: "#a78bfa", x: 635, y: 115 },
        { id: "P4", label: "P4", role: "Clerk", color: "#2dd4bf", x: 825, y: 115 },
        { id: "P5", label: "P5", role: "Chief", color: "#fb7185", x: 130, y: 260 },
        { id: "P6", label: "P6", role: "Control", color: "#eab308", x: 480, y: 225 },
        { id: "P7", label: "P7", role: "Engineer", color: "#60a5fa", x: 635, y: 245 },
        { id: "P8", label: "P8", role: "Spotter", color: "#34d399", x: 825, y: 255 },
        { id: "P9", label: "P9", role: "Coolant", color: "#c084fc", x: 130, y: 415 },
        { id: "P10", label: "P10", role: "Lead", color: "#fb923c", x: 635, y: 415 }
      ],
      hazardConfig: {
        spreadInterval: 2.05,
        spreadPerStep: 2,
        maxCells: 52,
        smokeBlockThreshold: 0.45,
        smokeToFireTime: 4.5,
        patternShiftInterval: 11.0,
        seeds: [
          { x: 375, y: 265, type: "fire", pattern: "corridor" },
          { x: 480, y: 385, type: "smoke", pattern: "radial" },
          { x: 300, y: 385, type: "fire", pattern: "radial" },
          { x: 775, y: 305, type: "smoke", pattern: "corridor" }
        ]
      },
      responderSpawn: { x: 480, y: 225 }
    },
    5: {
      id: 5,
      code: "LEVEL 5",
      name: "Sector E: Command Bunker Overrun",
      difficulty: "Very Hard",
      isTutorial: false,
      hasIntro: true,
      hazardBadgeLabel: "DYNAMIC EXTREME",
      introSummary: "Final Emergency: 12 occupants across a fortified bunker with only 2 exits, simultaneous firefronts, and dynamically shifting danger areas.",
      timeLimit: 65,
      description: "Final Emergency: 12 occupants, only 2 opposite exits, multiple hazards, and dynamically shifting danger areas.",
      bounds: { x: 40, y: 40, w: 880, h: 460 },
      rooms: [
        { x: 56, y: 56, w: 200, h: 128, label: "NORTH AIRLOCK", tint: "rgba(34, 197, 94, 0.05)" },
        { x: 270, y: 56, w: 206, h: 128, label: "COMMAND N", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 490, y: 56, w: 206, h: 128, label: "SERVER CORE", tint: "rgba(245, 158, 11, 0.05)" },
        { x: 710, y: 56, w: 194, h: 128, label: "COMMS BAY", tint: "rgba(167, 139, 250, 0.05)" },
        { x: 56, y: 198, w: 200, h: 132, label: "WEST BUNKER", tint: "rgba(251, 113, 133, 0.05)" },
        { x: 270, y: 198, w: 206, h: 132, label: "TURBINE HUB", tint: "rgba(234, 179, 8, 0.05)" },
        { x: 490, y: 198, w: 206, h: 132, label: "CONDUIT BAY", tint: "rgba(45, 212, 191, 0.05)" },
        { x: 710, y: 198, w: 194, h: 132, label: "HAZMAT PREP", tint: "rgba(96, 165, 250, 0.05)" },
        { x: 56, y: 344, w: 200, h: 140, label: "MED POD", tint: "rgba(192, 132, 252, 0.05)" },
        { x: 270, y: 344, w: 206, h: 140, label: "VAULT WEST", tint: "rgba(251, 146, 60, 0.05)" },
        { x: 490, y: 344, w: 206, h: 140, label: "VAULT EAST", tint: "rgba(56, 189, 248, 0.05)" },
        { x: 710, y: 344, w: 194, h: 140, label: "DOCKING SE", tint: "rgba(34, 197, 94, 0.05)" }
      ],
      corridors: [],
      walls: [
        // Outer perimeter walls (ONLY 2 Exits: North-West 150..250 & South-East 380..480)
        { x: 40, y: 40, w: 110, h: 16 },
        { x: 250, y: 40, w: 670, h: 16 },
        { x: 40, y: 484, w: 880, h: 16 },
        { x: 40, y: 40, w: 16, h: 460 },
        { x: 904, y: 40, w: 16, h: 340 },
        { x: 904, y: 480, w: 16, h: 20 },

        // Horizontal Partition 1 (y=184)
        { x: 56, y: 184, w: 54, h: 14 },
        { x: 184, y: 184, w: 156, h: 14 },
        { x: 412, y: 184, w: 148, h: 14 },
        { x: 634, y: 184, w: 146, h: 14 },
        { x: 854, y: 184, w: 50, h: 14 },

        // Horizontal Partition 2 (y=330)
        { x: 56, y: 330, w: 130, h: 14 },
        { x: 256, y: 330, w: 140, h: 14 },
        { x: 470, y: 330, w: 140, h: 14 },
        { x: 684, y: 330, w: 110, h: 14 },
        { x: 868, y: 330, w: 36, h: 14 },

        // Vertical Divider 1 (x=256)
        { x: 256, y: 56, w: 14, h: 52 },
        { x: 256, y: 198, w: 14, h: 58 },
        { x: 256, y: 344, w: 14, h: 66 },

        // Vertical Divider 2 (x=476)
        { x: 476, y: 56, w: 14, h: 64 },
        { x: 476, y: 198, w: 14, h: 52 },
        { x: 476, y: 344, w: 14, h: 60 },

        // Vertical Divider 3 (x=696)
        { x: 696, y: 56, w: 14, h: 58 },
        { x: 696, y: 198, w: 14, h: 60 },
        { x: 696, y: 344, w: 14, h: 56 }
      ],
      blockedAreas: [
        { x: 56, y: 432, w: 72, h: 52, label: "BLOCKED" },
        { x: 832, y: 56, w: 72, h: 52, label: "BLOCKED" }
      ],
      exits: [
        { id: "EXIT-N", x: 150, y: 30, w: 100, h: 32, label: "EXIT", side: "north" },
        { id: "EXIT-E", x: 898, y: 380, w: 32, h: 100, label: "EXIT", side: "east" }
      ],
      evacueeSpawns: [
        { id: "P1", label: "P1", role: "Commander", color: "#38bdf8", x: 105, y: 115 },
        { id: "P2", label: "P2", role: "Tactical", color: "#f59e0b", x: 330, y: 115 },
        { id: "P3", label: "P3", role: "SysAdmin", color: "#a78bfa", x: 585, y: 115 },
        { id: "P4", label: "P4", role: "Comms", color: "#2dd4bf", x: 765, y: 120 },
        { id: "P5", label: "P5", role: "Scout", color: "#fb7185", x: 135, y: 260 },
        { id: "P6", label: "P6", role: "Engineer", color: "#eab308", x: 345, y: 260 },
        { id: "P7", label: "P7", role: "Specialist", color: "#60a5fa", x: 585, y: 260 },
        { id: "P8", label: "P8", role: "Hazmat", color: "#34d399", x: 810, y: 260 },
        { id: "P9", label: "P9", role: "Medic", color: "#c084fc", x: 175, y: 405 },
        { id: "P10", label: "P10", role: "Guard", color: "#fb923c", x: 375, y: 410 },
        { id: "P11", label: "P11", role: "Security", color: "#f472b6", x: 585, y: 415 },
        { id: "P12", label: "P12", role: "Pilot", color: "#22d3ee", x: 785, y: 425 }
      ],
      hazardConfig: {
        spreadInterval: 1.55,
        spreadPerStep: 2,
        maxCells: 68,
        smokeBlockThreshold: 0.42,
        smokeToFireTime: 3.6,
        patternShiftInterval: 6.0,
        seeds: [
          { x: 195, y: 260, type: "fire", pattern: "corridor" },
          { x: 435, y: 115, type: "fire", pattern: "corridor" },
          { x: 525, y: 305, type: "smoke", pattern: "radial" },
          { x: 750, y: 215, type: "fire", pattern: "corridor" }
        ],
        dynamicDangerZones: [
          { id: "DYN-N", x: 345, y: 176, w: 62, h: 42, label: "FLASHPOINT", cycle: 24, warnDuration: 2.5, activeStart: 4, activeEnd: 14 },
          { id: "DYN-C", x: 472, y: 256, w: 46, h: 64, label: "VENT FLARE", cycle: 24, warnDuration: 2.5, activeStart: 10, activeEnd: 20 },
          { id: "DYN-S", x: 618, y: 326, w: 62, h: 42, label: "FLASHPOINT", cycle: 24, warnDuration: 2.5, activeStart: 16, activeEnd: 24 }
        ]
      },
      responderSpawn: { x: 105, y: 115 }
    }
  };

  function pointInRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  class LevelManager {
    constructor() {
      this.currentLevelId = 1;
      this.elapsedTime = 0;
      this.progress = this.loadProgress();
      this.blueprintCache = new Map();
    }

    setElapsedTime(elapsedSeconds) {
      this.elapsedTime = Math.max(0, Number(elapsedSeconds) || 0);
    }

    getElapsedTime() {
      return this.elapsedTime;
    }

    getCampaignSummary() {
      const levels = this.getAllLevels();
      let completedCount = 0;
      let totalBestScore = 0;
      levels.forEach((lvl) => {
        if (this.isLevelCompleted(lvl.id)) {
          completedCount++;
        }
        totalBestScore += this.getBestScore(lvl.id);
      });
      return {
        totalLevels: levels.length,
        completedCount,
        totalBestScore,
        allCompleted: completedCount === levels.length
      };
    }

    getDefaultProgress() {
      return {
        unlockedLevels: [1],
        completedLevels: [],
        bestScores: {}
      };
    }

    loadProgress() {
      const fallback = this.getDefaultProgress();
      try {
        if (!global.localStorage) {
          return fallback;
        }
        const raw = global.localStorage.getItem(PROGRESS_STORAGE_KEY);
        if (!raw) {
          return fallback;
        }
        const parsed = JSON.parse(raw);
        const unlocked = Array.isArray(parsed.unlockedLevels)
          ? Array.from(new Set([1].concat(parsed.unlockedLevels.map(Number).filter((id) => Boolean(LEVELS[id])))))
          : [1];
        const completed = Array.isArray(parsed.completedLevels)
          ? Array.from(new Set(parsed.completedLevels.map(Number).filter((id) => Boolean(LEVELS[id]))))
          : [];
        const bestScores = parsed.bestScores && typeof parsed.bestScores === "object"
          ? parsed.bestScores
          : {};
        return {
          unlockedLevels: unlocked,
          completedLevels: completed,
          bestScores: bestScores
        };
      } catch (err) {
        return fallback;
      }
    }

    saveProgress() {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(this.progress));
        }
      } catch (err) {
        // Ignore storage quota or private-mode access errors gracefully
      }
    }

    getProgress() {
      return {
        unlockedLevels: this.progress.unlockedLevels.slice(),
        completedLevels: this.progress.completedLevels.slice(),
        bestScores: Object.assign({}, this.progress.bestScores)
      };
    }

    isLevelUnlocked(levelId) {
      const id = Number(levelId);
      return this.progress.unlockedLevels.includes(id);
    }

    isLevelCompleted(levelId) {
      const id = Number(levelId);
      return this.progress.completedLevels.includes(id);
    }

    getBestScore(levelId) {
      const id = Number(levelId);
      return Number(this.progress.bestScores[id]) || 0;
    }

    unlockLevel(levelId) {
      const id = Number(levelId);
      if (!LEVELS[id]) {
        return false;
      }
      if (!this.progress.unlockedLevels.includes(id)) {
        this.progress.unlockedLevels.push(id);
        this.saveProgress();
        return true;
      }
      return false;
    }

    recordCompletion(levelId, score) {
      const id = Number(levelId);
      if (!LEVELS[id]) {
        return;
      }
      if (!this.progress.completedLevels.includes(id)) {
        this.progress.completedLevels.push(id);
      }
      const prevBest = this.getBestScore(id);
      if (typeof score === "number" && score > prevBest) {
        this.progress.bestScores[id] = score;
      }
      if (LEVELS[id + 1]) {
        this.unlockLevel(id + 1);
      }
      this.saveProgress();
    }

    resetProgress() {
      this.progress = this.getDefaultProgress();
      if (!this.isLevelUnlocked(this.currentLevelId)) {
        this.currentLevelId = 1;
      }
      this.saveProgress();
      return this.getProgress();
    }

    getLogicalSize() {
      return { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT };
    }

    getAllLevels() {
      return Object.values(LEVELS);
    }

    getLevel(levelId) {
      return LEVELS[levelId] || LEVELS[1];
    }

    setCurrentLevel(levelId, options) {
      const opts = Object.assign({ enforceLock: true }, options);
      const target = this.getLevel(levelId);
      if (opts.enforceLock && !this.isLevelUnlocked(target.id)) {
        return null;
      }
      this.currentLevelId = target.id;
      this.elapsedTime = 0;
      return target;
    }

    getCurrentLevel() {
      return this.getLevel(this.currentLevelId);
    }

    getTemporaryRouteStates(level, optionalElapsed) {
      if (!level || !Array.isArray(level.tempBlockedRoutes) || level.tempBlockedRoutes.length === 0) {
        return [];
      }
      const elapsed = typeof optionalElapsed === "number" ? optionalElapsed : this.elapsedTime;
      return level.tempBlockedRoutes.map((route) => {
        const cycle = route.cycle && route.cycle > 0 ? route.cycle : 30;
        const t = elapsed % cycle;
        const closedStart = typeof route.closedStart === "number" ? route.closedStart : 0;
        const closedEnd = typeof route.closedEnd === "number" ? route.closedEnd : cycle / 2;
        const isClosed = closedStart <= closedEnd
          ? (t >= closedStart && t < closedEnd)
          : (t >= closedStart || t < closedEnd);

        let secondsUntilChange = 0;
        if (isClosed) {
          secondsUntilChange = t < closedEnd ? (closedEnd - t) : (cycle - t + closedEnd);
        } else {
          secondsUntilChange = t < closedStart ? (closedStart - t) : (cycle - t + closedStart);
        }

        const isClosingSoon = !isClosed && secondsUntilChange <= 3.0;
        return {
          id: route.id,
          x: route.x,
          y: route.y,
          w: route.w,
          h: route.h,
          label: route.label || "TEMP BLOCKED",
          isClosed,
          isClosingSoon,
          secondsUntilChange
        };
      });
    }

    getActiveTemporaryBlocks(level, optionalElapsed) {
      return this.getTemporaryRouteStates(level, optionalElapsed).filter((r) => r.isClosed);
    }

    getObstacles(level, includeTemporary) {
      const walls = Array.isArray(level.walls) ? level.walls : [];
      const blocked = Array.isArray(level.blockedAreas) ? level.blockedAreas : [];
      const staticAll = walls.concat(blocked);
      if (includeTemporary === true || typeof includeTemporary === "number") {
        const temp = this.getActiveTemporaryBlocks(
          level,
          typeof includeTemporary === "number" ? includeTemporary : this.elapsedTime
        );
        return staticAll.concat(temp);
      }
      return staticAll;
    }

    getExitAtPoint(level, x, y, pad) {
      const exits = Array.isArray(level.exits) ? level.exits : [];
      const margin = typeof pad === "number" ? pad : 6;
      for (let i = 0; i < exits.length; i++) {
        const ex = exits[i];
        // Slight padding makes clicking/tapping exit edges effortless
        if (pointInRect(x, y, { x: ex.x - margin, y: ex.y - margin, w: ex.w + margin * 2, h: ex.h + margin * 2 })) {
          return ex;
        }
      }
      return null;
    }

    isPointBlocked(level, x, y, optionalElapsed) {
      if (this.getExitAtPoint(level, x, y)) {
        return false;
      }

      const b = level.bounds || { x: 40, y: 40, w: 880, h: 460 };
      if (x < b.x + 16 || x > b.x + b.w - 16 || y < b.y + 16 || y > b.y + b.h - 16) {
        return true;
      }

      const obstacles = this.getObstacles(
        level,
        typeof optionalElapsed === "number" ? optionalElapsed : true
      );
      for (let i = 0; i < obstacles.length; i++) {
        if (pointInRect(x, y, obstacles[i])) {
          return true;
        }
      }
      return false;
    }

    drawTemporaryBlockedRoutes(ctx, level, optionalElapsed, pulsePhase) {
      const routes = this.getTemporaryRouteStates(level, optionalElapsed);
      if (routes.length === 0) {
        return;
      }

      const pulse = 0.55 + 0.35 * Math.sin((pulsePhase || 0) * 2.5);
      routes.forEach((route) => {
        ctx.save();
        if (route.isClosed) {
          ctx.fillStyle = `rgba(245, 158, 11, ${(0.24 + 0.1 * pulse).toFixed(2)})`;
          ctx.fillRect(route.x, route.y, route.w, route.h);

          ctx.beginPath();
          ctx.rect(route.x, route.y, route.w, route.h);
          ctx.clip();
          ctx.strokeStyle = "rgba(251, 191, 36, 0.52)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let d = -route.h; d < route.w + route.h; d += 10) {
            ctx.moveTo(route.x + d, route.y);
            ctx.lineTo(route.x + d - route.h, route.y + route.h);
          }
          ctx.stroke();
          ctx.restore();

          ctx.save();
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 2;
          ctx.strokeRect(route.x + 0.5, route.y + 0.5, route.w - 1, route.h - 1);

          const badgeText = `TEMP BLOCKED ${Math.ceil(route.secondsUntilChange)}s`;
          const cx = route.x + route.w / 2;
          const cy = route.y + route.h / 2;
          const bw = badgeText.length * 6.2 + 12;
          ctx.fillStyle = "rgba(12, 15, 19, 0.9)";
          ctx.fillRect(cx - bw / 2, cy - 8, bw, 16);
          ctx.strokeStyle = "rgba(245, 158, 11, 0.85)";
          ctx.lineWidth = 1;
          ctx.strokeRect(cx - bw / 2, cy - 8, bw, 16);
          ctx.fillStyle = "#fde68a";
          ctx.font = "700 9px Consolas, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(badgeText, cx, cy);
        } else {
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = route.isClosingSoon
            ? `rgba(245, 158, 11, ${pulse.toFixed(2)})`
            : "rgba(34, 197, 94, 0.48)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(route.x + 1, route.y + 1, route.w - 2, route.h - 2);
          ctx.setLineDash([]);

          const statusText = route.isClosingSoon
            ? `CLOSING ${Math.ceil(route.secondsUntilChange)}s`
            : `OPEN ${Math.ceil(route.secondsUntilChange)}s`;
          const cx = route.x + route.w / 2;
          const cy = route.y + route.h / 2;
          const bw = statusText.length * 6 + 10;
          ctx.fillStyle = "rgba(12, 15, 19, 0.78)";
          ctx.fillRect(cx - bw / 2, cy - 7, bw, 14);
          ctx.fillStyle = route.isClosingSoon ? "#fbbf24" : "#86efac";
          ctx.font = "700 8px Consolas, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(statusText, cx, cy);
        }
        ctx.restore();
      });
    }

    /**
     * Draws the static floorplan base layers (floor, grid, corridors, rooms, blocked zones, walls)
     * in logical 960x540 space.
     */
    drawStaticBlueprintLayer(ctx, level, opts) {
      // Dark charcoal outer background
      ctx.fillStyle = "#101419";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Subtle architectural blueprint grid
      if (opts.showGrid) {
        ctx.strokeStyle = "rgba(148, 163, 184, 0.07)";
        ctx.lineWidth = 1;
        const gridStep = 40;
        ctx.beginPath();
        for (let x = gridStep; x < LOGICAL_WIDTH; x += gridStep) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, LOGICAL_HEIGHT);
        }
        for (let y = gridStep; y < LOGICAL_HEIGHT; y += gridStep) {
          ctx.moveTo(0, y);
          ctx.lineTo(LOGICAL_WIDTH, y);
        }
        ctx.stroke();
      }

      // Base interior floor slab
      ctx.fillStyle = "#161c24";
      ctx.fillRect(48, 48, LOGICAL_WIDTH - 96, LOGICAL_HEIGHT - 96);

      // Corridors (slightly lighter slate pathing with subtle tactical centerline)
      if (Array.isArray(level.corridors)) {
        level.corridors.forEach((corridor) => {
          ctx.fillStyle = "rgba(148, 163, 184, 0.06)";
          ctx.fillRect(corridor.x, corridor.y, corridor.w, corridor.h);

          ctx.save();
          ctx.strokeStyle = "rgba(148, 163, 184, 0.09)";
          ctx.lineWidth = 1;
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          if (corridor.w >= corridor.h) {
            const midY = corridor.y + corridor.h / 2;
            ctx.moveTo(corridor.x + 12, midY);
            ctx.lineTo(corridor.x + corridor.w - 12, midY);
          } else {
            const midX = corridor.x + corridor.w / 2;
            ctx.moveTo(midX, corridor.y + 12);
            ctx.lineTo(midX, corridor.y + corridor.h - 12);
          }
          ctx.stroke();
          ctx.restore();

          if (opts.showLabels) {
            ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
            ctx.font = "700 11px Consolas, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(
              corridor.label,
              corridor.x + corridor.w / 2,
              corridor.y + corridor.h / 2
            );
          }
        });
      }

      // Named rooms with crisp inset blueprint framing
      if (Array.isArray(level.rooms)) {
        level.rooms.forEach((room) => {
          ctx.fillStyle = room.tint || "rgba(148, 163, 184, 0.04)";
          ctx.fillRect(room.x, room.y, room.w, room.h);
          ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
          ctx.lineWidth = 1;
          ctx.strokeRect(room.x + 1.5, room.y + 1.5, Math.max(0, room.w - 3), Math.max(0, room.h - 3));

          if (opts.showLabels) {
            ctx.fillStyle = "rgba(203, 213, 225, 0.45)";
            ctx.font = "700 11px Consolas, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(room.label, room.x + room.w / 2, room.y + 20);
          }
        });
      }

      // Static blocked utility areas (impassable non-hazard zones)
      if (Array.isArray(level.blockedAreas)) {
        level.blockedAreas.forEach((area) => {
          ctx.save();
          ctx.fillStyle = "rgba(230, 57, 70, 0.14)";
          ctx.fillRect(area.x, area.y, area.w, area.h);

          ctx.beginPath();
          ctx.rect(area.x, area.y, area.w, area.h);
          ctx.clip();
          ctx.strokeStyle = "rgba(230, 57, 70, 0.32)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let d = -area.h; d < area.w + area.h; d += 10) {
            ctx.moveTo(area.x + d, area.y);
            ctx.lineTo(area.x + d - area.h, area.y + area.h);
          }
          ctx.stroke();
          ctx.restore();

          ctx.save();
          ctx.strokeStyle = "rgba(230, 57, 70, 0.65)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(area.x + 0.5, area.y + 0.5, area.w - 1, area.h - 1);
          if (opts.showLabels) {
            ctx.fillStyle = "#fca5a5";
            ctx.font = "700 9px Consolas, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(area.label || "BLOCKED", area.x + area.w / 2, area.y + area.h / 2);
          }
          ctx.restore();
        });
      }

      // Structural walls with subtle drop shadow & crisp metallic bevel
      level.walls.forEach((wall) => {
        ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
        ctx.fillRect(wall.x + 2, wall.y + 2, wall.w, wall.h);
        ctx.fillStyle = "#3f4c5e";
        ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
        ctx.fillStyle = "#52637a";
        ctx.fillRect(wall.x + 2, wall.y + 2, Math.max(0, wall.w - 4), Math.max(0, wall.h - 4));
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1;
        ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
      });
    }

    /**
     * Retrieves or builds the cached offscreen static blueprint layer for fast 60fps rendering.
     */
    getStaticBlueprintCanvas(level, scaleX, scaleY, opts) {
      if (typeof document === "undefined" || typeof document.createElement !== "function") {
        return null;
      }
      const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
      const pixelW = Math.max(1, Math.round(LOGICAL_WIDTH * scaleX * dpr));
      const pixelH = Math.max(1, Math.round(LOGICAL_HEIGHT * scaleY * dpr));
      const cacheKey = `${level.id}:${opts.showGrid ? 1 : 0}:${opts.showLabels ? 1 : 0}:${pixelW}x${pixelH}`;

      let cached = this.blueprintCache.get(cacheKey);
      if (!cached) {
        try {
          const off = document.createElement("canvas");
          off.width = pixelW;
          off.height = pixelH;
          const offCtx = off.getContext("2d");
          if (!offCtx) {
            return null;
          }
          offCtx.setTransform(scaleX * dpr, 0, 0, scaleY * dpr, 0, 0);
          this.drawStaticBlueprintLayer(offCtx, level, opts);
          cached = off;
          this.blueprintCache.set(cacheKey, cached);
        } catch (err) {
          return null;
        }
      }
      return cached;
    }

    /**
     * Renders the single-screen architectural floorplan onto any 2D canvas context.
     * Scales smoothly from 960x540 logical units to the target width/height.
     */
    renderBlueprint(ctx, levelId, targetWidth, targetHeight, options) {
      const level = this.getLevel(levelId);
      const opts = Object.assign(
        { showGrid: true, showLabels: true, pulsePhase: 0, highlightedExitIds: null },
        options
      );

      const scaleX = targetWidth / LOGICAL_WIDTH;
      const scaleY = targetHeight / LOGICAL_HEIGHT;

      ctx.save();
      ctx.scale(scaleX, scaleY);

      const cachedStatic = this.getStaticBlueprintCanvas(level, scaleX, scaleY, opts);
      if (cachedStatic) {
        ctx.drawImage(cachedStatic, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      } else {
        this.drawStaticBlueprintLayer(ctx, level, opts);
      }

      // Safety Green Exits with clear beacon indicators
      const glow = 0.18 + 0.12 * Math.sin(opts.pulsePhase || 0);
      level.exits.forEach((exit) => {
        const isHighlighted =
          Array.isArray(opts.highlightedExitIds) && opts.highlightedExitIds.includes(exit.id);

        ctx.save();

        // Outer green floor aura
        ctx.fillStyle = isHighlighted
          ? "rgba(74, 222, 128, 0.36)"
          : `rgba(34, 197, 94, ${glow.toFixed(2)})`;
        ctx.fillRect(exit.x - 6, exit.y - 6, exit.w + 12, exit.h + 12);

        // Exit pad
        ctx.fillStyle = isHighlighted ? "rgba(34, 197, 94, 0.48)" : "rgba(34, 197, 94, 0.34)";
        ctx.fillRect(exit.x, exit.y, exit.w, exit.h);

        ctx.strokeStyle = isHighlighted ? "#86efac" : "#22c55e";
        ctx.lineWidth = isHighlighted ? 3 : 2.5;
        ctx.strokeRect(exit.x, exit.y, exit.w, exit.h);

        if (opts.showLabels) {
          ctx.fillStyle = "#dcfce7";
          ctx.font = "700 11px Consolas, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(exit.label, exit.x + exit.w / 2, exit.y + exit.h / 2);

          // Animated safety-green directional chevrons pointing toward each exit
          const chevronShift = ((opts.pulsePhase || 0) * 4.5) % 10;
          const cx = exit.x + exit.w / 2;
          const cy = exit.y + exit.h / 2;
          ctx.strokeStyle = isHighlighted
            ? "rgba(134, 239, 172, 0.9)"
            : "rgba(74, 222, 128, 0.55)";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          if (exit.side === "west") {
            const ax = exit.x + exit.w + 14 - chevronShift * 0.5;
            ctx.moveTo(ax + 5, cy - 6);
            ctx.lineTo(ax, cy);
            ctx.lineTo(ax + 5, cy + 6);
          } else if (exit.side === "east") {
            const ax = exit.x - 14 + chevronShift * 0.5;
            ctx.moveTo(ax - 5, cy - 6);
            ctx.lineTo(ax, cy);
            ctx.lineTo(ax - 5, cy + 6);
          } else if (exit.side === "north") {
            const ay = exit.y + exit.h + 12 - chevronShift * 0.5;
            ctx.moveTo(cx - 6, ay + 5);
            ctx.lineTo(cx, ay);
            ctx.lineTo(cx + 6, ay + 5);
          } else if (exit.side === "south") {
            const ay = exit.y - 12 + chevronShift * 0.5;
            ctx.moveTo(cx - 6, ay - 5);
            ctx.lineTo(cx, ay);
            ctx.lineTo(cx + 6, ay - 5);
          }
          ctx.stroke();
        }

        ctx.restore();
      });

      ctx.restore();
    }
  }

  global.BuildingEvac = global.BuildingEvac || {};
  global.BuildingEvac.LevelManager = LevelManager;
  global.BuildingEvac.LEVEL_LOGICAL_SIZE = { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT };
})(window);
