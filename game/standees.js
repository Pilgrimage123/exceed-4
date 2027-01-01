// ============================================================
// FIGHTER STANDEES — Registry, Bidirectional Facing & Alpha-Matting
// ============================================================
// Extensible standee system for full-body arena fighters standing
// on the Shrine Courtyard stone pavement. Any fighter registered in
// FIGHTER_STANDEES renders as a grounded full-body standee capable of
// facing both left and right (via nativeFacing + automatic mirroring
// or optional dedicated srcLeft / srcRight artwork).

const FIGHTER_STANDEES = {
  ryu: {
    src: '/assets/standees/ryu_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4929,"footBottomRatio":0.9781,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2271,"h":0.56},"impactRel":{"dx":0.0271,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.02,
    aspectRatio: 896 / 1200,
    footOffsetPct: 2.3,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    combatStyle: 'ansatsuken_karate',
    verletZone: { anchorSocket: 'head', uMin: 0.08, uMax: 0.48, hMin: 0.78, hMax: 0.99, side: 'rear', maxOffsetPx: 14 },
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#38bdf8', secondary: '#e0f2fe', trailColor: '#38bdf8', crossupColor: '#4de6d1', boostRingColor: '#38bdf8', dustColor: '#94a3b8', rimColor: '#38bdf8', rimSecondary: '#e0f2fe' },
    frames: {
      idle: {
        src: '/assets/standees/ryu_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4929,"footBottomRatio":0.9781,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2271,"h":0.56},"impactRel":{"dx":0.0271,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.79 },
          rearHand: { normX: 0.54, h: 0.78 },
          leadFoot: { normX: 0.74, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.07 },
          chest: { normX: 0.48, h: 0.72 },
          head: { normX: 0.53, h: 0.90 },
        },
      },
      sweep_windup: {
        src: '/assets/standees/ryu_sweep_windup.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.523,"footBottomRatio":0.8641,"headTopRatio":0.1297,"muzzleRel":{"dx":0.197,"h":0.56},"impactRel":{"dx":-0.003,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.60, h: 0.25 },
          rearHand: { normX: 0.38, h: 0.66 },
          leadFoot: { normX: 0.85, h: 0.20 },
          rearFoot: { normX: 0.11, h: 0.18 },
          chest: { normX: 0.50, h: 0.63 },
          head: { normX: 0.62, h: 0.78 },
        },
      },
      sweep_active: {
        src: '/assets/standees/ryu_sweep.webp',
        heightScale: 0.70,
        calibration: {"width":1024,"height":576,"anchorXRatio":0.3916,"footBottomRatio":0.9635,"headTopRatio":0.0538,"muzzleRel":{"dx":0.3284,"h":0.56},"impactRel":{"dx":0.1284,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.59, h: 0.72 },
          rearHand: { normX: 0.14, h: 0.14 },
          leadFoot: { normX: 0.84, h: 0.08 },
          rearFoot: { normX: 0.33, h: 0.08 },
          chest: { normX: 0.41, h: 0.61 },
          head: { normX: 0.43, h: 0.84 },
        },
      },
      cross_windup: {
        src: '/assets/standees/ryu_cross_windup.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5546,"footBottomRatio":0.9844,"headTopRatio":0.0328,"muzzleRel":{"dx":0.1654,"h":0.56},"impactRel":{"dx":-0.0346,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.90, h: 0.58 },
          rearHand: { normX: 0.42, h: 0.60 },
          leadFoot: { normX: 0.74, h: 0.08 },
          rearFoot: { normX: 0.11, h: 0.07 },
          chest: { normX: 0.52, h: 0.69 },
          head: { normX: 0.66, h: 0.85 },
        },
      },
      cross_strike: {
        src: '/assets/standees/ryu_cross.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.4918,"footBottomRatio":0.9781,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2282,"h":0.56},"impactRel":{"dx":0.0282,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.92, h: 0.78 },
          rearHand: { normX: 0.49, h: 0.76 },
          leadFoot: { normX: 0.74, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.07 },
          chest: { normX: 0.48, h: 0.72 },
          head: { normX: 0.53, h: 0.90 },
        },
      },
      cross_retreat: {
        src: '/assets/standees/ryu_backdash.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5554,"footBottomRatio":0.9844,"headTopRatio":0.0219,"muzzleRel":{"dx":0.1646,"h":0.56},"impactRel":{"dx":-0.0354,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.69, h: 0.78 },
          rearHand: { normX: 0.52, h: 0.78 },
          leadFoot: { normX: 0.63, h: 0.22 },
          rearFoot: { normX: 0.12, h: 0.08 },
          chest: { normX: 0.51, h: 0.72 },
          head: { normX: 0.54, h: 0.90 },
        },
      },
      hadoken_windup: {
        src: '/assets/standees/ryu_hadoken_windup.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.4719,"footBottomRatio":0.9781,"headTopRatio":0.0844,"muzzleRel":{"dx":0.2481,"h":0.56},"impactRel":{"dx":0.0481,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.34, h: 0.56 },
          rearHand: { normX: 0.24, h: 0.63 },
          leadFoot: { normX: 0.76, h: 0.07 },
          rearFoot: { normX: 0.15, h: 0.06 },
          chest: { normX: 0.50, h: 0.68 },
          head: { normX: 0.59, h: 0.85 },
        },
      },
      hadoken_cast: {
        src: '/assets/standees/ryu_hadoken_cast.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5025,"footBottomRatio":0.9781,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2175,"h":0.56},"impactRel":{"dx":0.0175,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.881, h: 0.69 },
          rearHand: { normX: 0.897, h: 0.637 },
          leadFoot: { normX: 0.74, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.48, h: 0.72 },
          head: { normX: 0.54, h: 0.90 },
        },
      },
      metsu_charge: {
        src: '/assets/standees/ryu_metsu_charge.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5357,"footBottomRatio":0.9781,"headTopRatio":0.0219,"muzzleRel":{"dx":0.1843,"h":0.56},"impactRel":{"dx":-0.0157,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.818, h: 0.598 },
          rearHand: { normX: 0.801, h: 0.523 },
          leadFoot: { normX: 0.74, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.48, h: 0.70 },
          head: { normX: 0.55, h: 0.90 },
        },
      },
      shoryuken_rise: {
        src: '/assets/standees/ryu_shoryuken.webp',
        heightScale: 1.06,
        calibration: {"width":478,"height":640,"anchorXRatio":0.5332,"footBottomRatio":0.9938,"headTopRatio":0.0125,"muzzleRel":{"dx":0.1868,"h":0.56},"impactRel":{"dx":-0.0132,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.83, h: 0.94 },
          rearHand: { normX: 0.48, h: 0.71 },
          leadFoot: { normX: 0.53, h: 0.25 },
          rearFoot: { normX: 0.14, h: 0.04 },
          chest: { normX: 0.50, h: 0.69 },
          head: { normX: 0.57, h: 0.82 },
        },
      },
      side_kick: {
        src: '/assets/standees/ryu_side_kick.webp',
        heightScale: 0.76,
        calibration: {"width":1024,"height":572,"anchorXRatio":0.49,"footBottomRatio":0.8881,"headTopRatio":0.0822,"muzzleRel":{"dx":0.23,"h":0.56},"impactRel":{"dx":0.03,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.53, h: 0.62 },
          rearHand: { normX: 0.33, h: 0.61 },
          leadFoot: { normX: 0.84, h: 0.54 },
          rearFoot: { normX: 0.54, h: 0.19 },
          chest: { normX: 0.39, h: 0.64 },
          head: { normX: 0.37, h: 0.81 },
        },
      },
    },
  },
  ken: {
    src: '/assets/standees/ken_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4828,"footBottomRatio":0.9875,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2372,"h":0.56},"impactRel":{"dx":0.0372,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.02,
    aspectRatio: 896 / 1200,
    footOffsetPct: 1.25,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#fbbf24', trailColor: '#ff5f38', crossupColor: '#f97316', boostRingColor: '#ff5f38', dustColor: '#d6b899', rimColor: '#ff4d2e', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/ken_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4828,"footBottomRatio":0.9875,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2372,"h":0.56},"impactRel":{"dx":0.0372,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.82, h: 0.81 },
          rearHand: { normX: 0.31, h: 0.59 },
          leadFoot: { normX: 0.81, h: 0.07 },
          rearFoot: { normX: 0.13, h: 0.07 },
          chest: { normX: 0.49, h: 0.73 },
          head: { normX: 0.50, h: 0.89 },
        },
      },
      sweep_windup: {
        src: '/assets/standees/ken_sweep_windup.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.512,"footBottomRatio":0.8844,"headTopRatio":0.1563,"muzzleRel":{"dx":0.208,"h":0.56},"impactRel":{"dx":0.008,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.66, h: 0.19 },
          rearHand: { normX: 0.23, h: 0.66 },
          leadFoot: { normX: 0.864, h: 0.185 },
          rearFoot: { normX: 0.09, h: 0.16 },
          chest: { normX: 0.52, h: 0.64 },
          head: { normX: 0.73, h: 0.74 },
        },
      },
      sweep_active: {
        src: '/assets/standees/ken_sweep.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.3745,"footBottomRatio":0.7937,"headTopRatio":0.1984,"muzzleRel":{"dx":0.3455,"h":0.56},"impactRel":{"dx":0.1455,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.35, h: 0.73 },
          rearHand: { normX: 0.10, h: 0.27 },
          leadFoot: { normX: 0.90, h: 0.74 },
          rearFoot: { normX: 0.49, h: 0.28 },
          chest: { normX: 0.32, h: 0.63 },
          head: { normX: 0.18, h: 0.73 },
        },
      },
      sweep_flare: {
        src: '/assets/standees/ken_sweep_flare.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5963,"footBottomRatio":0.9203,"headTopRatio":0.1531,"muzzleRel":{"dx":0.1237,"h":0.56},"impactRel":{"dx":-0.0763,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.58, h: 0.16 },
          rearHand: { normX: 0.58, h: 0.81 },
          leadFoot: { normX: 0.86, h: 0.20 },
          rearFoot: { normX: 0.10, h: 0.26 },
          chest: { normX: 0.55, h: 0.57 },
          head: { normX: 0.71, h: 0.66 },
        },
      },
      cross_windup: {
        src: '/assets/standees/ken_cross_windup.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5071,"footBottomRatio":0.9781,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2129,"h":0.56},"impactRel":{"dx":0.0129,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.83, h: 0.54 },
          rearHand: { normX: 0.20, h: 0.52 },
          leadFoot: { normX: 0.82, h: 0.08 },
          rearFoot: { normX: 0.14, h: 0.07 },
          chest: { normX: 0.49, h: 0.70 },
          head: { normX: 0.50, h: 0.89 },
        },
      },
      cross_strike: {
        src: '/assets/standees/ken_cross.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5045,"footBottomRatio":0.9781,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2155,"h":0.56},"impactRel":{"dx":0.0155,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.90, h: 0.79 },
          rearHand: { normX: 0.59, h: 0.82 },
          leadFoot: { normX: 0.81, h: 0.07 },
          rearFoot: { normX: 0.13, h: 0.07 },
          chest: { normX: 0.49, h: 0.73 },
          head: { normX: 0.50, h: 0.89 },
        },
      },
      cross_retreat: {
        src: '/assets/standees/ken_backflip.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5093,"footBottomRatio":0.8203,"headTopRatio":0.2078,"muzzleRel":{"dx":0.2107,"h":0.56},"impactRel":{"dx":0.0107,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.53, h: 0.61 },
          rearHand: { normX: 0.41, h: 0.35 },
          leadFoot: { normX: 0.20, h: 0.49 },
          rearFoot: { normX: 0.24, h: 0.52 },
          chest: { normX: 0.58, h: 0.45 },
          head: { normX: 0.54, h: 0.25 },
        },
      },
      hadoken_windup: {
        src: '/assets/standees/ken_hadoken_windup.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4797,"footBottomRatio":0.9875,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2403,"h":0.56},"impactRel":{"dx":0.0403,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.30, h: 0.55 },
          rearHand: { normX: 0.24, h: 0.61 },
          leadFoot: { normX: 0.82, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.46, h: 0.72 },
          head: { normX: 0.52, h: 0.90 },
        },
      },
      hadoken_cast: {
        src: '/assets/standees/ken_hadoken_cast.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5159,"footBottomRatio":0.9875,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2041,"h":0.56},"impactRel":{"dx":0.0041,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.912, h: 0.714 },
          rearHand: { normX: 0.899, h: 0.646 },
          leadFoot: { normX: 0.82, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.46, h: 0.72 },
          head: { normX: 0.51, h: 0.90 },
        },
      },
    },
  },
  cammy: {
    src: '/assets/standees/cammy_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4792,"footBottomRatio":0.9906,"headTopRatio":0.0109,"muzzleRel":{"dx":0.2408,"h":0.56},"impactRel":{"dx":0.0408,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.94,
    aspectRatio: 478 / 640,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#10b981', secondary: '#ff2a4b', trailColor: '#10b981', crossupColor: '#10b981', boostRingColor: '#10b981', dustColor: '#34d399', rimColor: '#10b981', rimSecondary: '#6ee7b7' },
    frames: {
      idle: {
        src: '/assets/standees/cammy_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4792,"footBottomRatio":0.9906,"headTopRatio":0.0109,"muzzleRel":{"dx":0.2408,"h":0.56},"impactRel":{"dx":0.0408,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.87, h: 0.80 },
          rearHand: { normX: 0.55, h: 0.79 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.70 },
          head: { normX: 0.56, h: 0.89 },
        },
      },
    },
  },
  zangief: {
    src: '/assets/standees/zangief_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5012,"footBottomRatio":0.9875,"headTopRatio":0.0172,"muzzleRel":{"dx":0.2188,"h":0.56},"impactRel":{"dx":0.0188,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.24,
    aspectRatio: 896 / 1200,
    footOffsetPct: 1.25,
    footCenterPct: 50,
    shadowWidthPct: 92,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ef4444', secondary: '#fde047', trailColor: '#ef4444', crossupColor: '#ef4444', boostRingColor: '#ef4444', dustColor: '#a8a29e', rimColor: '#ef4444', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/zangief_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5012,"footBottomRatio":0.9875,"headTopRatio":0.0172,"muzzleRel":{"dx":0.2188,"h":0.56},"impactRel":{"dx":0.0188,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.49 },
          rearHand: { normX: 0.30, h: 0.47 },
          leadFoot: { normX: 0.77, h: 0.06 },
          rearFoot: { normX: 0.19, h: 0.05 },
          chest: { normX: 0.54, h: 0.70 },
          head: { normX: 0.58, h: 0.90 },
        },
      },
    },
  },
  axbattler: {
    src: '/assets/standees/axbattler_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5233,"footBottomRatio":0.9844,"headTopRatio":0.0297,"muzzleRel":{"dx":0.1967,"h":0.56},"impactRel":{"dx":-0.0033,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.04,
    aspectRatio: 896 / 1200,
    footOffsetPct: 1.7,
    footCenterPct: 50,
    shadowWidthPct: 82,
    matteMode: 'none',
    combatStyle: 'two_hand_broadsword',
    weaponRig: { pommelSocket: 'weaponPommel', gripSocket: 'weaponGrip', tipSocket: 'weaponTip', radiusUv: 0.17 },
    verletZone: { anchorSocket: 'head', uMin: 0.28, uMax: 0.72, hMin: 0.74, hMax: 0.96, side: 'rear', maxOffsetPx: 10 },
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f59e0b', secondary: '#fcd34d', trailColor: '#f59e0b', crossupColor: '#f59e0b', boostRingColor: '#f59e0b', dustColor: '#c29b6e', rimColor: '#f59e0b', rimSecondary: '#fcd34d' },
    frames: {
      idle: {
        src: '/assets/standees/axbattler_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5233,"footBottomRatio":0.9844,"headTopRatio":0.0297,"muzzleRel":{"dx":0.1967,"h":0.56},"impactRel":{"dx":-0.0033,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.67, h: 0.56 },
          rearHand: { normX: 0.63, h: 0.51 },
          weaponPommel: { normX: 0.60, h: 0.47 },
          weaponGrip: { normX: 0.67, h: 0.55 },
          weaponTip: { normX: 0.96, h: 0.90 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.54, h: 0.72 },
          head: { normX: 0.56, h: 0.89 },
        },
      },
      coil_low: {
        src: '/assets/standees/axbattler_coil_low.webp',
        heightScale: 0.94,
        calibration: {"width":478,"height":640,"anchorXRatio":0.5211,"footBottomRatio":0.9828,"headTopRatio":0.0266,"muzzleRel":{"dx":0.1989,"h":0.56},"impactRel":{"dx":-0.0011,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.83, h: 0.80 },
          rearHand: { normX: 0.90, h: 0.79 },
          weaponPommel: { normX: 0.95, h: 0.78 },
          weaponGrip: { normX: 0.85, h: 0.80 },
          weaponTip: { normX: 0.18, h: 0.95 },
          leadFoot: { normX: 0.74, h: 0.08 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.56, h: 0.68 },
          head: { normX: 0.68, h: 0.80 },
        },
      },
      strike_extend: {
        src: '/assets/standees/axbattler_strike_extend.webp',
        heightScale: 0.86,
        calibration: {"width":1024,"height":572,"anchorXRatio":0.4144,"footBottomRatio":0.9615,"headTopRatio":0.0752,"muzzleRel":{"dx":0.3056,"h":0.56},"impactRel":{"dx":0.1056,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.65, h: 0.65 },
          rearHand: { normX: 0.60, h: 0.65 },
          weaponPommel: { normX: 0.61, h: 0.65 },
          weaponGrip: { normX: 0.65, h: 0.65 },
          weaponTip: { normX: 0.93, h: 0.68 },
          leadFoot: { normX: 0.34, h: 0.18 },
          rearFoot: { normX: 0.07, h: 0.09 },
          chest: { normX: 0.42, h: 0.69 },
          head: { normX: 0.48, h: 0.83 },
        },
      },
      recoil_guard: {
        src: '/assets/standees/axbattler_recoil_guard.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5193,"footBottomRatio":0.9828,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2007,"h":0.56},"impactRel":{"dx":0.0007,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.66, h: 0.57 },
          rearHand: { normX: 0.67, h: 0.51 },
          weaponPommel: { normX: 0.66, h: 0.46 },
          weaponGrip: { normX: 0.66, h: 0.56 },
          weaponTip: { normX: 0.68, h: 0.94 },
          leadFoot: { normX: 0.74, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.53, h: 0.72 },
          head: { normX: 0.56, h: 0.89 },
        },
      },
      spell_channel: {
        src: '/assets/standees/axbattler_spell_channel.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.488,"footBottomRatio":0.9672,"headTopRatio":0.0359,"muzzleRel":{"dx":0.232,"h":0.56},"impactRel":{"dx":0.032,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.78, h: 0.89 },
          rearHand: { normX: 0.32, h: 0.42 },
          weaponPommel: { normX: 0.36, h: 0.46 },
          weaponGrip: { normX: 0.32, h: 0.42 },
          weaponTip: { normX: 0.052, h: 0.16 },
          leadFoot: { normX: 0.76, h: 0.06 },
          rearFoot: { normX: 0.25, h: 0.05 },
          chest: { normX: 0.54, h: 0.66 },
          head: { normX: 0.54, h: 0.79 },
        },
      },
    },
  },
  tyris: {
    src: '/assets/standees/tyris_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5069,"footBottomRatio":0.9906,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2131,"h":0.56},"impactRel":{"dx":0.0131,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.99,
    aspectRatio: 896 / 1200,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    combatStyle: 'sword_and_sorcery',
    weaponRig: { pommelSocket: 'weaponPommel', gripSocket: 'weaponGrip', tipSocket: 'weaponTip', radiusUv: 0.16 },
    verletZone: { anchorSocket: 'head', uMin: 0.18, uMax: 0.52, hMin: 0.58, hMax: 0.92, side: 'rear', maxOffsetPx: 12 },
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#fb7185', trailColor: '#f97316', crossupColor: '#fb7185', boostRingColor: '#f97316', dustColor: '#d49a6a', rimColor: '#f97316', rimSecondary: '#fb7185' },
    frames: {
      idle: {
        src: '/assets/standees/tyris_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5069,"footBottomRatio":0.9906,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2131,"h":0.56},"impactRel":{"dx":0.0131,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.81, h: 0.54 },
          rearHand: { normX: 0.30, h: 0.54 },
          weaponPommel: { normX: 0.18, h: 0.49 },
          weaponGrip: { normX: 0.30, h: 0.54 },
          weaponTip: { normX: 0.91, h: 0.68 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.70 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
      coil_low: {
        src: '/assets/standees/tyris_coil_low.webp',
        heightScale: 0.86,
        calibration: {"width":480,"height":640,"anchorXRatio":0.5149,"footBottomRatio":0.9891,"headTopRatio":0.1766,"muzzleRel":{"dx":0.2051,"h":0.56},"impactRel":{"dx":0.0051,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.881, h: 0.437 },
          rearHand: { normX: 0.14, h: 0.55 },
          weaponPommel: { normX: 0.05, h: 0.574 },
          weaponGrip: { normX: 0.14, h: 0.55 },
          weaponTip: { normX: 0.63, h: 0.21 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.13, h: 0.05 },
          chest: { normX: 0.58, h: 0.62 },
          head: { normX: 0.70, h: 0.77 },
        },
      },
      strike_extend: {
        src: '/assets/standees/tyris_strike_extend.webp',
        heightScale: 0.84,
        calibration: {"width":1024,"height":576,"anchorXRatio":0.3655,"footBottomRatio":0.9653,"headTopRatio":0.0694,"muzzleRel":{"dx":0.3545,"h":0.56},"impactRel":{"dx":0.1545,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.214, h: 0.588 },
          rearHand: { normX: 0.64, h: 0.72 },
          weaponPommel: { normX: 0.58, h: 0.71 },
          weaponGrip: { normX: 0.64, h: 0.72 },
          weaponTip: { normX: 0.959, h: 0.724 },
          leadFoot: { normX: 0.49, h: 0.08 },
          rearFoot: { normX: 0.12, h: 0.07 },
          chest: { normX: 0.40, h: 0.68 },
          head: { normX: 0.44, h: 0.86 },
        },
      },
      recoil_guard: {
        src: '/assets/standees/tyris_recoil_guard.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.476,"footBottomRatio":0.9891,"headTopRatio":0.0359,"muzzleRel":{"dx":0.244,"h":0.56},"impactRel":{"dx":0.044,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.81, h: 0.71 },
          rearHand: { normX: 0.34, h: 0.54 },
          weaponPommel: { normX: 0.21, h: 0.47 },
          weaponGrip: { normX: 0.34, h: 0.54 },
          weaponTip: { normX: 0.848, h: 0.844 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.51, h: 0.70 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
      spell_channel: {
        src: '/assets/standees/tyris_spell_channel.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.485,"footBottomRatio":0.9812,"headTopRatio":0.0297,"muzzleRel":{"dx":0.235,"h":0.56},"impactRel":{"dx":0.035,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.89, h: 0.70 },
          rearHand: { normX: 0.18, h: 0.74 },
          weaponPommel: { normX: 0.09, h: 0.731 },
          weaponGrip: { normX: 0.18, h: 0.74 },
          weaponTip: { normX: 0.67, h: 0.96 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.50, h: 0.70 },
          head: { normX: 0.53, h: 0.845 },
        },
      },
    },
  },
  gilius: {
    src: '/assets/standees/gilius_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4792,"footBottomRatio":0.9812,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2408,"h":0.56},"impactRel":{"dx":0.0408,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.90,
    aspectRatio: 896 / 1200,
    footOffsetPct: 1.8,
    footCenterPct: 50,
    shadowWidthPct: 86,
    matteMode: 'none',
    combatStyle: 'two_hand_battle_axe',
    weaponRig: { pommelSocket: 'weaponPommel', gripSocket: 'weaponGrip', tipSocket: 'weaponTip', radiusUv: 0.19 },
    verletZone: { anchorSocket: 'head', uMin: 0.22, uMax: 0.54, hMin: 0.54, hMax: 0.86, side: 'rear', maxOffsetPx: 11 },
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#38bdf8', secondary: '#fef08a', trailColor: '#fef08a', crossupColor: '#38bdf8', boostRingColor: '#fef08a', dustColor: '#a8a29e', rimColor: '#38bdf8', rimSecondary: '#fef08a' },
    frames: {
      idle: {
        src: '/assets/standees/gilius_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4792,"footBottomRatio":0.9812,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2408,"h":0.56},"impactRel":{"dx":0.0408,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.66, h: 0.60 },
          rearHand: { normX: 0.35, h: 0.45 },
          weaponPommel: { normX: 0.27, h: 0.40 },
          weaponGrip: { normX: 0.66, h: 0.60 },
          weaponTip: { normX: 0.86, h: 0.69 },
          leadFoot: { normX: 0.79, h: 0.07 },
          rearFoot: { normX: 0.16, h: 0.06 },
          chest: { normX: 0.48, h: 0.63 },
          head: { normX: 0.53, h: 0.84 },
        },
      },
      coil_low: {
        src: '/assets/standees/gilius_coil_low.webp',
        heightScale: 0.86,
        calibration: {"width":478,"height":640,"anchorXRatio":0.4895,"footBottomRatio":0.9797,"headTopRatio":0.0266,"muzzleRel":{"dx":0.2305,"h":0.56},"impactRel":{"dx":0.0305,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.77, h: 0.80 },
          rearHand: { normX: 0.39, h: 0.80 },
          weaponPommel: { normX: 0.86, h: 0.79 },
          weaponGrip: { normX: 0.39, h: 0.80 },
          weaponTip: { normX: 0.12, h: 0.80 },
          leadFoot: { normX: 0.78, h: 0.08 },
          rearFoot: { normX: 0.16, h: 0.07 },
          chest: { normX: 0.52, h: 0.60 },
          head: { normX: 0.55, h: 0.84 },
        },
      },
      strike_extend: {
        src: '/assets/standees/gilius_strike_extend.webp',
        heightScale: 0.78,
        calibration: {"width":1024,"height":572,"anchorXRatio":0.5482,"footBottomRatio":0.9808,"headTopRatio":0.028,"muzzleRel":{"dx":0.1718,"h":0.56},"impactRel":{"dx":-0.0282,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.69, h: 0.56 },
          rearHand: { normX: 0.58, h: 0.51 },
          weaponPommel: { normX: 0.55, h: 0.50 },
          weaponGrip: { normX: 0.69, h: 0.56 },
          weaponTip: { normX: 0.91, h: 0.62 },
          leadFoot: { normX: 0.49, h: 0.08 },
          rearFoot: { normX: 0.13, h: 0.07 },
          chest: { normX: 0.41, h: 0.63 },
          head: { normX: 0.52, h: 0.79 },
        },
      },
      recoil_guard: {
        src: '/assets/standees/gilius_recoil_guard.webp',
        heightScale: 0.96,
        calibration: {"width":478,"height":640,"anchorXRatio":0.549,"footBottomRatio":0.9531,"headTopRatio":0.0297,"muzzleRel":{"dx":0.171,"h":0.56},"impactRel":{"dx":-0.029,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.77, h: 0.62 },
          rearHand: { normX: 0.79, h: 0.46 },
          weaponPommel: { normX: 0.80, h: 0.40 },
          weaponGrip: { normX: 0.77, h: 0.62 },
          weaponTip: { normX: 0.76, h: 0.92 },
          leadFoot: { normX: 0.71, h: 0.10 },
          rearFoot: { normX: 0.14, h: 0.08 },
          chest: { normX: 0.46, h: 0.56 },
          head: { normX: 0.58, h: 0.71 },
        },
      },
      spell_channel: {
        src: '/assets/standees/gilius_spell_channel.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.4464,"footBottomRatio":0.9672,"headTopRatio":0.0359,"muzzleRel":{"dx":0.2736,"h":0.56},"impactRel":{"dx":0.0736,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.77, h: 0.88 },
          rearHand: { normX: 0.26, h: 0.37 },
          weaponPommel: { normX: 0.14, h: 0.42 },
          weaponGrip: { normX: 0.26, h: 0.37 },
          weaponTip: { normX: 0.46, h: 0.285 },
          leadFoot: { normX: 0.77, h: 0.07 },
          rearFoot: { normX: 0.28, h: 0.06 },
          chest: { normX: 0.50, h: 0.56 },
          head: { normX: 0.52, h: 0.70 },
        },
      },
    },
  },
  deathadder: {
    src: '/assets/standees/deathadder_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4777,"footBottomRatio":0.9875,"headTopRatio":0.0094,"muzzleRel":{"dx":0.2423,"h":0.56},"impactRel":{"dx":0.0423,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.32,
    aspectRatio: 896 / 1200,
    footOffsetPct: 1.4,
    footCenterPct: 50,
    shadowWidthPct: 102,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#eab308', trailColor: '#dc2626', crossupColor: '#eab308', boostRingColor: '#eab308', dustColor: '#78716c', rimColor: '#dc2626', rimSecondary: '#eab308' },
    frames: {
      idle: {
        src: '/assets/standees/deathadder_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4777,"footBottomRatio":0.9875,"headTopRatio":0.0094,"muzzleRel":{"dx":0.2423,"h":0.56},"impactRel":{"dx":0.0423,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.72, h: 0.61 },
          rearHand: { normX: 0.31, h: 0.45 },
          weaponTip: { normX: 0.88, h: 0.66 },
          leadFoot: { normX: 0.77, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.48, h: 0.66 },
          head: { normX: 0.52, h: 0.86 },
        },
      },
    },
  },
  cviper: {
    src: '/assets/standees/cviper_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4646,"footBottomRatio":0.9875,"headTopRatio":0.0094,"muzzleRel":{"dx":0.2554,"h":0.56},"impactRel":{"dx":0.0554,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.99,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.3,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f59e0b', secondary: '#38bdf8', trailColor: '#f59e0b', crossupColor: '#f59e0b', boostRingColor: '#f59e0b', dustColor: '#94a3b8', rimColor: '#f59e0b', rimSecondary: '#38bdf8' },
    frames: {
      idle: {
        src: '/assets/standees/cviper_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4646,"footBottomRatio":0.9875,"headTopRatio":0.0094,"muzzleRel":{"dx":0.2554,"h":0.56},"impactRel":{"dx":0.0554,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.55, h: 0.79 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.71 },
          head: { normX: 0.56, h: 0.88 },
        },
      },
    },
  },
  chunli: {
    src: '/assets/standees/chunli_standee.webp',
    calibration: {"width":480,"height":640,"anchorXRatio":0.4436,"footBottomRatio":0.9719,"headTopRatio":0.05,"muzzleRel":{"dx":0.2764,"h":0.56},"impactRel":{"dx":0.0764,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.00,
    aspectRatio: 480 / 640,
    footOffsetPct: 2.8,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#3b82f6', secondary: '#38bdf8', trailColor: '#60a5fa', crossupColor: '#38bdf8', boostRingColor: '#3b82f6', dustColor: '#cbd5e1', rimColor: '#60a5fa', rimSecondary: '#e0f2fe' },
    frames: {
      idle: {
        src: '/assets/standees/chunli_standee.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.4436,"footBottomRatio":0.9719,"headTopRatio":0.05,"muzzleRel":{"dx":0.2764,"h":0.56},"impactRel":{"dx":0.0764,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.72 },
          rearHand: { normX: 0.44, h: 0.56 },
          leadFoot: { normX: 0.80, h: 0.08 },
          rearFoot: { normX: 0.14, h: 0.08 },
          chest: { normX: 0.49, h: 0.67 },
          head: { normX: 0.52, h: 0.86 },
        },
      },
    },
  },
  sagat: {
    src: '/assets/standees/sagat_standee.webp',
    calibration: {"width":480,"height":640,"anchorXRatio":0.4849,"footBottomRatio":0.9781,"headTopRatio":0.0328,"muzzleRel":{"dx":0.2351,"h":0.56},"impactRel":{"dx":0.0351,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.31,
    aspectRatio: 480 / 640,
    footOffsetPct: 2.2,
    footCenterPct: 50,
    shadowWidthPct: 88,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#ef4444', trailColor: '#fbbf24', crossupColor: '#f97316', boostRingColor: '#f97316', dustColor: '#d6b899', rimColor: '#fbbf24', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/sagat_standee.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.4849,"footBottomRatio":0.9781,"headTopRatio":0.0328,"muzzleRel":{"dx":0.2351,"h":0.56},"impactRel":{"dx":0.0351,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.82, h: 0.78 },
          rearHand: { normX: 0.46, h: 0.75 },
          leadFoot: { normX: 0.75, h: 0.08 },
          rearFoot: { normX: 0.21, h: 0.07 },
          chest: { normX: 0.52, h: 0.71 },
          head: { normX: 0.54, h: 0.89 },
        },
      },
    },
  },
  potemkin: {
    src: '/assets/standees/potemkin_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4751,"footBottomRatio":0.9797,"headTopRatio":0.0453,"muzzleRel":{"dx":0.2449,"h":0.56},"impactRel":{"dx":0.0449,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.40,
    aspectRatio: 640 / 640,
    footOffsetPct: 2.0,
    footCenterPct: 50,
    shadowWidthPct: 108,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#d97706', secondary: '#f59e0b', trailColor: '#ef4444', crossupColor: '#f59e0b', boostRingColor: '#d97706', dustColor: '#a8a29e', rimColor: '#ef4444', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/potemkin_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4751,"footBottomRatio":0.9797,"headTopRatio":0.0453,"muzzleRel":{"dx":0.2449,"h":0.56},"impactRel":{"dx":0.0449,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.80, h: 0.62 },
          rearHand: { normX: 0.26, h: 0.51 },
          leadFoot: { normX: 0.72, h: 0.09 },
          rearFoot: { normX: 0.23, h: 0.08 },
          chest: { normX: 0.49, h: 0.62 },
          head: { normX: 0.56, h: 0.81 },
        },
      },
    },
  },
  may: {
    src: '/assets/standees/may_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4503,"footBottomRatio":0.9766,"headTopRatio":0.0422,"muzzleRel":{"dx":0.2697,"h":0.56},"impactRel":{"dx":0.0697,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.89,
    aspectRatio: 640 / 640,
    footOffsetPct: 2.3,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#38bdf8', trailColor: '#fb923c', crossupColor: '#38bdf8', boostRingColor: '#f97316', dustColor: '#cbd5e1', rimColor: '#fb923c', rimSecondary: '#38bdf8' },
    frames: {
      idle: {
        src: '/assets/standees/may_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4503,"footBottomRatio":0.9766,"headTopRatio":0.0422,"muzzleRel":{"dx":0.2697,"h":0.56},"impactRel":{"dx":0.0697,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.69, h: 0.76 },
          rearHand: { normX: 0.44, h: 0.53 },
          weaponTip: { normX: 0.754, h: 0.873 },
          leadFoot: { normX: 0.78, h: 0.11 },
          rearFoot: { normX: 0.27, h: 0.09 },
          chest: { normX: 0.50, h: 0.66 },
          head: { normX: 0.50, h: 0.81 },
        },
      },
    },
  },
  hakumen: {
    src: '/assets/standees/hakumen_standee.webp',
    calibration: {"width":480,"height":640,"anchorXRatio":0.4612,"footBottomRatio":0.9781,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2588,"h":0.56},"impactRel":{"dx":0.0588,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.25,
    aspectRatio: 480 / 640,
    footOffsetPct: 2.2,
    footCenterPct: 50,
    shadowWidthPct: 88,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#e2e8f0', secondary: '#ef4444', trailColor: '#f8fafc', crossupColor: '#e2e8f0', boostRingColor: '#ef4444', dustColor: '#94a3b8', rimColor: '#f8fafc', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/hakumen_standee.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.4612,"footBottomRatio":0.9781,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2588,"h":0.56},"impactRel":{"dx":0.0588,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.72, h: 0.62 },
          rearHand: { normX: 0.20, h: 0.44 },
          weaponTip: { normX: 0.91, h: 0.255 },
          leadFoot: { normX: 0.72, h: 0.09 },
          rearFoot: { normX: 0.16, h: 0.08 },
          chest: { normX: 0.50, h: 0.65 },
          head: { normX: 0.57, h: 0.79 },
        },
      },
    },
  },
  goro: {
    src: '/assets/standees/goro_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.5015,"footBottomRatio":0.9734,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2185,"h":0.56},"impactRel":{"dx":0.0185,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.38,
    aspectRatio: 640 / 640,
    footOffsetPct: 2.7,
    footCenterPct: 50,
    shadowWidthPct: 98,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#22c55e', secondary: '#eab308', trailColor: '#16a34a', crossupColor: '#22c55e', boostRingColor: '#eab308', dustColor: '#a8a29e', rimColor: '#16a34a', rimSecondary: '#eab308' },
    frames: {
      idle: {
        src: '/assets/standees/goro_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.5015,"footBottomRatio":0.9734,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2185,"h":0.56},"impactRel":{"dx":0.0185,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.75, h: 0.69 },
          rearHand: { normX: 0.27, h: 0.79 },
          leadFoot: { normX: 0.68, h: 0.08 },
          rearFoot: { normX: 0.26, h: 0.07 },
          chest: { normX: 0.50, h: 0.67 },
          head: { normX: 0.55, h: 0.80 },
        },
      },
    },
  },
  guile: {
    src: '/assets/standees/guile_standee.webp',
    calibration: {"width":480,"height":640,"anchorXRatio":0.4917,"footBottomRatio":0.9828,"headTopRatio":0.025,"muzzleRel":{"dx":0.2283,"h":0.56},"impactRel":{"dx":0.0283,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.05,
    aspectRatio: 480 / 640,
    footOffsetPct: 1.7,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#eab308', secondary: '#84cc16', trailColor: '#facc15', crossupColor: '#fde047', boostRingColor: '#eab308', dustColor: '#a8a29e', rimColor: '#facc15', rimSecondary: '#84cc16' },
    frames: {
      idle: {
        src: '/assets/standees/guile_standee.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.4917,"footBottomRatio":0.9828,"headTopRatio":0.025,"muzzleRel":{"dx":0.2283,"h":0.56},"impactRel":{"dx":0.0283,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.85, h: 0.77 },
          rearHand: { normX: 0.56, h: 0.76 },
          leadFoot: { normX: 0.75, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.07 },
          chest: { normX: 0.51, h: 0.70 },
          head: { normX: 0.54, h: 0.89 },
        },
      },
    },
  },
  akuma: {
    src: '/assets/standees/akuma_standee.webp',
    calibration: {"width":480,"height":640,"anchorXRatio":0.4931,"footBottomRatio":0.9781,"headTopRatio":0.0078,"muzzleRel":{"dx":0.2269,"h":0.56},"impactRel":{"dx":0.0269,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.03,
    aspectRatio: 480 / 640,
    footOffsetPct: 2.2,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#7c3aed', trailColor: '#ef4444', crossupColor: '#a855f7', boostRingColor: '#dc2626', dustColor: '#78716c', rimColor: '#ef4444', rimSecondary: '#a855f7' },
    frames: {
      idle: {
        src: '/assets/standees/akuma_standee.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.4931,"footBottomRatio":0.9781,"headTopRatio":0.0078,"muzzleRel":{"dx":0.2269,"h":0.56},"impactRel":{"dx":0.0269,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.87, h: 0.80 },
          rearHand: { normX: 0.55, h: 0.76 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.15, h: 0.06 },
          chest: { normX: 0.52, h: 0.69 },
          head: { normX: 0.54, h: 0.86 },
        },
      },
    },
  },
  vega: {
    src: '/assets/standees/vega_standee.webp',
    calibration: {"width":480,"height":640,"anchorXRatio":0.4454,"footBottomRatio":0.9766,"headTopRatio":0.0406,"muzzleRel":{"dx":0.2746,"h":0.56},"impactRel":{"dx":0.0746,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.06,
    aspectRatio: 480 / 640,
    footOffsetPct: 2.3,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#9333ea', secondary: '#e11d48', trailColor: '#f43f5e', crossupColor: '#c084fc', boostRingColor: '#9333ea', dustColor: '#cbd5e1', rimColor: '#c084fc', rimSecondary: '#f43f5e' },
    frames: {
      idle: {
        src: '/assets/standees/vega_standee.webp',
        calibration: {"width":480,"height":640,"anchorXRatio":0.4454,"footBottomRatio":0.9766,"headTopRatio":0.0406,"muzzleRel":{"dx":0.2746,"h":0.56},"impactRel":{"dx":0.0746,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.69, h: 0.69 },
          rearHand: { normX: 0.84, h: 0.86 },
          weaponTip: { normX: 0.933, h: 0.778 },
          leadFoot: { normX: 0.73, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.49, h: 0.72 },
          head: { normX: 0.55, h: 0.86 },
        },
      },
    },
  },
  mbison: {
    src: '/assets/standees/mbison_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4526,"footBottomRatio":0.9844,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2674,"h":0.56},"impactRel":{"dx":0.0674,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.08,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.6,
    footCenterPct: 50,
    shadowWidthPct: 80,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#a855f7', secondary: '#e879f9', trailColor: '#9333ea', crossupColor: '#c084fc', boostRingColor: '#a855f7', dustColor: '#94a3b8', rimColor: '#c084fc', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/mbison_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4526,"footBottomRatio":0.9844,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2674,"h":0.56},"impactRel":{"dx":0.0674,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.55, h: 0.74 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.50, h: 0.69 },
          head: { normX: 0.54, h: 0.89 },
        },
      },
    },
  },
  dan: {
    src: '/assets/standees/dan_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4939,"footBottomRatio":0.9781,"headTopRatio":0.025,"muzzleRel":{"dx":0.2261,"h":0.56},"impactRel":{"dx":0.0261,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.02,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.2,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ec4899', secondary: '#f472b6', trailColor: '#f472b6', crossupColor: '#ec4899', boostRingColor: '#ec4899', dustColor: '#cbd5e1', rimColor: '#f472b6', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/dan_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4939,"footBottomRatio":0.9781,"headTopRatio":0.025,"muzzleRel":{"dx":0.2261,"h":0.56},"impactRel":{"dx":0.0261,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.88, h: 0.81 },
          rearHand: { normX: 0.55, h: 0.79 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.50, h: 0.70 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
    },
  },
  blanka: {
    src: '/assets/standees/blanka_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.5521,"footBottomRatio":0.9891,"headTopRatio":0.0141,"muzzleRel":{"dx":0.1679,"h":0.56},"impactRel":{"dx":-0.0321,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.09,
    aspectRatio: 640 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 92,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#22c55e', secondary: '#38bdf8', trailColor: '#38bdf8', crossupColor: '#4ade80', boostRingColor: '#38bdf8', dustColor: '#a8a29e', rimColor: '#38bdf8', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/blanka_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.5521,"footBottomRatio":0.9891,"headTopRatio":0.0141,"muzzleRel":{"dx":0.1679,"h":0.56},"impactRel":{"dx":-0.0321,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.50 },
          rearHand: { normX: 0.53, h: 0.21 },
          leadFoot: { normX: 0.77, h: 0.07 },
          rearFoot: { normX: 0.17, h: 0.07 },
          chest: { normX: 0.57, h: 0.56 },
          head: { normX: 0.65, h: 0.74 },
        },
      },
    },
  },
  dhalsim: {
    src: '/assets/standees/dhalsim_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4784,"footBottomRatio":0.9781,"headTopRatio":0.0406,"muzzleRel":{"dx":0.2416,"h":0.56},"impactRel":{"dx":0.0416,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.02,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.2,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#facc15', trailColor: '#fb923c', crossupColor: '#f59e0b', boostRingColor: '#f97316', dustColor: '#d6b899', rimColor: '#fb923c', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/dhalsim_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4784,"footBottomRatio":0.9781,"headTopRatio":0.0406,"muzzleRel":{"dx":0.2416,"h":0.56},"impactRel":{"dx":0.0416,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.88, h: 0.79 },
          rearHand: { normX: 0.40, h: 0.63 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.49, h: 0.71 },
          head: { normX: 0.55, h: 0.88 },
        },
      },
    },
  },
  ehonda: {
    src: '/assets/standees/ehonda_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4943,"footBottomRatio":0.9891,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2257,"h":0.56},"impactRel":{"dx":0.0257,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.06,
    aspectRatio: 640 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 98,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#2563eb', secondary: '#ef4444', trailColor: '#3b82f6', crossupColor: '#60a5fa', boostRingColor: '#2563eb', dustColor: '#d6b899', rimColor: '#3b82f6', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/ehonda_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4943,"footBottomRatio":0.9891,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2257,"h":0.56},"impactRel":{"dx":0.0257,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.88, h: 0.69 },
          rearHand: { normX: 0.30, h: 0.56 },
          leadFoot: { normX: 0.79, h: 0.08 },
          rearFoot: { normX: 0.16, h: 0.07 },
          chest: { normX: 0.50, h: 0.68 },
          head: { normX: 0.54, h: 0.86 },
        },
      },
    },
  },
  balrog: {
    src: '/assets/standees/balrog_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4867,"footBottomRatio":0.9891,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2333,"h":0.56},"impactRel":{"dx":0.0333,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.16,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 82,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ef4444', secondary: '#3b82f6', trailColor: '#ef4444', crossupColor: '#f59e0b', boostRingColor: '#3b82f6', dustColor: '#a8a29e', rimColor: '#ef4444', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/balrog_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4867,"footBottomRatio":0.9891,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2333,"h":0.56},"impactRel":{"dx":0.0333,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.79 },
          rearHand: { normX: 0.54, h: 0.78 },
          leadFoot: { normX: 0.76, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.50, h: 0.69 },
          head: { normX: 0.55, h: 0.90 },
        },
      },
    },
  },
  juri: {
    src: '/assets/standees/juri_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.456,"footBottomRatio":0.9766,"headTopRatio":0.0094,"muzzleRel":{"dx":0.264,"h":0.56},"impactRel":{"dx":0.064,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.95,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.3,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#a855f7', secondary: '#ec4899', trailColor: '#c084fc', crossupColor: '#e879f9', boostRingColor: '#a855f7', dustColor: '#cbd5e1', rimColor: '#d946ef', rimSecondary: '#f472b6' },
    frames: {
      idle: {
        src: '/assets/standees/juri_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.456,"footBottomRatio":0.9766,"headTopRatio":0.0094,"muzzleRel":{"dx":0.264,"h":0.56},"impactRel":{"dx":0.064,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.87, h: 0.80 },
          rearHand: { normX: 0.50, h: 0.74 },
          leadFoot: { normX: 0.73, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.52, h: 0.70 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
    },
  },
  ibuki: {
    src: '/assets/standees/ibuki_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5187,"footBottomRatio":0.9906,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2013,"h":0.56},"impactRel":{"dx":0.0013,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.96,
    aspectRatio: 478 / 640,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#14b8a6', secondary: '#f472b6', trailColor: '#2dd4bf', crossupColor: '#5eead4', boostRingColor: '#14b8a6', dustColor: '#cbd5e1', rimColor: '#2dd4bf', rimSecondary: '#f9a8d4' },
    frames: {
      idle: {
        src: '/assets/standees/ibuki_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5187,"footBottomRatio":0.9906,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2013,"h":0.56},"impactRel":{"dx":0.0013,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.72, h: 0.67 },
          rearHand: { normX: 0.30, h: 0.50 },
          weaponTip: { normX: 0.943, h: 0.603 },
          leadFoot: { normX: 0.74, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.54, h: 0.66 },
          head: { normX: 0.57, h: 0.80 },
        },
      },
    },
  },
  rashid: {
    src: '/assets/standees/rashid_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4848,"footBottomRatio":0.9891,"headTopRatio":0.025,"muzzleRel":{"dx":0.2352,"h":0.56},"impactRel":{"dx":0.0352,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.03,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#10b981', secondary: '#fbbf24', trailColor: '#34d399', crossupColor: '#2dd4bf', boostRingColor: '#10b981', dustColor: '#e7d5b8', rimColor: '#34d399', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/rashid_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4848,"footBottomRatio":0.9891,"headTopRatio":0.025,"muzzleRel":{"dx":0.2352,"h":0.56},"impactRel":{"dx":0.0352,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.87, h: 0.79 },
          rearHand: { normX: 0.54, h: 0.78 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.51, h: 0.69 },
          head: { normX: 0.54, h: 0.89 },
        },
      },
    },
  },
  fang: {
    src: '/assets/standees/fang_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4846,"footBottomRatio":0.9828,"headTopRatio":0.0281,"muzzleRel":{"dx":0.2354,"h":0.56},"impactRel":{"dx":0.0354,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.24,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.7,
    footCenterPct: 50,
    shadowWidthPct: 80,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#84cc16', secondary: '#9333ea', trailColor: '#a3e635', crossupColor: '#a855f7', boostRingColor: '#84cc16', dustColor: '#a8a29e', rimColor: '#a3e635', rimSecondary: '#c084fc' },
    frames: {
      idle: {
        src: '/assets/standees/fang_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4846,"footBottomRatio":0.9828,"headTopRatio":0.0281,"muzzleRel":{"dx":0.2354,"h":0.56},"impactRel":{"dx":0.0354,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.89, h: 0.72 },
          rearHand: { normX: 0.36, h: 0.70 },
          leadFoot: { normX: 0.76, h: 0.06 },
          rearFoot: { normX: 0.13, h: 0.05 },
          chest: { normX: 0.49, h: 0.69 },
          head: { normX: 0.56, h: 0.84 },
        },
      },
    },
  },
  kimberly: {
    src: '/assets/standees/kimberly_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5014,"footBottomRatio":0.9875,"headTopRatio":0.0359,"muzzleRel":{"dx":0.2186,"h":0.56},"impactRel":{"dx":0.0186,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.97,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.3,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#06b6d4', secondary: '#f43f5e', trailColor: '#22d3ee', crossupColor: '#ec4899', boostRingColor: '#06b6d4', dustColor: '#cbd5e1', rimColor: '#22d3ee', rimSecondary: '#f472b6' },
    frames: {
      idle: {
        src: '/assets/standees/kimberly_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5014,"footBottomRatio":0.9875,"headTopRatio":0.0359,"muzzleRel":{"dx":0.2186,"h":0.56},"impactRel":{"dx":0.0186,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.48, h: 0.74 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.55, h: 0.70 },
          head: { normX: 0.58, h: 0.88 },
        },
      },
    },
  },
  rose: {
    src: '/assets/standees/rose_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5236,"footBottomRatio":0.9891,"headTopRatio":0.0172,"muzzleRel":{"dx":0.1964,"h":0.56},"impactRel":{"dx":-0.0036,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.03,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#a855f7', secondary: '#facc15', trailColor: '#c084fc', crossupColor: '#fbbf24', boostRingColor: '#e11d48', dustColor: '#cbd5e1', rimColor: '#c084fc', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/rose_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5236,"footBottomRatio":0.9891,"headTopRatio":0.0172,"muzzleRel":{"dx":0.1964,"h":0.56},"impactRel":{"dx":-0.0036,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.74, h: 0.68 },
          rearHand: { normX: 0.46, h: 0.72 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.70 },
          head: { normX: 0.52, h: 0.86 },
        },
      },
    },
  },
  laura: {
    src: '/assets/standees/laura_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4972,"footBottomRatio":0.9781,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2228,"h":0.56},"impactRel":{"dx":0.0228,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.00,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.2,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#22c55e', secondary: '#facc15', trailColor: '#4ade80', crossupColor: '#fde047', boostRingColor: '#22c55e', dustColor: '#cbd5e1', rimColor: '#4ade80', rimSecondary: '#facc15' },
    frames: {
      idle: {
        src: '/assets/standees/laura_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4972,"footBottomRatio":0.9781,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2228,"h":0.56},"impactRel":{"dx":0.0228,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.79 },
          rearHand: { normX: 0.54, h: 0.78 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.70 },
          head: { normX: 0.55, h: 0.90 },
        },
      },
    },
  },
  birdie: {
    src: '/assets/standees/birdie_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.5038,"footBottomRatio":0.9906,"headTopRatio":0.0172,"muzzleRel":{"dx":0.2162,"h":0.56},"impactRel":{"dx":0.0162,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.21,
    aspectRatio: 1.0,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 90,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f59e0b', secondary: '#ef4444', trailColor: '#fbbf24', crossupColor: '#f97316', boostRingColor: '#eab308', dustColor: '#a8a29e', rimColor: '#fbbf24', rimSecondary: '#94a3b8' },
    frames: {
      idle: {
        src: '/assets/standees/birdie_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.5038,"footBottomRatio":0.9906,"headTopRatio":0.0172,"muzzleRel":{"dx":0.2162,"h":0.56},"impactRel":{"dx":0.0162,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.76, h: 0.72 },
          rearHand: { normX: 0.40, h: 0.54 },
          weaponTip: { normX: 0.78, h: 0.54 },
          leadFoot: { normX: 0.73, h: 0.06 },
          rearFoot: { normX: 0.24, h: 0.05 },
          chest: { normX: 0.51, h: 0.64 },
          head: { normX: 0.55, h: 0.80 },
        },
      },
    },
  },
  gouken: {
    src: '/assets/standees/gouken_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4779,"footBottomRatio":0.9766,"headTopRatio":0.0391,"muzzleRel":{"dx":0.2421,"h":0.56},"impactRel":{"dx":0.0421,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.07,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.3,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#38bdf8', secondary: '#f59e0b', trailColor: '#7dd3fc', crossupColor: '#0ea5e9', boostRingColor: '#38bdf8', dustColor: '#cbd5e1', rimColor: '#7dd3fc', rimSecondary: '#e2e8f0' },
    frames: {
      idle: {
        src: '/assets/standees/gouken_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4779,"footBottomRatio":0.9766,"headTopRatio":0.0391,"muzzleRel":{"dx":0.2421,"h":0.56},"impactRel":{"dx":0.0421,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.88, h: 0.79 },
          rearHand: { normX: 0.35, h: 0.58 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.49, h: 0.67 },
          head: { normX: 0.54, h: 0.89 },
        },
      },
    },
  },
  urien: {
    src: '/assets/standees/urien_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4475,"footBottomRatio":0.9781,"headTopRatio":0.0313,"muzzleRel":{"dx":0.2725,"h":0.56},"impactRel":{"dx":0.0725,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.13,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.2,
    footCenterPct: 50,
    shadowWidthPct: 80,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f59e0b', secondary: '#fef08a', trailColor: '#fbbf24', crossupColor: '#fde047', boostRingColor: '#f59e0b', dustColor: '#d6c5a3', rimColor: '#fbbf24', rimSecondary: '#fef08a' },
    frames: {
      idle: {
        src: '/assets/standees/urien_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4475,"footBottomRatio":0.9781,"headTopRatio":0.0313,"muzzleRel":{"dx":0.2725,"h":0.56},"impactRel":{"dx":0.0725,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.89, h: 0.81 },
          rearHand: { normX: 0.24, h: 0.50 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.13, h: 0.05 },
          chest: { normX: 0.49, h: 0.72 },
          head: { normX: 0.54, h: 0.90 },
        },
      },
    },
  },
  scorpion: {
    src: '/assets/standees/scorpion_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5176,"footBottomRatio":0.9859,"headTopRatio":0.025,"muzzleRel":{"dx":0.2024,"h":0.56},"impactRel":{"dx":0.0024,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.09,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.4,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#facc15', trailColor: '#fb923c', crossupColor: '#facc15', boostRingColor: '#ea580c', dustColor: '#a8a29e', rimColor: '#f97316', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/scorpion_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5176,"footBottomRatio":0.9859,"headTopRatio":0.025,"muzzleRel":{"dx":0.2024,"h":0.56},"impactRel":{"dx":0.0024,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.79 },
          rearHand: { normX: 0.53, h: 0.78 },
          weaponTip: { normX: 0.918, h: 0.479 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.70 },
          head: { normX: 0.55, h: 0.90 },
        },
      },
    },
  },
  subzero: {
    src: '/assets/standees/subzero_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4814,"footBottomRatio":0.9906,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2386,"h":0.56},"impactRel":{"dx":0.0386,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.09,
    aspectRatio: 478 / 640,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#0ea5e9', secondary: '#67e8f9', trailColor: '#38bdf8', crossupColor: '#67e8f9', boostRingColor: '#0284c7', dustColor: '#cbd5e1', rimColor: '#38bdf8', rimSecondary: '#bae6fd' },
    frames: {
      idle: {
        src: '/assets/standees/subzero_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4814,"footBottomRatio":0.9906,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2386,"h":0.56},"impactRel":{"dx":0.0386,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.87, h: 0.80 },
          rearHand: { normX: 0.45, h: 0.62 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.71 },
          head: { normX: 0.55, h: 0.90 },
        },
      },
    },
  },
  raiden: {
    src: '/assets/standees/raiden_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4956,"footBottomRatio":0.9859,"headTopRatio":0.0109,"muzzleRel":{"dx":0.2244,"h":0.56},"impactRel":{"dx":0.0244,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.20,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.4,
    footCenterPct: 50,
    shadowWidthPct: 84,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#38bdf8', secondary: '#e0f2fe', trailColor: '#60a5fa', crossupColor: '#7dd3fc', boostRingColor: '#2563eb', dustColor: '#cbd5e1', rimColor: '#38bdf8', rimSecondary: '#bae6fd' },
    frames: {
      idle: {
        src: '/assets/standees/raiden_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4956,"footBottomRatio":0.9859,"headTopRatio":0.0109,"muzzleRel":{"dx":0.2244,"h":0.56},"impactRel":{"dx":0.0244,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.56, h: 0.79 },
          leadFoot: { normX: 0.75, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.53, h: 0.71 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
    },
  },
  johnnycage: {
    src: '/assets/standees/johnnycage_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.486,"footBottomRatio":0.9891,"headTopRatio":0.0141,"muzzleRel":{"dx":0.234,"h":0.56},"impactRel":{"dx":0.034,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.07,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#22c55e', secondary: '#86efac', trailColor: '#10b981', crossupColor: '#4ade80', boostRingColor: '#16a34a', dustColor: '#cbd5e1', rimColor: '#22c55e', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/johnnycage_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.486,"footBottomRatio":0.9891,"headTopRatio":0.0141,"muzzleRel":{"dx":0.234,"h":0.56},"impactRel":{"dx":0.034,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.79 },
          rearHand: { normX: 0.56, h: 0.79 },
          leadFoot: { normX: 0.75, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.53, h: 0.71 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
    },
  },
  sonya: {
    src: '/assets/standees/sonya_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4867,"footBottomRatio":0.9734,"headTopRatio":0.0328,"muzzleRel":{"dx":0.2333,"h":0.56},"impactRel":{"dx":0.0333,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.02,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.7,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ec4899', secondary: '#84cc16', trailColor: '#f472b6', crossupColor: '#f43f5e', boostRingColor: '#ec4899', dustColor: '#cbd5e1', rimColor: '#f472b6', rimSecondary: '#a3e635' },
    frames: {
      idle: {
        src: '/assets/standees/sonya_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4867,"footBottomRatio":0.9734,"headTopRatio":0.0328,"muzzleRel":{"dx":0.2333,"h":0.56},"impactRel":{"dx":0.0333,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.74 },
          rearHand: { normX: 0.48, h: 0.75 },
          leadFoot: { normX: 0.83, h: 0.08 },
          rearFoot: { normX: 0.14, h: 0.07 },
          chest: { normX: 0.51, h: 0.69 },
          head: { normX: 0.53, h: 0.85 },
        },
      },
    },
  },
  liukang: {
    src: '/assets/standees/liukang_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4717,"footBottomRatio":0.9844,"headTopRatio":0.0266,"muzzleRel":{"dx":0.2483,"h":0.56},"impactRel":{"dx":0.0483,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.03,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.6,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ef4444', secondary: '#fbbf24', trailColor: '#f97316', crossupColor: '#fb923c', boostRingColor: '#dc2626', dustColor: '#d6b899', rimColor: '#f97316', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/liukang_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4717,"footBottomRatio":0.9844,"headTopRatio":0.0266,"muzzleRel":{"dx":0.2483,"h":0.56},"impactRel":{"dx":0.0483,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.56, h: 0.79 },
          leadFoot: { normX: 0.75, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.52, h: 0.71 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
    },
  },
  baraka: {
    src: '/assets/standees/baraka_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4706,"footBottomRatio":0.9859,"headTopRatio":0.0313,"muzzleRel":{"dx":0.2494,"h":0.56},"impactRel":{"dx":0.0494,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.07,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.4,
    footCenterPct: 50,
    shadowWidthPct: 80,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#e2e8f0', trailColor: '#ef4444', crossupColor: '#f87171', boostRingColor: '#b91c1c', dustColor: '#a8a29e', rimColor: '#ef4444', rimSecondary: '#f97316' },
    frames: {
      idle: {
        src: '/assets/standees/baraka_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4706,"footBottomRatio":0.9859,"headTopRatio":0.0313,"muzzleRel":{"dx":0.2494,"h":0.56},"impactRel":{"dx":0.0494,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.45, h: 0.63 },
          weaponGrip: { normX: 0.84, h: 0.74 },
          weaponTip: { normX: 0.983, h: 0.889 },
          leadFoot: { normX: 0.75, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.52, h: 0.72 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
    },
  },
  kenshi: {
    src: '/assets/standees/kenshi_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4862,"footBottomRatio":0.9891,"headTopRatio":0.0188,"muzzleRel":{"dx":0.2338,"h":0.56},"impactRel":{"dx":0.0338,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.07,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#06b6d4', secondary: '#e11d48', trailColor: '#22d3ee', crossupColor: '#67e8f9', boostRingColor: '#0891b2', dustColor: '#94a3b8', rimColor: '#22d3ee', rimSecondary: '#f43f5e' },
    frames: {
      idle: {
        src: '/assets/standees/kenshi_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4862,"footBottomRatio":0.9891,"headTopRatio":0.0188,"muzzleRel":{"dx":0.2338,"h":0.56},"impactRel":{"dx":0.0338,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.89, h: 0.75 },
          rearHand: { normX: 0.40, h: 0.63 },
          weaponGrip: { normX: 0.40, h: 0.63 },
          weaponPommel: { normX: 0.26, h: 0.55 },
          weaponTip: { normX: 0.90, h: 0.93 },
          leadFoot: { normX: 0.74, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.50, h: 0.73 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
    },
  },
  kitana: {
    src: '/assets/standees/kitana_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9875,"headTopRatio":0.0328,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.02,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.3,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#2563eb', secondary: '#93c5fd', trailColor: '#3b82f6', crossupColor: '#60a5fa', boostRingColor: '#1d4ed8', dustColor: '#cbd5e1', rimColor: '#3b82f6', rimSecondary: '#e2e8f0' },
    frames: {
      idle: {
        src: '/assets/standees/kitana_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9875,"headTopRatio":0.0328,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.74, h: 0.77 },
          rearHand: { normX: 0.27, h: 0.49 },
          weaponGrip: { normX: 0.74, h: 0.77 },
          weaponTip: { normX: 0.97, h: 0.79 },
          leadFoot: { normX: 0.76, h: 0.06 },
          rearFoot: { normX: 0.13, h: 0.05 },
          chest: { normX: 0.51, h: 0.69 },
          head: { normX: 0.54, h: 0.88 },
        },
      },
    },
  },
  haggar: {
    src: '/assets/standees/haggar_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4816,"footBottomRatio":0.9875,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2384,"h":0.56},"impactRel":{"dx":0.0384,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.19,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.3,
    footCenterPct: 50,
    shadowWidthPct: 86,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f59e0b', secondary: '#fde047', trailColor: '#fbbf24', crossupColor: '#f97316', boostRingColor: '#15803d', dustColor: '#c2a684', rimColor: '#f59e0b', rimSecondary: '#4ade80' },
    frames: {
      idle: {
        src: '/assets/standees/haggar_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4816,"footBottomRatio":0.9875,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2384,"h":0.56},"impactRel":{"dx":0.0384,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.88, h: 0.80 },
          rearHand: { normX: 0.49, h: 0.74 },
          leadFoot: { normX: 0.76, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.54, h: 0.72 },
          head: { normX: 0.56, h: 0.89 },
        },
      },
    },
  },
  cody: {
    src: '/assets/standees/cody_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4958,"footBottomRatio":0.9859,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2242,"h":0.56},"impactRel":{"dx":0.0242,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.07,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.4,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#38bdf8', secondary: '#fbbf24', trailColor: '#7dd3fc', crossupColor: '#0ea5e9', boostRingColor: '#2563eb', dustColor: '#d6c5a3', rimColor: '#38bdf8', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/cody_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4958,"footBottomRatio":0.9859,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2242,"h":0.56},"impactRel":{"dx":0.0242,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.55, h: 0.79 },
          leadFoot: { normX: 0.76, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.71 },
          head: { normX: 0.55, h: 0.90 },
        },
      },
    },
  },
  guy: {
    src: '/assets/standees/guy_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4873,"footBottomRatio":0.9859,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2327,"h":0.56},"impactRel":{"dx":0.0327,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.04,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.4,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ea580c', secondary: '#f472b6', trailColor: '#f97316', crossupColor: '#fb923c', boostRingColor: '#dc2626', dustColor: '#cbd5e1', rimColor: '#f97316', rimSecondary: '#f9a8d4' },
    frames: {
      idle: {
        src: '/assets/standees/guy_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4873,"footBottomRatio":0.9859,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2327,"h":0.56},"impactRel":{"dx":0.0327,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.87, h: 0.80 },
          rearHand: { normX: 0.48, h: 0.70 },
          leadFoot: { normX: 0.76, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.71 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
    },
  },
  maki: {
    src: '/assets/standees/maki_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.467,"footBottomRatio":0.9813,"headTopRatio":0.0234,"muzzleRel":{"dx":0.253,"h":0.56},"impactRel":{"dx":0.053,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.00,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.9,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ef4444', secondary: '#fbbf24', trailColor: '#f97316', crossupColor: '#fb923c', boostRingColor: '#dc2626', dustColor: '#d6b899', rimColor: '#ef4444', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/maki_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.467,"footBottomRatio":0.9813,"headTopRatio":0.0234,"muzzleRel":{"dx":0.253,"h":0.56},"impactRel":{"dx":0.053,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.81, h: 0.80 },
          rearHand: { normX: 0.39, h: 0.58 },
          weaponGrip: { normX: 0.81, h: 0.80 },
          weaponPommel: { normX: 0.73, h: 0.61 },
          weaponTip: { normX: 0.94, h: 0.83 },
          leadFoot: { normX: 0.82, h: 0.07 },
          rearFoot: { normX: 0.13, h: 0.06 },
          chest: { normX: 0.52, h: 0.69 },
          head: { normX: 0.54, h: 0.84 },
        },
      },
    },
  },
  poison: {
    src: '/assets/standees/poison_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5031,"footBottomRatio":0.9891,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2169,"h":0.56},"impactRel":{"dx":0.0169,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.00,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ec4899', secondary: '#c084fc', trailColor: '#f472b6', crossupColor: '#e879f9', boostRingColor: '#db2777', dustColor: '#cbd5e1', rimColor: '#ec4899', rimSecondary: '#a855f7' },
    frames: {
      idle: {
        src: '/assets/standees/poison_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5031,"footBottomRatio":0.9891,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2169,"h":0.56},"impactRel":{"dx":0.0169,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.75, h: 0.61 },
          rearHand: { normX: 0.28, h: 0.58 },
          weaponGrip: { normX: 0.28, h: 0.58 },
          weaponPommel: { normX: 0.20, h: 0.54 },
          weaponTip: { normX: 0.83, h: 0.83 },
          leadFoot: { normX: 0.75, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.53, h: 0.71 },
          head: { normX: 0.55, h: 0.86 },
        },
      },
    },
  },
  hugo: {
    src: '/assets/standees/hugo_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.502,"footBottomRatio":0.9938,"headTopRatio":0.0188,"muzzleRel":{"dx":0.218,"h":0.56},"impactRel":{"dx":0.018,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.33,
    aspectRatio: 1,
    footOffsetPct: 0.6,
    footCenterPct: 50,
    shadowWidthPct: 98,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ec4899', secondary: '#fbbf24', trailColor: '#f472b6', crossupColor: '#f97316', boostRingColor: '#db2777', dustColor: '#d6c5a3', rimColor: '#f43f5e', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/hugo_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.502,"footBottomRatio":0.9938,"headTopRatio":0.0188,"muzzleRel":{"dx":0.218,"h":0.56},"impactRel":{"dx":0.018,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.83, h: 0.60 },
          rearHand: { normX: 0.40, h: 0.56 },
          leadFoot: { normX: 0.68, h: 0.08 },
          rearFoot: { normX: 0.25, h: 0.07 },
          chest: { normX: 0.50, h: 0.72 },
          head: { normX: 0.58, h: 0.87 },
        },
      },
    },
  },
  abigail: {
    src: '/assets/standees/abigail_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4851,"footBottomRatio":0.9922,"headTopRatio":0.0188,"muzzleRel":{"dx":0.2349,"h":0.56},"impactRel":{"dx":0.0349,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.33,
    aspectRatio: 1,
    footOffsetPct: 0.8,
    footCenterPct: 50,
    shadowWidthPct: 102,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#ef4444', trailColor: '#fb923c', crossupColor: '#f59e0b', boostRingColor: '#dc2626', dustColor: '#a8a29e', rimColor: '#f97316', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/abigail_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4851,"footBottomRatio":0.9922,"headTopRatio":0.0188,"muzzleRel":{"dx":0.2349,"h":0.56},"impactRel":{"dx":0.0349,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.85, h: 0.65 },
          rearHand: { normX: 0.25, h: 0.47 },
          leadFoot: { normX: 0.74, h: 0.08 },
          rearFoot: { normX: 0.21, h: 0.06 },
          chest: { normX: 0.52, h: 0.66 },
          head: { normX: 0.59, h: 0.79 },
        },
      },
    },
  },
  sodom: {
    src: '/assets/standees/sodom_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4413,"footBottomRatio":0.9891,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2787,"h":0.56},"impactRel":{"dx":0.0787,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.24,
    aspectRatio: 1,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 88,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#f59e0b', trailColor: '#ef4444', crossupColor: '#fbbf24', boostRingColor: '#b91c1c', dustColor: '#d6b899', rimColor: '#ef4444', rimSecondary: '#fcd34d' },
    frames: {
      idle: {
        src: '/assets/standees/sodom_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4413,"footBottomRatio":0.9891,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2787,"h":0.56},"impactRel":{"dx":0.0787,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.70, h: 0.52 },
          rearHand: { normX: 0.23, h: 0.46 },
          weaponGrip: { normX: 0.70, h: 0.52 },
          weaponPommel: { normX: 0.65, h: 0.44 },
          weaponTip: { normX: 0.93, h: 0.86 },
          leadFoot: { normX: 0.65, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.45, h: 0.63 },
          head: { normX: 0.49, h: 0.79 },
        },
      },
    },
  },
  belger: {
    src: '/assets/standees/belger_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4875,"footBottomRatio":0.9844,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2325,"h":0.56},"impactRel":{"dx":0.0325,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.06,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.6,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#a855f7', secondary: '#facc15', trailColor: '#c084fc', crossupColor: '#e11d48', boostRingColor: '#9333ea', dustColor: '#cbd5e1', rimColor: '#a855f7', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/belger_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4875,"footBottomRatio":0.9844,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2325,"h":0.56},"impactRel":{"dx":0.0325,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.70, h: 0.71 },
          rearHand: { normX: 0.50, h: 0.73 },
          weaponGrip: { normX: 0.50, h: 0.73 },
          weaponPommel: { normX: 0.39, h: 0.75 },
          weaponTip: { normX: 0.82, h: 0.72 },
          leadFoot: { normX: 0.75, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.49, h: 0.65 },
          head: { normX: 0.54, h: 0.89 },
        },
      },
    },
  },
  rolento: {
    src: '/assets/standees/rolento_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.511,"footBottomRatio":0.9922,"headTopRatio":0.0328,"muzzleRel":{"dx":0.209,"h":0.56},"impactRel":{"dx":0.009,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.05,
    aspectRatio: 478 / 640,
    footOffsetPct: 0.8,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ef4444', secondary: '#f59e0b', trailColor: '#f87171', crossupColor: '#84cc16', boostRingColor: '#dc2626', dustColor: '#c2a684', rimColor: '#ef4444', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/rolento_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.511,"footBottomRatio":0.9922,"headTopRatio":0.0328,"muzzleRel":{"dx":0.209,"h":0.56},"impactRel":{"dx":0.009,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.77, h: 0.61 },
          rearHand: { normX: 0.52, h: 0.59 },
          weaponGrip: { normX: 0.52, h: 0.59 },
          weaponPommel: { normX: 0.48, h: 0.53 },
          weaponTip: { normX: 0.90, h: 0.86 },
          leadFoot: { normX: 0.75, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.50, h: 0.73 },
          head: { normX: 0.55, h: 0.87 },
        },
      },
    },
  },
  axel: {
    src: '/assets/standees/axel_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4967,"footBottomRatio":0.9859,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2233,"h":0.56},"impactRel":{"dx":0.0233,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.06,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.4,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#fde047', trailColor: '#fbbf24', crossupColor: '#ef4444', boostRingColor: '#ea580c', dustColor: '#d6c5a3', rimColor: '#f97316', rimSecondary: '#fef08a' },
    frames: {
      idle: {
        src: '/assets/standees/axel_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4967,"footBottomRatio":0.9859,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2233,"h":0.56},"impactRel":{"dx":0.0233,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.55, h: 0.79 },
          leadFoot: { normX: 0.76, h: 0.08 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.51, h: 0.70 },
          head: { normX: 0.55, h: 0.90 },
        },
      },
    },
  },
  blaze: {
    src: '/assets/standees/blaze_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4973,"footBottomRatio":0.9906,"headTopRatio":0.0172,"muzzleRel":{"dx":0.2227,"h":0.56},"impactRel":{"dx":0.0227,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.99,
    aspectRatio: 478 / 640,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ef4444', secondary: '#38bdf8', trailColor: '#38bdf8', crossupColor: '#f43f5e', boostRingColor: '#dc2626', dustColor: '#cbd5e1', rimColor: '#38bdf8', rimSecondary: '#fb7185' },
    frames: {
      idle: {
        src: '/assets/standees/blaze_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4973,"footBottomRatio":0.9906,"headTopRatio":0.0172,"muzzleRel":{"dx":0.2227,"h":0.56},"impactRel":{"dx":0.0227,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.79 },
          rearHand: { normX: 0.52, h: 0.73 },
          leadFoot: { normX: 0.76, h: 0.06 },
          rearFoot: { normX: 0.15, h: 0.05 },
          chest: { normX: 0.54, h: 0.70 },
          head: { normX: 0.56, h: 0.88 },
        },
      },
    },
  },
  adam: {
    src: '/assets/standees/adam_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4977,"footBottomRatio":0.9859,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2223,"h":0.56},"impactRel":{"dx":0.0223,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.08,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.4,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#eab308', secondary: '#ef4444', trailColor: '#facc15', crossupColor: '#f59e0b', boostRingColor: '#ca8a04', dustColor: '#cbd5e1', rimColor: '#facc15', rimSecondary: '#f87171' },
    frames: {
      idle: {
        src: '/assets/standees/adam_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4977,"footBottomRatio":0.9859,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2223,"h":0.56},"impactRel":{"dx":0.0223,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.56, h: 0.79 },
          leadFoot: { normX: 0.76, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.50, h: 0.69 },
          head: { normX: 0.55, h: 0.89 },
        },
      },
    },
  },
  maxthunder: {
    src: '/assets/standees/maxthunder_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4835,"footBottomRatio":0.9859,"headTopRatio":0.0391,"muzzleRel":{"dx":0.2365,"h":0.56},"impactRel":{"dx":0.0365,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.22,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.4,
    footCenterPct: 50,
    shadowWidthPct: 88,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#38bdf8', trailColor: '#60a5fa', crossupColor: '#f59e0b', boostRingColor: '#b91c1c', dustColor: '#d6b899', rimColor: '#38bdf8', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/maxthunder_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4835,"footBottomRatio":0.9859,"headTopRatio":0.0391,"muzzleRel":{"dx":0.2365,"h":0.56},"impactRel":{"dx":0.0365,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.88, h: 0.80 },
          rearHand: { normX: 0.49, h: 0.72 },
          leadFoot: { normX: 0.76, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.56, h: 0.72 },
          head: { normX: 0.56, h: 0.88 },
        },
      },
    },
  },
  skate: {
    src: '/assets/standees/skate_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4987,"footBottomRatio":0.9953,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2213,"h":0.56},"impactRel":{"dx":0.0213,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.92,
    aspectRatio: 478 / 640,
    footOffsetPct: 0.5,
    footCenterPct: 50,
    shadowWidthPct: 72,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#06b6d4', secondary: '#facc15', trailColor: '#22d3ee', crossupColor: '#fde047', boostRingColor: '#0891b2', dustColor: '#cbd5e1', rimColor: '#22d3ee', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/skate_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4987,"footBottomRatio":0.9953,"headTopRatio":0.0219,"muzzleRel":{"dx":0.2213,"h":0.56},"impactRel":{"dx":0.0213,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.87, h: 0.77 },
          rearHand: { normX: 0.49, h: 0.74 },
          leadFoot: { normX: 0.73, h: 0.09 },
          rearFoot: { normX: 0.16, h: 0.09 },
          chest: { normX: 0.51, h: 0.65 },
          head: { normX: 0.58, h: 0.86 },
        },
      },
    },
  },
  roo: {
    src: '/assets/standees/roo_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4821,"footBottomRatio":0.9891,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2379,"h":0.56},"impactRel":{"dx":0.0379,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.94,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f59e0b', secondary: '#ef4444', trailColor: '#fbbf24', crossupColor: '#3b82f6', boostRingColor: '#d97706', dustColor: '#d6b899', rimColor: '#fbbf24', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/roo_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4821,"footBottomRatio":0.9891,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2379,"h":0.56},"impactRel":{"dx":0.0379,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.72 },
          rearHand: { normX: 0.52, h: 0.69 },
          leadFoot: { normX: 0.76, h: 0.08 },
          rearFoot: { normX: 0.19, h: 0.06 },
          chest: { normX: 0.50, h: 0.62 },
          head: { normX: 0.62, h: 0.82 },
        },
      },
    },
  },
  ash: {
    src: '/assets/standees/ash_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5008,"footBottomRatio":0.9891,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2192,"h":0.56},"impactRel":{"dx":0.0192,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.07,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#e11d48', secondary: '#a855f7', trailColor: '#f43f5e', crossupColor: '#c084fc', boostRingColor: '#be123c', dustColor: '#94a3b8', rimColor: '#f43f5e', rimSecondary: '#a855f7' },
    frames: {
      idle: {
        src: '/assets/standees/ash_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5008,"footBottomRatio":0.9891,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2192,"h":0.56},"impactRel":{"dx":0.0192,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.78 },
          rearHand: { normX: 0.54, h: 0.78 },
          leadFoot: { normX: 0.76, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.54, h: 0.69 },
          head: { normX: 0.56, h: 0.89 },
        },
      },
    },
  },
  mrx: {
    src: '/assets/standees/mrx_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4743,"footBottomRatio":0.9828,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2457,"h":0.56},"impactRel":{"dx":0.0457,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.10,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.7,
    footCenterPct: 50,
    shadowWidthPct: 80,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#f59e0b', trailColor: '#fbbf24', crossupColor: '#ef4444', boostRingColor: '#b91c1c', dustColor: '#94a3b8', rimColor: '#f59e0b', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/mrx_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4743,"footBottomRatio":0.9828,"headTopRatio":0.0234,"muzzleRel":{"dx":0.2457,"h":0.56},"impactRel":{"dx":0.0457,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.71, h: 0.63 },
          rearHand: { normX: 0.44, h: 0.59 },
          weaponGrip: { normX: 0.44, h: 0.59 },
          weaponPommel: { normX: 0.24, h: 0.52 },
          weaponTip: { normX: 0.87, h: 0.73 },
          leadFoot: { normX: 0.76, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.53, h: 0.74 },
          head: { normX: 0.56, h: 0.89 },
        },
      },
    },
  },
  shiva: {
    src: '/assets/standees/shiva_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4824,"footBottomRatio":0.9844,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2376,"h":0.56},"impactRel":{"dx":0.0376,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.08,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.6,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#6366f1', secondary: '#22d3ee', trailColor: '#38bdf8', crossupColor: '#a855f7', boostRingColor: '#4f46e5', dustColor: '#cbd5e1', rimColor: '#22d3ee', rimSecondary: '#a855f7' },
    frames: {
      idle: {
        src: '/assets/standees/shiva_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4824,"footBottomRatio":0.9844,"headTopRatio":0.0156,"muzzleRel":{"dx":0.2376,"h":0.56},"impactRel":{"dx":0.0376,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.87, h: 0.78 },
          rearHand: { normX: 0.47, h: 0.65 },
          leadFoot: { normX: 0.76, h: 0.07 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.52, h: 0.71 },
          head: { normX: 0.55, h: 0.88 },
        },
      },
    },
  },
  nora: {
    src: '/assets/standees/nora_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.505,"footBottomRatio":0.9906,"headTopRatio":0.0156,"muzzleRel":{"dx":0.215,"h":0.56},"impactRel":{"dx":0.015,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.01,
    aspectRatio: 478 / 640,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#f43f5e', trailColor: '#fb7185', crossupColor: '#e879f9', boostRingColor: '#be123c', dustColor: '#cbd5e1', rimColor: '#f43f5e', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/nora_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.505,"footBottomRatio":0.9906,"headTopRatio":0.0156,"muzzleRel":{"dx":0.215,"h":0.56},"impactRel":{"dx":0.015,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.80 },
          rearHand: { normX: 0.54, h: 0.77 },
          weaponGrip: { normX: 0.54, h: 0.77 },
          weaponPommel: { normX: 0.59, h: 0.73 },
          weaponTip: { normX: 0.80, h: 0.62 },
          leadFoot: { normX: 0.76, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.54, h: 0.66 },
          head: { normX: 0.56, h: 0.89 },
        },
      },
    },
  },
  jet: {
    src: '/assets/standees/jet_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4939,"footBottomRatio":0.9875,"headTopRatio":0.025,"muzzleRel":{"dx":0.2261,"h":0.56},"impactRel":{"dx":0.0261,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.07,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.3,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#e2e8f0', trailColor: '#fb923c', crossupColor: '#ef4444', boostRingColor: '#ea580c', dustColor: '#cbd5e1', rimColor: '#f97316', rimSecondary: '#fde047' },
    frames: {
      idle: {
        src: '/assets/standees/jet_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4939,"footBottomRatio":0.9875,"headTopRatio":0.025,"muzzleRel":{"dx":0.2261,"h":0.56},"impactRel":{"dx":0.0261,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.79 },
          rearHand: { normX: 0.52, h: 0.76 },
          leadFoot: { normX: 0.76, h: 0.08 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.53, h: 0.69 },
          head: { normX: 0.57, h: 0.89 },
        },
      },
    },
  },
  ragna: {
    src: '/assets/standees/ragna_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.5,"footBottomRatio":0.9906,"headTopRatio":0.0281,"muzzleRel":{"dx":0.22,"h":0.56},"impactRel":{"dx":0.02,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.07,
    aspectRatio: 1,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 86,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#1e1b4b', trailColor: '#ef4444', crossupColor: '#b91c1c', boostRingColor: '#991b1b', dustColor: '#94a3b8', rimColor: '#ef4444', rimSecondary: '#f43f5e' },
    frames: {
      idle: {
        src: '/assets/standees/ragna_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.5,"footBottomRatio":0.9906,"headTopRatio":0.0281,"muzzleRel":{"dx":0.22,"h":0.56},"impactRel":{"dx":0.02,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.81, h: 0.55 },
          rearHand: { normX: 0.23, h: 0.53 },
          weaponGrip: { normX: 0.23, h: 0.53 },
          weaponPommel: { normX: 0.12, h: 0.61 },
          weaponTip: { normX: 0.65, h: 0.13 },
          leadFoot: { normX: 0.74, h: 0.06 },
          rearFoot: { normX: 0.22, h: 0.05 },
          chest: { normX: 0.51, h: 0.66 },
          head: { normX: 0.55, h: 0.85 },
        },
      },
    },
  },
  jin: {
    src: '/assets/standees/jin_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.475,"footBottomRatio":0.9797,"headTopRatio":0.0406,"muzzleRel":{"dx":0.245,"h":0.56},"impactRel":{"dx":0.045,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.05,
    aspectRatio: 1,
    footOffsetPct: 2.0,
    footCenterPct: 50,
    shadowWidthPct: 82,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#0ea5e9', secondary: '#bae6fd', trailColor: '#38bdf8', crossupColor: '#60a5fa', boostRingColor: '#0284c7', dustColor: '#e2e8f0', rimColor: '#38bdf8', rimSecondary: '#e0f2fe' },
    frames: {
      idle: {
        src: '/assets/standees/jin_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.475,"footBottomRatio":0.9797,"headTopRatio":0.0406,"muzzleRel":{"dx":0.245,"h":0.56},"impactRel":{"dx":0.045,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.70, h: 0.76 },
          rearHand: { normX: 0.29, h: 0.52 },
          weaponGrip: { normX: 0.29, h: 0.52 },
          weaponPommel: { normX: 0.18, h: 0.48 },
          weaponTip: { normX: 0.84, h: 0.77 },
          leadFoot: { normX: 0.65, h: 0.07 },
          rearFoot: { normX: 0.26, h: 0.06 },
          chest: { normX: 0.48, h: 0.69 },
          head: { normX: 0.49, h: 0.86 },
        },
      },
    },
  },
  noel: {
    src: '/assets/standees/noel_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4943,"footBottomRatio":0.9781,"headTopRatio":0.05,"muzzleRel":{"dx":0.2257,"h":0.56},"impactRel":{"dx":0.0257,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.94,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.2,
    footCenterPct: 50,
    shadowWidthPct: 74,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#2563eb', secondary: '#dc2626', trailColor: '#60a5fa', crossupColor: '#38bdf8', boostRingColor: '#1d4ed8', dustColor: '#e2e8f0', rimColor: '#38bdf8', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/noel_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4943,"footBottomRatio":0.9781,"headTopRatio":0.05,"muzzleRel":{"dx":0.2257,"h":0.56},"impactRel":{"dx":0.0257,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.78, h: 0.75 },
          rearHand: { normX: 0.72, h: 0.58 },
          weaponGrip: { normX: 0.78, h: 0.75 },
          weaponPommel: { normX: 0.736, h: 0.728 },
          weaponTip: { normX: 0.93, h: 0.79 },
          leadFoot: { normX: 0.82, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.50, h: 0.69 },
          head: { normX: 0.52, h: 0.87 },
        },
      },
    },
  },
  tager: {
    src: '/assets/standees/tager_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4924,"footBottomRatio":0.9906,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2276,"h":0.56},"impactRel":{"dx":0.0276,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.33,
    aspectRatio: 1,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 100,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#f59e0b', trailColor: '#ef4444', crossupColor: '#fbbf24', boostRingColor: '#b91c1c', dustColor: '#94a3b8', rimColor: '#f59e0b', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/tager_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4924,"footBottomRatio":0.9906,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2276,"h":0.56},"impactRel":{"dx":0.0276,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.82, h: 0.65 },
          rearHand: { normX: 0.34, h: 0.49 },
          leadFoot: { normX: 0.72, h: 0.06 },
          rearFoot: { normX: 0.25, h: 0.06 },
          chest: { normX: 0.51, h: 0.68 },
          head: { normX: 0.53, h: 0.84 },
        },
      },
    },
  },
  nu13: {
    src: '/assets/standees/nu13_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9797,"headTopRatio":0.0266,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.93,
    aspectRatio: 1,
    footOffsetPct: 2.0,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#38bdf8', secondary: '#e2e8f0', trailColor: '#60a5fa', crossupColor: '#818cf8', boostRingColor: '#2563eb', dustColor: '#cbd5e1', rimColor: '#38bdf8', rimSecondary: '#c084fc' },
    frames: {
      idle: {
        src: '/assets/standees/nu13_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9797,"headTopRatio":0.0266,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.82, h: 0.69 },
          rearHand: { normX: 0.43, h: 0.72 },
          leadFoot: { normX: 0.828, h: 0.06 },
          rearFoot: { normX: 0.25, h: 0.05 },
          chest: { normX: 0.51, h: 0.66 },
          head: { normX: 0.52, h: 0.81 },
        },
      },
    },
  },
  bang: {
    src: '/assets/standees/bang_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.5333,"footBottomRatio":0.9953,"headTopRatio":0.0297,"muzzleRel":{"dx":0.1867,"h":0.56},"impactRel":{"dx":-0.0133,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.11,
    aspectRatio: 1,
    footOffsetPct: 0.5,
    footCenterPct: 50,
    shadowWidthPct: 84,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ef4444', secondary: '#f59e0b', trailColor: '#fb923c', crossupColor: '#fde047', boostRingColor: '#dc2626', dustColor: '#cbd5e1', rimColor: '#f59e0b', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/bang_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.5333,"footBottomRatio":0.9953,"headTopRatio":0.0297,"muzzleRel":{"dx":0.1867,"h":0.56},"impactRel":{"dx":-0.0133,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.53, h: 0.67 },
          rearHand: { normX: 0.28, h: 0.65 },
          leadFoot: { normX: 0.72, h: 0.05 },
          rearFoot: { normX: 0.25, h: 0.05 },
          chest: { normX: 0.49, h: 0.61 },
          head: { normX: 0.52, h: 0.79 },
        },
      },
    },
  },
  platinum: {
    src: '/assets/standees/platinum_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4881,"footBottomRatio":0.9828,"headTopRatio":0.0438,"muzzleRel":{"dx":0.2319,"h":0.56},"impactRel":{"dx":0.0319,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.86,
    aspectRatio: 1,
    footOffsetPct: 1.7,
    footCenterPct: 50,
    shadowWidthPct: 70,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#ec4899', secondary: '#fbbf24', trailColor: '#f472b6', crossupColor: '#38bdf8', boostRingColor: '#db2777', dustColor: '#e2e8f0', rimColor: '#fbbf24', rimSecondary: '#f472b6' },
    frames: {
      idle: {
        src: '/assets/standees/platinum_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4881,"footBottomRatio":0.9828,"headTopRatio":0.0438,"muzzleRel":{"dx":0.2319,"h":0.56},"impactRel":{"dx":0.0319,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.62, h: 0.64 },
          rearHand: { normX: 0.41, h: 0.68 },
          weaponGrip: { normX: 0.62, h: 0.64 },
          weaponPommel: { normX: 0.22, h: 0.73 },
          weaponTip: { normX: 0.87, h: 0.74 },
          leadFoot: { normX: 0.73, h: 0.08 },
          rearFoot: { normX: 0.24, h: 0.07 },
          chest: { normX: 0.48, h: 0.62 },
          head: { normX: 0.48, h: 0.84 },
        },
      },
    },
  },
  taokaka: {
    src: '/assets/standees/taokaka_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4906,"footBottomRatio":0.9766,"headTopRatio":0.0625,"muzzleRel":{"dx":0.2294,"h":0.56},"impactRel":{"dx":0.0294,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.97,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.3,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#eab308', secondary: '#dc2626', trailColor: '#facc15', crossupColor: '#f87171', boostRingColor: '#ca8a04', dustColor: '#fef08a', rimColor: '#facc15', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/taokaka_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4906,"footBottomRatio":0.9766,"headTopRatio":0.0625,"muzzleRel":{"dx":0.2294,"h":0.56},"impactRel":{"dx":0.0294,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.78, h: 0.62 },
          rearHand: { normX: 0.25, h: 0.56 },
          leadFoot: { normX: 0.82, h: 0.08 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.51, h: 0.62 },
          head: { normX: 0.54, h: 0.82 },
        },
      },
    },
  },
  makoto: {
    src: '/assets/standees/makoto_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5,"footBottomRatio":0.9719,"headTopRatio":0.0406,"muzzleRel":{"dx":0.22,"h":0.56},"impactRel":{"dx":0.02,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.98,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.8,
    footCenterPct: 50,
    shadowWidthPct: 80,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f59e0b', secondary: '#1d4ed8', trailColor: '#fbbf24', crossupColor: '#60a5fa', boostRingColor: '#d97706', dustColor: '#fde68a', rimColor: '#fbbf24', rimSecondary: '#3b82f6' },
    frames: {
      idle: {
        src: '/assets/standees/makoto_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5,"footBottomRatio":0.9719,"headTopRatio":0.0406,"muzzleRel":{"dx":0.22,"h":0.56},"impactRel":{"dx":0.02,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.84, h: 0.73 },
          rearHand: { normX: 0.42, h: 0.55 },
          weaponGrip: { normX: 0.84, h: 0.73 },
          weaponPommel: { normX: 0.76, h: 0.58 },
          weaponTip: { normX: 0.93, h: 0.73 },
          leadFoot: { normX: 0.82, h: 0.08 },
          rearFoot: { normX: 0.15, h: 0.06 },
          chest: { normX: 0.52, h: 0.67 },
          head: { normX: 0.53, h: 0.85 },
        },
      },
    },
  },
  mai: {
    src: '/assets/standees/mai_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4582,"footBottomRatio":0.9813,"headTopRatio":0.0359,"muzzleRel":{"dx":0.2618,"h":0.56},"impactRel":{"dx":0.0618,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.01,
    aspectRatio: 1,
    footOffsetPct: 1.9,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#2563eb', secondary: '#a855f7', trailColor: '#60a5fa', crossupColor: '#c084fc', boostRingColor: '#1d4ed8', dustColor: '#e2e8f0', rimColor: '#38bdf8', rimSecondary: '#c084fc' },
    frames: {
      idle: {
        src: '/assets/standees/mai_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4582,"footBottomRatio":0.9813,"headTopRatio":0.0359,"muzzleRel":{"dx":0.2618,"h":0.56},"impactRel":{"dx":0.0618,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.62, h: 0.53 },
          rearHand: { normX: 0.49, h: 0.46 },
          weaponGrip: { normX: 0.49, h: 0.46 },
          weaponPommel: { normX: 0.16, h: 0.80 },
          weaponTip: { normX: 0.90, h: 0.08 },
          leadFoot: { normX: 0.57, h: 0.07 },
          rearFoot: { normX: 0.33, h: 0.05 },
          chest: { normX: 0.48, h: 0.67 },
          head: { normX: 0.49, h: 0.82 },
        },
      },
    },
  },
  rachel: {
    src: '/assets/standees/rachel_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5019,"footBottomRatio":0.9813,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2181,"h":0.56},"impactRel":{"dx":0.0181,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.87,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.9,
    footCenterPct: 50,
    shadowWidthPct: 72,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#a855f7', trailColor: '#f43f5e', crossupColor: '#c084fc', boostRingColor: '#991b1b', dustColor: '#cbd5e1', rimColor: '#f43f5e', rimSecondary: '#c084fc' },
    frames: {
      idle: {
        src: '/assets/standees/rachel_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5019,"footBottomRatio":0.9813,"headTopRatio":0.0344,"muzzleRel":{"dx":0.2181,"h":0.56},"impactRel":{"dx":0.0181,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.72, h: 0.69 },
          rearHand: { normX: 0.25, h: 0.68 },
          weaponGrip: { normX: 0.72, h: 0.69 },
          weaponPommel: { normX: 0.84, h: 0.70 },
          weaponTip: { normX: 0.17, h: 0.90 },
          leadFoot: { normX: 0.56, h: 0.05 },
          rearFoot: { normX: 0.40, h: 0.09 },
          chest: { normX: 0.53, h: 0.61 },
          head: { normX: 0.54, h: 0.82 },
        },
      },
    },
  },
  sol: {
    src: '/assets/standees/sol_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4914,"footBottomRatio":0.9891,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2286,"h":0.56},"impactRel":{"dx":0.0286,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.05,
    aspectRatio: 1,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 86,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#f97316', trailColor: '#fb923c', crossupColor: '#fde047', boostRingColor: '#b91c1c', dustColor: '#fed7aa', rimColor: '#f97316', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/sol_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4914,"footBottomRatio":0.9891,"headTopRatio":0.0203,"muzzleRel":{"dx":0.2286,"h":0.56},"impactRel":{"dx":0.0286,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.76, h: 0.72 },
          rearHand: { normX: 0.36, h: 0.56 },
          weaponGrip: { normX: 0.76, h: 0.72 },
          weaponPommel: { normX: 0.85, h: 0.67 },
          weaponTip: { normX: 0.27, h: 0.93 },
          leadFoot: { normX: 0.73, h: 0.07 },
          rearFoot: { normX: 0.24, h: 0.05 },
          chest: { normX: 0.51, h: 0.64 },
          head: { normX: 0.54, h: 0.83 },
        },
      },
    },
  },
  ky: {
    src: '/assets/standees/ky_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.485,"footBottomRatio":0.9797,"headTopRatio":0.0422,"muzzleRel":{"dx":0.235,"h":0.56},"impactRel":{"dx":0.035,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.05,
    aspectRatio: 1,
    footOffsetPct: 2.0,
    footCenterPct: 50,
    shadowWidthPct: 80,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#2563eb', secondary: '#fbbf24', trailColor: '#60a5fa', crossupColor: '#38bdf8', boostRingColor: '#1d4ed8', dustColor: '#e2e8f0', rimColor: '#38bdf8', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/ky_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.485,"footBottomRatio":0.9797,"headTopRatio":0.0422,"muzzleRel":{"dx":0.235,"h":0.56},"impactRel":{"dx":0.035,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.70, h: 0.76 },
          rearHand: { normX: 0.29, h: 0.50 },
          weaponGrip: { normX: 0.29, h: 0.50 },
          weaponPommel: { normX: 0.19, h: 0.48 },
          weaponTip: { normX: 0.85, h: 0.77 },
          leadFoot: { normX: 0.65, h: 0.07 },
          rearFoot: { normX: 0.26, h: 0.06 },
          chest: { normX: 0.49, h: 0.67 },
          head: { normX: 0.49, h: 0.86 },
        },
      },
    },
  },
  chipp: {
    src: '/assets/standees/chipp_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4894,"footBottomRatio":0.9906,"headTopRatio":0.0141,"muzzleRel":{"dx":0.2306,"h":0.56},"impactRel":{"dx":0.0306,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.02,
    aspectRatio: 478 / 640,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 82,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#a855f7', secondary: '#e2e8f0', trailColor: '#c084fc', crossupColor: '#38bdf8', boostRingColor: '#7e22ce', dustColor: '#cbd5e1', rimColor: '#c084fc', rimSecondary: '#38bdf8' },
    frames: {
      idle: {
        src: '/assets/standees/chipp_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4894,"footBottomRatio":0.9906,"headTopRatio":0.0141,"muzzleRel":{"dx":0.2306,"h":0.56},"impactRel":{"dx":0.0306,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.87, h: 0.77 },
          rearHand: { normX: 0.56, h: 0.74 },
          weaponGrip: { normX: 0.56, h: 0.74 },
          weaponPommel: { normX: 0.28, h: 0.69 },
          weaponTip: { normX: 0.21, h: 0.84 },
          leadFoot: { normX: 0.78, h: 0.05 },
          rearFoot: { normX: 0.14, h: 0.04 },
          chest: { normX: 0.50, h: 0.67 },
          head: { normX: 0.56, h: 0.88 },
        },
      },
    },
  },
  millia: {
    src: '/assets/standees/millia_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.505,"footBottomRatio":0.9844,"headTopRatio":0.0438,"muzzleRel":{"dx":0.215,"h":0.56},"impactRel":{"dx":0.015,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.02,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.6,
    footCenterPct: 50,
    shadowWidthPct: 76,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#eab308', secondary: '#38bdf8', trailColor: '#fde047', crossupColor: '#60a5fa', boostRingColor: '#ca8a04', dustColor: '#fef08a', rimColor: '#facc15', rimSecondary: '#38bdf8' },
    frames: {
      idle: {
        src: '/assets/standees/millia_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.505,"footBottomRatio":0.9844,"headTopRatio":0.0438,"muzzleRel":{"dx":0.215,"h":0.56},"impactRel":{"dx":0.015,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.65, h: 0.79 },
          rearHand: { normX: 0.48, h: 0.58 },
          leadFoot: { normX: 0.69, h: 0.06 },
          rearFoot: { normX: 0.33, h: 0.04 },
          chest: { normX: 0.54, h: 0.67 },
          head: { normX: 0.55, h: 0.83 },
        },
      },
    },
  },
  faust: {
    src: '/assets/standees/faust_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.5469,"footBottomRatio":0.9891,"headTopRatio":0.0531,"muzzleRel":{"dx":0.1731,"h":0.66},"impactRel":{"dx":-0.0269,"h":0.58}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.40,
    aspectRatio: 1,
    footOffsetPct: 1.1,
    footCenterPct: 50,
    shadowWidthPct: 92,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#10b981', secondary: '#dc2626', trailColor: '#34d399', crossupColor: '#a855f7', boostRingColor: '#059669', dustColor: '#cbd5e1', rimColor: '#34d399', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/faust_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.5469,"footBottomRatio":0.9891,"headTopRatio":0.0531,"muzzleRel":{"dx":0.1731,"h":0.66},"impactRel":{"dx":-0.0269,"h":0.58}},
        uvSockets: {
          leadHand: { normX: 0.76, h: 0.66 },
          rearHand: { normX: 0.47, h: 0.51 },
          weaponGrip: { normX: 0.47, h: 0.51 },
          weaponPommel: { normX: 0.29, h: 0.28 },
          weaponTip: { normX: 0.911, h: 0.969 },
          leadFoot: { normX: 0.73, h: 0.06 },
          rearFoot: { normX: 0.35, h: 0.05 },
          chest: { normX: 0.55, h: 0.68 },
          head: { normX: 0.57, h: 0.90 },
        },
      },
    },
  },
  axl: {
    src: '/assets/standees/axl_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.505,"footBottomRatio":0.9906,"headTopRatio":0.05,"muzzleRel":{"dx":0.215,"h":0.56},"impactRel":{"dx":0.015,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.05,
    aspectRatio: 1,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 84,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f59e0b', secondary: '#ef4444', trailColor: '#fb923c', crossupColor: '#38bdf8', boostRingColor: '#d97706', dustColor: '#fde68a', rimColor: '#f59e0b', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/axl_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.505,"footBottomRatio":0.9906,"headTopRatio":0.05,"muzzleRel":{"dx":0.215,"h":0.56},"impactRel":{"dx":0.015,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.76, h: 0.68 },
          rearHand: { normX: 0.29, h: 0.48 },
          weaponGrip: { normX: 0.76, h: 0.68 },
          weaponPommel: { normX: 0.21, h: 0.49 },
          weaponTip: { normX: 0.82, h: 0.82 },
          leadFoot: { normX: 0.69, h: 0.06 },
          rearFoot: { normX: 0.28, h: 0.05 },
          chest: { normX: 0.52, h: 0.67 },
          head: { normX: 0.53, h: 0.85 },
        },
      },
    },
  },
  baiken: {
    src: '/assets/standees/baiken_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.4774,"footBottomRatio":0.9906,"headTopRatio":0.0281,"muzzleRel":{"dx":0.2426,"h":0.56},"impactRel":{"dx":0.0426,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.96,
    aspectRatio: 1,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f472b6', secondary: '#dc2626', trailColor: '#fda4af', crossupColor: '#fb7185', boostRingColor: '#be123c', dustColor: '#e2e8f0', rimColor: '#fda4af', rimSecondary: '#ef4444' },
    frames: {
      idle: {
        src: '/assets/standees/baiken_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.4774,"footBottomRatio":0.9906,"headTopRatio":0.0281,"muzzleRel":{"dx":0.2426,"h":0.56},"impactRel":{"dx":0.0426,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.70, h: 0.55 },
          rearHand: { normX: 0.34, h: 0.51 },
          weaponGrip: { normX: 0.70, h: 0.55 },
          weaponPommel: { normX: 0.65, h: 0.45 },
          weaponTip: { normX: 0.92, h: 0.87 },
          leadFoot: { normX: 0.67, h: 0.05 },
          rearFoot: { normX: 0.31, h: 0.04 },
          chest: { normX: 0.51, h: 0.65 },
          head: { normX: 0.51, h: 0.82 },
        },
      },
    },
  },
  anji: {
    src: '/assets/standees/anji_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.475,"footBottomRatio":0.9812,"headTopRatio":0.0453,"muzzleRel":{"dx":0.245,"h":0.56},"impactRel":{"dx":0.045,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.06,
    aspectRatio: 1,
    footOffsetPct: 1.9,
    footCenterPct: 50,
    shadowWidthPct: 86,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#2563eb', secondary: '#fbbf24', trailColor: '#60a5fa', crossupColor: '#34d399', boostRingColor: '#1d4ed8', dustColor: '#fde68a', rimColor: '#38bdf8', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/anji_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.475,"footBottomRatio":0.9812,"headTopRatio":0.0453,"muzzleRel":{"dx":0.245,"h":0.56},"impactRel":{"dx":0.045,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.81, h: 0.78 },
          rearHand: { normX: 0.22, h: 0.56 },
          weaponGrip: { normX: 0.81, h: 0.78 },
          weaponPommel: { normX: 0.14, h: 0.55 },
          weaponTip: { normX: 0.92, h: 0.86 },
          leadFoot: { normX: 0.70, h: 0.05 },
          rearFoot: { normX: 0.27, h: 0.05 },
          chest: { normX: 0.48, h: 0.68 },
          head: { normX: 0.51, h: 0.86 },
        },
      },
    },
  },
  giovanna: {
    src: '/assets/standees/giovanna_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.492,"footBottomRatio":0.9734,"headTopRatio":0.0391,"muzzleRel":{"dx":0.228,"h":0.56},"impactRel":{"dx":0.028,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.00,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.7,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#10b981', secondary: '#ea580c', trailColor: '#34d399', crossupColor: '#6ee7b7', boostRingColor: '#059669', dustColor: '#cbd5e1', rimColor: '#34d399', rimSecondary: '#fb923c' },
    frames: {
      idle: {
        src: '/assets/standees/giovanna_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.492,"footBottomRatio":0.9734,"headTopRatio":0.0391,"muzzleRel":{"dx":0.228,"h":0.56},"impactRel":{"dx":0.028,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.84, h: 0.71 },
          rearHand: { normX: 0.45, h: 0.74 },
          leadFoot: { normX: 0.83, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.06 },
          chest: { normX: 0.53, h: 0.67 },
          head: { normX: 0.55, h: 0.85 },
        },
      },
    },
  },
  ramlethal: {
    src: '/assets/standees/ramlethal_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.479,"footBottomRatio":0.9797,"headTopRatio":0.0563,"muzzleRel":{"dx":0.241,"h":0.56},"impactRel":{"dx":0.041,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.00,
    aspectRatio: 1,
    footOffsetPct: 2.0,
    footCenterPct: 50,
    shadowWidthPct: 82,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#10b981', secondary: '#f8fafc', trailColor: '#34d399', crossupColor: '#facc15', boostRingColor: '#059669', dustColor: '#e2e8f0', rimColor: '#34d399', rimSecondary: '#fbbf24' },
    frames: {
      idle: {
        src: '/assets/standees/ramlethal_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.479,"footBottomRatio":0.9797,"headTopRatio":0.0563,"muzzleRel":{"dx":0.241,"h":0.56},"impactRel":{"dx":0.041,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.63, h: 0.50 },
          rearHand: { normX: 0.37, h: 0.46 },
          weaponGrip: { normX: 0.37, h: 0.46 },
          weaponPommel: { normX: 0.30, h: 0.53 },
          weaponTip: { normX: 0.73, h: 0.21 },
          leadFoot: { normX: 0.61, h: 0.07 },
          rearFoot: { normX: 0.37, h: 0.05 },
          chest: { normX: 0.50, h: 0.65 },
          head: { normX: 0.52, h: 0.83 },
        },
      },
    },
  },
  jacko: {
    src: '/assets/standees/jacko_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.4759,"footBottomRatio":0.9719,"headTopRatio":0.0391,"muzzleRel":{"dx":0.2441,"h":0.56},"impactRel":{"dx":0.0441,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 0.98,
    aspectRatio: 478 / 640,
    footOffsetPct: 2.8,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#f97316', secondary: '#e2e8f0', trailColor: '#fb923c', crossupColor: '#facc15', boostRingColor: '#ea580c', dustColor: '#fed7aa', rimColor: '#fb923c', rimSecondary: '#f43f5e' },
    frames: {
      idle: {
        src: '/assets/standees/jacko_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.4759,"footBottomRatio":0.9719,"headTopRatio":0.0391,"muzzleRel":{"dx":0.2441,"h":0.56},"impactRel":{"dx":0.0441,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.85, h: 0.73 },
          rearHand: { normX: 0.37, h: 0.60 },
          leadFoot: { normX: 0.81, h: 0.06 },
          rearFoot: { normX: 0.14, h: 0.05 },
          chest: { normX: 0.51, h: 0.66 },
          head: { normX: 0.55, h: 0.85 },
        },
      },
    },
  },
  ino: {
    src: '/assets/standees/ino_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9922,"headTopRatio":0.0125,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.06,
    aspectRatio: 1,
    footOffsetPct: 0.8,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#a855f7', trailColor: '#f43f5e', crossupColor: '#c084fc', boostRingColor: '#b91c1c', dustColor: '#e2e8f0', rimColor: '#f43f5e', rimSecondary: '#c084fc' },
    frames: {
      idle: {
        src: '/assets/standees/ino_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9922,"headTopRatio":0.0125,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.67, h: 0.62 },
          rearHand: { normX: 0.35, h: 0.54 },
          weaponGrip: { normX: 0.67, h: 0.62 },
          weaponPommel: { normX: 0.29, h: 0.48 },
          weaponTip: { normX: 0.77, h: 0.69 },
          leadFoot: { normX: 0.69, h: 0.04 },
          rearFoot: { normX: 0.31, h: 0.04 },
          chest: { normX: 0.48, h: 0.65 },
          head: { normX: 0.51, h: 0.79 },
        },
      },
    },
  },
  leo: {
    src: '/assets/standees/leo_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.515,"footBottomRatio":0.9969,"headTopRatio":0.0219,"muzzleRel":{"dx":0.205,"h":0.56},"impactRel":{"dx":0.005,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.12,
    aspectRatio: 1,
    footOffsetPct: 0.3,
    footCenterPct: 50,
    shadowWidthPct: 86,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#d97706', secondary: '#dc2626', trailColor: '#fbbf24', crossupColor: '#f87171', boostRingColor: '#b45309', dustColor: '#fde68a', rimColor: '#f59e0b', rimSecondary: '#dc2626' },
    frames: {
      idle: {
        src: '/assets/standees/leo_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.515,"footBottomRatio":0.9969,"headTopRatio":0.0219,"muzzleRel":{"dx":0.205,"h":0.56},"impactRel":{"dx":0.005,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.80, h: 0.80 },
          rearHand: { normX: 0.25, h: 0.43 },
          weaponGrip: { normX: 0.25, h: 0.43 },
          weaponPommel: { normX: 0.19, h: 0.46 },
          weaponTip: { normX: 0.80, h: 0.26 },
          leadFoot: { normX: 0.67, h: 0.06 },
          rearFoot: { normX: 0.31, h: 0.05 },
          chest: { normX: 0.54, h: 0.65 },
          head: { normX: 0.53, h: 0.85 },
        },
      },
    },
  },
  nagoriyuki: {
    src: '/assets/standees/nagoriyuki_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.49,"footBottomRatio":0.9938,"headTopRatio":0.0141,"muzzleRel":{"dx":0.23,"h":0.56},"impactRel":{"dx":0.03,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.18,
    aspectRatio: 1,
    footOffsetPct: 0.6,
    footCenterPct: 50,
    shadowWidthPct: 88,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#dc2626', secondary: '#e2e8f0', trailColor: '#f43f5e', crossupColor: '#fb7185', boostRingColor: '#991b1b', dustColor: '#e2e8f0', rimColor: '#ef4444', rimSecondary: '#f8fafc' },
    frames: {
      idle: {
        src: '/assets/standees/nagoriyuki_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.49,"footBottomRatio":0.9938,"headTopRatio":0.0141,"muzzleRel":{"dx":0.23,"h":0.56},"impactRel":{"dx":0.03,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.57, h: 0.54 },
          rearHand: { normX: 0.40, h: 0.48 },
          weaponGrip: { normX: 0.40, h: 0.48 },
          weaponPommel: { normX: 0.30, h: 0.42 },
          weaponTip: { normX: 0.92, h: 0.83 },
          leadFoot: { normX: 0.69, h: 0.05 },
          rearFoot: { normX: 0.20, h: 0.04 },
          chest: { normX: 0.50, h: 0.66 },
          head: { normX: 0.49, h: 0.84 },
        },
      },
    },
  },
  slayer: {
    src: '/assets/standees/slayer_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.515,"footBottomRatio":0.9875,"headTopRatio":0.0266,"muzzleRel":{"dx":0.205,"h":0.56},"impactRel":{"dx":0.005,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.07,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.3,
    footCenterPct: 50,
    shadowWidthPct: 84,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#991b1b', secondary: '#cbd5e1', trailColor: '#f43f5e', crossupColor: '#fbbf24', boostRingColor: '#7f1d1d', dustColor: '#cbd5e1', rimColor: '#ef4444', rimSecondary: '#e2e8f0' },
    frames: {
      idle: {
        src: '/assets/standees/slayer_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.515,"footBottomRatio":0.9875,"headTopRatio":0.0266,"muzzleRel":{"dx":0.205,"h":0.56},"impactRel":{"dx":0.005,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.86, h: 0.83 },
          rearHand: { normX: 0.57, h: 0.77 },
          leadFoot: { normX: 0.73, h: 0.05 },
          rearFoot: { normX: 0.15, h: 0.04 },
          chest: { normX: 0.53, h: 0.67 },
          head: { normX: 0.53, h: 0.86 },
        },
      },
    },
  },
  testament: {
    src: '/assets/standees/testament_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9906,"headTopRatio":0.0359,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.12,
    aspectRatio: 1,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 82,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#9f1239', secondary: '#cbd5e1', trailColor: '#fb7185', crossupColor: '#c084fc', boostRingColor: '#881337', dustColor: '#94a3b8', rimColor: '#f43f5e', rimSecondary: '#e2e8f0' },
    frames: {
      idle: {
        src: '/assets/standees/testament_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9906,"headTopRatio":0.0359,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.65, h: 0.44 },
          rearHand: { normX: 0.43, h: 0.44 },
          weaponGrip: { normX: 0.43, h: 0.44 },
          weaponPommel: { normX: 0.82, h: 0.07 },
          weaponTip: { normX: 0.46, h: 0.94 },
          leadFoot: { normX: 0.59, h: 0.05 },
          rearFoot: { normX: 0.39, h: 0.04 },
          chest: { normX: 0.51, h: 0.65 },
          head: { normX: 0.51, h: 0.80 },
        },
      },
    },
  },
  happychaos: {
    src: '/assets/standees/happychaos_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9922,"headTopRatio":0.0203,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.06,
    aspectRatio: 478 / 640,
    footOffsetPct: 0.8,
    footCenterPct: 50,
    shadowWidthPct: 80,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#38bdf8', secondary: '#a855f7', trailColor: '#60a5fa', crossupColor: '#fbbf24', boostRingColor: '#0284c7', dustColor: '#cbd5e1', rimColor: '#38bdf8', rimSecondary: '#c084fc' },
    frames: {
      idle: {
        src: '/assets/standees/happychaos_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.495,"footBottomRatio":0.9922,"headTopRatio":0.0203,"muzzleRel":{"dx":0.225,"h":0.56},"impactRel":{"dx":0.025,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.74, h: 0.52 },
          rearHand: { normX: 0.37, h: 0.48 },
          weaponGrip: { normX: 0.74, h: 0.52 },
          weaponPommel: { normX: 0.72, h: 0.51 },
          weaponTip: { normX: 0.93, h: 0.42 },
          leadFoot: { normX: 0.65, h: 0.08 },
          rearFoot: { normX: 0.31, h: 0.04 },
          chest: { normX: 0.49, h: 0.66 },
          head: { normX: 0.51, h: 0.83 },
        },
      },
    },
  },
  goldlewis: {
    src: '/assets/standees/goldlewis_standee.webp',
    calibration: {"width":640,"height":640,"anchorXRatio":0.515,"footBottomRatio":0.9906,"headTopRatio":0.0234,"muzzleRel":{"dx":0.205,"h":0.56},"impactRel":{"dx":0.005,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.23,
    aspectRatio: 1,
    footOffsetPct: 0.9,
    footCenterPct: 50,
    shadowWidthPct: 88,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#eab308', secondary: '#475569', trailColor: '#facc15', crossupColor: '#38bdf8', boostRingColor: '#ca8a04', dustColor: '#fde68a', rimColor: '#facc15', rimSecondary: '#94a3b8' },
    frames: {
      idle: {
        src: '/assets/standees/goldlewis_standee.webp',
        calibration: {"width":640,"height":640,"anchorXRatio":0.515,"footBottomRatio":0.9906,"headTopRatio":0.0234,"muzzleRel":{"dx":0.205,"h":0.56},"impactRel":{"dx":0.005,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.70, h: 0.73 },
          rearHand: { normX: 0.45, h: 0.55 },
          weaponGrip: { normX: 0.45, h: 0.55 },
          weaponPommel: { normX: 0.25, h: 0.50 },
          weaponTip: { normX: 0.76, h: 0.79 },
          leadFoot: { normX: 0.69, h: 0.06 },
          rearFoot: { normX: 0.35, h: 0.05 },
          chest: { normX: 0.52, h: 0.68 },
          head: { normX: 0.52, h: 0.87 },
        },
      },
    },
  },
  zato1: {
    src: '/assets/standees/zato1_standee.webp',
    calibration: {"width":478,"height":640,"anchorXRatio":0.5007,"footBottomRatio":0.9828,"headTopRatio":0.0641,"muzzleRel":{"dx":0.2193,"h":0.56},"impactRel":{"dx":0.0193,"h":0.54}},
    nativeFacing: 'right',
    supportedFacings: ['left', 'right'],
    heightScale: 1.09,
    aspectRatio: 478 / 640,
    footOffsetPct: 1.7,
    footCenterPct: 50,
    shadowWidthPct: 78,
    matteMode: 'none',
    vfxPolicy: 'procedural_exceed_only',
    visualProfile: { primary: '#475569', secondary: '#a855f7', trailColor: '#94a3b8', crossupColor: '#c084fc', boostRingColor: '#334155', dustColor: '#cbd5e1', rimColor: '#c084fc', rimSecondary: '#64748b' },
    frames: {
      idle: {
        src: '/assets/standees/zato1_standee.webp',
        calibration: {"width":478,"height":640,"anchorXRatio":0.5007,"footBottomRatio":0.9828,"headTopRatio":0.0641,"muzzleRel":{"dx":0.2193,"h":0.56},"impactRel":{"dx":0.0193,"h":0.54}},
        uvSockets: {
          leadHand: { normX: 0.81, h: 0.74 },
          rearHand: { normX: 0.51, h: 0.71 },
          leadFoot: { normX: 0.82, h: 0.06 },
          rearFoot: { normX: 0.22, h: 0.05 },
          chest: { normX: 0.50, h: 0.66 },
          head: { normX: 0.53, h: 0.84 },
        },
      },
    },
  },
};

function normalizeFacingDirection(facing) {
  return (facing === 'left' || facing === 'facing-left') ? 'left' : 'right';
}

const DEFAULT_STANDEE_VISUAL_PROFILE = { primary: '#e2e8f0', secondary: '#94a3b8', trailColor: '#cbd5e1', crossupColor: '#e2e8f0', boostRingColor: '#f8fafc', dustColor: '#94a3b8', rimColor: '#e2e8f0', rimSecondary: '#94a3b8' };

function getStandeeVisualProfile(characterKey) {
  const spec = getStandeeSpec(characterKey);
  return (spec && spec.visualProfile) ? spec.visualProfile : DEFAULT_STANDEE_VISUAL_PROFILE;
}

function getStandeeSpec(characterKey) {
  if (!characterKey || typeof characterKey !== 'string') return null;
  return FIGHTER_STANDEES[characterKey] || null;
}

function getStandeeFrameSpec(characterKey, frameKey = 'idle') {
  const spec = getStandeeSpec(characterKey);
  if (!spec) return null;
  const fKey = frameKey || 'idle';
  if (spec.frames && spec.frames[fKey]) {
    return spec.frames[fKey];
  }
  if (spec.frames && spec.frames.idle) {
    return spec.frames.idle;
  }
  return { src: spec.src, uvSockets: null };
}

function shouldFlipStandee(nativeFacing, currentFacing) {
  const nativeDir = normalizeFacingDirection(nativeFacing);
  const curDir = normalizeFacingDirection(currentFacing);
  return nativeDir !== curDir;
}

// Resolves full directional render state for a fighter standee in either
// 'left' or 'right' facing. Supports dedicated directional assets (srcLeft /
// srcRight) as well as automatic mirroring from a single nativeFacing asset.
function resolveStandeeFacing(characterKey, currentFacing) {
  const spec = getStandeeSpec(characterKey);
  if (!spec) return null;
  const targetDir = normalizeFacingDirection(currentFacing);
  if (targetDir === 'left' && spec.srcLeft) {
    return {
      facing: 'left',
      nativeFacing: 'left',
      src: spec.srcLeft,
      flipped: false,
    };
  }
  if (targetDir === 'right' && spec.srcRight) {
    return {
      facing: 'right',
      nativeFacing: 'right',
      src: spec.srcRight,
      flipped: false,
    };
  }
  const nativeDir = normalizeFacingDirection(spec.nativeFacing);
  return {
    facing: targetDir,
    nativeFacing: nativeDir,
    src: spec.src,
    flipped: nativeDir !== targetDir,
  };
}

function hasTransparentBorder(data, width, height) {
  if (!data || width <= 0 || height <= 0) return false;
  let sampled = 0;
  let transparent = 0;
  const stepX = Math.max(1, Math.floor(width / 48));
  const stepY = Math.max(1, Math.floor(height / 48));
  for (let x = 0; x < width; x += stepX) {
    sampled += 2;
    if (data[(x) * 4 + 3] < 245) transparent++;
    if (data[((height - 1) * width + x) * 4 + 3] < 245) transparent++;
  }
  for (let y = 0; y < height; y += stepY) {
    sampled += 2;
    if (data[(y * width) * 4 + 3] < 245) transparent++;
    if (data[(y * width + (width - 1)) * 4 + 3] < 245) transparent++;
  }
  return sampled > 0 && (transparent / sampled) >= 0.1;
}

// Pure RGBA pixel-matting kernel (no DOM required, unit-testable in Node).
// Mutates `data` (Uint8ClampedArray, length width*height*4) in place and
// returns stats { clearedPixels, matted }.
// Handles both warm fire auras (Ken, C. Viper) and cool cyan ki auras (Ryu)
// while preserving enclosed white/cream clothing like Ryu's karate gi.
function matteStandeeRgba(data, width, height, opts = {}) {
  const n = width * height;
  if (!data || data.length < n * 4 || n === 0) {
    return { clearedPixels: 0, matted: false };
  }
  if (!opts.force && hasTransparentBorder(data, width, height)) {
    return { clearedPixels: 0, matted: false };
  }

  const candMinRgb = opts.candMinRgb != null ? opts.candMinRgb : 232;
  const candMaxSat = opts.candMaxSat != null ? opts.candMaxSat : 14;
  const holeMinSize = opts.holeMinSize != null ? opts.holeMinSize : 16;
  const holeAvgMin = opts.holeAvgMin != null ? opts.holeAvgMin : 247;
  const holeAvgSat = opts.holeAvgSat != null ? opts.holeAvgSat : 6;
  const bgRef = 252;

  // Detect chroma-green (#00D856 family) backdrop on perimeter or explicit opts.backdrop
  let useGreenBackdrop = opts.backdrop === 'green';
  if (!useGreenBackdrop && opts.backdrop !== 'white') {
    let sampled = 0;
    let greenMatches = 0;
    const isGreenBorder = (x, y) => {
      const p = (y * width + x) * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2], a = data[p + 3];
      if (a < 16) return false;
      const maxRB = r > b ? r : b;
      return g >= 145 && (g - maxRB) >= 40 && r <= 130 && b <= 150;
    };
    for (let x = 0; x < width; x += 2) {
      sampled++;
      if (isGreenBorder(x, 0)) greenMatches++;
      if (height > 1) {
        sampled++;
        if (isGreenBorder(x, height - 1)) greenMatches++;
      }
    }
    for (let y = 1; y < height - 1; y += 2) {
      sampled++;
      if (isGreenBorder(0, y)) greenMatches++;
      if (width > 1) {
        sampled++;
        if (isGreenBorder(width - 1, y)) greenMatches++;
      }
    }
    if (sampled > 0 && greenMatches / sampled >= 0.45) {
      useGreenBackdrop = true;
    }
  }

  if (useGreenBackdrop) {
    const isCandG = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2], a = data[p + 3];
      if (a < 16) {
        isCandG[i] = 1;
        continue;
      }
      const maxRB = r > b ? r : b;
      if (g >= 115 && (g - maxRB) >= 30 && r <= 155 && b <= 170) {
        isCandG[i] = 1;
      }
    }

    const visitedG = new Uint8Array(n);
    const bgMaskG = new Uint8Array(n);
    const queueG = new Int32Array(n);
    let clearedG = 0;

    for (let i = 0; i < n; i++) {
      if (!isCandG[i] || visitedG[i]) continue;
      let head = 0;
      let tail = 0;
      queueG[tail++] = i;
      visitedG[i] = 1;
      let touchesBorder = false;
      let sumExcess = 0;

      while (head < tail) {
        const cur = queueG[head++];
        const cx = cur % width;
        const cy = (cur / width) | 0;
        if (cx === 0 || cy === 0 || cx === width - 1 || cy === height - 1) {
          touchesBorder = true;
        }
        const p = cur * 4;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const maxRB = r > b ? r : b;
        sumExcess += (g - maxRB);

        if (cx > 0) {
          const nb = cur - 1;
          if (isCandG[nb] && !visitedG[nb]) { visitedG[nb] = 1; queueG[tail++] = nb; }
        }
        if (cx < width - 1) {
          const nb = cur + 1;
          if (isCandG[nb] && !visitedG[nb]) { visitedG[nb] = 1; queueG[tail++] = nb; }
        }
        if (cy > 0) {
          const nb = cur - width;
          if (isCandG[nb] && !visitedG[nb]) { visitedG[nb] = 1; queueG[tail++] = nb; }
        }
        if (cy < height - 1) {
          const nb = cur + width;
          if (isCandG[nb] && !visitedG[nb]) { visitedG[nb] = 1; queueG[tail++] = nb; }
        }
      }

      const avgExcess = sumExcess / tail;
      const isHole = !touchesBorder && tail >= 8 && avgExcess >= 38;
      if (touchesBorder || isHole) {
        for (let k = 0; k < tail; k++) {
          const idx = queueG[k];
          bgMaskG[idx] = 1;
          data[idx * 4 + 3] = 0;
        }
        clearedG += tail;
      }
    }

    if (clearedG === 0) {
      return { clearedPixels: 0, matted: false };
    }

    const distG = new Uint8Array(n);
    const maxBandG = 4;
    let bfsHeadG = 0;
    let bfsTailG = 0;

    for (let i = 0; i < n; i++) {
      if (bgMaskG[i]) continue;
      const cx = i % width;
      const cy = (i / width) | 0;
      if (
        (cx > 0 && bgMaskG[i - 1]) ||
        (cx < width - 1 && bgMaskG[i + 1]) ||
        (cy > 0 && bgMaskG[i - width]) ||
        (cy < height - 1 && bgMaskG[i + width])
      ) {
        distG[i] = 1;
        queueG[bfsTailG++] = i;
      }
    }

    while (bfsHeadG < bfsTailG) {
      const cur = queueG[bfsHeadG++];
      const d = distG[cur];
      if (d >= maxBandG) continue;
      const cx = cur % width;
      const cy = (cur / width) | 0;
      const nextD = d + 1;
      if (cx > 0) {
        const nb = cur - 1;
        if (!bgMaskG[nb] && distG[nb] === 0) { distG[nb] = nextD; queueG[bfsTailG++] = nb; }
      }
      if (cx < width - 1) {
        const nb = cur + 1;
        if (!bgMaskG[nb] && distG[nb] === 0) { distG[nb] = nextD; queueG[bfsTailG++] = nb; }
      }
      if (cy > 0) {
        const nb = cur - width;
        if (!bgMaskG[nb] && distG[nb] === 0) { distG[nb] = nextD; queueG[bfsTailG++] = nb; }
      }
      if (cy < height - 1) {
        const nb = cur + width;
        if (!bgMaskG[nb] && distG[nb] === 0) { distG[nb] = nextD; queueG[bfsTailG++] = nb; }
      }
    }

    // Green spill suppression and smooth edge alpha attenuation on 4 px fringe
    for (let k = 0; k < bfsTailG; k++) {
      const idx = queueG[k];
      const d = distG[idx];
      const p = idx * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const maxRB = r > b ? r : b;
      const excess = g - maxRB;
      if (excess > 0) {
        data[p + 1] = maxRB;
        if (d <= 2 && excess >= 14) {
          const denom = d === 1 ? 65 : 95;
          let alpha = 1 - excess / denom;
          if (alpha < 0) alpha = 0;
          else if (alpha > 1) alpha = 1;
          const prevA = data[p + 3] / 255;
          data[p + 3] = Math.round(prevA * alpha * 255);
        }
      }
    }

    return { clearedPixels: clearedG, matted: true, backdrop: 'green' };
  }

  // 1. Mark bright neutral pixels as backdrop candidates
  const isCand = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2], a = data[p + 3];
    if (a < 16) {
      isCand[i] = 1;
      continue;
    }
    const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    if (mn >= candMinRgb && (mx - mn) <= candMaxSat) {
      isCand[i] = 1;
    }
  }

  // 2. 4-connected components: clear border-touching backdrop and enclosed pure-neutral holes
  const visited = new Uint8Array(n);
  const bgMask = new Uint8Array(n);
  const queue = new Int32Array(n);
  let clearedPixels = 0;

  for (let i = 0; i < n; i++) {
    if (!isCand[i] || visited[i]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    visited[i] = 1;
    let touchesBorder = false;
    let sumMin = 0;
    let sumSat = 0;

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % width;
      const cy = (cur / width) | 0;
      if (cx === 0 || cy === 0 || cx === width - 1 || cy === height - 1) {
        touchesBorder = true;
      }
      const p = cur * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
      sumMin += mn;
      sumSat += (mx - mn);

      if (cx > 0) {
        const nb = cur - 1;
        if (isCand[nb] && !visited[nb]) { visited[nb] = 1; queue[tail++] = nb; }
      }
      if (cx < width - 1) {
        const nb = cur + 1;
        if (isCand[nb] && !visited[nb]) { visited[nb] = 1; queue[tail++] = nb; }
      }
      if (cy > 0) {
        const nb = cur - width;
        if (isCand[nb] && !visited[nb]) { visited[nb] = 1; queue[tail++] = nb; }
      }
      if (cy < height - 1) {
        const nb = cur + width;
        if (isCand[nb] && !visited[nb]) { visited[nb] = 1; queue[tail++] = nb; }
      }
    }

    const avgMin = sumMin / tail;
    const avgSat = sumSat / tail;
    const isHole = !touchesBorder && tail >= holeMinSize && avgMin >= holeAvgMin && avgSat <= holeAvgSat;
    if (touchesBorder || isHole) {
      for (let k = 0; k < tail; k++) {
        const idx = queue[k];
        bgMask[idx] = 1;
        data[idx * 4 + 3] = 0;
      }
      clearedPixels += tail;
    }
  }

  if (clearedPixels === 0) {
    return { clearedPixels: 0, matted: false };
  }

  // 3. Build 4-pixel distance band around bgMask for smooth edge & energy aura decontamination
  const dist = new Uint8Array(n);
  const maxBand = 4;
  let bfsHead = 0;
  let bfsTail = 0;

  for (let i = 0; i < n; i++) {
    if (bgMask[i]) continue;
    const cx = i % width;
    const cy = (i / width) | 0;
    if (
      (cx > 0 && bgMask[i - 1]) ||
      (cx < width - 1 && bgMask[i + 1]) ||
      (cy > 0 && bgMask[i - width]) ||
      (cy < height - 1 && bgMask[i + width])
    ) {
      dist[i] = 1;
      queue[bfsTail++] = i;
    }
  }

  while (bfsHead < bfsTail) {
    const cur = queue[bfsHead++];
    const d = dist[cur];
    if (d >= maxBand) continue;
    const cx = cur % width;
    const cy = (cur / width) | 0;
    const nextD = d + 1;
    if (cx > 0) {
      const nb = cur - 1;
      if (!bgMask[nb] && dist[nb] === 0) { dist[nb] = nextD; queue[bfsTail++] = nb; }
    }
    if (cx < width - 1) {
      const nb = cur + 1;
      if (!bgMask[nb] && dist[nb] === 0) { dist[nb] = nextD; queue[bfsTail++] = nb; }
    }
    if (cy > 0) {
      const nb = cur - width;
      if (!bgMask[nb] && dist[nb] === 0) { dist[nb] = nextD; queue[bfsTail++] = nb; }
    }
    if (cy < height - 1) {
      const nb = cur + width;
      if (!bgMask[nb] && dist[nb] === 0) { dist[nb] = nextD; queue[bfsTail++] = nb; }
    }
  }

  // 4. White-matte unpremultiplication on silhouette fringes and elemental energy swirls (warm fire & cool ki)
  for (let k = 0; k < bfsTail; k++) {
    const idx = queue[k];
    const d = dist[idx];
    const p = idx * 4;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const sat = mx - mn;

    // Any colored elemental aura (warm red/orange fire or cool cyan/blue ki) blended over white
    const isChromaFringe = sat >= 12 && mn >= 125;
    // Neutral/cool anti-aliased edge right on silhouette boundary (dist 1..2)
    const isNeutralEdge = d <= 2 && sat <= 26 && mn >= 140;

    if (isChromaFringe) {
      const alphaFromWhite = (bgRef - mn) / 140;
      const alphaFromChroma = sat / 165;
      let alpha = Math.max(alphaFromWhite, alphaFromChroma);
      if (d === 1) alpha *= 0.88;
      if (alpha < 0.03) {
        data[p + 3] = 0;
      } else if (alpha < 0.98) {
        const inv = 1 / alpha;
        const nr = Math.round((r - (1 - alpha) * bgRef) * inv);
        const ng = Math.round((g - (1 - alpha) * bgRef) * inv);
        const nb = Math.round((b - (1 - alpha) * bgRef) * inv);
        data[p] = nr < 0 ? 0 : (nr > 255 ? 255 : nr);
        data[p + 1] = ng < 0 ? 0 : (ng > 255 ? 255 : ng);
        data[p + 2] = nb < 0 ? 0 : (nb > 255 ? 255 : nb);
        data[p + 3] = Math.round(alpha * 255);
      }
    } else if (isNeutralEdge) {
      const avg = (r + g + b) / 3;
      let alpha = (bgRef - avg) / 118;
      if (d === 1 && avg >= 224) alpha *= 0.55;
      if (alpha <= 0.03) {
        data[p + 3] = 0;
      } else if (alpha < 0.98) {
        const inv = 1 / alpha;
        const nr = Math.round((r - (1 - alpha) * bgRef) * inv);
        const ng = Math.round((g - (1 - alpha) * bgRef) * inv);
        const nb = Math.round((b - (1 - alpha) * bgRef) * inv);
        data[p] = nr < 0 ? 0 : (nr > 255 ? 255 : nr);
        data[p + 1] = ng < 0 ? 0 : (ng > 255 ? 255 : ng);
        data[p + 2] = nb < 0 ? 0 : (nb > 255 ? 255 : nb);
        data[p + 3] = Math.round(alpha * 255);
      }
    }
  }

  return { clearedPixels, matted: true };
}

// Scans an RGBA buffer to extract pelvis-centroid anchorX (35%..65% band),
// sole-locked footBottomRatio, headTopRatio, and VFX origin landmarks with
// co-adjustment invariant so landmarks remain fixed relative to torso mass.
function calibrateStandeeRgba(data, width, height, opts = {}) {
  const w = width | 0;
  const h = height | 0;
  if (!data || w <= 0 || h <= 0 || data.length < w * h * 4) {
    return {
      width: w,
      height: h,
      anchorXRatio: 0.5,
      footBottomRatio: 0.98,
      headTopRatio: 0.05,
      muzzleRel: { dx: 0.18, h: 0.56 },
      impactRel: { dx: 0.02, h: 0.54 },
    };
  }

  const alphaThresh = opts.alphaThresh != null ? opts.alphaThresh : 128;
  const bandY0 = Math.max(0, Math.floor(h * 0.35));
  const bandY1 = Math.min(h - 1, Math.floor(h * 0.65));

  let sumX = 0;
  let bandCount = 0;
  let totalSumX = 0;
  let totalCount = 0;
  let topY = h;
  let bottomY = -1;

  for (let y = 0; y < h; y++) {
    let rowSumX = 0;
    let rowCount = 0;
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      const a = data[(rowOff + x) * 4 + 3];
      if (a > alphaThresh) {
        rowSumX += x;
        rowCount++;
      }
    }
    if (rowCount > 0) {
      totalSumX += rowSumX;
      totalCount += rowCount;
      if (rowCount >= 2 || topY === h) {
        if (y < topY) topY = y;
      }
      if (rowCount >= 2 || bottomY < 0) {
        if (y > bottomY) bottomY = y;
      }
      if (y >= bandY0 && y <= bandY1) {
        sumX += rowSumX;
        bandCount += rowCount;
      }
    }
  }

  const rawAnchorX = bandCount > 0
    ? (sumX / bandCount)
    : (totalCount > 0 ? (totalSumX / totalCount) : (w * 0.5));
  const clampedAnchorX = Math.max(w * 0.30, Math.min(w * 0.70, rawAnchorX));
  const anchorXRatio = clampedAnchorX / w;
  const deltaAnchorRatio = anchorXRatio - 0.5;

  const resolvedBottomY = bottomY >= 0 ? bottomY : Math.floor(h * 0.98);
  const resolvedTopY = topY < h ? topY : Math.floor(h * 0.05);
  const footBottomRatio = Math.max(0.55, Math.min(1.0, (resolvedBottomY + 1) / h));
  const headTopRatio = Math.max(0.0, Math.min(0.45, resolvedTopY / h));

  // Co-adjustment invariant: shift relative VFX origins by -deltaAnchorRatio
  // whenever pelvis centroid differs from horizontal frame midpoint (0.5).
  return {
    width: w,
    height: h,
    anchorXRatio,
    footBottomRatio,
    headTopRatio,
    muzzleRel: { dx: 0.22 - deltaAnchorRatio, h: 0.56 },
    impactRel: { dx: 0.02 - deltaAnchorRatio, h: 0.54 },
  };
}

const STAGE_SUMMONS = {
  tyris_dragon_head: {
    key: 'tyris_dragon_head',
    src: '/assets/standees/summons/tyris_dragon_head.webp',
    widthScale: 2.15,
    uvSockets: { mouth: { normX: 0.74, h: 0.34 } },
    calibration: {"width":1024,"height":576,"anchorXRatio":0.5576,"footBottomRatio":0.9549,"headTopRatio":0,"muzzleRel":{"dx":0.1624,"h":0.56},"impactRel":{"dx":-0.0376,"h":0.54}},
    entryCurve: 'sky_corner_head',
    holdWindow: [0.14, 0.78],
    dimmerTarget: 0.68,
    mirrorWithFacing: true,
  },
  tyris_red_dragon_mount: {
    key: 'tyris_red_dragon_mount',
    src: '/assets/standees/summons/tyris_red_dragon_mount.webp',
    widthScale: 1.60,
    uvSockets: { head: { normX: 0.86, h: 0.66 } },
    calibration: {"width":1024,"height":576,"anchorXRatio":0.5426,"footBottomRatio":0.9427,"headTopRatio":0.0712,"muzzleRel":{"dx":0.1774,"h":0.56},"impactRel":{"dx":-0.0226,"h":0.54}},
    entryCurve: 'mount_rush',
    holdWindow: [0.06, 0.72],
    dimmerTarget: 0.25,
    mirrorWithFacing: true,
  },
  tyris_magic_potion: {
    key: 'tyris_magic_potion',
    src: '/assets/standees/summons/tyris_magic_potion.webp',
    widthScale: 0.62,
    uvSockets: { mouth: { normX: 0.50, h: 0.71 } },
    calibration: {"width":480,"height":640,"anchorXRatio":0.4991,"footBottomRatio":0.8766,"headTopRatio":0.1359,"muzzleRel":{"dx":0.2209,"h":0.56},"impactRel":{"dx":0.0209,"h":0.54}},
    entryCurve: 'behind_caster',
    holdWindow: [0.08, 0.78],
    dimmerTarget: 0.20,
    mirrorWithFacing: false,
  },
};

function getStageSummonSpec(summonKey) {
  if (!summonKey || typeof summonKey !== 'string') return null;
  return STAGE_SUMMONS[summonKey] || null;
}

const StandeeAssets = (() => {
  const readyUrls = {};
  const directionalUrls = {};
  const surfaces = {};
  const calibrations = {};
  const frameReadyUrls = {};
  const frameSurfaces = {};
  const frameCalibrations = {};
  const summonSurfaces = {};
  const summonReadyUrls = {};
  const inflight = {};
  const failed = {};
  const readyListeners = new Set();
  const MAX_CANVAS_HEIGHT = 640;

  function canProcessInBrowser() {
    return (
      typeof window !== 'undefined' &&
      typeof document !== 'undefined' &&
      typeof Image !== 'undefined' &&
      typeof document.createElement === 'function'
    );
  }

  function applyReadyUrlToDom(key, url) {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    const imgs = document.querySelectorAll(`img[data-standee-key="${key}"]`);
    for (const img of imgs) {
      if (img.getAttribute('src') !== url) img.src = url;
      if (img.dataset) img.dataset.standeeMatted = 'true';
      if (img.classList) img.classList.add('standee-ready');
    }
  }

  function finishKey(key, url, flippedUrl, nativeDir, surfaceCanvas, calibration) {
    readyUrls[key] = url;
    frameReadyUrls[`${key}:idle`] = url;
    if (surfaceCanvas) {
      surfaces[key] = surfaceCanvas;
      frameSurfaces[`${key}:idle`] = surfaceCanvas;
    }
    if (calibration) {
      calibrations[key] = calibration;
      frameCalibrations[`${key}:idle`] = calibration;
    }
    const dir = normalizeFacingDirection(nativeDir);
    const oppDir = dir === 'right' ? 'left' : 'right';
    directionalUrls[`${key}:${dir}`] = url;
    directionalUrls[`${key}:${oppDir}`] = flippedUrl || url;
    delete inflight[key];
    applyReadyUrlToDom(key, url);
    for (const fn of [...readyListeners]) {
      try { fn(key); } catch (_) {}
    }
  }

  function finishFrameKey(characterKey, frameKey, url, surfaceCanvas, calibration) {
    const compositeKey = `${characterKey}:${frameKey}`;
    frameReadyUrls[compositeKey] = url;
    if (surfaceCanvas) frameSurfaces[compositeKey] = surfaceCanvas;
    if (calibration) frameCalibrations[compositeKey] = calibration;
    delete inflight[compositeKey];
    for (const fn of [...readyListeners]) {
      try { fn(characterKey, frameKey); } catch (_) {}
    }
  }

  function canvasToUrl(canvas, cb) {
    if (typeof canvas.toBlob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      canvas.toBlob((blob) => {
        if (blob) cb(URL.createObjectURL(blob));
        else cb(canvas.toDataURL('image/png'));
      }, 'image/png');
    } else {
      cb(canvas.toDataURL('image/png'));
    }
  }

  function _withStandeeRev(url) {
    if (
      typeof STATIC_ASSET_REV === 'string' &&
      STATIC_ASSET_REV &&
      typeof url === 'string' &&
      url.startsWith('/assets/standees/') &&
      !url.includes('?')
    ) {
      return `${url}?v=${STATIC_ASSET_REV}`;
    }
    return url;
  }

  function ensureFrameLoaded(characterKey, frameKey = 'idle') {
    if (!frameKey || frameKey === 'idle') {
      return ensureLoaded(characterKey);
    }
    const spec = getStandeeSpec(characterKey);
    const frameSpec = getStandeeFrameSpec(characterKey, frameKey);
    if (!spec || !frameSpec || !frameSpec.src) return null;
    const compositeKey = `${characterKey}:${frameKey}`;
    if (frameReadyUrls[compositeKey]) return frameReadyUrls[compositeKey];
    if (failed[compositeKey]) return null;
    if (spec.matteMode === 'none') {
      const versionedSrc = _withStandeeRev(frameSpec.src);
      const cal = frameSpec.calibration || null;
      if (!canProcessInBrowser()) {
        finishFrameKey(characterKey, frameKey, versionedSrc, null, cal);
        return versionedSrc;
      }
      if (inflight[compositeKey]) return null;
      inflight[compositeKey] = true;
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        finishFrameKey(characterKey, frameKey, versionedSrc, img, cal);
      };
      img.onerror = () => {
        failed[compositeKey] = true;
        delete inflight[compositeKey];
      };
      img.src = versionedSrc;
      return versionedSrc;
    }
    if (!canProcessInBrowser()) {
      return frameSpec.src;
    }
    if (inflight[compositeKey]) return null;

    inflight[compositeKey] = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 0;
        const natH = img.naturalHeight || img.height || 0;
        if (!natW || !natH) {
          finishFrameKey(characterKey, frameKey, frameSpec.src, null, null);
          return;
        }
        const scale = natH > MAX_CANVAS_HEIGHT ? (MAX_CANVAS_HEIGHT / natH) : 1;
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finishFrameKey(characterKey, frameKey, frameSpec.src, null, null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const result = matteStandeeRgba(imageData.data, w, h);
        if (result.matted) {
          ctx.putImageData(imageData, 0, 0);
        }
        const cal = calibrateStandeeRgba(imageData.data, w, h);
        canvasToUrl(canvas, (primaryUrl) => {
          finishFrameKey(characterKey, frameKey, primaryUrl, canvas, cal);
        });
      } catch (_) {
        finishFrameKey(characterKey, frameKey, frameSpec.src, null, null);
      }
    };
    img.onerror = () => {
      failed[compositeKey] = true;
      delete inflight[compositeKey];
    };
    img.src = frameSpec.src;
    return null;
  }

  function ensureLoaded(characterKey) {
    const spec = getStandeeSpec(characterKey);
    if (!spec) return null;
    if (readyUrls[characterKey]) return readyUrls[characterKey];
    if (failed[characterKey]) return null;
    if (spec.matteMode === 'none') {
      const versionedSrc = _withStandeeRev(spec.src);
      const cal = spec.calibration || null;
      if (!canProcessInBrowser()) {
        finishKey(characterKey, versionedSrc, versionedSrc, spec.nativeFacing, null, cal);
        return versionedSrc;
      }
      if (inflight[characterKey]) return null;
      inflight[characterKey] = true;
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        finishKey(characterKey, versionedSrc, versionedSrc, spec.nativeFacing, img, cal);
      };
      img.onerror = () => {
        failed[characterKey] = true;
        delete inflight[characterKey];
      };
      img.src = versionedSrc;
      return versionedSrc;
    }
    if (!canProcessInBrowser()) {
      return spec.src;
    }
    if (inflight[characterKey]) return null;

    inflight[characterKey] = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 0;
        const natH = img.naturalHeight || img.height || 0;
        if (!natW || !natH) {
          finishKey(characterKey, spec.src, spec.src, spec.nativeFacing, null, null);
          return;
        }
        const scale = natH > MAX_CANVAS_HEIGHT ? (MAX_CANVAS_HEIGHT / natH) : 1;
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finishKey(characterKey, spec.src, spec.src, spec.nativeFacing, null, null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const result = matteStandeeRgba(imageData.data, w, h);
        if (result.matted) {
          ctx.putImageData(imageData, 0, 0);
        }
        const cal = calibrateStandeeRgba(imageData.data, w, h);

        // Also generate the opposite-facing horizontal mirror canvas so both
        // left-facing and right-facing matted assets are cached in memory.
        const mirrorCanvas = document.createElement('canvas');
        mirrorCanvas.width = w;
        mirrorCanvas.height = h;
        const mCtx = mirrorCanvas.getContext('2d');
        if (mCtx) {
          mCtx.translate(w, 0);
          mCtx.scale(-1, 1);
          mCtx.drawImage(canvas, 0, 0);
        }

        canvasToUrl(canvas, (primaryUrl) => {
          if (mCtx) {
            canvasToUrl(mirrorCanvas, (mirroredUrl) => {
              finishKey(characterKey, primaryUrl, mirroredUrl, spec.nativeFacing, canvas, cal);
            });
          } else {
            finishKey(characterKey, primaryUrl, primaryUrl, spec.nativeFacing, canvas, cal);
          }
        });
      } catch (_) {
        finishKey(characterKey, spec.src, spec.src, spec.nativeFacing, null, null);
      }
    };
    img.onerror = () => {
      failed[characterKey] = true;
      delete inflight[characterKey];
    };
    img.src = spec.src;
    return null;
  }

  function getReadySrc(characterKey) {
    const spec = getStandeeSpec(characterKey);
    if (!spec) return null;
    if (readyUrls[characterKey]) return readyUrls[characterKey];
    if (spec.matteMode === 'none') return _withStandeeRev(spec.src);
    return null;
  }

  function getFrameReadySrc(characterKey, frameKey = 'idle') {
    if (!frameKey || frameKey === 'idle') return getReadySrc(characterKey);
    const compositeKey = `${characterKey}:${frameKey}`;
    if (frameReadyUrls[compositeKey]) return frameReadyUrls[compositeKey];
    return getReadySrc(characterKey);
  }

  function getDirectionalSrc(characterKey, facing) {
    const spec = getStandeeSpec(characterKey);
    if (!spec) return null;
    const dir = normalizeFacingDirection(facing);
    if (directionalUrls[`${characterKey}:${dir}`]) {
      return directionalUrls[`${characterKey}:${dir}`];
    }
    return readyUrls[characterKey] || null;
  }

  function getSurface(characterKey) {
    return surfaces[characterKey] || null;
  }

  function getFrameSurface(characterKey, frameKey = 'idle') {
    if (!frameKey || frameKey === 'idle') return getSurface(characterKey);
    const compositeKey = `${characterKey}:${frameKey}`;
    return frameSurfaces[compositeKey] || surfaces[characterKey] || null;
  }

  function getCalibration(characterKey) {
    return calibrations[characterKey] || null;
  }

  function getFrameCalibration(characterKey, frameKey = 'idle') {
    if (!frameKey || frameKey === 'idle') return getCalibration(characterKey);
    const compositeKey = `${characterKey}:${frameKey}`;
    return frameCalibrations[compositeKey] || calibrations[characterKey] || null;
  }

  function onReady(cb) {
    if (typeof cb !== 'function') return () => {};
    readyListeners.add(cb);
    return () => readyListeners.delete(cb);
  }

  function ensureSummonLoaded(summonKey) {
    const spec = getStageSummonSpec(summonKey);
    if (!spec || !spec.src) return null;
    const ck = 'summon:' + summonKey;
    if (summonReadyUrls[summonKey]) return summonReadyUrls[summonKey];
    if (failed[ck]) return null;
    const versionedSrc = _withStandeeRev(spec.src);
    if (!canProcessInBrowser()) {
      summonReadyUrls[summonKey] = versionedSrc;
      return versionedSrc;
    }
    if (inflight[ck]) return null;
    inflight[ck] = true;
    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      summonSurfaces[summonKey] = img;
      summonReadyUrls[summonKey] = versionedSrc;
      delete inflight[ck];
      for (const fn of [...readyListeners]) {
        try { fn(summonKey, 'summon'); } catch (_) {}
      }
    };
    img.onerror = () => {
      failed[ck] = true;
      delete inflight[ck];
    };
    img.src = versionedSrc;
    return versionedSrc;
  }

  function getSummonSurface(summonKey) {
    return summonSurfaces[summonKey] || null;
  }

  function preloadForMatch(keys) {
    if (!Array.isArray(keys)) return;
    for (const k of keys) {
      const spec = getStandeeSpec(k);
      if (spec) {
        ensureLoaded(k);
        if (spec.frames) {
          for (const fKey of Object.keys(spec.frames)) {
            ensureFrameLoaded(k, fKey);
          }
        }
      }
      if (k === 'axbattler') {
        ensureSummonLoaded('tyris_magic_potion');
      }
      if (k === 'gilius') {
        ensureSummonLoaded('tyris_magic_potion');
      }
      if (k === 'tyris') {
        ensureSummonLoaded('tyris_dragon_head');
        ensureSummonLoaded('tyris_red_dragon_mount');
        ensureSummonLoaded('tyris_magic_potion');
      }
      if (canProcessInBrowser() && typeof FIGHTER_POPOUTS !== 'undefined' && FIGHTER_POPOUTS && FIGHTER_POPOUTS[k]) {
        const pop = FIGHTER_POPOUTS[k];
        if (pop.overhang || pop.base) {
          const pImg = new Image();
          pImg.decoding = 'async';
          pImg.src = (typeof withPortraitRev === 'function')
            ? withPortraitRev(pop.overhang || pop.base)
            : (pop.overhang || pop.base);
        }
      }
    }
  }

  function isFailed(characterKey) {
    return !!failed[characterKey];
  }

  return {
    ensureLoaded,
    ensureFrameLoaded,
    ensureSummonLoaded,
    getSummonSurface,
    getReadySrc,
    getFrameReadySrc,
    getDirectionalSrc,
    getSurface,
    getFrameSurface,
    getCalibration,
    getFrameCalibration,
    onReady,
    preloadForMatch,
    isFailed,
  };
})();

// ============================================================
// PURE KINEMATICS, 4-KNOT SPINE & SYMPLECTIC SPRING RIG MATH
// ============================================================
const StandeeRigMath = (() => {
  const CANONICAL_HEIGHT = 214;
  const KNOT_HEIGHTS = [0.0, 0.33, 0.67, 1.0];

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function smoothstep(edge0, edge1, x) {
    if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function quinticEase(t) {
    const x = clamp(t, 0, 1);
    return x * x * x * (x * (x * 6 - 15) + 10);
  }

  // C2 quintic solidity blend: alphaA + alphaB >= 1.0 across t in [0, 1]
  function computeSolidityAlphas(t) {
    const u = quinticEase(t);
    const alphaA = u < 0.55 ? 1.0 : (1.0 - u) / 0.45;
    return { u, alphaA, alphaB: u };
  }

  // Crisp-cut safe transition evaluator (guards blendDuration === 0 even at dt === 0)
  function computeFrameTransitionState(elapsed, blendDuration) {
    if (!blendDuration || blendDuration <= 0) {
      return { frameBlendAlpha: 1.0, activeProgress: 1.0 };
    }
    const rawT = clamp(elapsed / blendDuration, 0, 1);
    return {
      frameBlendAlpha: quinticEase(rawT),
      activeProgress: rawT,
    };
  }

  // Strictly confined airborne stride hop: 0 when u outside [0.22, 0.78], <= 0 inside
  function hopYPx(u, height) {
    if (!height || height <= 0 || u < 0.22 || u > 0.78) return 0;
    return -height * Math.sin(((u - 0.22) / 0.56) * Math.PI);
  }

  // Generalized airborne arc over [winStart, winEnd] for jumps / Dive / Shoryuken / Backflip
  function airborneArcYPx(u, height, winStart = 0.22, winEnd = 0.78) {
    if (!height || height <= 0 || u < winStart || u > winEnd || winEnd <= winStart) return 0;
    return -Math.max(0, height * Math.sin(((u - winStart) / (winEnd - winStart)) * Math.PI));
  }

  // 2.5D Paper-Mario cosine flip for Cross-Up side swaps (never < 0.18 scaleX so fighters stay solid, hopYPx <= 0)
  function stepHorizontalFlip(u, startSign, targetSign, hopHeight = 18) {
    const t = clamp(u, 0, 1);
    const s0 = startSign >= 0 ? 1 : -1;
    const s1 = targetSign >= 0 ? 1 : -1;
    let scaleX = s0 + (s1 - s0) * (1 - Math.cos(Math.PI * t)) * 0.5;
    if (Math.abs(scaleX) < 0.18) {
      const sign = scaleX === 0 ? (t < 0.5 ? s0 : s1) : (scaleX > 0 ? 1 : -1);
      scaleX = sign * 0.18;
    }
    const hop = -Math.max(0, Math.sin(Math.PI * t) * Math.max(0, hopHeight));
    return { scaleX, hopYPx: hop };
  }

  // Velocity-driven top-weighted horizontal shear: 0 at feet (h = 0)
  function stepHorizontalVelocityShear(vx, h, kSkew = 0.032) {
    const hn = clamp(h, 0, 1);
    if (hn <= 0) return 0;
    const clampedBase = clamp(vx * kSkew, -22, 22);
    return clampedBase * Math.pow(hn, 1.35);
  }

  function createSpringState() {
    return { scaleX: 1, scaleY: 1, velX: 0, velY: 0 };
  }

  function applySpringImpulse(state, scaleX, scaleY, velImpulseX = 0, velImpulseY = 0) {
    if (!state) return state;
    if (scaleX != null) state.scaleX = scaleX;
    if (scaleY != null) state.scaleY = scaleY;
    if (velImpulseX) state.velX += velImpulseX;
    if (velImpulseY) state.velY += velImpulseY;
    return state;
  }

  // 2x sub-stepped Symplectic Euler harmonic oscillator around (1.0, 1.0)
  // Pauses while hitstopRemaining > 0.
  function stepSpring(state, dt, stiffness = 360, damping = 22, hitstopRemaining = 0) {
    if (!state || hitstopRemaining > 0 || !dt || dt <= 0) return state;
    const subDt = Math.min(dt, 0.05) * 0.5;
    for (let step = 0; step < 2; step++) {
      const accX = -stiffness * (state.scaleX - 1) - damping * state.velX;
      const accY = -stiffness * (state.scaleY - 1) - damping * state.velY;
      state.velX += accX * subDt;
      state.velY += accY * subDt;
      state.scaleX += state.velX * subDt;
      state.scaleY += state.velY * subDt;
    }
    return state;
  }

  function createFourKnotSpine() {
    return [
      { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
      { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
      { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
      { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
    ];
  }

  function resetFourKnotSpine(knots) {
    for (let i = 0; i < 4; i++) {
      knots[i].dx = 0;
      knots[i].dy = 0;
      knots[i].rotRad = 0;
      knots[i].scaleX = 1;
    }
    return knots;
  }

  function cubicHermite(p0, m0, p1, m1, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    return h00 * p0 + h10 * m0 + h01 * p1 + h11 * m1;
  }

  function evalSpineChannel(knots, prop, seg, t, h0, h1) {
    const p0 = knots[seg][prop];
    const p1 = knots[seg + 1][prop];
    const span = h1 - h0;
    const d0 = seg === 0
      ? ((p1 - p0) / span) * 0.65
      : ((knots[seg + 1][prop] - knots[seg - 1][prop]) / (KNOT_HEIGHTS[seg + 1] - KNOT_HEIGHTS[seg - 1]));
    const d1 = seg === 2
      ? ((p1 - p0) / span) * 0.65
      : ((knots[seg + 2][prop] - knots[seg][prop]) / (KNOT_HEIGHTS[seg + 2] - KNOT_HEIGHTS[seg]));
    return cubicHermite(p0, d0 * span, p1, d1 * span, t);
  }

  // Evaluates 4-knot cubic Hermite spine at normalized height h in [0, 1].
  // Feet (h === 0) are strictly pinned to (0, 0, 0, 1).
  function evalFourKnotSpine(knots, h, out) {
    const target = out || { dx: 0, dy: 0, rotRad: 0, scaleX: 1 };
    const hn = clamp(h, 0, 1);
    if (hn <= 0 || !knots || knots.length < 4) {
      target.dx = 0;
      target.dy = 0;
      target.rotRad = 0;
      target.scaleX = 1;
      return target;
    }
    let seg = 0;
    if (hn >= KNOT_HEIGHTS[2]) seg = 2;
    else if (hn >= KNOT_HEIGHTS[1]) seg = 1;
    const h0 = KNOT_HEIGHTS[seg];
    const h1 = KNOT_HEIGHTS[seg + 1];
    const t = clamp((hn - h0) / (h1 - h0), 0, 1);

    // Ensure feet knot stays pinned regardless of caller mutation
    const f0 = knots[0];
    const savedDx = f0.dx, savedDy = f0.dy, savedRot = f0.rotRad, savedSx = f0.scaleX;
    f0.dx = 0; f0.dy = 0; f0.rotRad = 0; f0.scaleX = 1;

    target.dx = evalSpineChannel(knots, 'dx', seg, t, h0, h1);
    target.dy = evalSpineChannel(knots, 'dy', seg, t, h0, h1);
    target.rotRad = evalSpineChannel(knots, 'rotRad', seg, t, h0, h1);
    target.scaleX = evalSpineChannel(knots, 'scaleX', seg, t, h0, h1);

    f0.dx = savedDx; f0.dy = savedDy; f0.rotRad = savedRot; f0.scaleX = savedSx;
    return target;
  }

  // Zero-GC scratch objects for Tier 1 rigid-weapon UV weighting inside rAF
  const _wGripWorld = { x: 0, y: 0 };
  const _wTipWorld = { x: 0, y: 0 };
  const _wSoftOut = { x: 0, y: 0 };

  function distToSegmentSq(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq <= 1e-8) {
      const dx = px - ax;
      const dy = py - ay;
      return dx * dx + dy * dy;
    }
    const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy;
  }

  // Asymmetric 4-beat fighting-game timing curve
  function computeAsymmetricAttackCurve(u, opts = null) {
    const t = clamp(u, 0, 1);
    if (t <= 0 || t >= 1) return 0;
    const triggerU = clamp((opts && opts.hitstopTriggerU != null) ? opts.hitstopTriggerU : 0.16, 0.05, 0.40);
    const coilFrac = clamp((opts && opts.coilFrac != null) ? opts.coilFrac : 0.14, 0, 0.25);
    const holdEndU = clamp((opts && opts.holdEndU != null) ? opts.holdEndU : Math.min(0.68, triggerU + 0.30), triggerU + 0.04, 0.85);
    const overshoot = clamp((opts && opts.overshoot != null) ? opts.overshoot : 0.10, 0, 0.20);
    const coilEndU = triggerU * 0.62;
    if (t < coilEndU) {
      const ct = coilEndU > 0 ? (t / coilEndU) : 1;
      return -coilFrac * Math.sin(ct * Math.PI * 0.5);
    }
    if (t < triggerU) {
      const st = (t - coilEndU) / Math.max(0.01, triggerU - coilEndU);
      const snap = 1 - Math.pow(1 - st, 4);
      return -coilFrac + (1 + overshoot + coilFrac) * snap;
    }
    if (t < holdEndU) {
      const ht = (t - triggerU) / Math.max(0.01, holdEndU - triggerU);
      return 1 + overshoot * (1 - ht) * Math.exp(-3.2 * ht);
    }
    const rt = (t - holdEndU) / Math.max(0.01, 1 - holdEndU);
    return (1 - quinticEase(rt));
  }

  // Altitude-coupled shadow & planar reflection falloff (Pillar 6.1)
  function computeAltitudeShadow(altPx) {
    const alt = Math.max(0, Number(altPx) || 0);
    return {
      shadowScale: clamp(1 - alt / 190, 0.42, 1.0),
      shadowAlpha: clamp(1 - alt / 150, 0.28, 1.0),
      reflectionAlpha: 0.20 * clamp(1 - alt / 110, 0.0, 1.0),
    };
  }

  // Zero-GC 3-node Verlet pendulum strip for localized hair / headband UV displacement
  function createVerletStrip(nodeCount = 3) {
    const count = Math.max(2, nodeCount | 0);
    const nodes = [];
    for (let i = 0; i < count; i++) {
      nodes.push({ x: 0, y: 0, px: 0, py: 0 });
    }
    return { nodes, segLen: 7.5, initialized: false };
  }

  function stepVerletStrip(strip, anchorX, anchorY, vx, vy, facingSign, dt, gravity = 180, stiffness = 0.72, hitstopRemaining = 0) {
    if (!strip || !strip.nodes || strip.nodes.length < 2) return strip;
    const nodes = strip.nodes;
    const sign = facingSign >= 0 ? 1 : -1;
    if (!strip.initialized) {
      for (let i = 0; i < nodes.length; i++) {
        const nx = anchorX - sign * i * strip.segLen;
        const ny = anchorY + i * 1.4;
        nodes[i].x = nx;
        nodes[i].y = ny;
        nodes[i].px = nx;
        nodes[i].py = ny;
      }
      strip.initialized = true;
      return strip;
    }
    if (hitstopRemaining > 0 || !dt || dt <= 0) return strip;
    const cdt = Math.min(dt, 0.04);
    const dt2 = cdt * cdt;
    const drag = 0.90;
    const windX = -sign * (18 + Math.abs(vx || 0) * 0.22);
    nodes[0].x = anchorX;
    nodes[0].y = anchorY;
    nodes[0].px = anchorX;
    nodes[0].py = anchorY;
    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      const nvx = (n.x - n.px) * drag;
      const nvy = (n.y - n.py) * drag;
      n.px = n.x;
      n.py = n.y;
      n.x += nvx + windX * dt2 - (vx || 0) * cdt * 0.08;
      n.y += nvy + gravity * dt2 - (vy || 0) * cdt * 0.05;
    }
    for (let iter = 0; iter < 2; iter++) {
      nodes[0].x = anchorX;
      nodes[0].y = anchorY;
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i];
        const b = nodes[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1e-4;
        const diff = (dist - strip.segLen) / dist * stiffness;
        if (i === 0) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.35;
          a.y += dy * diff * 0.35;
          b.x -= dx * diff * 0.65;
          b.y -= dy * diff * 0.65;
        }
      }
    }
    return strip;
  }

  // Per-frame variable-aspect render size { width, height } (supports crouched/lunging Breakout Frames up to 1024x640)
  function resolveFrameRenderSize(characterKey, frameKey, standeeHeight, fallbackAspect = 896 / 1200, out = null) {
    const target = out || { width: 120, height: 180 };
    const baseH = Math.max(1, Number(standeeHeight) || 180);
    const fSpec = (typeof getStandeeFrameSpec === 'function') ? getStandeeFrameSpec(characterKey, frameKey) : null;
    const hScale = (fSpec && typeof fSpec.heightScale === 'number' && fSpec.heightScale > 0) ? fSpec.heightScale : 1.0;
    const h = baseH * hScale;
    const cal = fSpec && fSpec.calibration ? fSpec.calibration : null;
    const aspect = (cal && cal.width > 0 && cal.height > 0) ? (cal.width / cal.height) : (fallbackAspect || (896 / 1200));
    target.width = h * aspect;
    target.height = h;
    return target;
  }

  function resolveFrameRenderWidth(characterKey, frameKey, standeeHeight, fallbackAspect = 896 / 1200) {
    return resolveFrameRenderSize(characterKey, frameKey, standeeHeight, fallbackAspect).width;
  }

  function _computeSoftMeshVertex(normX, h, params, out) {
    const p = out || { x: 0, y: 0 };
    const anchorRatio = params.anchorXRatio != null ? params.anchorXRatio : 0.5;
    const footRatio = params.footBottomRatio != null ? params.footBottomRatio : 0.98;
    const width = params.width;
    const height = params.height;
    const anchorX = params.anchorX;
    const groundY = params.groundY;
    const facingScale = params.facingScale != null ? params.facingScale : 1;
    const spine = params.spine;
    const spring = params.spring;
    const shearPx = params.shearPx || 0;
    const hopOffsetY = params.hopOffsetY || 0;
    const wholeRotRad = params.wholeRotRad || 0;
    const pivotHRatio = params.pivotHRatio != null ? params.pivotHRatio : 0.38;
    const torsoTorqueRad = params.torsoTorqueRad || 0;

    const sx = (spring ? spring.scaleX : 1) * (spine ? spine.scaleX : 1);
    const sy = spring ? spring.scaleY : 1;

    const relU = normX - anchorRatio;
    let lx = relU * width * sx * facingScale;
    let ly = ((1 - h) - footRatio) * height * sy;

    // 2.5D Horizontal u-axis Torso Torque (contrapposto foreshortening, 0 at feet h === 0)
    if (torsoTorqueRad && h > 0) {
      const sign = facingScale >= 0 ? 1 : -1;
      const hWeight = Math.min(1, h / 0.72);
      const tSin = Math.sin(torsoTorqueRad * sign);
      const tCos = Math.cos(torsoTorqueRad);
      lx = lx * (0.86 + 0.14 * tCos) + tSin * width * 0.09 * hWeight * (relU >= 0 ? 1.15 : 0.75);
      ly += -tSin * relU * height * 0.065 * hWeight;
    }

    if (spine && spine.rotRad) {
      const sign = facingScale >= 0 ? 1 : -1;
      const rot = spine.rotRad * sign;
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      const leverY = -h * height * 0.28 * sy;
      const rx = lx * c - leverY * s;
      const ry = lx * s + leverY * c;
      lx = rx;
      ly += (ry - leverY);
    }

    if (spine) {
      lx += spine.dx * facingScale;
      ly += spine.dy;
    }
    lx += shearPx;

    if (wholeRotRad) {
      const pivotY = -pivotHRatio * height * sy;
      const dxp = lx;
      const dyp = ly - pivotY;
      const c = Math.cos(wholeRotRad);
      const s = Math.sin(wholeRotRad);
      lx = dxp * c - dyp * s;
      ly = pivotY + dxp * s + dyp * c;
    }

    p.x = anchorX + lx;
    p.y = groundY + hopOffsetY + ly;
    return p;
  }

  // Zero-GC vertex transform for an 8x10 WebGL2 / Canvas2D deformable standee quad.
  // Supports 2.5D torsoTorqueRad, Tier 1 rigid-weapon UV weighting, and localized Verlet displacement.
  function computeDeformedMeshVertex(normX, h, params, out) {
    const p = _computeSoftMeshVertex(normX, h, params, out || { x: 0, y: 0 });

    const vz = params.verletZone;
    if (vz && h > 0.05 && (params.verletDeltaX || params.verletDeltaY)) {
      if (normX >= vz.uMin && normX <= vz.uMax && h >= vz.hMin && h <= vz.hMax) {
        const uSpan = Math.max(0.01, vz.uMax - vz.uMin);
        const hSpan = Math.max(0.01, vz.hMax - vz.hMin);
        const uEdge = vz.side === 'rear'
          ? clamp((vz.uMax - normX) / uSpan, 0, 1)
          : clamp((normX - vz.uMin) / uSpan, 0, 1);
        const hCenter = 1 - Math.abs(((h - vz.hMin) / hSpan) * 2 - 1);
        const weight = smoothstep(0, 1, uEdge) * smoothstep(0, 0.7, hCenter);
        p.x += (params.verletDeltaX || 0) * weight;
        p.y += (params.verletDeltaY || 0) * weight;
      }
    }

    const wr = params.weaponRig;
    if (wr && wr.gripUv && wr.tipUv && !params._skipWeaponRig) {
      const rUv = wr.radiusUv || 0.16;
      const g = wr.gripUv;
      const tip = wr.tipUv;
      const pom = wr.pommelUv;
      let dSq = distToSegmentSq(normX, h, g.normX, g.h, tip.normX, tip.h);
      if (pom) {
        const dSqPom = distToSegmentSq(normX, h, pom.normX, pom.h, g.normX, g.h);
        if (dSqPom < dSq) dSq = dSqPom;
      }
      const d = Math.sqrt(dSq);
      if (d < rUv) {
        const wWeapon = smoothstep(rUv, 0, d);
        const width = params.width;
        const height = params.height;
        const facingScale = params.facingScale != null ? params.facingScale : 1;
        const absFacing = Math.max(0.04, Math.abs(facingScale));
        const sign = facingScale >= 0 ? 1 : -1;

        params._skipWeaponRig = true;
        _computeSoftMeshVertex(g.normX, g.h, params, _wGripWorld);
        _computeSoftMeshVertex(tip.normX, tip.h, params, _wTipWorld);
        params._skipWeaponRig = false;

        const baseDx = (tip.normX - g.normX) * width * sign;
        const baseDy = (g.h - tip.h) * height;
        const baseAngle = Math.atan2(baseDy, baseDx);
        const defAngle = Math.atan2(_wTipWorld.y - _wGripWorld.y, _wTipWorld.x - _wGripWorld.x);
        const deltaAngle = defAngle - baseAngle;
        const ca = Math.cos(deltaAngle);
        const sa = Math.sin(deltaAngle);

        const localDx = (normX - g.normX) * width * sign * absFacing;
        const localDy = (g.h - h) * height;
        const rigX = _wGripWorld.x + (localDx * ca - localDy * sa);
        const rigY = _wGripWorld.y + (localDx * sa + localDy * ca);

        _wSoftOut.x = p.x;
        _wSoftOut.y = p.y;
        p.x = _wSoftOut.x + (rigX - _wSoftOut.x) * wWeapon;
        p.y = _wSoftOut.y + (rigY - _wSoftOut.y) * wWeapon;
      }
    }

    return p;
  }

  // Computes how far forward (in px) an attacking Standee Socket extends past anchorXRatio
  // on the specified Action Frame, enabling Socket-Targeted Lunge contact solving.
  function computeSocketForwardPx(characterKey, frameKey, socketName, standeeHeight, fallbackAspect = 896 / 1200) {
    const sz = resolveFrameRenderSize(characterKey, frameKey, standeeHeight, fallbackAspect);
    const fSpec = (typeof getStandeeFrameSpec === 'function') ? getStandeeFrameSpec(characterKey, frameKey) : null;
    const cal = (fSpec && fSpec.calibration) ? fSpec.calibration : null;
    const anchorRatio = (cal && typeof cal.anchorXRatio === 'number') ? cal.anchorXRatio : 0.5;
    const uvSockets = fSpec && fSpec.uvSockets ? fSpec.uvSockets : null;
    const sock = (uvSockets && socketName && uvSockets[socketName])
      ? uvSockets[socketName]
      : (uvSockets && (uvSockets.weaponTip || uvSockets.leadFoot || uvSockets.leadHand));
    if (sock && typeof sock.normX === 'number') {
      return Math.max(16, (sock.normX - anchorRatio) * sz.width);
    }
    return Math.max(16, sz.width * 0.34);
  }

  // Dynamic "Lunge-and-Return" root motion envelope for variable-range melee attacks.
  // Given distanceToTargetPx > 0, computes the forward lunge translation so the fighter's
  // attacking limb closes the physical gap across Range 1..3 during Startup->Active,
  // then returns smoothly to their grid space during Recovery.
  function computeDynamicLungeOffset(u, baseLungePx, distanceToTargetPx = 0, isProjectile = false, isWhiff = false, slideReach = null, curveOpts = null) {
    const t = clamp(u, 0, 1);
    const base = baseLungePx || 0;
    // Planted / step-back Caster moves (lungePx <= 0) NEVER get a forward reachBridge lunge
    if (base <= 0 && !slideReach) {
      return base * Math.sin(Math.min(1, t * 1.35) * Math.PI);
    }

    // Opt-in uncapped low-slide contact profile (exclusively Ryu & Ken Sweep so Range 1-3 reaches opponent's ankles)
    if (!isProjectile && slideReach && slideReach.enabled) {
      const fighterW = Math.max(84, slideReach.fighterWidthPx || 148);
      const clearanceRatio = slideReach.clearanceRatio != null ? slideReach.clearanceRatio : 0.58;
      const hasSockFwd = slideReach.socketForwardPx != null && Number.isFinite(Number(slideReach.socketForwardPx));
      const sockFwd = hasSockFwd ? Math.max(16, Number(slideReach.socketForwardPx)) : 0;
      const victimHalf = Math.max(24, Number(slideReach.victimHalfBodyPx) || 42);
      const clearancePx = hasSockFwd
        ? Math.max(54, sockFwd + 14)
        : Math.max(62, fighterW * clearanceRatio);
      const spacePx = Math.max(76, slideReach.spaceWidthPx || 145);
      const maxContactPx = Math.max(520, spacePx * 3.45);
      let peakLunge = Math.max(0, base);
      if (distanceToTargetPx > 0) {
        const contactGap = Math.max(0, distanceToTargetPx - clearancePx);
        if (isWhiff) {
          const whiffMaxSpaces = slideReach.whiffMaxSpaces != null ? slideReach.whiffMaxSpaces : 2.55;
          if (hasSockFwd) {
            const whiffMargin = Math.max(22, Number(slideReach.whiffMarginPx) || 26);
            const safeShortGap = Math.max(0, distanceToTargetPx - victimHalf - whiffMargin - sockFwd);
            peakLunge = Math.min(safeShortGap, spacePx * whiffMaxSpaces);
          } else {
            const safeShortGap = Math.max(0, distanceToTargetPx - fighterW * 0.92);
            peakLunge = Math.max(peakLunge, Math.min(safeShortGap, spacePx * whiffMaxSpaces));
          }
        } else {
          peakLunge = hasSockFwd
            ? Math.min(maxContactPx, contactGap)
            : Math.max(peakLunge, Math.min(maxContactPx, contactGap));
        }
      }
      const peakU = clamp(slideReach.peakU != null ? slideReach.peakU : 0.18, 0.08, 0.40);
      const holdEndU = clamp(slideReach.holdEndU != null ? slideReach.holdEndU : 0.52, peakU + 0.05, 0.85);
      const returnEndU = clamp(slideReach.returnEndU != null ? slideReach.returnEndU : 0.95, holdEndU + 0.08, 1.0);
      const holdDrift = slideReach.holdDrift != null ? slideReach.holdDrift : 0.04;
      if (t < peakU) {
        return peakLunge * quinticEase(t / peakU);
      }
      if (t < holdEndU) {
        const holdT = (t - peakU) / (holdEndU - peakU);
        return peakLunge * (1 - holdDrift * holdT);
      }
      if (t < returnEndU) {
        const rec = (t - holdEndU) / (returnEndU - holdEndU);
        return peakLunge * (1 - holdDrift) * (1 - quinticEase(rec));
      }
      return 0;
    }

    let peakLunge = base;
    if (!isProjectile && distanceToTargetPx > 0) {
      if (curveOpts && curveOpts.socketForwardPx != null && Number.isFinite(Number(curveOpts.socketForwardPx))) {
        const sockFwd = Math.max(12, Number(curveOpts.socketForwardPx) || 40);
        const victimHalf = Math.max(24, Number(curveOpts.victimHalfBodyPx) || 42);
        const spacePx = Math.max(76, Number(curveOpts.spaceWidthPx) || 140);
        const maxContactPx = Math.max(540, spacePx * 3.6);
        if (isWhiff) {
          const whiffMargin = Math.max(22, Number(curveOpts.whiffMarginPx) || 26);
          const safeMaxLunge = Math.max(0, distanceToTargetPx - victimHalf - whiffMargin - sockFwd);
          peakLunge = Math.min(safeMaxLunge, Math.max(base, spacePx * 1.15));
        } else {
          const desiredPenetration = Math.min(26, victimHalf * 0.45);
          const minBodyClearance = Math.max(64, victimHalf * 1.65);
          const maxNonOverlapLunge = Math.max(0, distanceToTargetPx - minBodyClearance);
          const requiredLunge = Math.min(distanceToTargetPx - sockFwd - desiredPenetration, maxNonOverlapLunge);
          if (requiredLunge <= 0) {
            peakLunge = Math.max(0, Math.min(8, distanceToTargetPx - sockFwd + 12));
          } else {
            peakLunge = Math.min(maxContactPx, requiredLunge);
          }
        }
      } else {
        const contactGap = Math.max(0, distanceToTargetPx - 64);
        const reachBridge = isWhiff ? Math.min(86, contactGap * 0.45) : Math.min(210, contactGap * 0.76);
        peakLunge = Math.max(base, base * 0.55 + reachBridge);
      }
    }
    // Asymmetric 4-beat fighting-game timing curve (slow-coil -> exponential snap -> hold -> overshoot settle)
    if (!isProjectile && base > 0) {
      const hasSocketTarget = !!(curveOpts && curveOpts.socketForwardPx != null && Number.isFinite(Number(curveOpts.socketForwardPx)));
      return peakLunge * computeAsymmetricAttackCurve(t, hasSocketTarget ? { ...curveOpts, overshoot: 0 } : curveOpts);
    }
    if (t < 0.24) {
      return peakLunge * quinticEase(t / 0.24);
    }
    if (t < 0.52) {
      const plateau = (t - 0.24) / 0.28;
      return peakLunge * (1 - 0.08 * plateau);
    }
    const rec = (t - 0.52) / 0.48;
    return peakLunge * 0.92 * (1 - quinticEase(rec));
  }

  // IK Target Snapping reach extension: stretches upper/lower striking knots toward the
  // target hurtbox proportionally to distance (Range 1 stays compact; Range 2-3 extends limb/smear).
  function computeIkReachPx(distanceToTargetPx = 0, rangeSpaces = 1, maxReachPx = 38) {
    const distPx = Math.max(0, distanceToTargetPx || 0);
    const sp = Math.max(1, rangeSpaces || 1);
    const factor = clamp((sp - 1) * 0.42 + (distPx / 420) * 0.58, 0, 1);
    return maxReachPx * factor;
  }

  // 3-Clip Attack State Machine Envelope (Startup -> Active -> Recovery)
  // If isWhiff is true, cancels Active early at u=0.38 and blends into off-balance whiff recovery wobble.
  function computeClipEnvelope(u, isWhiff = false) {
    const t = clamp(u, 0, 1);
    if (isWhiff) {
      if (t < 0.25) return { clip: 'startup', poseWeight: quinticEase(t / 0.25), stumbleWeight: 0 };
      if (t < 0.40) return { clip: 'active_cancel', poseWeight: 1.0 - ((t - 0.25) / 0.15) * 0.35, stumbleWeight: (t - 0.25) / 0.15 };
      const recT = (t - 0.40) / 0.60;
      const decay = 1 - quinticEase(recT);
      return {
        clip: 'whiff_recovery',
        poseWeight: 0.65 * decay,
        stumbleWeight: Math.sin(recT * Math.PI * 2.2) * decay,
      };
    }
    if (t < 0.22) return { clip: 'startup', poseWeight: quinticEase(t / 0.22), stumbleWeight: 0 };
    if (t < 0.66) return { clip: 'active', poseWeight: 1.0, stumbleWeight: 0 };
    return { clip: 'recovery', poseWeight: 1.0 - quinticEase((t - 0.66) / 0.34), stumbleWeight: 0 };
  }

  // Evaluates a crisp-cut multi-frame sequence [{ at: 0.0, frameKey: 'sweep_windup' }, { at: 0.16, frameKey: 'sweep_active' }, ...]
  // Strictly enforces instant crisp cuts (blendDuration = 0, frameBlendAlpha = 1.0) to prevent ghosted limb double-exposure.
  function resolveActiveFrameKey(choreo, u = 0) {
    if (!choreo) return 'idle';
    const seq = choreo.frameSequence;
    if (Array.isArray(seq) && seq.length > 0) {
      const t = clamp(u, 0, 1);
      let active = seq[0].frameKey || choreo.frameKey || 'idle';
      for (let i = 0; i < seq.length; i++) {
        const step = seq[i];
        if (step && typeof step.at === 'number' && t >= step.at && step.frameKey) {
          active = step.frameKey;
        }
      }
      return active;
    }
    return choreo.frameKey || 'idle';
  }

  return {
    CANONICAL_HEIGHT,
    KNOT_HEIGHTS,
    clamp,
    smoothstep,
    quinticEase,
    computeSolidityAlphas,
    computeFrameTransitionState,
    hopYPx,
    airborneArcYPx,
    stepHorizontalFlip,
    stepHorizontalVelocityShear,
    createSpringState,
    applySpringImpulse,
    stepSpring,
    createFourKnotSpine,
    resetFourKnotSpine,
    evalFourKnotSpine,
    computeDeformedMeshVertex,
    computeAsymmetricAttackCurve,
    computeAltitudeShadow,
    createVerletStrip,
    stepVerletStrip,
    resolveFrameRenderSize,
    resolveFrameRenderWidth,
    computeSocketForwardPx,
    computeDynamicLungeOffset,
    computeIkReachPx,
    computeClipEnvelope,
    resolveActiveFrameKey,
  };
})();

function resolveActiveFrameKey(choreo, u = 0) {
  return StandeeRigMath.resolveActiveFrameKey(choreo, u);
}

// Resolves which anatomical/weapon Standee Socket makes contact with the opponent for a given move.
function resolveStrikeSocketName(characterKey, cardKey) {
  const charKey = String(characterKey || '');
  const cKey = String(cardKey || '').replace(/^gg_/, '');
  if (charKey === 'tyris') {
    if (cKey === 'grasp') return 'leadHand';
    return 'weaponTip';
  }
  if (charKey === 'axbattler' || charKey === 'gilius' || charKey === 'deathadder') {
    if (cKey === 'grasp') return 'leadHand';
    if (cKey === 'gilius_dwarven_headbutt') return 'head';
    if (cKey === 'gilius_dwarven_tackle' || cKey === 'ax_flying_tackle') return 'chest';
    return 'weaponTip';
  }
  const isFootCard = (
    cKey === 'sweep' ||
    cKey === 'dive' ||
    cKey === 'spike' ||
    cKey === 'donkey_kick' ||
    cKey === 'axe_kick' ||
    cKey === 'knee_bash' ||
    cKey === 'cannon_spike' ||
    cKey === 'dive_kick' ||
    cKey === 'razors_edge_slicer' ||
    cKey === 'tiger_knee' ||
    cKey === 'urien_violence_knee_drop' ||
    cKey === 'goro_telestomp' ||
    cKey === 'tager_magna_tech_wheel' ||
    cKey === 'laura_sunset_wheel' ||
    cKey === 'guy_tornado_sweep' ||
    cKey === 'poison_shocking_heel' ||
    cKey === 'somersault_skull_diver' ||
    cKey === 'tatsumaki_ryu' ||
    cKey === 'tatsumaki_ken' ||
    cKey === 'guren_senpukyaku' ||
    cKey === 'tatsumaki_zankukyaku' ||
    cKey === 'gouken_tatsumaki_gorasen' ||
    /(^|_)(kick|dropkick|head_stomp|telestomp|sweep_kick|heel|knee)(_|$)/i.test(cKey)
  );
  if (isFootCard) {
    return 'leadFoot';
  }
  return 'leadHand';
}

// ============================================================
// RYU, KEN, CAMMY & ZANGIEF EXCEED CHOREOGRAPHY DISPATCHER
// ============================================================
// Translates Exceed card keys, Strike phases, and board moves into
// concrete 4-Knot spine, symplectic spring, airborne arc, afterimage,
// projectile, and aura specs tailored to Ryu, Ken, Cammy & Zangief's martial style.
function inferImpactZone(cardKey) {
  const k = String(cardKey || '').replace(/^gg_/, '');
  if (
    k === 'sweep' ||
    k === 'razors_edge_slicer' ||
    k === 'ax_earth_tremor' ||
    k === 'low_kick' ||
    k === 'low_step_kick' ||
    k === 'double_sweep_kick' ||
    k === 'guy_tornado_sweep' ||
    k === 'subzero_ice_slide' ||
    k === 'mrx_signal_slide' ||
    k === 'sliding_kick' ||
    k === 'balrog_dash_low' ||
    k === 'slide_head'
  ) {
    return 'low';
  }
  if (
    k === 'assault' ||
    k === 'dive' ||
    k === 'axe_kick' ||
    k === 'dive_kick' ||
    k === 'cannonball' ||
    k === 'flipping_axe_kick' ||
    k === 'head_stomp_chunli' ||
    k === 'head_stomp_mbison' ||
    k === 'somersault_skull_diver' ||
    k === 'may_overhead_kiss' ||
    k === 'goro_telestomp' ||
    k === 'urien_violence_knee_drop' ||
    k === 'deathadder_crushing_judgment' ||
    k === 'deathadder_golden_axe_overhead' ||
    k === 'gilius_iron_beard_overhead' ||
    k === 'ax_chicken_leg_bizarrian' ||
    k === 'adam_chopper_overhead' ||
    k === 'gold_bt_drop' ||
    k === 'jet_mach_divebomb' ||
    k === 'roo_kangaroo_dropkick' ||
    k === 'unholy_diver'
  ) {
    return 'overhead';
  }
  if (
    k === 'shoryuken_ryu' ||
    k === 'shoryuken_ken' ||
    k === 'metsu_shoryuken' ||
    k === 'shinryuken' ||
    k === 'cannon_spike' ||
    k === 'goshoryuken' ||
    k === 'tiger_uppercut' ||
    k === 'flash_kick' ||
    k === 'johnnycage_rising_shadow' ||
    k === 'johnnycage_head_uppercut' ||
    k === 'makoto_lunatic_upper' ||
    k === 'gouken_forbidden_shoryuken' ||
    k === 'kenshi_rising_karma' ||
    k === 'cody_criminal_upper' ||
    k === 'axel_grand_upper' ||
    k === 'axel_grand_fire_upper' ||
    k === 'adam_sword_upper' ||
    k === 'adam_air_raid_upper' ||
    k === 'arbiter_sign_rising'
  ) {
    return 'uppercut';
  }
  if (
    k.startsWith('hadoken') ||
    k === 'metsu_hadoken' ||
    k === 'tyris_ember_bolt' ||
    k === 'tyris_fire_pillars' ||
    k === 'tyris_dragons_breath' ||
    k === 'ax_volcano_eruption' ||
    k === 'ax_earthshaker' ||
    k === 'gilius_thunder_bolt' ||
    k === 'gilius_thunderheads_wrath' ||
    k === 'deathadder_golden_axe_shockwave' ||
    k === 'tiger_shot' ||
    k === 'low_tiger_shot' ||
    k === 'tiger_cannon' ||
    k === 'sonic_boom' ||
    k === 'sonic_hurricane' ||
    k === 'tager_spark_bolt' ||
    k === 'dhalsim_yoga_fire' ||
    k === 'dhalsim_yoga_flame' ||
    k === 'dhalsim_yoga_blast' ||
    k === 'rashid_whirlwind_shot' ||
    k === 'hc_cheap_shot' ||
    k === 'raiden_lightning_bolt' ||
    k === 'goro_green_fireball' ||
    k === 'liukang_dragon_fireball' ||
    k === 'liukang_low_fireball' ||
    k === 'laura_bolt_charge' ||
    k === 'belger_tri_bolt_volley' ||
    k === 'makoto_comet_cannon'
  ) {
    return 'projectile';
  }
  return 'mid';
}

function applyStatKeywordModifiers(choreo, ctx = {}) {
  if (!choreo || typeof choreo !== 'object') return choreo;
  const stats = ctx.cardStats || null;
  const reduced = !!ctx.reducedHitStop;
  const isAtk = choreo.phase === 'hit_attack' || choreo.phase === 'reveal';
  if (!isAtk && choreo.phase !== 'cleanup' && choreo.phase !== 'hit_defend') return choreo;

  if (choreo.phase === 'hit_attack' || (choreo.phase === 'range' && choreo.clipMode === 'whiff_3clip')) {
    choreo.strikeSocket = choreo.strikeSocket || resolveStrikeSocketName(choreo.characterKey, choreo.cardKey);
  }

  if (choreo.phase === 'hit_attack') {
    const cKeyNorm = String(choreo.cardKey || '').replace(/^gg_/, '');
    if (choreo.isCaster && !choreo.projectile && choreo.contactTriggerU == null) {
      if (cKeyNorm === 'tyris_dragons_breath') choreo.contactTriggerU = 0.28;
      else if (cKeyNorm === 'tyris_fire_pillars') choreo.contactTriggerU = 0.22;
      else if (cKeyNorm === 'tyris_flame_ward') choreo.contactTriggerU = 0.26;
      else if (cKeyNorm === 'tyris_magic_potion') choreo.contactTriggerU = 0.26;
      else choreo.contactTriggerU = 0.24;
    }
    if (stats) {
      const spd = Number(stats.spd);
      if (Number.isFinite(spd)) {
        if (spd >= 6) {
          choreo.speedBand = 'fast';
          if (choreo.hitstopTriggerU == null) choreo.hitstopTriggerU = 0.11;
          choreo.microTremorPx = 0;
        } else if (spd <= 2) {
          choreo.speedBand = 'heavy';
          if (choreo.hitstopTriggerU == null) choreo.hitstopTriggerU = 0.24;
          choreo.microTremorPx = reduced ? 0 : 1.8;
        } else {
          choreo.speedBand = 'mid';
          if (choreo.hitstopTriggerU == null) choreo.hitstopTriggerU = 0.17;
          choreo.microTremorPx = reduced ? 0 : 0.6;
        }
      }
      const maxRange = Array.isArray(stats.range) ? Number(stats.range[1]) : Number(stats.range);
      if (Number.isFinite(maxRange) && maxRange >= 4 && !choreo.slideReach && (choreo.isCaster || !!choreo.projectile) && (choreo.lungePx || 0) > 20) {
        choreo.lungePx = 18;
      }
      if (stats.ignoreArmor) choreo.keywordIgnoreArmor = true;
      if (stats.ignoreGuard) choreo.keywordIgnoreGuard = true;
      if (stats.movementImmune) {
        choreo.movementImmune = true;
        if (!choreo.vfx) choreo.vfx = { type: 'anchor_root_sparks', color: '#cbd5e1', accent: '#ffffff' };
      }
      if (stats.gainAdvantage) choreo.keywordGainAdvantage = true;
    }
    if (choreo.hitstopTriggerU == null) {
      choreo.hitstopTriggerU = 0.17;
    }
  }

  if (choreo.phase === 'hit_defend') {
    if (stats && stats.movementImmune) {
      choreo.movementImmune = true;
      choreo.lungePx = 0;
      choreo.vfx = { type: 'anchor_root_sparks', color: '#cbd5e1', accent: '#ffd166' };
    }
    if (ctx.attackerIgnoreArmor && (Number(ctx.effectiveArmor) || 0) > 0) {
      choreo.armorPiercedBurst = true;
      choreo.vfx = { type: 'armor_pierced_burst', color: '#f97316', accent: '#fde047' };
    } else if (ctx.attackerIgnoreGuard && (ctx.stunned !== undefined ? !!ctx.stunned : !!ctx.guardBroken)) {
      choreo.vfx = { type: 'guard_crush_fracture', color: '#dc2626', accent: '#fde047' };
    }
    if (ctx.wallSlammed) {
      choreo.wallSlammed = ctx.wallSlammed;
      choreo.springPreset = { scaleX: 0.82, scaleY: 1.20, stiffness: 360, damping: 18 };
      choreo.hitstopSec = reduced ? 0 : Math.max(choreo.hitstopSec || 0, 0.18) + 0.065;
      choreo.vfx = { type: 'corner_wall_slam', color: '#e2e8f0', accent: '#f97316', edgeSpace: ctx.wallSlammed.edgeSpace };
    } else if (ctx.repositioned && ctx.repositioned.kind === 'throw') {
      const sp = Math.max(1, ctx.repositioned.spacesMoved || 1);
      choreo.throwArc = true;
      choreo.hopHeight = Math.min(54, 22 + sp * 12);
      choreo.airWindow = [0.05, 0.92];
      choreo.wholeSpinRad = reduced ? 0 : Math.PI * 0.65;
      choreo.spinPlane = 'xy';
      choreo.springPreset = { scaleX: 1.22, scaleY: 0.80, landingScaleX: 1.22, landingScaleY: 0.80, stiffness: 340, damping: 18 };
    }
  }

  if (choreo.phase === 'cleanup' && stats && stats.gainAdvantage) {
    choreo.vfx = { type: 'initiative_ring', color: '#fbbf24', accent: '#ffffff' };
    choreo.waist = { ...(choreo.waist || {}), dx: 6 };
  }
  return choreo;
}

function _resolveStandeeChoreographyCore(characterKey, cardKey, phase, ctx = {}) {
  const charKey = characterKey || 'ryu';
  const isKen = charKey === 'ken';
  const isRyu = charKey === 'ryu';
  const isCammy = charKey === 'cammy';
  const isZangief = charKey === 'zangief';
  const isAx = charKey === 'axbattler';
  const isTyris = charKey === 'tyris';
  const isGilius = charKey === 'gilius';
  const isDeathAdder = charKey === 'deathadder';
  const isGoldenAxe = isAx || isTyris || isGilius || isDeathAdder;
  const reduced = !!ctx.reducedHitStop;
  const sideSwapped = !!ctx.sideSwapped;
  const criticalPaid = !!ctx.criticalPaid;
  const isEX = !!ctx.isEX;
  const isExceeded = !!ctx.exceeded;
  const fromWildSwing = !!ctx.fromWildSwing;
  const rangeSpaces = Math.max(1, Number(ctx.rangeSpaces) || 1);
  const distanceToTargetPx = Math.max(0, Number(ctx.distanceToTargetPx) || 0);
  const cKey = String(cardKey || '').replace(/^gg_/, '');

  const primaryTrailColor = isCammy
    ? '#10b981'
    : (isZangief
      ? '#ef4444'
      : (isAx
        ? '#f97316'
        : (isTyris
          ? '#ff4d2e'
          : (isGilius
            ? '#38bdf8'
            : (isDeathAdder ? '#dc2626' : (isKen ? '#ff7b54' : '#4de6d1'))))));

  const gaWeaponAccent = isDeathAdder
    ? '#fde047'
    : (isAx
      ? (isExceeded ? '#fb923c' : '#e2e8f0')
      : (isTyris
        ? (isExceeded ? '#fde047' : '#f8fafc')
        : (isExceeded ? '#7dd3fc' : '#cbd5e1')));

  const base = {
    characterKey: charKey,
    cardKey: cKey,
    phase: phase || 'idle',
    poseKind: 'idle',
    frameKey: 'idle',
    frameSequence: null,
    exceeded: isExceeded,
    track: 1, // Track 0: Root Movement, Track 1: Upper/Full Body Action, Track 2: Additive Flinch/Aura
    clipMode: 'standard', // 'standard' | 'attack_3clip' | 'whiff_3clip'
    durationSec: 0.32,
    hopHeight: 0,
    airWindow: [0.22, 0.78],
    lungePx: 0,
    dynamicLunge: false,
    ikReachPx: 0,
    smearReachPx: 0,
    wholeSpinRad: 0,
    spinPlane: 'xy', // 'xy' (vertical pitch somersault) | 'horizontal_flare' (Y-axis grounded breakdance turn)
    spinWindow: [0.15, 0.85],
    flipDurationSec: 0.18,
    pelvis: { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
    waist: { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
    head: { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
    springPreset: null,
    afterimage: null,
    projectile: null,
    vfx: null,
    hitstopSec: 0,
    shake: 'none',
    flashWhiteMs: 0,
    flashColorHex: '#ffffff',
    desaturate: 0,
    shudderHz: 0,
    cameraPunch: 0,
    cameraTiltDeg: 0,
    wildSwingHazard: fromWildSwing,
    cammyCrossUpHeelFlash: false,
    ironWallChains: false,
  };

  // Helper: Zangief "Iron Wall" immovable cards (Block, Focus, Double Lariat, Siberian Blizzard)
  const isZangiefIronWallCard = isZangief && (
    cKey === 'block' ||
    cKey === 'focus' ||
    cKey === 'double_lariat' ||
    cKey === 'siberian_blizzard'
  );

  // Helper: Cammy Cross-Up Passive Trigger (+1 Power & Advantage when crossing past opponent)
  const isCammyCrossUpActive = isCammy && sideSwapped;

  // Board-level movement primitives (Track 0: Advance, Retreat, Close, Push, Pull)
  if (phase === 'move') {
    const kind = ctx.moveKind || 'advance';
    const dist = Math.max(1, ctx.spacesMoved || 1);
    if (kind === 'cross_retreat') {
      if (isCammy && !reduced) {
        return {
          ...base,
          track: 0,
          poseKind: 'cammy_hooligan_backflip',
          durationSec: 0.38,
          hopHeight: 40,
          airWindow: [0.12, 0.88],
          wholeSpinRad: -Math.PI * 2,
          spinWindow: [0.12, 0.84],
          pelvis: { dx: -8, dy: 2, rotRad: -0.12, scaleX: 0.92 },
          waist: { dx: -10, dy: 3, rotRad: -0.18, scaleX: 0.88 },
          head: { dx: -12, dy: 3, rotRad: -0.24, scaleX: 0.9 },
          springPreset: { scaleX: 0.86, scaleY: 0.88, stiffness: 400, damping: 20, landingScaleX: 1.18, landingScaleY: 0.84 },
          afterimage: { count: 4, spacingMs: 20, alpha: 0.40, color: '#10b981' },
          vfx: { type: 'dust', color: '#34d399', accent: '#ff2a4b' },
        };
      }
      if (isZangief) {
        return {
          ...base,
          track: 0,
          poseKind: 'zangief_iron_stepback',
          durationSec: 0.38,
          hopHeight: 8,
          airWindow: [0.22, 0.78],
          pelvis: { dx: -4, dy: 5, rotRad: 0.03, scaleX: 1.06 },
          waist: { dx: 6, dy: 4, rotRad: 0.06, scaleX: 1.08 },
          head: { dx: 8, dy: 2, rotRad: 0.04, scaleX: 1.02 },
          springPreset: { scaleX: 1.12, scaleY: 0.90, stiffness: 360, damping: 24, landingScaleX: 1.16, landingScaleY: 0.86 },
          afterimage: { count: 2, spacingMs: 36, alpha: 0.24, color: '#ef4444' },
          vfx: { type: 'ground_crater', color: '#f59e0b', accent: '#ef4444' },
        };
      }
      if (isGoldenAxe) {
        const agileBack = isTyris && !reduced;
        return {
          ...base,
          track: 0,
          poseKind: isTyris
            ? 'tyris_amazon_backvault'
            : (isAx ? 'ax_barbarian_backstep' : (isGilius ? 'gilius_iron_stepback' : 'deathadder_tyrant_stepback')),
          frameKey: (isTyris || isAx || isGilius) ? 'recoil_guard' : 'idle',
          frameSequence: (isTyris || isAx || isGilius)
            ? [
              { at: 0.0, frameKey: 'coil_low' },
              { at: 0.14, frameKey: 'recoil_guard' },
              { at: 0.86, frameKey: 'idle' },
            ]
            : null,
          durationSec: agileBack ? 0.42 : 0.40,
          hopHeight: agileBack ? 38 : (isAx ? 22 : (isGilius ? 10 : 8)),
          airWindow: [0.12, 0.86],
          wholeSpinRad: agileBack ? -Math.PI * 2 : 0,
          spinWindow: [0.14, 0.82],
          pelvis: { dx: -7, dy: agileBack ? 2 : 5, rotRad: agileBack ? -0.10 : 0.04, scaleX: isDeathAdder ? 1.08 : 0.98 },
          waist: { dx: agileBack ? -9 : 6, dy: 3, rotRad: agileBack ? -0.16 : 0.07, scaleX: isDeathAdder ? 1.10 : 0.96 },
          head: { dx: agileBack ? -10 : 8, dy: 2, rotRad: agileBack ? -0.20 : 0.05, scaleX: 1 },
          springPreset: agileBack
            ? { scaleX: 0.88, scaleY: 1.12, stiffness: 400, damping: 20, landingScaleX: 1.16, landingScaleY: 0.86 }
            : { scaleX: 1.12, scaleY: 0.90, stiffness: 360, damping: 22, landingScaleX: 1.16, landingScaleY: 0.86 },
          afterimage: isExceeded
            ? { count: 4, spacingMs: 24, alpha: 0.40, color: primaryTrailColor }
            : { count: 2, spacingMs: 32, alpha: 0.24, color: '#cbd5e1' },
          vfx: (isDeathAdder || isGilius)
            ? { type: 'ground_crater', color: isDeathAdder ? '#fde047' : '#94a3b8', accent: primaryTrailColor }
            : { type: 'dust', color: isExceeded ? primaryTrailColor : '#cbd5e1' },
        };
      }
      if (isKen && !reduced) {
        return {
          ...base,
          track: 0,
          poseKind: 'backflip',
          frameKey: 'cross_retreat',
          frameSequence: [
            { at: 0.0, frameKey: 'cross_windup' },
            { at: 0.10, frameKey: 'cross_retreat' },
            { at: 0.82, frameKey: 'sweep_flare' },
            { at: 0.93, frameKey: 'idle' },
          ],
          durationSec: 0.68,
          hopHeight: 48,
          airWindow: [0.10, 0.84],
          wholeSpinRad: -Math.PI * 2,
          spinPlane: 'xy',
          spinWindow: [0.10, 0.84],
          pelvis: { dx: -8, dy: 2, rotRad: -0.10, scaleX: 0.95 },
          waist: { dx: -10, dy: 4, rotRad: -0.16, scaleX: 0.92 },
          head: { dx: -10, dy: 4, rotRad: -0.20, scaleX: 0.94 },
          springPreset: { scaleX: 0.88, scaleY: 1.14, stiffness: 350, damping: 20, landingScaleX: 1.20, landingScaleY: 0.82 },
          afterimage: isExceeded
            ? { count: 6, spacingMs: 28, alpha: 0.46, color: '#ff5f38' }
            : { count: 4, spacingMs: 32, alpha: 0.28, color: '#cbd5e1' },
          vfx: isExceeded
            ? { type: 'ken_backflip_fire_wheel', color: '#ff5f38', accent: '#fde047', isExceeded: true }
            : { type: 'dust', color: '#fbbf24', isExceeded: false },
        };
      }
      return {
        ...base,
        track: 0,
        poseKind: 'backdash_hop',
        frameKey: isRyu ? 'cross_retreat' : 'idle',
        frameSequence: isRyu
          ? [
            { at: 0.0, frameKey: 'cross_windup' },
            { at: 0.09, frameKey: 'cross_retreat' },
            { at: 0.84, frameKey: 'idle' },
          ]
          : null,
        durationSec: 0.60,
        hopHeight: reduced ? 14 : 28,
        airWindow: [0.09, 0.84],
        pelvis: { dx: -8, dy: 2, rotRad: 0.05, scaleX: 1 },
        waist: { dx: 8, dy: 2, rotRad: 0.07, scaleX: 1 },
        head: { dx: 10, dy: 0, rotRad: 0.05, scaleX: 1 },
        springPreset: { scaleX: 0.92, scaleY: 1.10, stiffness: 390, damping: 24, landingScaleX: 1.14, landingScaleY: 0.88 },
        afterimage: isExceeded
          ? { count: 5, spacingMs: 28, alpha: 0.40, color: primaryTrailColor }
          : { count: 3, spacingMs: 36, alpha: 0.24, color: '#94a3b8' },
        vfx: (isRyu && isExceeded)
          ? { type: 'ryu_backdash_ki_wake', color: '#38bdf8', accent: '#ffffff', isExceeded: true }
          : { type: 'dust', color: '#94a3b8', isExceeded: false },
      };
    }
    if (kind === 'push' || kind === 'pull') {
      return {
        ...base,
        track: 0,
        poseKind: 'forced_skid',
        durationSec: 0.34,
        hopHeight: 0,
        pelvis: { dx: -6, dy: 4, rotRad: -0.06, scaleX: 1 },
        waist: { dx: 12, dy: 2, rotRad: 0.1, scaleX: 1 },
        head: { dx: 14, dy: 2, rotRad: 0.14, scaleX: 1 },
        springPreset: { scaleX: 1.12, scaleY: 0.9, stiffness: 360, damping: 22 },
        vfx: { type: 'skid_sparks', color: '#f7c65a' },
      };
    }
    if (kind === 'retreat') {
      if (isGoldenAxe) {
        const gaProfile = getStandeeVisualProfile(charKey);
        return {
          ...base,
          track: 0,
          poseKind: isAx ? 'ax_barbarian_retreat' : (isTyris ? 'tyris_amazon_retreat' : (isGilius ? 'gilius_iron_retreat' : 'deathadder_boss_retreat')),
          durationSec: isDeathAdder ? 0.38 : (isTyris ? 0.28 : 0.34),
          hopHeight: isDeathAdder ? 2 : (isGilius ? 5 : (isTyris ? 14 : 8)),
          pelvis: { dx: -5, dy: isDeathAdder ? 4 : 2, rotRad: 0.03, scaleX: isDeathAdder || isGilius ? 1.04 : 1 },
          waist: { dx: isTyris ? 8 : 5, dy: 1, rotRad: 0.05, scaleX: 1 },
          head: { dx: 7, dy: 0, rotRad: 0.03, scaleX: 1 },
          afterimage: { count: isTyris ? 3 : 2, spacingMs: 26, alpha: 0.28, color: gaProfile.trailColor },
          vfx: { type: 'dust', color: gaProfile.dustColor },
        };
      }
      return {
        ...base,
        track: 0,
        poseKind: 'retreat_step',
        durationSec: isCammy ? 0.28 : 0.32,
        hopHeight: isZangief ? 6 : Math.min(16, 6 + dist * 2.5),
        pelvis: { dx: -4, dy: 2, rotRad: 0.03, scaleX: 1 },
        waist: { dx: 6, dy: 1, rotRad: 0.05, scaleX: 1 },
        head: { dx: 8, dy: 0, rotRad: 0.03, scaleX: 1 },
        afterimage: {
          count: isCammy ? 3 : 2,
          spacingMs: isCammy ? 22 : 30,
          alpha: isCammy ? 0.34 : 0.24,
          color: primaryTrailColor,
        },
        vfx: { type: 'dust', color: isKen || isZangief ? '#fbbf24' : (isCammy ? '#34d399' : '#94a3b8') },
      };
    }
    // Voluntary Advance / Close with character-specific sprint kinematics
    if (isGoldenAxe) {
      const gaProfile = getStandeeVisualProfile(charKey);
      return {
        ...base,
        track: 0,
        poseKind: isAx ? 'ax_barbarian_stride' : (isTyris ? 'tyris_amazon_sprint' : (isGilius ? 'gilius_iron_march' : 'deathadder_boss_stomp')),
        durationSec: isDeathAdder ? 0.40 : (isTyris ? 0.27 : (isGilius ? 0.36 : 0.32)),
        hopHeight: isDeathAdder ? 4 : (isGilius ? 6 : (isTyris ? Math.min(18, 6 + dist * 3) : Math.min(14, 5 + dist * 2.5))),
        pelvis: { dx: isTyris ? 8 : 5, dy: isDeathAdder ? 7 : (isGilius ? 5 : 3), rotRad: isTyris ? 0.08 : 0.05, scaleX: isDeathAdder ? 1.09 : (isGilius ? 1.06 : 1.02) },
        waist: { dx: isTyris ? 16 : 12, dy: isDeathAdder ? 5 : 2, rotRad: isTyris ? 0.14 : 0.09, scaleX: isDeathAdder ? 1.10 : 1.04 },
        head: { dx: isTyris ? 18 : 14, dy: isDeathAdder ? 4 : 2, rotRad: isTyris ? 0.12 : 0.08, scaleX: 1 },
        springPreset: isDeathAdder
          ? { scaleX: 1.12, scaleY: 0.89, stiffness: 330, damping: 18, landingScaleX: 1.22, landingScaleY: 0.80 }
          : (isGilius
            ? { scaleX: 1.08, scaleY: 0.92, stiffness: 360, damping: 22, landingScaleX: 1.16, landingScaleY: 0.86 }
            : { scaleX: 0.93, scaleY: 1.08, stiffness: 380, damping: 23 }),
        afterimage: { count: isTyris ? 4 : (isDeathAdder ? 2 : 3), spacingMs: isTyris ? 20 : 28, alpha: isDeathAdder ? 0.26 : 0.32, color: gaProfile.trailColor },
        vfx: isDeathAdder
          ? { type: 'ground_crater', color: gaProfile.primary, accent: gaProfile.secondary }
          : { type: 'dust', color: gaProfile.dustColor },
      };
    }
    return {
      ...base,
      track: 0,
      poseKind: isCammy ? 'cammy_blur_sprint' : (isZangief ? 'zangief_quake_march' : 'advance_dash'),
      durationSec: isCammy ? 0.27 : (isZangief ? 0.36 : 0.32),
      hopHeight: isZangief ? 8 : Math.min(18, 6 + dist * 3),
      pelvis: { dx: isCammy ? 8 : 4, dy: isZangief ? 5 : 3, rotRad: isCammy ? 0.08 : 0.04, scaleX: isZangief ? 1.05 : 1 },
      waist: { dx: isCammy ? 16 : 10, dy: 2, rotRad: isCammy ? 0.14 : 0.08, scaleX: isZangief ? 1.06 : 1 },
      head: { dx: isCammy ? 20 : 16, dy: 2, rotRad: isCammy ? 0.14 : 0.1, scaleX: 1 },
      springPreset: isZangief
        ? { scaleX: 1.08, scaleY: 0.92, stiffness: 360, damping: 22, landingScaleX: 1.16, landingScaleY: 0.86 }
        : { scaleX: 0.92, scaleY: 1.08, stiffness: 390, damping: 24 },
      afterimage: {
        count: isCammy ? 4 : (isZangief ? 2 : 3),
        spacingMs: isCammy ? 20 : 26,
        alpha: isCammy ? 0.38 : 0.28,
        color: primaryTrailColor,
      },
      cammyCrossUpHeelFlash: isCammyCrossUpActive,
      vfx: isZangief
        ? { type: 'ground_crater', color: '#f59e0b', accent: '#ef4444' }
        : { type: 'dust', color: isCammy ? '#34d399' : (isKen ? '#fbbf24' : '#94a3b8') },
    };
  }

  // Kinetic "Neutral" Turns: Prepare (Draw), Boost ("Install"), Change Cards, Reshuffle
  if (phase === 'prepare' || phase === 'change_cards' || phase === 'reshuffle') {
    const poseKind = isCammy
      ? 'cammy_gauntlet_check'
      : (isZangief
        ? 'zangief_chest_flex'
        : (isAx
          ? 'ax_broadsword_heft'
          : (isTyris
            ? 'tyris_longsword_flourish'
            : (isGilius
              ? 'gilius_axe_thump'
              : (isDeathAdder ? 'deathadder_golden_axe_heft' : (isKen ? 'ken_knuckle_crack' : (isRyu ? 'ryu_headband_focus' : 'prepare_focus')))))));
    const isHeavyPrep = isZangief || isGilius || isDeathAdder;
    const isAgilePrep = isCammy || isKen || isTyris;
    return {
      ...base,
      track: 1,
      poseKind,
      frameKey: (isAx || isTyris || isGilius) ? 'coil_low' : ((isRyu || isKen) ? 'cross_windup' : 'idle'),
      frameSequence: (isAx || isTyris || isGilius)
        ? [{ at: 0.0, frameKey: 'coil_low' }, { at: 0.72, frameKey: 'idle' }]
        : ((isRyu || isKen) ? [{ at: 0.0, frameKey: 'cross_windup' }, { at: 0.72, frameKey: 'idle' }] : null),
      durationSec: 0.38,
      hopHeight: isCammy || isTyris ? 8 : (isKen ? 6 : 0),
      pelvis: {
        dx: isAgilePrep ? 4 : 0,
        dy: isHeavyPrep ? 6 : (isKen ? -3 : 4),
        rotRad: isAgilePrep ? 0.06 : -0.02,
        scaleX: isHeavyPrep ? 1.08 : 1.03,
      },
      waist: {
        dx: isAgilePrep ? 8 : (isAx ? 5 : -3),
        dy: isHeavyPrep ? 4 : (isKen ? -4 : 3),
        rotRad: isAgilePrep ? 0.10 : (isAx ? 0.06 : -0.05),
        scaleX: isHeavyPrep ? 1.12 : 1.05,
      },
      head: {
        dx: isAgilePrep ? 10 : (isAx ? 4 : -2),
        dy: isKen ? -4 : 2,
        rotRad: isAgilePrep ? 0.08 : -0.04,
        scaleX: 1.02,
      },
      springPreset: isHeavyPrep
        ? { scaleX: 1.14, scaleY: 0.88, stiffness: 360, damping: 20 }
        : (isAgilePrep
          ? { scaleX: 0.92, scaleY: 1.09, stiffness: 380, damping: 20 }
          : { scaleX: 1.06, scaleY: 0.94, stiffness: 340, damping: 22 }),
      vfx: {
        type: 'prepare_pulse',
        color: primaryTrailColor,
        accent: isCammy ? '#ff2a4b' : (isZangief || isDeathAdder || isTyris ? '#fde047' : '#ffffff'),
      },
    };
  }

  if (phase === 'boost') {
    const poseKind = isCammy
      ? 'cammy_delta_install'
      : (isZangief
        ? 'zangief_muscle_install'
        : (isAx
          ? 'ax_earth_potions_install'
          : (isTyris
            ? 'tyris_dragon_potion_install'
            : (isGilius
              ? 'gilius_thunder_potion_install'
              : (isDeathAdder ? 'deathadder_chaos_aura_install' : (isKen ? 'ken_flame_install' : (isRyu ? 'ryu_ki_install' : 'boost_install')))))));
    const isHeavyBoost = isZangief || isGilius || isDeathAdder;
    return {
      ...base,
      track: 1,
      poseKind,
      frameKey: (isTyris || isAx || isGilius) ? 'spell_channel' : (isRyu ? 'metsu_charge' : (isKen ? 'hadoken_windup' : 'idle')),
      frameSequence: (isTyris || isAx || isGilius)
        ? [
          { at: 0.0, frameKey: 'spell_channel' },
          { at: 0.84, frameKey: 'idle' },
        ]
        : (isRyu
          ? [
            { at: 0.0, frameKey: 'hadoken_windup' },
            { at: 0.25, frameKey: 'metsu_charge' },
            { at: 0.84, frameKey: 'idle' },
          ]
          : (isKen
            ? [
              { at: 0.0, frameKey: 'hadoken_windup' },
              { at: 0.84, frameKey: 'idle' },
            ]
            : null)),
      durationSec: 0.44,
      pelvis: { dx: 0, dy: 6, rotRad: -0.03, scaleX: isHeavyBoost ? 1.10 : 1.05 },
      waist: { dx: 4, dy: 3, rotRad: -0.08, scaleX: isHeavyBoost ? 1.14 : 1.08 },
      head: { dx: 2, dy: -2, rotRad: -0.1, scaleX: 1.03 },
      springPreset: isHeavyBoost
        ? { scaleX: 1.18, scaleY: 0.85, stiffness: 360, damping: 18 }
        : { scaleX: 0.88, scaleY: 1.15, stiffness: 380, damping: 18 },
      flashWhiteMs: reduced ? 0 : 45,
      flashColorHex: primaryTrailColor,
      vfx: {
        type: (isTyris || isAx || isGilius) ? 'ga_magic_potion' : 'boost_install',
        color: primaryTrailColor,
        accent: isCammy ? '#ff2a4b' : '#fde047',
      },
    };
  }

  if (phase === 'exceed') {
    const battleCry = isCammy
      ? 'KILLER BEE ASSAULT!!'
      : (isZangief
        ? 'RED CYCLONE MUSCLE!!'
        : (isAx
          ? "EARTHSHAKER'S MIGHT!!"
          : (isTyris
            ? "DRAGON QUEEN'S FLAME!!"
            : (isGilius
              ? "THUNDERHEAD'S STAND!!"
              : (isDeathAdder ? 'POWER OF THE GOLDEN AXE!!' : (isKen ? 'SHORYU FLAME!!' : 'DENJIN KIAI!!'))))));
    const subCry = isCammy
      ? 'EXCEED OVERDRIVE · CROSS-UP +2 POW & ADVANTAGE'
      : (isZangief
        ? 'EXCEED OVERDRIVE · CRITICAL RANGE 1 DOMINANCE'
        : (isAx
          ? 'EXCEED OVERDRIVE · VOLCANIC BROADSWORD FURY'
          : (isTyris
            ? 'EXCEED OVERDRIVE · 9-POTION INFERNO MASTERY'
            : (isGilius
              ? 'EXCEED OVERDRIVE · DWARVEN THUNDER ARMOR'
              : (isDeathAdder
                ? "EXCEED OVERDRIVE · TYRANT'S DARK DOMINION"
                : (isKen ? 'EXCEED OVERDRIVE · +2 POW INITIATE' : 'EXCEED OVERDRIVE · CRITICAL POWER'))))));
    const isHeavyExceed = isZangief || isGilius || isDeathAdder;
    return {
      ...base,
      poseKind: 'exceed_awakening',
      frameKey: (isAx || isGilius || isTyris) ? 'spell_channel' : (isRyu ? 'metsu_charge' : (isKen ? 'hadoken_windup' : 'idle')),
      frameSequence: (isAx || isGilius || isTyris)
        ? [
          { at: 0.0, frameKey: 'coil_low' },
          { at: 0.18, frameKey: 'spell_channel' },
          { at: 0.88, frameKey: 'idle' },
        ]
        : (isRyu
          ? [
            { at: 0.0, frameKey: 'hadoken_windup' },
            { at: 0.18, frameKey: 'metsu_charge' },
            { at: 0.88, frameKey: 'idle' },
          ]
          : (isKen
            ? [
              { at: 0.0, frameKey: 'hadoken_windup' },
              { at: 0.20, frameKey: 'cross_strike' },
              { at: 0.88, frameKey: 'idle' },
            ]
            : null)),
      durationSec: reduced ? 0.55 : 1.55,
      pelvis: { dx: 0, dy: 8, rotRad: 0, scaleX: isHeavyExceed ? 1.10 : 1.05 },
      waist: { dx: 3, dy: 4, rotRad: -0.09, scaleX: isHeavyExceed ? 1.14 : 1.08 },
      head: { dx: -4, dy: -3, rotRad: -0.15, scaleX: 1.03 },
      springPreset: isHeavyExceed
        ? { scaleX: 1.22, scaleY: 0.82, stiffness: 360, damping: 16 }
        : { scaleX: 0.85, scaleY: 1.20, stiffness: 380, damping: 18 },
      flashWhiteMs: reduced ? 0 : 90,
      flashColorHex: primaryTrailColor,
      vfx: {
        type: 'exceed_burst',
        color: primaryTrailColor,
        accent: isCammy ? '#ff2a4b' : (isZangief || isKen || isAx || isTyris || isDeathAdder ? '#fde047' : '#ffffff'),
      },
      battleCry,
      subCry,
      cardFlip: true,
      gridShockwave: true,
      hitstopSec: reduced ? 0 : 0.16,
      cameraPunch: reduced ? 0 : 0.055,
    };
  }

  if (phase === 'reveal') {
    const isFaster = !!ctx.isFaster;
    // Zangief Critical bursts flash bright red super-armor; Zangief Block/Focus/Lariat/Blizzard locks Iron Wall chains around feet
    const critFlash = criticalPaid && !reduced;
    const isRyuOrKenSweep = (isRyu || isKen) && cKey === 'sweep';
    const isRyuOrKenCross = (isRyu || isKen) && cKey === 'cross';
    const isRyuMetsuReveal = isRyu && cKey === 'metsu_hadoken';
    const isRyuHadokenReveal = isRyu && cKey === 'hadoken_ryu';
    const isKenHadokenReveal = isKen && cKey === 'hadoken_ken';

    if (isRyuMetsuReveal) {
      return {
        ...base,
        poseKind: 'metsu_hadoken_charge',
        frameKey: 'metsu_charge',
        frameSequence: [{ at: 0.0, frameKey: 'metsu_charge' }],
        durationSec: 0.58,
        pelvis: { dx: -8, dy: 12, rotRad: -0.06, scaleX: 1.08 },
        waist: { dx: -10, dy: 10, rotRad: -0.10, scaleX: 1.10 },
        head: { dx: -4, dy: 8, rotRad: 0.04, scaleX: 1.02 },
        springPreset: { scaleX: 1.14, scaleY: 0.87, stiffness: 360, damping: 18 },
        flashWhiteMs: reduced ? 0 : 75,
        flashColorHex: '#818cf8',
        shudderHz: reduced ? 0 : 28,
        vfx: {
          type: 'ryu_metsu_charge',
          color: '#6366f1',
          accent: '#38bdf8',
          isUltra: true,
          isExceeded: isExceeded,
          criticalPaid,
        },
        hitstopSec: reduced ? 0 : 0.08,
        cameraPunch: reduced ? 0 : 0.022,
      };
    }

    if (isRyuHadokenReveal || isKenHadokenReveal) {
      const denjinCharged = isRyuHadokenReveal && (criticalPaid || isExceeded || isEX);
      const blazeCharged = isKenHadokenReveal && (criticalPaid || isExceeded || isEX);
      return {
        ...base,
        poseKind: isKenHadokenReveal ? 'ken_hadoken_coil' : 'ryu_hadoken_coil',
        frameKey: 'hadoken_windup',
        frameSequence: [{ at: 0.0, frameKey: 'hadoken_windup' }],
        durationSec: 0.46,
        pelvis: { dx: isKenHadokenReveal ? -7 : -4, dy: 8, rotRad: isKenHadokenReveal ? -0.07 : -0.04, scaleX: 1.04 },
        waist: { dx: isKenHadokenReveal ? -10 : -5, dy: 6, rotRad: isKenHadokenReveal ? -0.11 : -0.06, scaleX: 1.06 },
        head: { dx: 2, dy: 4, rotRad: 0.04, scaleX: 1 },
        springPreset: { scaleX: 1.09, scaleY: 0.92, stiffness: 380, damping: 20 },
        flashWhiteMs: critFlash ? 60 : 0,
        flashColorHex: isKenHadokenReveal ? '#ff5a1f' : '#38bdf8',
        vfx: isKenHadokenReveal
          ? {
            type: 'ken_hadoken_charge',
            color: '#ff5a1f',
            accent: '#fde047',
            isExceeded: isExceeded,
            criticalPaid,
            blazeCharged,
          }
          : {
            type: 'ryu_hadoken_charge',
            color: '#0ea5e9',
            accent: denjinCharged ? '#e0f2fe' : '#7dd3fc',
            isExceeded: isExceeded,
            criticalPaid,
            denjinCharged,
          },
        hitstopSec: reduced ? 0 : 0.06,
      };
    }

    const isTyrisSpellReveal = isTyris && (
      cKey === 'tyris_ember_bolt' ||
      cKey === 'tyris_flame_ward' ||
      cKey === 'tyris_magic_potion' ||
      cKey === 'tyris_fire_pillars' ||
      cKey === 'tyris_dragons_breath'
    );
    const isAxSpellReveal = isAx && (
      cKey === 'ax_volcano_eruption' ||
      cKey === 'ax_earthshaker'
    );
    const isGiliusSpellReveal = isGilius && (
      cKey === 'gilius_thunder_bolt' ||
      cKey === 'gilius_thunderheads_wrath'
    );
    const tyrisRevealFrame = isTyris
      ? (isTyrisSpellReveal ? 'spell_channel' : (cKey === 'block' ? 'recoil_guard' : 'coil_low'))
      : null;
    const axRevealFrame = isAx
      ? (isAxSpellReveal ? 'spell_channel' : ((cKey === 'block' || cKey === 'ax_barbarian_parry') ? 'recoil_guard' : 'coil_low'))
      : null;
    const giliusRevealFrame = isGilius
      ? (isGiliusSpellReveal ? 'spell_channel' : ((cKey === 'block' || cKey === 'gilius_storm_brace') ? 'recoil_guard' : 'coil_low'))
      : null;
    const ryuRevealFrame = isRyu
      ? (isRyuOrKenSweep || cKey === 'shoryuken_ryu' || cKey === 'metsu_shoryuken'
        ? 'sweep_windup'
        : (cKey === 'one_inch_punch' || cKey === 'focus'
          ? 'hadoken_windup'
          : (cKey === 'block' ? 'cross_retreat' : 'cross_windup')))
      : null;
    const kenRevealFrame = isKen
      ? (isRyuOrKenSweep || cKey === 'shoryuken_ken' || cKey === 'shinryuken'
        ? 'sweep_windup'
        : (cKey === 'focus'
          ? 'hadoken_windup'
          : (cKey === 'block' ? 'cross_retreat' : 'cross_windup')))
      : null;
    const gaRevealFrame = tyrisRevealFrame || axRevealFrame || giliusRevealFrame;
    const activeRevealFrame = isRyuOrKenSweep
      ? 'sweep_windup'
      : (isRyuOrKenCross ? 'cross_windup' : (ryuRevealFrame || kenRevealFrame || gaRevealFrame || 'idle'));

    return {
      ...base,
      poseKind: fromWildSwing
        ? 'wild_swing_gamble'
        : (isZangiefIronWallCard ? 'zangief_iron_wall_lock' : (isZangief && criticalPaid ? 'zangief_red_armor_coil' : 'windup')),
      frameKey: activeRevealFrame,
      frameSequence: activeRevealFrame !== 'idle' ? [{ at: 0.0, frameKey: activeRevealFrame }] : null,
      durationSec: 0.44,
      ironWallChains: isZangiefIronWallCard,
      pelvis: { dx: isFaster ? -5 : -3, dy: isRyuOrKenSweep ? 11 : (isFaster ? 9 : 6), rotRad: fromWildSwing ? 0.08 : -0.05, scaleX: isZangief ? 1.07 : 1.03 },
      waist: { dx: isFaster ? -8 : -4, dy: isRyuOrKenSweep ? 9 : (isFaster ? 7 : 5), rotRad: fromWildSwing ? 0.14 : -0.09, scaleX: isZangief ? 1.09 : 1.04 },
      head: { dx: fromWildSwing ? 10 : 3, dy: isRyuOrKenSweep ? 7 : 4, rotRad: fromWildSwing ? 0.12 : 0.05, scaleX: 1 },
      springPreset: isFaster
        ? { scaleX: 1.12, scaleY: 0.89, stiffness: 380, damping: 20 }
        : { scaleX: 1.07, scaleY: 0.93, stiffness: 360, damping: 22 },
      flashWhiteMs: critFlash ? 60 : (isZangiefIronWallCard && !reduced ? 45 : 0),
      flashColorHex: isZangief ? '#ff2a2a' : (isCammy ? '#fde047' : primaryTrailColor),
      vfx: isZangiefIronWallCard
        ? { type: 'iron_wall_chains', color: '#ef4444', accent: '#94a3b8' }
        : {
          type: fromWildSwing ? 'wild_swing_hazard' : (isFaster ? 'speed_ring' : 'clash_spark'),
          color: fromWildSwing ? '#ff2a55' : (criticalPaid && isCammy ? '#fde047' : primaryTrailColor),
        },
      hitstopSec: reduced ? 0 : 0.07,
      cameraTiltDeg: (!reduced && fromWildSwing) ? (isFaster ? -1.4 : 1.4) : 0,
    };
  }

  if (phase === 'before') {
    // ============================================================
    // CAMMY BEFORE-MOVEMENT CHOREOGRAPHY (High-Speed Cross-Up Assassin)
    // ============================================================
    if (cKey === 'spiral_arrow') {
      // Launches horizontally like a torpedo wrapped in a green spiral vortex (flashes gold when Critical)
      return {
        ...base,
        track: 0,
        poseKind: 'spiral_arrow_torpedo',
        durationSec: 0.36,
        hopHeight: 22,
        airWindow: [0.05, 0.95],
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * 2),
        spinWindow: [0.06, 0.92],
        flipDurationSec: 0.16,
        cammyCrossUpHeelFlash: isCammyCrossUpActive,
        pelvis: { dx: 14, dy: -4, rotRad: 0.22, scaleX: 1.08 },
        waist: { dx: 22, dy: -4, rotRad: 0.30, scaleX: 1.12 },
        head: { dx: 26, dy: -2, rotRad: 0.25, scaleX: 0.96 },
        springPreset: { scaleX: 1.16, scaleY: 0.86, stiffness: 400, damping: 20 },
        flashWhiteMs: ((criticalPaid || isCammyCrossUpActive) && !reduced) ? 65 : 0,
        flashColorHex: criticalPaid ? '#fde047' : '#10b981',
        afterimage: {
          count: 4,
          spacingMs: 18,
          alpha: 0.42,
          color: criticalPaid ? '#fde047' : '#10b981',
        },
        vfx: {
          type: 'spiral_vortex',
          color: criticalPaid ? '#fde047' : '#10b981',
          accent: '#ff2a4b', // Iconic red boot streak
          isUltra: false,
        },
      };
    }

    if (cKey === 'cannonball') {
      // Tucks into a spinning mid-air somersault across 3 spaces
      return {
        ...base,
        track: 0,
        poseKind: 'cannonball_somersault',
        durationSec: 0.36,
        hopHeight: 42,
        airWindow: [0.06, 0.94],
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * 2),
        spinWindow: [0.08, 0.90],
        flipDurationSec: 0.16,
        cammyCrossUpHeelFlash: isCammyCrossUpActive,
        pelvis: { dx: 8, dy: -4, rotRad: 0.16, scaleX: 0.92 },
        waist: { dx: 12, dy: -2, rotRad: 0.22, scaleX: 0.88 },
        head: { dx: 14, dy: 0, rotRad: 0.26, scaleX: 0.88 },
        springPreset: { scaleX: 0.88, scaleY: 0.88, stiffness: 380, damping: 20 },
        flashWhiteMs: (isCammyCrossUpActive && !reduced) ? 65 : 0,
        flashColorHex: '#10b981',
        afterimage: { count: 4, spacingMs: 20, alpha: 0.38, color: criticalPaid ? '#fde047' : '#10b981' },
        vfx: {
          type: 'spiral_vortex',
          color: criticalPaid ? '#fde047' : '#10b981',
          accent: '#ff2a4b',
        },
      };
    }

    if (cKey === 'dive_kick') {
      // Leaps diagonally over opponent's head, grazing their shoulder with a downward red-boot kick
      return {
        ...base,
        track: 0,
        poseKind: 'dive_kick_leap',
        durationSec: 0.34,
        hopHeight: 50,
        airWindow: [0.06, 0.94],
        flipDurationSec: 0.16,
        cammyCrossUpHeelFlash: isCammyCrossUpActive,
        pelvis: { dx: 10, dy: -6, rotRad: 0.18, scaleX: 1 },
        waist: { dx: 16, dy: -4, rotRad: 0.24, scaleX: 0.96 },
        head: { dx: 20, dy: -2, rotRad: 0.18, scaleX: 0.96 },
        springPreset: { scaleX: 0.88, scaleY: 1.16, stiffness: 400, damping: 22 },
        flashWhiteMs: (isCammyCrossUpActive && !reduced) ? 65 : 0,
        flashColorHex: '#10b981',
        afterimage: { count: 4, spacingMs: 20, alpha: 0.38, color: '#10b981' },
        vfx: sideSwapped ? { type: 'evasion_shimmer', color: '#10b981', accent: '#ff2a4b' } : null,
      };
    }

    if (cKey === 'razors_edge_slicer') {
      // Low, ground-hugging slide kick across 4 tiles that ducks clean under high projectiles
      return {
        ...base,
        track: 0,
        poseKind: 'razors_edge_slide',
        durationSec: 0.36,
        hopHeight: 0,
        flipDurationSec: 0.16,
        cammyCrossUpHeelFlash: isCammyCrossUpActive,
        pelvis: { dx: 18, dy: 16, rotRad: -0.18, scaleX: 1.20 },
        waist: { dx: 6, dy: 14, rotRad: -0.26, scaleX: 1.12 },
        head: { dx: -4, dy: 14, rotRad: -0.20, scaleX: 1 },
        springPreset: { scaleX: 1.24, scaleY: 0.78, stiffness: 380, damping: 20 },
        flashWhiteMs: (isCammyCrossUpActive && !reduced) ? 65 : 0,
        flashColorHex: '#10b981',
        afterimage: { count: 4, spacingMs: 20, alpha: 0.38, color: '#10b981' },
        vfx: { type: 'sweep_arc', color: '#10b981', accent: '#ff2a4b' },
      };
    }

    if (cKey === 'gyro_drive_smasher') {
      // Ultra: Rockets from full-screen in a high-speed corkscrew drill
      return {
        ...base,
        track: 0,
        poseKind: 'gyro_drive_drill',
        durationSec: 0.42,
        hopHeight: 30,
        airWindow: [0.04, 0.96],
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * 3),
        spinWindow: [0.04, 0.94],
        flipDurationSec: 0.15,
        cammyCrossUpHeelFlash: isCammyCrossUpActive,
        pelvis: { dx: 16, dy: -4, rotRad: 0.24, scaleX: 1.12 },
        waist: { dx: 24, dy: -4, rotRad: 0.32, scaleX: 1.16 },
        head: { dx: 28, dy: -2, rotRad: 0.26, scaleX: 0.96 },
        springPreset: { scaleX: 1.20, scaleY: 0.82, stiffness: 420, damping: 18 },
        flashWhiteMs: (isCammyCrossUpActive && !reduced) ? 75 : 0,
        flashColorHex: '#10b981',
        afterimage: { count: 5, spacingMs: 16, alpha: 0.45, color: '#10b981' },
        vfx: { type: 'spiral_vortex', color: '#10b981', accent: '#ff2a4b', isUltra: true },
        cameraPunch: reduced ? 0 : 0.04,
      };
    }

    // ============================================================
    // ZANGIEF BEFORE-MOVEMENT CHOREOGRAPHY (Unstoppable Wall & Grappler)
    // ============================================================
    if (cKey === 'flying_power_bomb') {
      // Charges forward 2 spaces with outstretched hands; glows bright red when Critical (Stun Immunity)
      return {
        ...base,
        track: 0,
        poseKind: 'flying_power_bomb_charge',
        durationSec: 0.38,
        hopHeight: 12,
        airWindow: [0.15, 0.85],
        pelvis: { dx: 10, dy: 6, rotRad: 0.08, scaleX: 1.10 },
        waist: { dx: 18, dy: 4, rotRad: 0.16, scaleX: 1.14 },
        head: { dx: 22, dy: 4, rotRad: 0.14, scaleX: 1.04 },
        springPreset: { scaleX: 1.14, scaleY: 0.88, stiffness: 360, damping: 20 },
        flashWhiteMs: (criticalPaid && !reduced) ? 95 : 0,
        flashColorHex: '#ff2a2a',
        afterimage: { count: 3, spacingMs: 24, alpha: 0.36, color: criticalPaid ? '#ff2a2a' : '#ef4444' },
        vfx: {
          type: 'ground_crater',
          color: criticalPaid ? '#ff2a2a' : '#f59e0b',
          accent: '#fde047',
        },
        cameraPunch: reduced ? 0 : 0.025,
      };
    }

    if (cKey === 'siberian_blizzard') {
      // Ultra: Closes 1 space and leaps straight up to snatch airborne/nimble opponents out of the sky (Iron Wall: opponents cannot move past you)
      return {
        ...base,
        track: 0,
        poseKind: 'siberian_blizzard_intercept',
        durationSec: 0.36,
        hopHeight: 38,
        airWindow: [0.10, 0.92],
        ironWallChains: true,
        pelvis: { dx: 8, dy: -6, rotRad: -0.06, scaleX: 1.12 },
        waist: { dx: 14, dy: -8, rotRad: -0.10, scaleX: 1.16 },
        head: { dx: 12, dy: -8, rotRad: -0.12, scaleX: 1.04 },
        springPreset: { scaleX: 0.88, scaleY: 1.18, stiffness: 380, damping: 18 },
        afterimage: { count: 3, spacingMs: 22, alpha: 0.36, color: '#ef4444' },
        vfx: { type: 'iron_wall_chains', color: '#ef4444', accent: '#fde047', isUltra: true },
      };
    }

    // ============================================================
    // GOLDEN AXE BEFORE-MOVEMENT CHOREOGRAPHY (Charges, Lunges, Mounts & Boss Leaps)
    // ============================================================
    if (cKey === 'ax_flying_tackle' || cKey === 'ax_chicken_leg_bizarrian') {
      const isBlitz = cKey === 'ax_chicken_leg_bizarrian';
      return {
        ...base,
        track: 0,
        poseKind: isBlitz ? 'ax_barbarian_blitz_rush' : 'ax_flying_tackle_rush',
        frameKey: 'coil_low',
        frameSequence: [{ at: 0.0, frameKey: 'coil_low' }],
        durationSec: 0.36,
        hopHeight: isBlitz ? 44 : 34,
        airWindow: [0.06, 0.94],
        pelvis: { dx: 16, dy: -4, rotRad: 0.18, scaleX: 1.14 },
        waist: { dx: 24, dy: -2, rotRad: 0.26, scaleX: 1.18 },
        head: { dx: 28, dy: 0, rotRad: 0.20, scaleX: 1.04 },
        springPreset: { scaleX: 1.22, scaleY: 0.80, stiffness: 400, damping: 18 },
        afterimage: { count: 5, spacingMs: 18, alpha: 0.42, color: isExceeded ? '#f97316' : '#fbbf24' },
        vfx: { type: 'dust', color: isExceeded ? '#f97316' : '#d6c7b2', accent: '#fde047' },
      };
    }

    if (cKey === 'tyris_amazon_saber' || cKey === 'tyris_red_dragon_mount') {
      const isDragonMount = cKey === 'tyris_red_dragon_mount';
      return {
        ...base,
        track: 0,
        poseKind: isDragonMount ? 'tyris_dragon_mount_rush' : 'tyris_saber_lunge',
        frameKey: 'coil_low',
        frameSequence: [{ at: 0.0, frameKey: 'coil_low' }],
        durationSec: 0.34,
        hopHeight: isDragonMount ? 42 : 16,
        airWindow: [0.06, 0.94],
        pelvis: { dx: 14, dy: isDragonMount ? -6 : 4, rotRad: 0.18, scaleX: 1.08 },
        waist: { dx: 22, dy: isDragonMount ? -4 : 2, rotRad: 0.24, scaleX: 1.12 },
        head: { dx: 24, dy: 0, rotRad: 0.16, scaleX: 1 },
        springPreset: { scaleX: 1.16, scaleY: 0.86, stiffness: 410, damping: 20 },
        afterimage: { count: 4, spacingMs: 18, alpha: 0.38, color: isDragonMount || isExceeded ? '#ff4d2e' : '#f8fafc' },
        vfx: isDragonMount
          ? { type: 'ga_weapon_slash', color: '#ff4d2e', accent: '#fde047', style: 'longsword_lunge', isExceeded: true }
          : { type: 'dust', color: '#fca5a5' },
      };
    }

    if (cKey === 'gilius_dwarven_headbutt' || cKey === 'gilius_dwarven_tackle') {
      const isHeadbutt = cKey === 'gilius_dwarven_headbutt';
      return {
        ...base,
        track: 0,
        poseKind: isHeadbutt ? 'gilius_headbutt_charge' : 'gilius_tackle_charge',
        frameKey: 'coil_low',
        frameSequence: [{ at: 0.0, frameKey: 'coil_low' }],
        durationSec: 0.36,
        hopHeight: isHeadbutt ? 28 : 16,
        airWindow: [0.06, 0.94],
        pelvis: { dx: 16, dy: 8, rotRad: 0.18, scaleX: 1.18 },
        waist: { dx: 28, dy: 8, rotRad: 0.30, scaleX: 1.24 },
        head: { dx: 34, dy: 10, rotRad: isHeadbutt ? 0.38 : 0.26, scaleX: 1.10 },
        springPreset: { scaleX: 1.26, scaleY: 0.78, stiffness: 390, damping: 17 },
        afterimage: { count: 5, spacingMs: 18, alpha: 0.42, color: isExceeded ? '#38bdf8' : '#fef08a' },
        vfx: { type: 'ground_crater', color: isExceeded ? '#38bdf8' : '#94a3b8', accent: '#fef08a' },
      };
    }

    if (cKey === 'deathadder_axe_shoulder_charge' || cKey === 'deathadder_iron_march' || cKey === 'deathadder_crushing_judgment') {
      const isJudgment = cKey === 'deathadder_crushing_judgment';
      const isIronMarch = cKey === 'deathadder_iron_march';
      return {
        ...base,
        track: 0,
        poseKind: isJudgment ? 'deathadder_judgment_leap' : (isIronMarch ? 'deathadder_iron_march_step' : 'deathadder_pauldron_charge'),
        durationSec: isJudgment ? 0.42 : 0.38,
        hopHeight: isJudgment ? 48 : (isIronMarch ? 4 : 12),
        airWindow: [0.08, 0.92],
        pelvis: { dx: 12, dy: isJudgment ? -6 : 6, rotRad: isJudgment ? -0.10 : 0.12, scaleX: 1.14 },
        waist: { dx: 20, dy: isJudgment ? -8 : 4, rotRad: isJudgment ? -0.14 : 0.20, scaleX: 1.18 },
        head: { dx: 20, dy: isJudgment ? -6 : 4, rotRad: isJudgment ? -0.10 : 0.16, scaleX: 1.05 },
        springPreset: isJudgment
          ? { scaleX: 0.86, scaleY: 1.20, stiffness: 360, damping: 18 }
          : { scaleX: 1.20, scaleY: 0.84, stiffness: 360, damping: 20 },
        afterimage: { count: isJudgment ? 5 : 3, spacingMs: 22, alpha: 0.40, color: isJudgment ? '#fde047' : '#dc2626' },
        vfx: { type: 'ground_crater', color: '#dc2626', accent: '#fde047', isUltra: isJudgment },
        cameraPunch: (!reduced && isJudgment) ? 0.036 : 0,
      };
    }

    // Shared Normals Before movements (Dive & Assault — tailored to Cammy, Zangief, Ryu, Ken)
    if (cKey === 'dive') {
      if (isCammy) {
        // Cammy Cannon Leap: Vaults high in a tight aerial arc over 3 tiles; sharp green flash on heels if crossing past opponent!
        return {
          ...base,
          track: 0,
          poseKind: 'cammy_cannon_leap',
          durationSec: 0.32,
          hopHeight: 54,
          airWindow: [0.06, 0.94],
          flipDurationSec: 0.16,
          cammyCrossUpHeelFlash: isCammyCrossUpActive,
          pelvis: { dx: 10, dy: -6, rotRad: 0.16, scaleX: 0.96 },
          waist: { dx: 16, dy: -4, rotRad: 0.22, scaleX: 0.94 },
          head: { dx: 20, dy: -2, rotRad: 0.16, scaleX: 0.96 },
          springPreset: { scaleX: 0.86, scaleY: 1.18, stiffness: 390, damping: 20 },
          flashWhiteMs: (isCammyCrossUpActive && !reduced) ? 75 : 0,
          flashColorHex: '#10b981',
          afterimage: { count: 4, spacingMs: 20, alpha: 0.40, color: '#10b981' },
          vfx: isCammyCrossUpActive
            ? { type: 'cammy_heel_crossup_flash', color: '#10b981', accent: '#ff2a4b' }
            : { type: 'evasion_shimmer', color: '#10b981', accent: '#ff2a4b' },
        };
      }
      if (isZangief) {
        // Zangief Flying Body Press: Launches his 400-pound frame horizontally like a cannonball across 3 tiles
        return {
          ...base,
          track: 0,
          poseKind: 'zangief_flying_body_press',
          durationSec: 0.38,
          hopHeight: 38,
          airWindow: [0.08, 0.92],
          flipDurationSec: 0.18,
          pelvis: { dx: 14, dy: 4, rotRad: 0.22, scaleX: 1.18 },
          waist: { dx: 22, dy: 6, rotRad: 0.28, scaleX: 1.24 },
          head: { dx: 26, dy: 8, rotRad: 0.24, scaleX: 1.08 },
          springPreset: { scaleX: 1.24, scaleY: 0.82, stiffness: 350, damping: 18 },
          afterimage: { count: 3, spacingMs: 24, alpha: 0.36, color: '#ef4444' },
          vfx: sideSwapped ? { type: 'evasion_shimmer', color: '#ef4444' } : null,
        };
      }
      if (isGoldenAxe) {
        const gaProfile = getStandeeVisualProfile(charKey);
        return {
          ...base,
          track: 0,
          poseKind: isAx ? 'ax_broadsword_lunge' : (isTyris ? 'tyris_acrobatic_vault' : (isGilius ? 'gilius_axe_hop' : 'deathadder_crashing_slam_hop')),
          frameKey: (isTyris || isAx || isGilius) ? 'coil_low' : 'idle',
          frameSequence: (isTyris || isAx || isGilius) ? [{ at: 0.0, frameKey: 'coil_low' }] : null,
          durationSec: isDeathAdder ? 0.42 : (isTyris ? 0.32 : (isGilius ? 0.36 : 0.35)),
          hopHeight: isDeathAdder ? 30 : (isTyris ? 50 : (isGilius ? 26 : 36)),
          airWindow: [0.08, 0.90],
          flipDurationSec: isDeathAdder ? 0.22 : 0.17,
          pelvis: { dx: isDeathAdder ? 14 : 10, dy: isDeathAdder ? 4 : -4, rotRad: isDeathAdder ? 0.18 : 0.12, scaleX: isDeathAdder ? 1.18 : 1.02 },
          waist: { dx: isDeathAdder ? 22 : 16, dy: isDeathAdder ? 6 : -3, rotRad: isDeathAdder ? 0.24 : 0.18, scaleX: isDeathAdder ? 1.24 : 1.0 },
          head: { dx: isDeathAdder ? 24 : 18, dy: isDeathAdder ? 6 : -2, rotRad: isDeathAdder ? 0.18 : 0.14, scaleX: 1.02 },
          springPreset: isDeathAdder
            ? { scaleX: 1.26, scaleY: 0.78, stiffness: 330, damping: 16 }
            : (isTyris ? { scaleX: 0.88, scaleY: 1.16, stiffness: 390, damping: 20 } : { scaleX: 0.94, scaleY: 1.10, stiffness: 360, damping: 22 }),
          afterimage: { count: 3, spacingMs: 24, alpha: 0.34, color: gaProfile.crossupColor },
          vfx: isDeathAdder
            ? { type: 'ground_crater', color: gaProfile.primary, accent: gaProfile.secondary }
            : (sideSwapped ? { type: 'evasion_shimmer', color: gaProfile.crossupColor } : null),
        };
      }
      return {
        ...base,
        track: 0,
        poseKind: 'dive_crossup',
        frameKey: (isRyu || isKen) ? 'cross_retreat' : 'idle',
        frameSequence: isRyu
          ? [{ at: 0.0, frameKey: 'cross_retreat' }, { at: 0.72, frameKey: 'side_kick' }]
          : (isKen
            ? [{ at: 0.0, frameKey: 'cross_retreat' }, { at: 0.72, frameKey: 'sweep_flare' }]
            : null),
        durationSec: 0.36,
        hopHeight: isKen ? 46 : 38,
        airWindow: [0.08, 0.92],
        flipDurationSec: 0.18,
        pelvis: { dx: 8, dy: -4, rotRad: 0.12, scaleX: 1 },
        waist: { dx: 14, dy: -4, rotRad: 0.2, scaleX: 0.96 },
        head: { dx: 18, dy: -2, rotRad: 0.14, scaleX: 0.96 },
        springPreset: { scaleX: 0.9, scaleY: 1.12, stiffness: 360, damping: 22 },
        afterimage: { count: 3, spacingMs: 22, alpha: 0.36, color: primaryTrailColor },
        vfx: sideSwapped ? { type: 'evasion_shimmer', color: primaryTrailColor } : null,
      };
    }

    if (cKey === 'tatsumaki_ryu' || cKey === 'tatsumaki_ken' || cKey === 'guren_senpukyaku') {
      const spinCount = cKey === 'guren_senpukyaku' ? 3 : 2;
      return {
        ...base,
        track: 0,
        poseKind: 'tatsumaki_advance',
        frameKey: isRyu ? 'side_kick' : (isKen ? 'sweep_flare' : 'idle'),
        frameSequence: isRyu
          ? [
            { at: 0.0, frameKey: 'cross_retreat' },
            { at: 0.14, frameKey: 'side_kick' },
            { at: 0.88, frameKey: 'idle' },
          ]
          : (isKen
            ? [
              { at: 0.0, frameKey: 'cross_retreat' },
              { at: 0.14, frameKey: 'sweep_flare' },
              { at: 0.88, frameKey: 'idle' },
            ]
            : null),
        durationSec: 0.38,
        hopHeight: cKey === 'guren_senpukyaku' ? 34 : (isKen ? 30 : 24),
        airWindow: [0.06, 0.94],
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * spinCount),
        spinWindow: [0.08, 0.92],
        pelvis: { dx: 10, dy: -2, rotRad: 0.08, scaleX: 1.08 },
        waist: { dx: 14, dy: -2, rotRad: 0.12, scaleX: 1.12 },
        head: { dx: 12, dy: 0, rotRad: 0.08, scaleX: 1 },
        afterimage: { count: 4, spacingMs: 22, alpha: 0.36, color: isKen ? '#ff5f38' : '#38bdf8' },
        vfx: { type: 'cyclone', color: isKen ? '#ff5f38' : '#4de6d1' },
      };
    }

    if (cKey === 'assault') {
      if (isCammy) {
        // Cammy Knee Bullet Rush: Darts forward two tiles low to the ground; triggers green heel flash if crossing past opponent
        return {
          ...base,
          track: 0,
          poseKind: 'cammy_knee_bullet_rush',
          durationSec: 0.30,
          hopHeight: 12,
          airWindow: [0.10, 0.90],
          flipDurationSec: 0.16,
          cammyCrossUpHeelFlash: isCammyCrossUpActive,
          pelvis: { dx: 14, dy: 10, rotRad: 0.12, scaleX: 1.08 },
          waist: { dx: 20, dy: 8, rotRad: 0.18, scaleX: 1.10 },
          head: { dx: 24, dy: 6, rotRad: 0.16, scaleX: 1 },
          springPreset: { scaleX: 1.16, scaleY: 0.86, stiffness: 400, damping: 22 },
          flashWhiteMs: (isCammyCrossUpActive && !reduced) ? 75 : 0,
          flashColorHex: '#10b981',
          afterimage: { count: 4, spacingMs: 18, alpha: 0.38, color: '#10b981' },
          vfx: isCammyCrossUpActive
            ? { type: 'cammy_heel_crossup_flash', color: '#10b981', accent: '#ff2a4b' }
            : { type: 'dust', color: '#10b981', accent: '#ff2a4b' },
        };
      }
      if (isZangief) {
        // Zangief Shoulder Tackle: Lowers his massive shoulder and bulldozes forward two tiles
        return {
          ...base,
          track: 0,
          poseKind: 'zangief_shoulder_tackle_rush',
          durationSec: 0.36,
          hopHeight: 4,
          airWindow: [0.18, 0.82],
          pelvis: { dx: 12, dy: 8, rotRad: 0.10, scaleX: 1.16 },
          waist: { dx: 22, dy: 6, rotRad: 0.18, scaleX: 1.22 },
          head: { dx: 26, dy: 6, rotRad: 0.16, scaleX: 1.06 },
          springPreset: { scaleX: 1.22, scaleY: 0.84, stiffness: 360, damping: 20 },
          afterimage: { count: 3, spacingMs: 24, alpha: 0.34, color: '#ef4444' },
          vfx: { type: 'ground_crater', color: '#ef4444', accent: '#fde047' },
        };
      }
      if (isGoldenAxe) {
        const gaProfile = getStandeeVisualProfile(charKey);
        return {
          ...base,
          track: 0,
          poseKind: isAx ? 'ax_broadsword_charge' : (isTyris ? 'tyris_saber_dash' : (isGilius ? 'gilius_shoulder_rush' : 'deathadder_menacing_march')),
          frameKey: (isTyris || isAx || isGilius) ? 'coil_low' : 'idle',
          frameSequence: (isTyris || isAx || isGilius) ? [{ at: 0.0, frameKey: 'coil_low' }] : null,
          durationSec: isDeathAdder ? 0.38 : (isTyris ? 0.30 : 0.34),
          hopHeight: isDeathAdder ? 4 : (isGilius ? 8 : (isTyris ? 16 : 12)),
          airWindow: [0.10, 0.90],
          pelvis: { dx: isDeathAdder ? 12 : 9, dy: isDeathAdder ? 7 : 3, rotRad: isDeathAdder ? 0.12 : 0.08, scaleX: isDeathAdder || isGilius ? 1.14 : 1.04 },
          waist: { dx: isDeathAdder ? 22 : 16, dy: isDeathAdder ? 5 : 2, rotRad: isDeathAdder ? 0.18 : 0.14, scaleX: isDeathAdder || isGilius ? 1.20 : 1.06 },
          head: { dx: isDeathAdder ? 24 : 18, dy: isDeathAdder ? 4 : 1, rotRad: 0.14, scaleX: 1.02 },
          springPreset: isDeathAdder || isGilius
            ? { scaleX: 1.20, scaleY: 0.84, stiffness: 350, damping: 19 }
            : { scaleX: 0.94, scaleY: 1.10, stiffness: 380, damping: 22 },
          afterimage: { count: 3, spacingMs: 24, alpha: 0.30, color: gaProfile.trailColor },
          vfx: (isDeathAdder || isGilius)
            ? { type: 'ground_crater', color: gaProfile.primary, accent: gaProfile.secondary }
            : { type: 'dust', color: gaProfile.dustColor },
        };
      }
      return {
        ...base,
        track: 0,
        poseKind: isKen ? 'thunder_kick_approach' : 'collarbone_approach',
        frameKey: (isRyu || isKen) ? 'cross_windup' : 'idle',
        frameSequence: (isRyu || isKen) ? [{ at: 0.0, frameKey: 'cross_windup' }] : null,
        durationSec: 0.34,
        hopHeight: isKen ? 26 : 18,
        airWindow: [0.08, 0.94],
        pelvis: { dx: 8, dy: -2, rotRad: 0.08, scaleX: 1 },
        waist: { dx: 16, dy: -3, rotRad: 0.16, scaleX: 1.04 },
        head: { dx: 20, dy: -2, rotRad: 0.18, scaleX: 1 },
        springPreset: { scaleX: 0.9, scaleY: 1.12, stiffness: 380, damping: 22 },
        afterimage: { count: 3, spacingMs: 24, alpha: 0.3, color: primaryTrailColor },
      };
    }

    if (cKey === 'shoryuken_ryu' || cKey === 'metsu_shoryuken' || cKey === 'shoryuken_ken' || cKey === 'knee_bash') {
      const isKnee = cKey === 'knee_bash';
      return {
        ...base,
        track: 0,
        poseKind: isKnee ? 'knee_rush_approach' : 'dragon_step_approach',
        frameKey: ((isRyu && !isKnee) || isKen) ? 'sweep_windup' : 'idle',
        frameSequence: ((isRyu && !isKnee) || isKen) ? [{ at: 0.0, frameKey: 'sweep_windup' }] : null,
        durationSec: 0.28,
        hopHeight: isKnee ? 12 : 8,
        pelvis: { dx: 10, dy: 6, rotRad: 0.10, scaleX: 1.08 },
        waist: { dx: 16, dy: 5, rotRad: 0.16, scaleX: 1.06 },
        head: { dx: 18, dy: 4, rotRad: 0.12, scaleX: 1 },
        springPreset: { scaleX: 1.14, scaleY: 0.88, stiffness: 400, damping: 22 },
        afterimage: { count: 3, spacingMs: 22, alpha: 0.32, color: isKen ? '#ff7b54' : '#38bdf8' },
      };
    }
    if (cKey === 'axe_kick') {
      return {
        ...base,
        track: 0,
        poseKind: 'axe_kick_approach',
        frameKey: isKen ? 'cross_windup' : 'idle',
        frameSequence: isKen ? [{ at: 0.0, frameKey: 'cross_windup' }] : null,
        durationSec: 0.3,
        hopHeight: 18,
        pelvis: { dx: 6, dy: 0, rotRad: 0.06, scaleX: 1 },
        waist: { dx: 12, dy: -2, rotRad: 0.1, scaleX: 1 },
        head: { dx: 14, dy: -2, rotRad: 0.1, scaleX: 1 },
        afterimage: { count: 2, spacingMs: 26, alpha: 0.28, color: '#ff9270' },
      };
    }
    // Generic before move
    const beforeDashFrame = (isTyris || isAx || isGilius) ? 'coil_low' : ((isRyu || isKen) ? 'cross_windup' : 'idle');
    return {
      ...base,
      track: 0,
      poseKind: 'advance_dash',
      frameKey: beforeDashFrame,
      frameSequence: beforeDashFrame !== 'idle' ? [{ at: 0.0, frameKey: beforeDashFrame }] : null,
      durationSec: 0.3,
      hopHeight: 10,
      cammyCrossUpHeelFlash: isCammyCrossUpActive,
      pelvis: { dx: 4, dy: 2, rotRad: 0.04, scaleX: 1 },
      waist: { dx: 10, dy: 2, rotRad: 0.08, scaleX: 1 },
      head: { dx: 14, dy: 1, rotRad: 0.1, scaleX: 1 },
      afterimage: { count: 2, spacingMs: 28, alpha: 0.24, color: primaryTrailColor },
    };
  }

  if (phase === 'range' && ctx.hitLanded === false) {
    // Universal "Whiff Recovery" Blending: Startup -> early Active cancel -> off-balance stumble recovery
    const isGaProjectile = cKey === 'tyris_ember_bolt' || cKey === 'deathadder_golden_axe_shockwave';
    const isProjectile = cKey.startsWith('hadoken') || cKey === 'metsu_hadoken' || isGaProjectile;
    if (isProjectile) {
      if (isGaProjectile) {
        const isShockwave = cKey === 'deathadder_golden_axe_shockwave';
        return {
          ...base,
          clipMode: 'whiff_3clip',
          poseKind: isShockwave ? 'deathadder_shockwave_whiff' : 'tyris_ember_bolt_whiff',
          ...(isShockwave ? {} : {
            isCaster: true,
            dynamicLunge: false,
            frameKey: 'spell_channel',
            frameSequence: [{ at: 0.0, frameKey: 'spell_channel' }, { at: 0.80, frameKey: 'idle' }],
            torsoTorqueRad: -0.10,
          }),
          durationSec: 0.58,
          lungePx: isShockwave ? 20 : 0,
          pelvis: { dx: 8, dy: 6, rotRad: 0.08, scaleX: 1.06 },
          waist: { dx: 18, dy: 4, rotRad: 0.16, scaleX: 1.10 },
          head: { dx: 18, dy: 3, rotRad: 0.10, scaleX: 1 },
          springPreset: { scaleX: 1.14, scaleY: 0.88, stiffness: 370, damping: 20 },
          vfx: {
            type: 'ga_weapon_slash',
            color: isShockwave ? '#dc2626' : '#ff4d2e',
            accent: '#fde047',
            style: isShockwave ? 'golden_axe_cleave' : 'longsword_cast',
            isExceeded,
          },
          projectile: {
            style: isShockwave ? 'ga_golden_shockwave' : 'ga_ember_bolt',
            loreVariant: isShockwave ? 'deathadder_golden_axe_shockwave' : 'tyris_ember_bolt',
            radius: isShockwave ? 26 : 19,
            trailColor: isShockwave ? '#dc2626' : '#ff4d2e',
            secondaryColor: isShockwave ? '#f59e0b' : '#fb923c',
            accentColor: '#fde047',
            coreColor: '#fffbeb',
            releaseAtSec: 0.08,
            travelDuration: 0.38,
            isExceeded,
            criticalPaid,
            whiff: true,
          },
        };
      }
      const isMetsu = cKey === 'metsu_hadoken';
      const hasHadokenFrames = isRyu || isKen;
      const denjinCharged = !isKen && (isMetsu || criticalPaid || isExceeded || isEX);
      const blazeCharged = isKen && (criticalPaid || isExceeded || isEX);
      return {
        ...base,
        clipMode: 'whiff_3clip',
        poseKind: isMetsu ? 'metsu_hadoken_whiff' : 'hadoken_whiff',
        frameKey: hasHadokenFrames ? 'hadoken_cast' : 'idle',
        frameSequence: hasHadokenFrames
          ? (isMetsu
            ? [
              { at: 0.0, frameKey: 'metsu_charge' },
              { at: 0.18, frameKey: 'hadoken_cast' },
              { at: 0.82, frameKey: 'idle' },
            ]
            : [
              { at: 0.0, frameKey: 'hadoken_windup' },
              { at: 0.16, frameKey: 'hadoken_cast' },
              { at: 0.82, frameKey: 'idle' },
            ])
          : null,
        durationSec: isMetsu ? 0.78 : 0.62,
        lungePx: isMetsu ? 18 : (isKen ? 16 : 12),
        pelvis: { dx: 8, dy: 8, rotRad: 0.06, scaleX: 1.04 },
        waist: { dx: 16, dy: 6, rotRad: 0.14, scaleX: 1.06 },
        head: { dx: 18, dy: 4, rotRad: 0.1, scaleX: 1 },
        springPreset: { scaleX: 1.12, scaleY: 0.89, stiffness: 360, damping: 20 },
        vfx: isMetsu
          ? {
            type: 'ryu_metsu_muzzle',
            color: '#6366f1',
            accent: '#38bdf8',
            isUltra: true,
            isExceeded: isExceeded,
            releaseAtSec: 0.12,
          }
          : (isKen
            ? {
              type: 'ken_hadoken_muzzle',
              color: '#ff4d1a',
              accent: '#fde047',
              isExceeded: isExceeded,
              blazeCharged,
              releaseAtSec: 0.09,
            }
            : {
              type: 'ryu_hadoken_muzzle',
              color: '#0ea5e9',
              accent: denjinCharged ? '#e0f2fe' : '#7dd3fc',
              isExceeded: isExceeded,
              denjinCharged,
              releaseAtSec: 0.09,
            }),
        projectile: {
          style: isMetsu ? 'metsu_denjin' : (isKen ? 'fire_hadoken' : 'cyan_hadoken'),
          loreVariant: isMetsu
            ? 'ryu_metsu_denjin'
            : (isKen
              ? (blazeCharged ? 'ken_inferno_hadoken' : 'ken_shoto_fire_hadoken')
              : (denjinCharged ? 'ryu_denjin_hadoken' : 'ryu_ansatsuken_hadoken')),
          radius: isMetsu ? 34 : (isKen ? (blazeCharged ? 25 : 21) : (denjinCharged ? 24 : 20)),
          beamWidth: isMetsu ? 44 : 0,
          trailColor: isMetsu ? '#6366f1' : (isKen ? '#ff5a1f' : '#0ea5e9'),
          secondaryColor: isMetsu ? '#38bdf8' : (isKen ? '#f97316' : '#38bdf8'),
          accentColor: isMetsu ? '#e0e7ff' : (isKen ? '#fde047' : '#e0f2fe'),
          coreColor: isKen ? '#fffbeb' : '#ffffff',
          releaseAtSec: isMetsu ? 0.14 : 0.10,
          travelDuration: isMetsu ? 0.50 : 0.40,
          denjinCharged,
          blazeCharged,
          isUltra: isMetsu,
          isExceeded: isExceeded,
          criticalPaid,
          whiff: true,
        },
      };
    }
    const isTyrisCasterWhiff = isTyris && (
      cKey === 'tyris_flame_ward' ||
      cKey === 'tyris_magic_potion' ||
      cKey === 'tyris_fire_pillars' ||
      cKey === 'tyris_dragons_breath'
    );
    const isAxCasterWhiff = isAx && (
      cKey === 'ax_volcano_eruption' ||
      cKey === 'ax_earthshaker'
    );
    const isGiliusCasterWhiff = isGilius && (
      cKey === 'gilius_thunder_bolt' ||
      cKey === 'gilius_thunderheads_wrath'
    );
    if (isTyrisCasterWhiff || isAxCasterWhiff || isGiliusCasterWhiff) {
      return {
        ...base,
        clipMode: 'whiff_3clip',
        poseKind: isGiliusCasterWhiff ? 'gilius_spell_whiff' : (isAxCasterWhiff ? 'ax_spell_whiff' : 'tyris_spell_whiff'),
        isCaster: true,
        frameKey: 'spell_channel',
        frameSequence: [
          { at: 0.0, frameKey: 'spell_channel' },
          { at: 0.80, frameKey: 'idle' },
        ],
        durationSec: 0.56,
        lungePx: 0,
        pelvis: { dx: -2, dy: 4, rotRad: -0.04, scaleX: 1.04 },
        waist: { dx: -2, dy: 0, rotRad: -0.08, scaleX: 1.06 },
        head: { dx: 0, dy: -2, rotRad: -0.08, scaleX: 1 },
        springPreset: { scaleX: 0.94, scaleY: 1.08, stiffness: 360, damping: 20 },
        vfx: { type: 'whiff_dust', color: (cKey === 'tyris_magic_potion' || isGiliusCasterWhiff) ? '#38bdf8' : (isAxCasterWhiff ? '#f59e0b' : '#fb923c') },
      };
    }
    const isRyuOrKenSweepWhiff = (isRyu || isKen) && cKey === 'sweep';
    const isRyuOrKenCrossWhiff = (isRyu || isKen) && cKey === 'cross';
    const isRyuShoryuWhiff = isRyu && (cKey === 'shoryuken_ryu' || cKey === 'metsu_shoryuken');
    const isRyuKickWhiff = isRyu && (cKey === 'tatsumaki_ryu' || cKey === 'donkey_kick' || cKey === 'spike' || cKey === 'dive');
    const isRyuPalmWhiff = isRyu && (cKey === 'one_inch_punch' || cKey === 'focus' || cKey === 'grasp' || cKey === 'assault');
    const isKenShoryuWhiff = isKen && (cKey === 'shoryuken_ken' || cKey === 'shinryuken');
    const isKenKickWhiff = isKen && (cKey === 'tatsumaki_ken' || cKey === 'guren_senpukyaku' || cKey === 'axe_kick' || cKey === 'spike' || cKey === 'dive');
    const isKenStrikeWhiff = isKen && (cKey === 'knee_bash' || cKey === 'assault' || cKey === 'grasp' || cKey === 'focus');
    const isGaMeleeWhiff = (isTyris || isAx || isGilius) && !isProjectile;
    const sweepWhiffSlide = isRyuOrKenSweepWhiff
      ? {
        enabled: true,
        style: isKen ? 'breakdance_flare_slide' : 'karate_heel_slide',
        peakU: isKen ? 0.20 : 0.21,
        holdEndU: isKen ? 0.56 : 0.46,
        returnEndU: 0.94,
        holdDrift: 0.06,
        clearanceRatio: isKen ? 0.56 : 0.58,
        whiffMaxSpaces: isKen ? 2.60 : 2.55,
      }
      : null;
    const ryuOtherWhiffFrame = isRyuShoryuWhiff
      ? 'shoryuken_rise'
      : (isRyuKickWhiff
        ? 'side_kick'
        : (isRyuPalmWhiff ? (cKey === 'one_inch_punch' ? 'hadoken_cast' : 'cross_strike') : (isRyu && cKey === 'block' ? 'cross_retreat' : null)));
    const kenOtherWhiffFrame = isKenShoryuWhiff
      ? 'cross_retreat'
      : (isKenKickWhiff
        ? 'sweep_flare'
        : (isKenStrikeWhiff ? 'cross_strike' : (isKen && cKey === 'block' ? 'cross_retreat' : null)));
    const ryuOtherWhiffSeq = isRyuShoryuWhiff
      ? [
        { at: 0.0, frameKey: 'sweep_windup' },
        { at: 0.14, frameKey: 'shoryuken_rise' },
        { at: 0.72, frameKey: 'cross_retreat' },
        { at: 0.88, frameKey: 'idle' },
      ]
      : (isRyuKickWhiff
        ? [
          { at: 0.0, frameKey: 'cross_windup' },
          { at: 0.15, frameKey: 'side_kick' },
          { at: 0.70, frameKey: 'cross_windup' },
          { at: 0.88, frameKey: 'idle' },
        ]
        : (isRyuPalmWhiff
          ? [
            { at: 0.0, frameKey: cKey === 'one_inch_punch' ? 'hadoken_windup' : 'cross_windup' },
            { at: 0.15, frameKey: cKey === 'one_inch_punch' ? 'hadoken_cast' : 'cross_strike' },
            { at: 0.68, frameKey: 'cross_windup' },
            { at: 0.88, frameKey: 'idle' },
          ]
          : (isRyu && cKey === 'block' ? [{ at: 0.0, frameKey: 'cross_retreat' }, { at: 0.84, frameKey: 'idle' }] : null)));
    const kenOtherWhiffSeq = isKenShoryuWhiff
      ? [
        { at: 0.0, frameKey: 'sweep_windup' },
        { at: 0.14, frameKey: 'cross_retreat' },
        { at: 0.86, frameKey: 'idle' },
      ]
      : (isKenKickWhiff
        ? [
          { at: 0.0, frameKey: 'cross_windup' },
          { at: 0.15, frameKey: 'sweep_flare' },
          { at: 0.74, frameKey: 'cross_windup' },
          { at: 0.88, frameKey: 'idle' },
        ]
        : (isKenStrikeWhiff
          ? [
            { at: 0.0, frameKey: cKey === 'knee_bash' ? 'sweep_windup' : 'cross_windup' },
            { at: 0.15, frameKey: 'cross_strike' },
            { at: 0.70, frameKey: 'cross_windup' },
            { at: 0.88, frameKey: 'idle' },
          ]
          : (isKen && cKey === 'block' ? [{ at: 0.0, frameKey: 'cross_retreat' }, { at: 0.84, frameKey: 'idle' }] : null)));
    return {
      ...base,
      clipMode: 'whiff_3clip',
      poseKind: 'whiff_overextend',
      frameKey: isRyuOrKenSweepWhiff ? 'sweep_active' : (isRyuOrKenCrossWhiff ? 'cross_strike' : (ryuOtherWhiffFrame || kenOtherWhiffFrame || (isGaMeleeWhiff ? 'strike_extend' : 'idle'))),
      frameSequence: isRyuOrKenSweepWhiff
        ? (isKen
          ? [
            { at: 0.0, frameKey: 'sweep_windup' },
            { at: 0.10, frameKey: 'sweep_active' },
            { at: 0.50, frameKey: 'sweep_flare' },
            { at: 0.76, frameKey: 'sweep_windup' },
            { at: 0.90, frameKey: 'idle' },
          ]
          : [
            { at: 0.0, frameKey: 'sweep_windup' },
            { at: 0.11, frameKey: 'sweep_active' },
            { at: 0.58, frameKey: 'sweep_windup' },
            { at: 0.86, frameKey: 'idle' },
          ])
        : (isRyuOrKenCrossWhiff
          ? [
            { at: 0.0, frameKey: 'cross_windup' },
            { at: 0.15, frameKey: 'cross_strike' },
            { at: 0.62, frameKey: 'cross_windup' },
            { at: 0.86, frameKey: 'idle' },
          ]
          : (ryuOtherWhiffSeq || kenOtherWhiffSeq || (isGaMeleeWhiff
            ? [
              { at: 0.0, frameKey: 'coil_low' },
              { at: 0.16, frameKey: 'strike_extend' },
              { at: 0.78, frameKey: 'idle' },
            ]
            : null))),
      weaponTrail: isGaMeleeWhiff,
      durationSec: isRyuOrKenSweepWhiff ? (isKen ? 0.76 : 0.70) : (isRyuOrKenCrossWhiff ? 0.58 : 0.44),
      hopHeight: (isRyuShoryuWhiff || isKenShoryuWhiff) ? 38 : (((isRyuKickWhiff && cKey === 'tatsumaki_ryu') || (isKenKickWhiff && (cKey === 'tatsumaki_ken' || cKey === 'guren_senpukyaku'))) ? 20 : 0),
      airWindow: (isRyuShoryuWhiff || isKenShoryuWhiff) ? [0.10, 0.82] : base.airWindow,
      lungePx: isRyuOrKenSweepWhiff ? 44 : 38,
      dynamicLunge: true,
      slideReach: sweepWhiffSlide,
      wholeSpinRad: (isRyuOrKenSweepWhiff && isKen && !reduced) ? Math.PI * 2 : 0,
      spinPlane: (isRyuOrKenSweepWhiff && isKen) ? 'horizontal_flare' : 'xy',
      spinWindow: [0.50, 0.78],
      ikReachPx: StandeeRigMath.computeIkReachPx(distanceToTargetPx, rangeSpaces, 26),
      pelvis: { dx: 12, dy: isRyuOrKenSweepWhiff ? 14 : 5, rotRad: 0.08, scaleX: 1.04 },
      waist: { dx: 22, dy: isRyuOrKenSweepWhiff ? 11 : 5, rotRad: 0.14, scaleX: 1.06 },
      head: { dx: 26, dy: isRyuOrKenSweepWhiff ? 9 : 6, rotRad: 0.18, scaleX: 1 },
      springPreset: { scaleX: 1.12, scaleY: 0.88, stiffness: 320, damping: 18 },
      afterimage: isRyuOrKenSweepWhiff
        ? { count: isKen ? 4 : 3, spacingMs: 32, alpha: 0.22, color: '#cbd5e1' }
        : null,
      vfx: isRyuOrKenSweepWhiff
        ? { type: 'physical_sweep_dust', color: '#cbd5e1', accent: '#f8fafc', isExceeded: false, followSlide: true, style: isKen ? 'breakdance_flare_slide' : 'karate_heel_slide' }
        : { type: 'whiff_dust', color: '#94a3b8' },
    };
  }

  if (phase === 'hit_attack') {
    const isUltraCard = cKey.startsWith('metsu') ||
      cKey === 'shinryuken' ||
      cKey === 'guren_senpukyaku' ||
      cKey === 'gyro_drive_smasher' ||
      cKey === 'cqc' ||
      cKey === 'siberian_blizzard' ||
      cKey === 'ultimate_atomic_buster' ||
      cKey === 'ax_volcano_eruption' ||
      cKey === 'ax_earthshaker' ||
      cKey === 'tyris_fire_pillars' ||
      cKey === 'tyris_dragons_breath' ||
      cKey === 'gilius_thunder_bolt' ||
      cKey === 'gilius_thunderheads_wrath' ||
      cKey === 'deathadder_crushing_judgment' ||
      cKey === 'deathadder_wrath_of_the_golden_axe';
    const isHeavy = (ctx.damageDealt || 0) >= 5 || !!ctx.guardBroken || isEX || isUltraCard || isZangief || isDeathAdder || isGilius;
    const hitstop = reduced ? 0 : (isUltraCard ? 0.24 : (isHeavy ? 0.20 : 0.12));
    const shake = reduced ? 'none' : (isUltraCard ? 'ultra' : (isHeavy ? 'heavy' : 'medium'));
    const ikReach = StandeeRigMath.computeIkReachPx(distanceToTargetPx, rangeSpaces, 36);
    const smearReach = Math.max(0, distanceToTargetPx);
    const attackBase = {
      ...base,
      clipMode: 'attack_3clip',
      dynamicLunge: true,
      ikReachPx: ikReach,
      smearReachPx: smearReach,
      cameraPunch: reduced ? 0 : (isUltraCard ? 0.048 : (isHeavy ? 0.032 : 0.015)),
      ironWallChains: isZangiefIronWallCard,
    };

    // ============================================================
    // GOLDEN AXE SPECIAL & ULTRA CHOREOGRAPHY (Weapons + Thematic Magic Ultras)
    // ============================================================

    // --- AX BATTLER (Two-Handed Broadsword + Earth/Volcano Magic, NO mount) ---
    if (cKey === 'ax_volcano_eruption') {
      // ULTRA (2G — Arcade Lv4 volcano caster stance beneath 2 hovering blue Magic Pots)
      return {
        ...attackBase,
        poseKind: 'ax_volcano_eruption_cast',
        dynamicLunge: false,
        frameKey: 'spell_channel',
        frameSequence: [
          { at: 0.0, frameKey: 'coil_low' },
          { at: 0.11, frameKey: 'spell_channel' },
          { at: 0.88, frameKey: 'idle' },
        ],
        impactZone: 'projectile',
        isCaster: true,
        torsoTorqueRad: -0.14,
        superfreeze: reduced ? null : { cardName: 'VOLCANO ERUPTION', accent: '#fde047' },
        battleScar: { kind: 'scorch', color: '#f97316' },
        durationSec: 1.02,
        hopHeight: 12,
        lungePx: -6,
        pelvis: { dx: -3, dy: 2, rotRad: -0.06, scaleX: 1.06 },
        waist: { dx: -3, dy: -3, rotRad: -0.11, scaleX: 1.10 },
        head: { dx: 0, dy: -5, rotRad: -0.12, scaleX: 1.04 },
        springPreset: { scaleX: 0.90, scaleY: 1.14, stiffness: 390, damping: 17 },
        flashWhiteMs: reduced ? 0 : 95,
        flashColorHex: '#f97316',
        afterimage: { count: 5, spacingMs: 20, alpha: 0.44, color: '#f97316' },
        cameraPunch: reduced ? 0 : 0.054,
        vfx: {
          type: 'ga_volcano_eruption',
          color: '#f97316',
          accent: '#fde047',
          isUltra: true,
          isExceeded,
          magicPotCount: 2,
          reachPx: smearReach,
          durationSec: 1.04,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'ultra',
      };
    }

    if (cKey === 'ax_earthshaker') {
      // ULTRA (3G — Escalated full-stage seismic cataclysm beneath 3 hovering blue Magic Pots)
      return {
        ...attackBase,
        poseKind: 'ax_earthshaker_slam',
        dynamicLunge: false,
        frameKey: 'spell_channel',
        frameSequence: [
          { at: 0.0, frameKey: 'coil_low' },
          { at: 0.11, frameKey: 'spell_channel' },
          { at: 0.90, frameKey: 'idle' },
        ],
        impactZone: 'projectile',
        isCaster: true,
        torsoTorqueRad: -0.16,
        superfreeze: reduced ? null : { cardName: 'EARTHSHAKER', accent: '#fde047' },
        battleScar: { kind: 'crater', color: '#ea580c' },
        durationSec: 1.12,
        hopHeight: 16,
        lungePx: -6,
        pelvis: { dx: -4, dy: 2, rotRad: -0.07, scaleX: 1.08 },
        waist: { dx: -4, dy: -4, rotRad: -0.14, scaleX: 1.14 },
        head: { dx: 0, dy: -6, rotRad: -0.16, scaleX: 1.06 },
        springPreset: { scaleX: 0.88, scaleY: 1.18, stiffness: 380, damping: 16 },
        flashWhiteMs: reduced ? 0 : 110,
        flashColorHex: '#fbbf24',
        afterimage: { count: 6, spacingMs: 18, alpha: 0.48, color: '#f97316' },
        cameraPunch: reduced ? 0 : 0.066,
        vfx: {
          type: 'ga_earthshaker',
          color: '#ea580c',
          accent: '#fde047',
          isUltra: true,
          isExceeded,
          magicPotCount: 3,
          reachPx: smearReach,
          durationSec: 1.14,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'ultra',
      };
    }

    if (cKey === 'ax_broadsword_slash' || cKey === 'ax_barbarian_parry') {
      const isParry = cKey === 'ax_barbarian_parry';
      return {
        ...attackBase,
        poseKind: isParry ? 'ax_barbarian_parry_riposte' : 'ax_broadsword_cleave',
        frameKey: 'strike_extend',
        frameSequence: isParry
          ? [
            { at: 0.0, frameKey: 'recoil_guard' },
            { at: 0.20, frameKey: 'strike_extend' },
            { at: 0.84, frameKey: 'idle' },
          ]
          : [
            { at: 0.0, frameKey: 'coil_low' },
            { at: 0.14, frameKey: 'strike_extend' },
            { at: 0.84, frameKey: 'idle' },
          ],
        weaponTrail: true,
        torsoTorqueRad: isParry ? 0.28 : 0.30,
        impactZone: 'mid',
        durationSec: 0.50,
        hopHeight: isParry ? 10 : 14,
        lungePx: isParry ? 32 : 36,
        pelvis: { dx: 14, dy: 6, rotRad: 0.12, scaleX: 1.16 },
        waist: { dx: 26 + ikReach * 0.5, dy: 4, rotRad: 0.26, scaleX: 1.20 },
        head: { dx: 22, dy: 4, rotRad: 0.16, scaleX: 1.04 },
        springPreset: { scaleX: 1.22, scaleY: 0.82, stiffness: 390, damping: 18 },
        flashWhiteMs: reduced ? 0 : (isParry ? 85 : 55),
        flashColorHex: isParry ? '#fde047' : (isExceeded ? '#f97316' : '#fef08a'),
        afterimage: { count: 4, spacingMs: 18, alpha: 0.42, color: isExceeded ? '#f97316' : '#fde047' },
        cameraPunch: reduced ? 0 : 0.036,
        vfx: {
          type: 'ga_weapon_slash',
          color: isExceeded ? '#f97316' : '#cbd5e1',
          accent: isExceeded ? '#fde047' : '#ffffff',
          style: isParry ? 'broadsword_riposte' : 'broadsword_cleave',
          isExceeded,
          visualIntensity: isExceeded ? 1.20 : 0.86,
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    if (cKey === 'ax_flying_tackle' || cKey === 'ax_chicken_leg_bizarrian') {
      const isBlitz = cKey === 'ax_chicken_leg_bizarrian';
      return {
        ...attackBase,
        poseKind: isBlitz ? 'ax_barbarian_whirlwind_cleave' : 'ax_flying_tackle_impact',
        frameKey: 'strike_extend',
        frameSequence: isBlitz
          ? [
            { at: 0.0, frameKey: 'coil_low' },
            { at: 0.14, frameKey: 'strike_extend' },
            { at: 0.78, frameKey: 'recoil_guard' },
            { at: 0.90, frameKey: 'idle' },
          ]
          : [
            { at: 0.0, frameKey: 'coil_low' },
            { at: 0.14, frameKey: 'strike_extend' },
            { at: 0.84, frameKey: 'idle' },
          ],
        weaponTrail: isBlitz,
        torsoTorqueRad: isBlitz ? 0.36 : 0.26,
        impactZone: isBlitz ? 'overhead' : 'mid',
        stageSummon: null,
        durationSec: isBlitz ? 0.56 : 0.48,
        hopHeight: isBlitz ? 54 : 28,
        airWindow: isBlitz ? [0.06, 0.72] : [0.06, 0.78],
        wholeSpinRad: 0,
        lungePx: isBlitz ? 40 : 42,
        pelvis: { dx: 16, dy: 6, rotRad: 0.16, scaleX: 1.20 },
        waist: { dx: 28 + ikReach * 0.45, dy: 6, rotRad: 0.28, scaleX: 1.24 },
        head: { dx: 26, dy: 6, rotRad: 0.20, scaleX: 1.06 },
        springPreset: { scaleX: 1.26, scaleY: 0.78, stiffness: 380, damping: 17 },
        flashWhiteMs: reduced ? 0 : (isBlitz ? 75 : 65),
        flashColorHex: isExceeded ? '#f97316' : '#fde047',
        afterimage: { count: 5, spacingMs: 18, alpha: 0.44, color: isExceeded ? '#f97316' : '#fbbf24' },
        ...(isBlitz ? {
          battleScar: { kind: 'crater', color: isExceeded ? '#f97316' : '#b45309' },
        } : {}),
        cameraPunch: reduced ? 0 : (isBlitz ? 0.044 : 0.038),
        vfx: isBlitz
          ? {
            type: 'ga_weapon_slash',
            color: isExceeded ? '#f97316' : '#f59e0b',
            accent: '#fde047',
            style: 'axe_overhead',
            isExceeded,
            visualIntensity: isExceeded ? 1.25 : 0.96,
            reachPx: smearReach,
          }
          : {
            type: 'ground_crater',
            atTarget: true,
            color: isExceeded ? '#f97316' : '#f59e0b',
            accent: '#fde047',
            reachPx: smearReach,
          },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    if (cKey === 'ax_earth_tremor') {
      return {
        ...attackBase,
        poseKind: 'ax_earth_tremor_slam',
        frameKey: 'strike_extend',
        frameSequence: [
          { at: 0.0, frameKey: 'coil_low' },
          { at: 0.16, frameKey: 'strike_extend' },
          { at: 0.86, frameKey: 'idle' },
        ],
        weaponTrail: true,
        torsoTorqueRad: 0.28,
        impactZone: 'low',
        durationSec: 0.54,
        hopHeight: 24,
        lungePx: 28,
        pelvis: { dx: 12, dy: 12, rotRad: 0.14, scaleX: 1.20 },
        waist: { dx: 22, dy: 10, rotRad: 0.26, scaleX: 1.24 },
        head: { dx: 20, dy: 10, rotRad: 0.20, scaleX: 1.04 },
        springPreset: { scaleX: 1.26, scaleY: 0.78, stiffness: 360, damping: 17 },
        flashWhiteMs: reduced ? 0 : 65,
        flashColorHex: isExceeded ? '#f97316' : '#fbbf24',
        afterimage: { count: 4, spacingMs: 20, alpha: 0.40, color: isExceeded ? '#f97316' : '#d97706' },
        battleScar: { kind: 'crater', color: isExceeded ? '#f97316' : '#92400e' },
        cameraPunch: reduced ? 0 : 0.040,
        vfx: {
          type: 'ga_earth_tremor',
          color: isExceeded ? '#f97316' : '#b45309',
          accent: isExceeded ? '#fde047' : '#fbbf24',
          isExceeded,
          innateElemental: true,
          visualIntensity: isExceeded ? 1.38 : ((isEX || criticalPaid) ? 1.18 : 0.86),
          reachPx: smearReach,
          releaseAtSec: 0.08,
          durationSec: 0.72,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    // --- TYRIS FLARE (Medieval Longsword + 9-Potion Fire Dragon Magic) ---
    if (cKey === 'tyris_fire_pillars') {
      // ULTRA (Caster stance: lungePx <= 0)
      return {
        ...attackBase,
        poseKind: 'tyris_fire_pillars_cast',
        dynamicLunge: false,
        frameKey: 'spell_channel',
        frameSequence: [{ at: 0.0, frameKey: 'spell_channel' }, { at: 0.86, frameKey: 'idle' }],
        impactZone: 'projectile',
        isCaster: true,
        torsoTorqueRad: -0.14,
        superfreeze: reduced ? null : { cardName: 'FIRE PILLARS', accent: '#fde047' },
        battleScar: { kind: 'scorch', color: '#ff4d2e' },
        durationSec: 1.00,
        hopHeight: 8,
        lungePx: -6,
        pelvis: { dx: -2, dy: 2, rotRad: -0.06, scaleX: 1.04 },
        waist: { dx: -2, dy: -2, rotRad: -0.10, scaleX: 1.08 },
        head: { dx: 0, dy: -4, rotRad: -0.12, scaleX: 1.02 },
        springPreset: { scaleX: 0.92, scaleY: 1.12, stiffness: 400, damping: 18 },
        flashWhiteMs: reduced ? 0 : 85,
        flashColorHex: '#ff4d2e',
        afterimage: { count: 4, spacingMs: 22, alpha: 0.42, color: '#ff4d2e' },
        vfx: {
          type: 'ga_fire_pillars',
          color: '#ff4d2e',
          accent: '#fde047',
          isUltra: true,
          isExceeded,
          magicPotCount: 2,
          reachPx: smearReach,
          durationSec: 1.02,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'ultra',
      };
    }

    if (cKey === 'tyris_dragons_breath') {
      // ULTRA (4G — Caster stance + colossal silver-grey Arcade Lv6 Dragon Head Stage Summon beneath 4 blue Magic Pots)
      return {
        ...attackBase,
        poseKind: 'tyris_dragons_breath_summon',
        dynamicLunge: false,
        frameKey: 'spell_channel',
        frameSequence: [{ at: 0.0, frameKey: 'spell_channel' }, { at: 0.88, frameKey: 'idle' }],
        impactZone: 'projectile',
        isCaster: true,
        torsoTorqueRad: -0.16,
        stageSummon: 'tyris_dragon_head',
        superfreeze: reduced ? null : { cardName: "DRAGON'S BREATH", accent: '#fde047' },
        battleScar: { kind: 'scorch', color: '#ff3b1f' },
        durationSec: 1.02,
        hopHeight: 10,
        airWindow: [0.06, 0.78],
        lungePx: -8,
        pelvis: { dx: -4, dy: 2, rotRad: -0.06, scaleX: 1.06 },
        waist: { dx: -4, dy: -4, rotRad: -0.14, scaleX: 1.10 },
        head: { dx: 0, dy: -6, rotRad: -0.16, scaleX: 1.04 },
        springPreset: { scaleX: 0.90, scaleY: 1.16, stiffness: 400, damping: 17 },
        flashWhiteMs: reduced ? 0 : 100,
        flashColorHex: '#fde047',
        afterimage: { count: 5, spacingMs: 20, alpha: 0.46, color: '#ff4d2e' },
        vfx: {
          type: 'ga_dragons_breath',
          color: '#ff3b1f',
          accent: '#fde047',
          isUltra: true,
          isExceeded,
          magicPotCount: 4,
          reachPx: smearReach,
          durationSec: 1.05,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'ultra',
      };
    }

    if (cKey === 'tyris_ember_bolt') {
      // Ranged Fire Spell Projectile (Caster stance: lungePx <= 0)
      return {
        ...attackBase,
        poseKind: 'tyris_ember_bolt_cast',
        dynamicLunge: false,
        frameKey: 'spell_channel',
        frameSequence: [{ at: 0.0, frameKey: 'spell_channel' }, { at: 0.80, frameKey: 'idle' }],
        impactZone: 'projectile',
        isCaster: true,
        torsoTorqueRad: -0.10,
        durationSec: 0.52,
        lungePx: 0,
        pelvis: { dx: 8, dy: 4, rotRad: 0.08, scaleX: 1.06 },
        waist: { dx: 18, dy: 2, rotRad: 0.16, scaleX: 1.10 },
        head: { dx: 16, dy: 2, rotRad: 0.10, scaleX: 1 },
        springPreset: { scaleX: 1.14, scaleY: 0.88, stiffness: 390, damping: 20 },
        vfx: {
          type: 'ga_weapon_slash',
          color: '#ff4d2e',
          accent: '#fde047',
          style: 'longsword_cast',
          isExceeded,
          innateElemental: true,
          visualIntensity: isExceeded ? 1.0 : 0.45,
          reachPx: 90,
        },
        projectile: {
          style: 'ga_ember_bolt',
          loreVariant: 'tyris_ember_bolt',
          radius: (isExceeded || criticalPaid || isEX) ? 24 : 19,
          trailColor: '#ff4d2e',
          secondaryColor: '#fb923c',
          accentColor: '#fde047',
          coreColor: '#fffbeb',
          releaseAtSec: 0.07,
          travelDuration: 0.36,
          isExceeded,
          criticalPaid,
          whiff: false,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'tyris_amazon_saber' || cKey === 'tyris_red_dragon_mount') {
      const isMount = cKey === 'tyris_red_dragon_mount';
      return {
        ...attackBase,
        poseKind: isMount ? 'tyris_dragon_mount_cleave' : 'tyris_amazon_saber_slash',
        frameKey: 'strike_extend',
        frameSequence: [
          { at: 0.0, frameKey: 'coil_low' },
          { at: 0.14, frameKey: 'strike_extend' },
          { at: 0.82, frameKey: 'idle' },
        ],
        weaponTrail: true,
        torsoTorqueRad: 0.22,
        impactZone: 'mid',
        stageSummon: isMount ? 'tyris_red_dragon_mount' : null,
        durationSec: 0.38,
        hopHeight: isMount ? 24 : 12,
        lungePx: 30,
        pelvis: { dx: 12, dy: 4, rotRad: 0.12, scaleX: 1.08 },
        waist: { dx: 24 + ikReach * 0.5, dy: 2, rotRad: 0.22, scaleX: 1.12 },
        head: { dx: 20, dy: 2, rotRad: 0.14, scaleX: 1 },
        springPreset: { scaleX: 1.16, scaleY: 0.86, stiffness: 410, damping: 20 },
        afterimage: { count: 4, spacingMs: 18, alpha: 0.38, color: isMount || isExceeded ? '#ff4d2e' : '#f8fafc' },
        vfx: {
          type: 'ga_weapon_slash',
          color: isMount || isExceeded ? '#ff4d2e' : '#e2e8f0',
          accent: isMount || isExceeded ? '#fde047' : '#ffffff',
          style: 'longsword_lunge',
          isExceeded,
          innateElemental: isMount,
          visualIntensity: isExceeded ? 1.0 : (isMount ? 0.55 : 0.45),
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'tyris_flame_ward' || cKey === 'tyris_magic_potion') {
      const isPotion = cKey === 'tyris_magic_potion';
      return {
        ...attackBase,
        poseKind: isPotion ? 'tyris_magic_potion_surge' : 'tyris_flame_ward_ring',
        dynamicLunge: false,
        frameKey: 'spell_channel',
        frameSequence: [{ at: 0.0, frameKey: 'spell_channel' }, { at: 0.82, frameKey: 'idle' }],
        impactZone: 'mid',
        isCaster: true,
        stageSummon: isPotion ? 'tyris_magic_potion' : null,
        durationSec: 0.46,
        hopHeight: isPotion ? 6 : 2,
        lungePx: 0,
        pelvis: { dx: 6, dy: 4, rotRad: 0.04, scaleX: 1.06 },
        waist: { dx: 12, dy: 0, rotRad: -0.06, scaleX: 1.10 },
        head: { dx: 10, dy: -2, rotRad: -0.08, scaleX: 1.02 },
        springPreset: { scaleX: 0.90, scaleY: 1.14, stiffness: 390, damping: 20 },
        flashWhiteMs: reduced ? 0 : 60,
        flashColorHex: isPotion ? '#38bdf8' : '#ff4d2e',
        vfx: {
          type: isPotion ? 'ga_magic_potion' : 'ga_flame_ward',
          color: isPotion ? '#38bdf8' : '#ff4d2e',
          accent: '#fde047',
          isExceeded,
          reachPx: smearReach,
          durationSec: 0.64,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    // --- GILIUS THUNDERHEAD (Double-Bladed Dwarven Battle-Axe + Horned Headbutt + Iron-Wall Counter + Thunder Magic, NO mount) ---
    if (cKey === 'gilius_thunder_bolt') {
      // ULTRA (1G — Arcade Lv1/Lv2 self-channeled lightning + target steam plume beneath 1 hovering blue Magic Pot)
      return {
        ...attackBase,
        poseKind: 'gilius_thunder_bolt_call',
        dynamicLunge: false,
        frameKey: 'spell_channel',
        frameSequence: [
          { at: 0.0, frameKey: 'coil_low' },
          { at: 0.12, frameKey: 'spell_channel' },
          { at: 0.88, frameKey: 'idle' },
        ],
        impactZone: 'projectile',
        isCaster: true,
        torsoTorqueRad: -0.14,
        durationSec: 1.02,
        hopHeight: 10,
        lungePx: -6,
        pelvis: { dx: -3, dy: 3, rotRad: -0.05, scaleX: 1.08 },
        waist: { dx: -3, dy: -3, rotRad: -0.10, scaleX: 1.12 },
        head: { dx: 0, dy: -5, rotRad: -0.12, scaleX: 1.06 },
        springPreset: { scaleX: 0.94, scaleY: 1.10, stiffness: 390, damping: 17 },
        flashWhiteMs: reduced ? 0 : 95,
        flashColorHex: '#38bdf8',
        afterimage: { count: 5, spacingMs: 20, alpha: 0.46, color: '#38bdf8' },
        superfreeze: reduced ? null : {
          durationSec: 0.34,
          cardName: 'THUNDER BOLT',
          subtitle: '1G DWARVEN LIGHTNING',
          color: '#38bdf8',
          accent: '#fef08a',
        },
        battleScar: {
          kind: 'scorch',
          color: '#38bdf8',
          accent: '#e0f2fe',
          radiusPx: 54,
        },
        cameraPunch: reduced ? 0 : 0.048,
        vfx: {
          type: 'ga_thunder_bolt',
          color: '#38bdf8',
          accent: '#ffffff',
          isUltra: true,
          isExceeded,
          magicPotCount: 1,
          reachPx: smearReach,
          durationSec: 1.04,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'ultra',
      };
    }

    if (cKey === 'gilius_thunderheads_wrath') {
      // ULTRA (2G — Arcade Lv3 3-bolt full-arena forked lightning cage beneath 2 hovering blue Magic Pots)
      return {
        ...attackBase,
        poseKind: 'gilius_thunderheads_wrath_storm',
        dynamicLunge: false,
        frameKey: 'spell_channel',
        frameSequence: [
          { at: 0.0, frameKey: 'coil_low' },
          { at: 0.12, frameKey: 'spell_channel' },
          { at: 0.90, frameKey: 'idle' },
        ],
        impactZone: 'projectile',
        isCaster: true,
        torsoTorqueRad: -0.16,
        durationSec: 1.16,
        hopHeight: 14,
        lungePx: -6,
        pelvis: { dx: -4, dy: 3, rotRad: -0.06, scaleX: 1.10 },
        waist: { dx: -4, dy: -4, rotRad: -0.12, scaleX: 1.16 },
        head: { dx: 0, dy: -6, rotRad: -0.14, scaleX: 1.06 },
        springPreset: { scaleX: 0.92, scaleY: 1.14, stiffness: 380, damping: 16 },
        flashWhiteMs: reduced ? 0 : 110,
        flashColorHex: '#e0f2fe',
        afterimage: { count: 6, spacingMs: 18, alpha: 0.50, color: '#38bdf8' },
        superfreeze: reduced ? null : {
          durationSec: 0.44,
          cardName: "THUNDERHEAD'S WRATH",
          subtitle: '2G SKY-SPLITTING STORM',
          color: '#38bdf8',
          accent: '#fef08a',
        },
        battleScar: {
          kind: 'crater',
          color: '#38bdf8',
          accent: '#fef08a',
          radiusPx: 68,
        },
        gridShockwave: true,
        cameraPunch: reduced ? 0 : 0.064,
        vfx: {
          type: 'ga_thunderheads_wrath',
          color: '#38bdf8',
          accent: '#e0f2fe',
          isUltra: true,
          isExceeded,
          magicPotCount: 2,
          reachPx: smearReach,
          durationSec: 1.18,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'ultra',
      };
    }

    if (cKey === 'gilius_battle_axe_cleave' || cKey === 'gilius_iron_beard_overhead') {
      const isOverhead = cKey === 'gilius_iron_beard_overhead';
      return {
        ...attackBase,
        poseKind: isOverhead ? 'gilius_overhead_axe_smash' : 'gilius_battle_axe_cleave',
        frameKey: 'strike_extend',
        frameSequence: [
          { at: 0.0, frameKey: 'coil_low' },
          { at: isOverhead ? 0.18 : 0.16, frameKey: 'strike_extend' },
          { at: isOverhead ? 0.86 : 0.84, frameKey: 'idle' },
        ],
        weaponTrail: true,
        torsoTorqueRad: isOverhead ? 0.34 : 0.30,
        impactZone: isOverhead ? 'overhead' : 'mid',
        durationSec: isOverhead ? 0.60 : 0.56,
        hopHeight: isOverhead ? 42 : 16,
        lungePx: isOverhead ? 38 : 34,
        pelvis: { dx: 14, dy: 10, rotRad: 0.14, scaleX: 1.24 },
        waist: { dx: 28 + ikReach * 0.45, dy: 8, rotRad: isOverhead ? 0.30 : 0.26, scaleX: 1.28 },
        head: { dx: 24, dy: 8, rotRad: 0.20, scaleX: 1.08 },
        springPreset: { scaleX: 1.28, scaleY: 0.76, stiffness: 370, damping: 17 },
        flashWhiteMs: reduced ? 0 : (isOverhead ? 75 : 55),
        flashColorHex: isExceeded ? '#38bdf8' : '#fef08a',
        afterimage: { count: isOverhead ? 5 : 4, spacingMs: 18, alpha: 0.44, color: isExceeded ? '#38bdf8' : '#fef08a' },
        ...(isOverhead ? {
          battleScar: {
            kind: 'crater',
            color: isExceeded ? '#38bdf8' : '#94a3b8',
            accent: '#fef08a',
            radiusPx: 48,
          },
        } : {}),
        cameraPunch: reduced ? 0 : (isOverhead ? 0.046 : 0.036),
        vfx: {
          type: 'ga_weapon_slash',
          color: isExceeded ? '#38bdf8' : '#cbd5e1',
          accent: isExceeded ? '#fef08a' : '#ffffff',
          style: isOverhead ? 'axe_overhead' : 'axe_cleave',
          isExceeded,
          visualIntensity: isExceeded ? 1.24 : (isOverhead ? 0.98 : 0.88),
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    if (cKey === 'gilius_dwarven_headbutt' || cKey === 'gilius_dwarven_tackle') {
      const isHeadbutt = cKey === 'gilius_dwarven_headbutt';
      return {
        ...attackBase,
        poseKind: isHeadbutt ? 'gilius_horned_headbutt' : 'gilius_shoulder_ram',
        frameKey: 'strike_extend',
        frameSequence: isHeadbutt
          ? [
            { at: 0.0, frameKey: 'coil_low' },
            { at: 0.12, frameKey: 'strike_extend' },
            { at: 0.78, frameKey: 'recoil_guard' },
            { at: 0.90, frameKey: 'idle' },
          ]
          : [
            { at: 0.0, frameKey: 'coil_low' },
            { at: 0.12, frameKey: 'strike_extend' },
            { at: 0.82, frameKey: 'idle' },
          ],
        weaponTrail: !isHeadbutt,
        torsoTorqueRad: isHeadbutt ? 0.28 : 0.26,
        durationSec: 0.50,
        hopHeight: isHeadbutt ? 26 : 18,
        lungePx: isHeadbutt ? 42 : 40,
        pelvis: { dx: 16, dy: 8, rotRad: 0.16, scaleX: 1.24 },
        waist: { dx: 28 + ikReach * 0.45, dy: 8, rotRad: 0.30, scaleX: 1.28 },
        head: { dx: isHeadbutt ? 36 : 30, dy: 10, rotRad: isHeadbutt ? 0.38 : 0.24, scaleX: 1.14 },
        springPreset: { scaleX: 1.30, scaleY: 0.74, stiffness: 380, damping: 16 },
        flashWhiteMs: reduced ? 0 : (isHeadbutt ? 75 : 60),
        flashColorHex: isExceeded ? '#38bdf8' : '#fef08a',
        afterimage: { count: 5, spacingMs: 18, alpha: 0.44, color: isExceeded ? '#38bdf8' : '#fef08a' },
        cameraPunch: reduced ? 0 : (isHeadbutt ? 0.040 : 0.038),
        vfx: { type: 'ground_crater', atTarget: true, color: isExceeded ? '#38bdf8' : '#f59e0b', accent: '#ffffff', reachPx: smearReach },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    if (cKey === 'gilius_storm_brace') {
      return {
        ...attackBase,
        poseKind: 'gilius_storm_brace_counter',
        frameKey: 'strike_extend',
        frameSequence: [
          { at: 0.0, frameKey: 'recoil_guard' },
          { at: 0.24, frameKey: 'strike_extend' },
          { at: 0.86, frameKey: 'idle' },
        ],
        weaponTrail: true,
        torsoTorqueRad: 0.28,
        durationSec: 0.56,
        hopHeight: 10,
        lungePx: 32,
        pelvis: { dx: 12, dy: 10, rotRad: 0.10, scaleX: 1.22 },
        waist: { dx: 24 + ikReach * 0.4, dy: 8, rotRad: 0.22, scaleX: 1.26 },
        head: { dx: 20, dy: 6, rotRad: 0.14, scaleX: 1.06 },
        springPreset: { scaleX: 1.26, scaleY: 0.78, stiffness: 390, damping: 18 },
        flashWhiteMs: reduced ? 0 : 90,
        flashColorHex: '#38bdf8',
        afterimage: { count: 4, spacingMs: 18, alpha: 0.44, color: '#38bdf8' },
        cameraPunch: reduced ? 0 : 0.038,
        vfx: {
          type: 'ga_weapon_slash',
          color: '#38bdf8',
          accent: '#fde047',
          style: 'axe_cleave',
          isExceeded,
          innateElemental: true,
          visualIntensity: isExceeded ? 1.25 : 0.92,
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    // --- DEATH ADDER (Towering Boss + The Stolen Golden Axe + Dark Chaos Magic) ---
    if (cKey === 'deathadder_crushing_judgment') {
      // ULTRA: Leaping Golden Axe execution overhead cleave shattering the floor into a dark-gold crater
      return {
        ...attackBase,
        poseKind: 'deathadder_crushing_judgment_cleave',
        superfreeze: reduced ? null : { cardName: 'CRUSHING JUDGMENT', accent: '#fde047' },
        battleScar: { kind: 'crater', color: '#dc2626' },
        durationSec: 0.94,
        hopHeight: 38,
        airWindow: [0.06, 0.56],
        lungePx: 34,
        pelvis: { dx: 16, dy: 12, rotRad: 0.14, scaleX: 1.22 },
        waist: { dx: 28 + ikReach * 0.45, dy: 10, rotRad: 0.28, scaleX: 1.28 },
        head: { dx: 24, dy: 10, rotRad: 0.20, scaleX: 1.08 },
        springPreset: { scaleX: 1.28, scaleY: 0.74, stiffness: 350, damping: 16 },
        flashWhiteMs: reduced ? 0 : 95,
        flashColorHex: '#fde047',
        afterimage: { count: 5, spacingMs: 20, alpha: 0.46, color: '#dc2626' },
        vfx: {
          type: 'ga_crushing_judgment',
          color: '#dc2626',
          accent: '#fde047',
          isUltra: true,
          isExceeded,
          reachPx: smearReach,
          durationSec: 0.96,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'ultra',
      };
    }

    if (cKey === 'deathadder_wrath_of_the_golden_axe') {
      // ULTRA: Final Boss Cataclysm — giant phantom Golden Axe energy cleave + crimson-gold chaos lightning storm
      return {
        ...attackBase,
        poseKind: 'deathadder_wrath_cataclysm',
        superfreeze: reduced ? null : { cardName: 'WRATH OF THE GOLDEN AXE', accent: '#fde047' },
        battleScar: { kind: 'crater', color: '#fde047' },
        durationSec: 1.06,
        hopHeight: 26,
        airWindow: [0.08, 0.62],
        lungePx: 30,
        pelvis: { dx: 14, dy: 10, rotRad: 0.12, scaleX: 1.24 },
        waist: { dx: 28 + ikReach * 0.4, dy: 8, rotRad: 0.26, scaleX: 1.30 },
        head: { dx: 22, dy: 8, rotRad: 0.18, scaleX: 1.08 },
        springPreset: { scaleX: 1.30, scaleY: 0.72, stiffness: 340, damping: 15 },
        flashWhiteMs: reduced ? 0 : 110,
        flashColorHex: '#fde047',
        afterimage: { count: 6, spacingMs: 18, alpha: 0.48, color: '#fde047' },
        vfx: {
          type: 'ga_wrath_of_the_golden_axe',
          color: '#dc2626',
          accent: '#fde047',
          isUltra: true,
          isExceeded,
          reachPx: smearReach,
          durationSec: 1.08,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'ultra',
      };
    }

    if (cKey === 'deathadder_golden_axe_shockwave') {
      // Ranged Boss Projectile: slams the Golden Axe downward, unleashing a ground-skimming crimson-gold crescent wave
      return {
        ...attackBase,
        poseKind: 'deathadder_golden_axe_shockwave_cast',
        durationSec: 0.56,
        lungePx: 22,
        pelvis: { dx: 10, dy: 10, rotRad: 0.12, scaleX: 1.16 },
        waist: { dx: 22, dy: 8, rotRad: 0.24, scaleX: 1.22 },
        head: { dx: 20, dy: 8, rotRad: 0.16, scaleX: 1.06 },
        springPreset: { scaleX: 1.22, scaleY: 0.80, stiffness: 360, damping: 18 },
        vfx: {
          type: 'ga_weapon_slash',
          color: '#dc2626',
          accent: '#fde047',
          style: 'golden_axe_cleave',
          isExceeded,
          innateElemental: true,
          visualIntensity: isExceeded ? 1.0 : 0.45,
          reachPx: 110,
        },
        projectile: {
          style: 'ga_golden_shockwave',
          loreVariant: 'deathadder_golden_axe_shockwave',
          radius: (isExceeded || criticalPaid || isEX) ? 30 : 25,
          trailColor: '#dc2626',
          secondaryColor: '#f59e0b',
          accentColor: '#fde047',
          coreColor: '#fffbeb',
          releaseAtSec: 0.09,
          travelDuration: 0.38,
          isExceeded,
          criticalPaid,
          whiff: false,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    if (cKey === 'deathadder_golden_axe_overhead' || cKey === 'deathadder_iron_march') {
      const isOverhead = cKey === 'deathadder_golden_axe_overhead';
      return {
        ...attackBase,
        poseKind: isOverhead ? 'deathadder_golden_axe_overhead_cleave' : 'deathadder_iron_march_cleave',
        durationSec: 0.46,
        hopHeight: isOverhead ? 24 : 6,
        lungePx: 30,
        pelvis: { dx: 12, dy: 10, rotRad: 0.12, scaleX: 1.20 },
        waist: { dx: 26 + ikReach * 0.45, dy: 8, rotRad: 0.26, scaleX: 1.26 },
        head: { dx: 22, dy: 8, rotRad: 0.18, scaleX: 1.06 },
        springPreset: { scaleX: 1.24, scaleY: 0.78, stiffness: 350, damping: 18 },
        afterimage: { count: 4, spacingMs: 22, alpha: 0.38, color: '#fde047' },
        vfx: {
          type: 'ga_weapon_slash',
          color: '#f59e0b',
          accent: '#fde047',
          style: 'golden_axe_cleave',
          isExceeded,
          innateElemental: true,
          visualIntensity: isExceeded ? 1.0 : 0.45,
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    if (cKey === 'deathadder_tyrants_choke_slam' || cKey === 'deathadder_axe_shoulder_charge') {
      const isChoke = cKey === 'deathadder_tyrants_choke_slam';
      return {
        ...attackBase,
        poseKind: isChoke ? 'deathadder_choke_slam' : 'deathadder_shoulder_smash',
        durationSec: 0.46,
        hopHeight: isChoke ? 22 : 10,
        lungePx: 32,
        pelvis: { dx: 14, dy: 10, rotRad: 0.12, scaleX: 1.22 },
        waist: { dx: 24 + ikReach * 0.45, dy: 8, rotRad: 0.24, scaleX: 1.28 },
        head: { dx: 24, dy: 8, rotRad: 0.18, scaleX: 1.08 },
        springPreset: { scaleX: 1.26, scaleY: 0.76, stiffness: 350, damping: 17 },
        vfx: { type: 'ground_crater', color: '#dc2626', accent: '#fde047', reachPx: smearReach },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    // ============================================================
    // CAMMY SPECIAL & ULTRA HIT CHOREOGRAPHY (Iconic Red Boots & Emerald Spirals)
    // ============================================================
    if (cKey === 'cannon_spike') {
      // Speed 7 instant green-streaked vertical red-boot kick before enemy finishes wind-up
      return {
        ...attackBase,
        poseKind: 'cannon_spike_kick',
        durationSec: 0.42,
        hopHeight: 68,
        airWindow: [0.05, 0.92],
        lungePx: 26,
        wholeSpinRad: reduced ? 0 : -Math.PI * 0.35,
        spinWindow: [0.10, 0.65],
        pelvis: { dx: 10, dy: -10, rotRad: -0.10, scaleX: 0.90 },
        waist: { dx: 14 + ikReach * 0.35, dy: -12, rotRad: -0.18, scaleX: 0.88 },
        head: { dx: 8, dy: -14, rotRad: -0.24, scaleX: 0.92 },
        springPreset: { scaleX: 0.82, scaleY: 1.24, stiffness: 420, damping: 20 },
        afterimage: { count: 4, spacingMs: 18, alpha: 0.40, color: '#10b981' },
        vfx: {
          type: 'dragon_uppercut',
          color: '#10b981',
          accent: '#ff2a4b', // Iconic bright crimson-red boot trail
          isUltra: false,
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'dive_kick') {
      // Downward diagonal kick grazing shoulder & landing behind so Range 1 counter whiffs
      return {
        ...attackBase,
        poseKind: 'cammy_dive_kick_strike',
        durationSec: 0.36,
        hopHeight: 34,
        airWindow: [0.04, 0.86],
        lungePx: 30,
        pelvis: { dx: 12 + ikReach * 0.45, dy: 4, rotRad: 0.16, scaleX: 1.06 },
        waist: { dx: 18 + ikReach * 0.40, dy: 4, rotRad: 0.22, scaleX: 1.08 },
        head: { dx: 16, dy: 4, rotRad: 0.14, scaleX: 1 },
        springPreset: { scaleX: 1.16, scaleY: 0.86, stiffness: 380, damping: 20 },
        afterimage: { count: 3, spacingMs: 20, alpha: 0.36, color: '#10b981' },
        vfx: {
          type: 'strike_slash',
          color: '#10b981',
          accent: '#ff2a4b',
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'spiral_arrow') {
      // Horizontal torpedo drill wrapped in emerald spiral vortex (gold when Critical)
      return {
        ...attackBase,
        poseKind: 'spiral_arrow_drill',
        durationSec: 0.42,
        hopHeight: 18,
        airWindow: [0.05, 0.90],
        lungePx: 36,
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * 2),
        spinWindow: [0.05, 0.88],
        pelvis: { dx: 16 + ikReach * 0.55, dy: 4, rotRad: 0.22, scaleX: 1.16 },
        waist: { dx: 22 + ikReach * 0.50, dy: 4, rotRad: 0.28, scaleX: 1.18 },
        head: { dx: 24, dy: 4, rotRad: 0.20, scaleX: 1 },
        springPreset: { scaleX: 1.22, scaleY: 0.82, stiffness: 400, damping: 18 },
        flashWhiteMs: (criticalPaid && !reduced) ? 70 : 0,
        flashColorHex: '#fde047',
        afterimage: {
          count: 4,
          spacingMs: 18,
          alpha: 0.42,
          color: criticalPaid ? '#fde047' : '#10b981',
        },
        vfx: {
          type: 'spiral_vortex',
          color: criticalPaid ? '#fde047' : '#10b981',
          accent: '#ff2a4b',
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'cannonball') {
      // Spinning mid-air somersault crashing heel onto opponent's block & hooking them back
      return {
        ...attackBase,
        poseKind: 'cannonball_heel_drop',
        durationSec: 0.42,
        hopHeight: 38,
        airWindow: [0.04, 0.88],
        lungePx: 32,
        wholeSpinRad: reduced ? 0 : (Math.PI * 2),
        spinWindow: [0.06, 0.78],
        pelvis: { dx: 12 + ikReach * 0.4, dy: 8, rotRad: 0.14, scaleX: 1.10 },
        waist: { dx: 18 + ikReach * 0.45, dy: 8, rotRad: 0.22, scaleX: 1.14 },
        head: { dx: 20, dy: 8, rotRad: 0.18, scaleX: 1 },
        springPreset: { scaleX: 1.20, scaleY: 0.82, stiffness: 390, damping: 18 },
        afterimage: { count: 4, spacingMs: 20, alpha: 0.38, color: criticalPaid ? '#fde047' : '#10b981' },
        vfx: {
          type: criticalPaid ? 'armor_pierce' : 'overhead_crash',
          color: criticalPaid ? '#fde047' : '#10b981',
          accent: '#ff2a4b',
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'razors_edge_slicer') {
      // Low ground-hugging slide kick that pins ankles and explodes into a knee-crush
      return {
        ...attackBase,
        poseKind: 'razors_edge_ankle_pin',
        durationSec: 0.40,
        lungePx: 44,
        pelvis: { dx: 16 + ikReach * 0.65, dy: 16, rotRad: -0.16, scaleX: 1.22 },
        waist: { dx: 8 + ikReach * 0.35, dy: 14, rotRad: -0.24, scaleX: 1.14 },
        head: { dx: -6, dy: 14, rotRad: -0.18, scaleX: 1 },
        springPreset: { scaleX: 1.24, scaleY: 0.78, stiffness: 360, damping: 18 },
        afterimage: { count: 3, spacingMs: 22, alpha: 0.36, color: '#10b981' },
        vfx: {
          type: 'sweep_arc',
          color: '#10b981',
          accent: '#ff2a4b',
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'gyro_drive_smasher') {
      // Ultra: Corkscrew drill catching opponent mid-air and slamming them down
      return {
        ...attackBase,
        poseKind: 'gyro_drive_smasher_finisher',
        superfreeze: reduced ? null : { cardName: 'GYRO DRIVE SMASHER', accent: '#10b981' },
        durationSec: 0.56,
        hopHeight: 64,
        airWindow: [0.05, 0.94],
        lungePx: 42,
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * 3),
        spinWindow: [0.05, 0.90],
        pelvis: { dx: 16 + ikReach * 0.5, dy: -8, rotRad: 0.20, scaleX: 1.16 },
        waist: { dx: 24 + ikReach * 0.55, dy: -8, rotRad: 0.28, scaleX: 1.20 },
        head: { dx: 26, dy: -6, rotRad: 0.22, scaleX: 1 },
        springPreset: { scaleX: 0.80, scaleY: 1.28, stiffness: 420, damping: 16 },
        afterimage: { count: 5, spacingMs: 16, alpha: 0.46, color: '#10b981' },
        vfx: {
          type: 'spiral_vortex',
          color: '#10b981',
          accent: '#ff2a4b',
          isUltra: true,
          reachPx: smearReach,
        },
        hitstopSec: reduced ? 0 : 0.25,
        shake: reduced ? 'none' : 'ultra',
        cameraPunch: reduced ? 0 : 0.055,
      };
    }

    if (cKey === 'cqc') {
      // Ultra: Close-quarters counter stance -> neck-scissors takedown throw
      return {
        ...attackBase,
        poseKind: 'cqc_neck_scissors_throw',
        superfreeze: reduced ? null : { cardName: 'CQC', accent: '#10b981' },
        durationSec: 0.52,
        hopHeight: 36,
        airWindow: [0.10, 0.88],
        lungePx: 28,
        wholeSpinRad: reduced ? 0 : -Math.PI * 2,
        spinWindow: [0.15, 0.82],
        pelvis: { dx: 12, dy: 6, rotRad: 0.14, scaleX: 1.10 },
        waist: { dx: 20 + ikReach * 0.45, dy: 4, rotRad: 0.22, scaleX: 1.14 },
        head: { dx: 18, dy: 4, rotRad: 0.16, scaleX: 1 },
        springPreset: { scaleX: 1.20, scaleY: 0.82, stiffness: 400, damping: 18 },
        afterimage: { count: 4, spacingMs: 20, alpha: 0.40, color: '#10b981' },
        vfx: {
          type: 'armor_pierce',
          color: '#10b981',
          accent: '#ff2a4b',
          isUltra: true,
          reachPx: smearReach,
        },
        hitstopSec: reduced ? 0 : 0.22,
        shake: reduced ? 'none' : 'ultra',
        cameraPunch: reduced ? 0 : 0.048,
      };
    }

    // ============================================================
    // ZANGIEF SPECIAL & ULTRA HIT CHOREOGRAPHY (Unstoppable Wall & Grappler)
    // ============================================================
    if (cKey === 'atomic_suplex') {
      // Speed 6 lunging waist-lock into massive overhead belly-to-belly suplex (bounces opponent 3 tiles)
      return {
        ...attackBase,
        poseKind: 'atomic_suplex_slam',
        durationSec: 0.48,
        hopHeight: 46,
        airWindow: [0.10, 0.86],
        lungePx: 34,
        wholeSpinRad: reduced ? 0 : -Math.PI * 2,
        spinWindow: [0.18, 0.84],
        pelvis: { dx: 14, dy: 10, rotRad: -0.14, scaleX: 1.16 },
        waist: { dx: 22 + ikReach * 0.45, dy: 8, rotRad: -0.24, scaleX: 1.20 },
        head: { dx: 18, dy: 8, rotRad: -0.28, scaleX: 1.06 },
        springPreset: { scaleX: 1.24, scaleY: 0.78, stiffness: 360, damping: 16 },
        afterimage: { count: 3, spacingMs: 24, alpha: 0.36, color: '#ef4444' },
        vfx: {
          type: 'ground_crater',
          color: '#ef4444',
          accent: '#fde047',
          isUltra: false,
          reachPx: smearReach,
        },
        hitstopSec: reduced ? 0 : 0.22,
        shake: reduced ? 'none' : 'heavy',
        cameraPunch: reduced ? 0 : 0.042,
      };
    }

    if (cKey === 'banishing_flat') {
      // Massive emerald-flame-imbued backhand ("Green Hand") that slaps away projectiles
      return {
        ...attackBase,
        poseKind: 'banishing_flat_green_hand',
        durationSec: 0.42,
        lungePx: 36,
        pelvis: { dx: 12 + ikReach * 0.45, dy: 8, rotRad: 0.08, scaleX: 1.14 },
        waist: { dx: 26 + ikReach * 0.60, dy: 6, rotRad: 0.20, scaleX: 1.22 },
        head: { dx: 22, dy: 4, rotRad: 0.12, scaleX: 1.05 },
        springPreset: { scaleX: 1.22, scaleY: 0.82, stiffness: 380, damping: 18 },
        flashWhiteMs: (criticalPaid && !reduced) ? 75 : 0,
        flashColorHex: '#22c55e',
        vfx: {
          type: 'green_hand_burst',
          color: '#22c55e',
          accent: '#fde047',
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'double_lariat') {
      // Plants boots with Iron Wall chains and spins like a hurricane with arms outstretched (Armor 1, Guard 6, movementImmune)
      return {
        ...attackBase,
        poseKind: 'double_lariat_cyclone',
        durationSec: 0.46,
        hopHeight: 8,
        airWindow: [0.15, 0.85],
        lungePx: 20,
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * 3),
        spinWindow: [0.04, 0.94],
        ironWallChains: true,
        pelvis: { dx: 8 + ikReach * 0.35, dy: 4, rotRad: 0.06, scaleX: 1.18 },
        waist: { dx: 16 + ikReach * 0.45, dy: 2, rotRad: 0.12, scaleX: 1.26 },
        head: { dx: 10, dy: 2, rotRad: 0.08, scaleX: 1.08 },
        springPreset: { scaleX: 1.24, scaleY: 0.84, stiffness: 380, damping: 20 },
        afterimage: { count: 4, spacingMs: 20, alpha: 0.38, color: '#ef4444' },
        vfx: {
          type: 'cyclone',
          color: '#ef4444',
          accent: '#fde047',
          isUltra: false,
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'flying_power_bomb') {
      // Red-glowing Critical Stun-Immunity throat-grab into sky leap and floor crater slam
      return {
        ...attackBase,
        poseKind: 'flying_power_bomb_crater',
        durationSec: 0.50,
        hopHeight: 54,
        airWindow: [0.08, 0.88],
        lungePx: 34,
        pelvis: { dx: 14, dy: 12, rotRad: 0.12, scaleX: 1.16 },
        waist: { dx: 24 + ikReach * 0.45, dy: 10, rotRad: 0.22, scaleX: 1.22 },
        head: { dx: 22, dy: 10, rotRad: 0.18, scaleX: 1.06 },
        springPreset: { scaleX: 1.26, scaleY: 0.76, stiffness: 360, damping: 16 },
        flashWhiteMs: (criticalPaid && !reduced) ? 95 : 0,
        flashColorHex: '#ff2a2a',
        afterimage: { count: 3, spacingMs: 22, alpha: 0.38, color: '#ef4444' },
        vfx: {
          type: 'ground_crater',
          color: '#ef4444',
          accent: '#fde047',
          isUltra: true,
          reachPx: smearReach,
        },
        hitstopSec: reduced ? 0 : 0.22,
        shake: reduced ? 'none' : 'heavy',
        cameraPunch: reduced ? 0 : 0.045,
      };
    }

    if (cKey === 'spinning_piledriver') {
      // Iconic command grab: leaps into the stratosphere spinning like a drill, crashes headfirst & shatters a card
      return {
        ...attackBase,
        poseKind: 'spinning_piledriver_impact',
        durationSec: 0.56,
        hopHeight: 84,
        airWindow: [0.05, 0.92],
        lungePx: 30,
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * 3),
        spinWindow: [0.06, 0.88],
        pelvis: { dx: 12, dy: 12, rotRad: 0.14, scaleX: 1.16 },
        waist: { dx: 20 + ikReach * 0.45, dy: 10, rotRad: 0.22, scaleX: 1.22 },
        head: { dx: 18, dy: 12, rotRad: 0.20, scaleX: 1.06 },
        springPreset: { scaleX: 1.28, scaleY: 0.74, stiffness: 360, damping: 15 },
        afterimage: { count: 5, spacingMs: 18, alpha: 0.42, color: '#ef4444' },
        vfx: {
          type: 'spd_card_shatter',
          color: '#ef4444',
          accent: '#fde047',
          isUltra: true,
          reachPx: smearReach,
        },
        hitstopSec: reduced ? 0 : 0.24,
        shake: reduced ? 'none' : 'ultra',
        cameraPunch: reduced ? 0 : 0.052,
      };
    }

    if (cKey === 'siberian_blizzard') {
      // Ultra: Anti-air inverted bearhug vertical piledriver slam + gauge-refill muscle flex
      return {
        ...attackBase,
        poseKind: 'siberian_blizzard_slam',
        superfreeze: reduced ? null : { cardName: 'SIBERIAN BLIZZARD', accent: '#ef4444' },
        durationSec: 0.56,
        hopHeight: 78,
        airWindow: [0.05, 0.90],
        lungePx: 28,
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * 2),
        spinWindow: [0.08, 0.86],
        ironWallChains: true,
        pelvis: { dx: 12, dy: 12, rotRad: -0.10, scaleX: 1.18 },
        waist: { dx: 20 + ikReach * 0.4, dy: 10, rotRad: -0.18, scaleX: 1.24 },
        head: { dx: 16, dy: 10, rotRad: -0.16, scaleX: 1.08 },
        springPreset: { scaleX: 1.28, scaleY: 0.74, stiffness: 360, damping: 15 },
        afterimage: { count: 4, spacingMs: 18, alpha: 0.42, color: '#ef4444' },
        vfx: {
          type: 'ground_crater',
          color: '#ef4444',
          accent: '#38bdf8',
          isUltra: true,
          reachPx: smearReach,
        },
        hitstopSec: reduced ? 0 : 0.25,
        shake: reduced ? 'none' : 'ultra',
        cameraPunch: reduced ? 0 : 0.055,
      };
    }

    if (cKey === 'ultimate_atomic_buster') {
      // Ultra (Power 11): Multi-stage German suplex -> belly-to-belly -> sky-high Spinning Piledriver shattering both hands
      return {
        ...attackBase,
        poseKind: 'ultimate_atomic_buster_cataclysm',
        superfreeze: reduced ? null : { cardName: 'ULTIMATE ATOMIC BUSTER', accent: '#ef4444' },
        durationSec: 0.64,
        hopHeight: 96,
        airWindow: [0.04, 0.94],
        lungePx: 36,
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * 4),
        spinWindow: [0.05, 0.92],
        pelvis: { dx: 16, dy: 14, rotRad: 0.16, scaleX: 1.22 },
        waist: { dx: 26 + ikReach * 0.5, dy: 12, rotRad: 0.26, scaleX: 1.28 },
        head: { dx: 24, dy: 14, rotRad: 0.24, scaleX: 1.10 },
        springPreset: { scaleX: 1.32, scaleY: 0.70, stiffness: 340, damping: 14 },
        flashWhiteMs: reduced ? 0 : 95,
        flashColorHex: '#fde047',
        afterimage: { count: 6, spacingMs: 16, alpha: 0.48, color: '#ef4444' },
        vfx: {
          type: 'spd_card_shatter',
          color: '#ef4444',
          accent: '#fde047',
          isUltra: true,
          reachPx: smearReach,
        },
        hitstopSec: reduced ? 0 : 0.26,
        shake: reduced ? 'none' : 'ultra',
        cameraPunch: reduced ? 0 : 0.065,
      };
    }

    // Signature Ryu & Ken Attack Choreography
    if (cKey === 'hadoken_ryu' || cKey === 'hadoken_ken' || cKey === 'metsu_hadoken') {
      const isMetsu = cKey === 'metsu_hadoken';
      const hasHadokenFrames = isRyu || isKen;
      const denjinCharged = !isKen && (isMetsu || criticalPaid || isExceeded || isEX);
      const blazeCharged = isKen && (criticalPaid || isExceeded || isEX);
      const safeSpaces = Math.max(1, Math.min(7, rangeSpaces || 3));

      if (isMetsu) {
        // Ryu's Ultra Metsu Hadoken: deep clenched-teeth Denjin/Hado charge -> violent twin-palm surge -> colossal electric mega-wave
        return {
          ...attackBase,
          dynamicLunge: false,
          ikReachPx: 12,
          poseKind: 'metsu_hadoken_blast',
          superfreeze: (isRyu && !reduced) ? { cardName: 'METSU HADOKEN', accent: '#38bdf8' } : null,
          battleScar: isRyu ? { kind: 'scorch', color: '#38bdf8' } : null,
          impactZone: 'projectile',
          torsoTorqueRad: 0.16,
          frameKey: hasHadokenFrames ? 'hadoken_cast' : 'idle',
          frameSequence: hasHadokenFrames
            ? [
              { at: 0.0, frameKey: 'metsu_charge' },
              { at: 0.14, frameKey: 'hadoken_windup' },
              { at: 0.20, frameKey: 'hadoken_cast' },
              { at: 0.92, frameKey: 'idle' },
            ]
            : null,
          durationSec: 1.28,
          lungePx: 22,
          pelvis: { dx: 10, dy: 12, rotRad: 0.07, scaleX: 1.08 },
          waist: { dx: 24, dy: 8, rotRad: 0.18, scaleX: 1.12 },
          head: { dx: 24, dy: 4, rotRad: 0.10, scaleX: 1.02 },
          springPreset: { scaleX: 1.22, scaleY: 0.82, stiffness: 360, damping: 17 },
          flashWhiteMs: reduced ? 0 : 110,
          flashColorHex: '#818cf8',
          afterimage: { count: 4, spacingMs: 24, alpha: 0.36, color: '#6366f1' },
          hitstopTriggerU: 0.25,
          hitstopSec: reduced ? 0 : 0.15,
          shake: reduced ? 'none' : 'ultra',
          cameraPunch: reduced ? 0 : 0.058,
          vfx: {
            type: 'ryu_metsu_muzzle',
            color: '#6366f1',
            accent: '#38bdf8',
            isUltra: true,
            isExceeded: isExceeded,
            criticalPaid,
            denjinCharged: true,
            releaseAtSec: 0.24,
            reachPx: smearReach,
          },
          projectile: {
            style: 'metsu_denjin',
            loreVariant: 'ryu_metsu_denjin',
            radius: 38,
            beamWidth: 52,
            trailColor: '#6366f1',
            secondaryColor: '#38bdf8',
            accentColor: '#e0e7ff',
            coreColor: '#ffffff',
            releaseAtSec: 0.25,
            travelDuration: Math.min(0.62, Math.max(0.42, 0.36 + safeSpaces * 0.045)),
            denjinCharged: true,
            blazeCharged: false,
            isUltra: true,
            isExceeded: isExceeded,
            criticalPaid,
            whiff: false,
          },
        };
      }

      if (isKen) {
        // Ken's Hadoken: explosive hip-coil to flashy forward snap, turbulent fire-infused Shoto fireball (Critical: +2 Power -> Inferno Flare)
        return {
          ...attackBase,
          dynamicLunge: false,
          ikReachPx: 10,
          poseKind: 'hadoken_cast',
          frameKey: hasHadokenFrames ? 'hadoken_cast' : 'idle',
          frameSequence: hasHadokenFrames
            ? [
              { at: 0.0, frameKey: 'hadoken_windup' },
              { at: 0.14, frameKey: 'hadoken_cast' },
              { at: 0.82, frameKey: 'idle' },
            ]
            : null,
          durationSec: 0.72,
          lungePx: 18,
          pelvis: { dx: 10, dy: 9, rotRad: 0.08, scaleX: 1.07 },
          waist: { dx: 24, dy: 6, rotRad: 0.20, scaleX: 1.10 },
          head: { dx: 26, dy: 4, rotRad: 0.14, scaleX: 1.01 },
          springPreset: { scaleX: 1.18, scaleY: 0.85, stiffness: 400, damping: 18 },
          flashWhiteMs: (blazeCharged && !reduced) ? 65 : 0,
          flashColorHex: '#ff5a1f',
          afterimage: { count: blazeCharged ? 3 : 2, spacingMs: 20, alpha: blazeCharged ? 0.34 : 0.22, color: '#ff5f2e' },
          hitstopTriggerU: 0.15,
          hitstopSec: reduced ? 0 : (blazeCharged ? 0.11 : 0.06),
          shake: reduced ? 'none' : (blazeCharged ? 'heavy' : 'medium'),
          cameraPunch: reduced ? 0 : (blazeCharged ? 0.032 : 0.018),
          vfx: {
            type: 'ken_hadoken_muzzle',
            color: '#ff4d1a',
            accent: '#fde047',
            isUltra: false,
            isExceeded: isExceeded,
            criticalPaid,
            blazeCharged,
            releaseAtSec: 0.09,
            reachPx: smearReach,
          },
          projectile: {
            style: 'fire_hadoken',
            loreVariant: blazeCharged ? 'ken_inferno_hadoken' : 'ken_shoto_fire_hadoken',
            radius: blazeCharged ? 28 : 23,
            beamWidth: 0,
            trailColor: '#ff5a1f',
            secondaryColor: '#f97316',
            accentColor: '#fde047',
            coreColor: '#fffbeb',
            releaseAtSec: 0.10,
            travelDuration: Math.min(0.50, Math.max(0.30, 0.28 + safeSpaces * 0.038)),
            denjinCharged: false,
            blazeCharged,
            isUltra: false,
            isExceeded: isExceeded,
            criticalPaid,
            whiff: false,
          },
        };
      }

      // Ryu's Hadoken: disciplined grounded Ansatsuken twin-palm ki wave (Critical: +2 Speed -> electric Denjin surge)
      return {
        ...attackBase,
        dynamicLunge: false,
        ikReachPx: 8,
        poseKind: 'hadoken_cast',
        torsoTorqueRad: 0.12,
        frameKey: hasHadokenFrames ? 'hadoken_cast' : 'idle',
        frameSequence: hasHadokenFrames
          ? [
            { at: 0.0, frameKey: 'hadoken_windup' },
            { at: 0.15, frameKey: 'hadoken_cast' },
            { at: 0.84, frameKey: 'idle' },
          ]
          : null,
        durationSec: 0.72,
        lungePx: 14,
        pelvis: { dx: 8, dy: 10, rotRad: 0.06, scaleX: 1.06 },
        waist: { dx: 20, dy: 6, rotRad: 0.15, scaleX: 1.08 },
        head: { dx: 20, dy: 4, rotRad: 0.09, scaleX: 1 },
        springPreset: { scaleX: 1.14, scaleY: 0.88, stiffness: 380, damping: 20 },
        flashWhiteMs: (denjinCharged && !reduced) ? 60 : 0,
        flashColorHex: '#38bdf8',
        afterimage: denjinCharged ? { count: 3, spacingMs: 22, alpha: 0.30, color: '#38bdf8' } : null,
        hitstopTriggerU: 0.16,
        hitstopSec: reduced ? 0 : (denjinCharged ? 0.10 : 0.06),
        shake: reduced ? 'none' : (denjinCharged ? 'heavy' : 'medium'),
        cameraPunch: reduced ? 0 : (denjinCharged ? 0.028 : 0.016),
        vfx: {
          type: 'ryu_hadoken_muzzle',
          color: '#0ea5e9',
          accent: denjinCharged ? '#e0f2fe' : '#7dd3fc',
          isUltra: false,
          isExceeded: isExceeded,
          criticalPaid,
          denjinCharged,
          releaseAtSec: 0.10,
          reachPx: smearReach,
        },
        projectile: {
          style: 'cyan_hadoken',
          loreVariant: denjinCharged ? 'ryu_denjin_hadoken' : 'ryu_ansatsuken_hadoken',
          radius: denjinCharged ? 26 : 22,
          beamWidth: 0,
          trailColor: '#0ea5e9',
          secondaryColor: '#38bdf8',
          accentColor: '#e0f2fe',
          coreColor: '#ffffff',
          releaseAtSec: 0.11,
          travelDuration: Math.min(0.48, Math.max(0.28, (denjinCharged ? 0.24 : 0.29) + safeSpaces * 0.036)),
          denjinCharged,
          blazeCharged: false,
          isUltra: false,
          isExceeded: isExceeded,
          criticalPaid,
          whiff: false,
        },
      };
    }

    if (cKey === 'shoryuken_ryu' || cKey === 'shoryuken_ken' || cKey === 'metsu_shoryuken' || cKey === 'shinryuken') {
      const isUltra = cKey === 'metsu_shoryuken' || cKey === 'shinryuken';
      const ultraSf = !reduced
        ? (isRyu && cKey === 'metsu_shoryuken'
          ? { cardName: 'METSU SHORYUKEN', accent: '#38bdf8' }
          : (isKen && cKey === 'shinryuken' ? { cardName: 'SHINRYUKEN', accent: '#ff6b2b' } : null))
        : null;
      const ultraScar = (isRyu && cKey === 'metsu_shoryuken')
        ? { kind: 'crater', color: '#38bdf8' }
        : ((isKen && cKey === 'shinryuken') ? { kind: 'crater', color: '#ff6b2b' } : null);
      const isFlaming = isKen || cKey === 'shinryuken';
      return {
        ...attackBase,
        poseKind: 'shoryuken_rise',
        frameKey: isRyu ? 'shoryuken_rise' : (isKen ? 'cross_retreat' : 'idle'),
        frameSequence: isRyu
          ? [
            { at: 0.0, frameKey: 'sweep_windup' },
            { at: 0.10, frameKey: 'shoryuken_rise' },
            { at: 0.84, frameKey: 'cross_retreat' },
            { at: 0.94, frameKey: 'idle' },
          ]
          : (isKen
            ? [
              { at: 0.0, frameKey: 'sweep_windup' },
              { at: 0.12, frameKey: 'cross_retreat' },
              { at: 0.88, frameKey: 'idle' },
            ]
            : null),
        torsoTorqueRad: (isRyu || isKen) ? (isUltra ? 0.22 : 0.18) : 0,
        impactZone: 'uppercut',
        superfreeze: ultraSf,
        battleScar: ultraScar,
        durationSec: isUltra ? 0.52 : 0.42,
        hopHeight: isUltra ? 76 : (isKen ? 60 : 52),
        airWindow: [0.06, 0.92],
        lungePx: 26,
        wholeSpinRad: (!reduced && (cKey === 'shinryuken' || cKey === 'shoryuken_ken')) ? Math.PI * 2 * (cKey === 'shinryuken' ? 2 : 1) : 0,
        spinWindow: [0.1, 0.85],
        pelvis: { dx: 8, dy: -8, rotRad: -0.06, scaleX: 0.92 },
        waist: { dx: 12 + ikReach * 0.35, dy: -10, rotRad: -0.14, scaleX: 0.9 },
        head: { dx: 10 + ikReach * 0.25, dy: -12, rotRad: -0.2, scaleX: 0.92 },
        springPreset: { scaleX: 0.84, scaleY: 1.22, stiffness: 380, damping: 20 },
        afterimage: { count: isUltra ? 4 : 3, spacingMs: 22, alpha: 0.36, color: isFlaming ? '#ff5f38' : '#38bdf8' },
        vfx: {
          type: 'dragon_uppercut',
          color: isFlaming ? '#ff6b2b' : '#38bdf8',
          accent: isFlaming ? '#fde047' : '#ffffff',
          isUltra,
          reachPx: smearReach,
        },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'tatsumaki_ryu' || cKey === 'tatsumaki_ken' || cKey === 'guren_senpukyaku') {
      const isGuren = cKey === 'guren_senpukyaku';
      return {
        ...attackBase,
        poseKind: 'tatsumaki_strike',
        superfreeze: (isKen && isGuren && !reduced) ? { cardName: 'GUREN SENPUKYAKU', accent: '#ff5f38' } : null,
        frameKey: isRyu ? 'side_kick' : (isKen ? 'sweep_flare' : 'idle'),
        frameSequence: isRyu
          ? [
            { at: 0.0, frameKey: 'cross_windup' },
            { at: 0.10, frameKey: 'side_kick' },
            { at: 0.84, frameKey: 'cross_retreat' },
            { at: 0.94, frameKey: 'idle' },
          ]
          : (isKen
            ? [
              { at: 0.0, frameKey: 'cross_windup' },
              { at: 0.10, frameKey: 'sweep_flare' },
              { at: 0.84, frameKey: 'cross_retreat' },
              { at: 0.94, frameKey: 'idle' },
            ]
            : null),
        torsoTorqueRad: (isRyu || isKen) ? 0.14 : 0,
        durationSec: isGuren ? 0.5 : 0.4,
        hopHeight: isGuren ? 36 : (isKen ? 30 : 24),
        airWindow: [0.05, 0.92],
        lungePx: 22,
        wholeSpinRad: reduced ? 0 : (Math.PI * 2 * (isGuren ? 3 : 2)),
        spinWindow: [0.05, 0.88],
        pelvis: { dx: 10 + ikReach * 0.4, dy: -2, rotRad: 0.1, scaleX: 1.1 },
        waist: { dx: 16 + ikReach * 0.5, dy: -2, rotRad: 0.14, scaleX: 1.14 },
        head: { dx: 12, dy: 0, rotRad: 0.08, scaleX: 1 },
        springPreset: { scaleX: 1.12, scaleY: 0.92, stiffness: 380, damping: 22 },
        afterimage: { count: 4, spacingMs: 20, alpha: 0.38, color: isKen ? '#ff4d2e' : '#38bdf8' },
        vfx: { type: 'cyclone', color: isKen ? '#ff5f38' : '#4de6d1', isUltra: isGuren, reachPx: smearReach },
        hitstopSec: hitstop,
        shake,
      };
    }

    // ============================================================
    // UNIVERSAL NORMALS: CAMMY vs. ZANGIEF vs. KEN vs. RYU
    // ============================================================
    if (cKey === 'sweep') {
      if (isCammy) {
        // Cammy Crouching Roundhouse: Drops completely flat to the floor, bracing defensively before whipping her red-booted leg in a wide arc
        return {
          ...attackBase,
          poseKind: 'cammy_crouching_roundhouse',
          durationSec: 0.38,
          lungePx: 38,
          pelvis: { dx: 14 + ikReach * 0.65, dy: 18, rotRad: -0.16, scaleX: 1.22 },
          waist: { dx: 6 + ikReach * 0.3, dy: 15, rotRad: -0.22, scaleX: 1.14 },
          head: { dx: -4, dy: 14, rotRad: -0.18, scaleX: 1 },
          springPreset: { scaleX: 1.22, scaleY: 0.78, stiffness: 360, damping: 18 },
          vfx: { type: 'sweep_arc', color: '#10b981', accent: '#ff2a4b', reachPx: smearReach },
          hitstopSec: hitstop,
          shake,
        };
      }
      if (isZangief) {
        // Zangief Crouching Spinning Kick: Drops to one knee with arms tucked tight, then sweeps a tree-trunk leg across the floor
        return {
          ...attackBase,
          poseKind: 'zangief_crouching_spinning_kick',
          durationSec: 0.42,
          lungePx: 34,
          pelvis: { dx: 12 + ikReach * 0.65, dy: 16, rotRad: -0.12, scaleX: 1.22 },
          waist: { dx: 8 + ikReach * 0.35, dy: 14, rotRad: -0.18, scaleX: 1.16 },
          head: { dx: 2, dy: 12, rotRad: -0.12, scaleX: 1.04 },
          springPreset: { scaleX: 1.24, scaleY: 0.78, stiffness: 340, damping: 18 },
          vfx: { type: 'sweep_arc', color: '#ef4444', accent: '#fde047', reachPx: smearReach },
          hitstopSec: hitstop,
          shake,
        };
      }
      if (isGoldenAxe) {
        // Golden Axe Weapon Low Sweep: Low sweeping broadsword / longsword / battle-axe / Golden Axe arc
        return {
          ...attackBase,
          poseKind: isAx
            ? 'ax_low_broadsword_sweep'
            : (isTyris ? 'tyris_low_longsword_sweep' : (isGilius ? 'gilius_low_axe_sweep' : 'deathadder_low_golden_axe_sweep')),
          frameKey: (isTyris || isAx || isGilius) ? 'strike_extend' : 'idle',
          frameSequence: (isTyris || isAx || isGilius) ? [{ at: 0.0, frameKey: 'coil_low' }, { at: 0.18, frameKey: 'strike_extend' }, { at: 0.84, frameKey: 'idle' }] : null,
          weaponTrail: isTyris || isAx || isGilius,
          torsoTorqueRad: (isTyris || isAx || isGilius) ? 0.24 : 0,
          impactZone: 'low',
          durationSec: 0.42,
          lungePx: 30,
          pelvis: { dx: 12 + ikReach * 0.55, dy: 14, rotRad: 0.08, scaleX: 1.14 },
          waist: { dx: 20 + ikReach * 0.45, dy: 12, rotRad: 0.16, scaleX: 1.18 },
          head: { dx: 16, dy: 10, rotRad: 0.10, scaleX: 1 },
          springPreset: { scaleX: 1.20, scaleY: 0.82, stiffness: 360, damping: 19 },
          afterimage: { count: 3, spacingMs: 24, alpha: 0.30, color: isExceeded ? primaryTrailColor : '#cbd5e1' },
          vfx: {
            type: 'ga_weapon_slash',
            color: isDeathAdder ? '#f59e0b' : (isExceeded ? primaryTrailColor : '#cbd5e1'),
            accent: gaWeaponAccent,
            style: 'low_weapon_sweep',
            isExceeded,
            reachPx: smearReach,
          },
          hitstopSec: hitstop,
          shake,
        };
      }
      if (isKen) {
        const rangeExtraSec = Math.min(2, Math.max(0, rangeSpaces - 1)) * 0.08;
        return {
          ...attackBase,
          poseKind: 'ken_flare_sweep',
          frameKey: 'sweep_active',
          frameSequence: [
            { at: 0.0, frameKey: 'sweep_windup' },
            { at: 0.09, frameKey: 'sweep_active' },
            { at: 0.48, frameKey: 'sweep_flare' },
            { at: 0.78, frameKey: 'sweep_windup' },
            { at: 0.92, frameKey: 'idle' },
          ],
          hitstopTriggerU: 0.17,
          durationSec: +(0.78 + rangeExtraSec).toFixed(2),
          lungePx: 46,
          slideReach: {
            enabled: true,
            style: 'breakdance_flare_slide',
            peakU: 0.17,
            holdEndU: 0.68,
            returnEndU: 0.96,
            holdDrift: 0.06,
            clearanceRatio: 0.56,
            whiffMaxSpaces: 2.60,
          },
          wholeSpinRad: reduced ? 0 : Math.PI * 2,
          spinPlane: 'horizontal_flare',
          spinWindow: [0.48, 0.78],
          pelvis: { dx: 14 + ikReach * 0.65, dy: 14, rotRad: -0.14, scaleX: 1.18 },
          waist: { dx: 6 + ikReach * 0.3, dy: 12, rotRad: -0.22, scaleX: 1.12 },
          head: { dx: -8, dy: 12, rotRad: -0.18, scaleX: 1 },
          springPreset: { scaleX: 1.22, scaleY: 0.78, stiffness: 340, damping: 18 },
          afterimage: isExceeded
            ? { count: rangeSpaces >= 2 ? 7 : 5, spacingMs: 24, alpha: 0.44, color: '#ff5f38' }
            : { count: rangeSpaces >= 2 ? 5 : 3, spacingMs: 28, alpha: 0.24, color: '#cbd5e1' },
          vfx: isExceeded
            ? {
              type: 'ken_flare_fire_sweep',
              color: '#ff5f38',
              accent: '#fde047',
              reachPx: smearReach,
              isExceeded: true,
              followSlide: true,
              style: 'breakdance_flare_slide',
            }
            : {
              type: 'physical_sweep_dust',
              color: '#d6c7b2',
              accent: '#f8fafc',
              reachPx: smearReach,
              isExceeded: false,
              followSlide: true,
              style: 'breakdance_flare_slide',
            },
          hitstopSec: hitstop,
          shake,
        };
      }
      if (isRyu) {
        const ryuRangeExtraSec = Math.min(2, Math.max(0, rangeSpaces - 1)) * 0.08;
        return {
          ...attackBase,
          poseKind: 'ryu_cr_hk_sweep',
          torsoTorqueRad: 0.16,
          frameKey: 'sweep_active',
          frameSequence: [
            { at: 0.0, frameKey: 'sweep_windup' },
            { at: 0.10, frameKey: 'sweep_active' },
            { at: 0.62, frameKey: 'sweep_windup' },
            { at: 0.88, frameKey: 'idle' },
          ],
          hitstopTriggerU: 0.18,
          durationSec: +(0.68 + ryuRangeExtraSec).toFixed(2),
          lungePx: 34,
          slideReach: {
            enabled: true,
            style: 'karate_heel_slide',
            peakU: 0.18,
            holdEndU: 0.50,
            returnEndU: 0.94,
            holdDrift: 0.03,
            clearanceRatio: 0.58,
            whiffMaxSpaces: 2.55,
          },
          pelvis: { dx: 12 + ikReach * 0.65, dy: 14, rotRad: -0.05, scaleX: 1.18 },
          waist: { dx: 8 + ikReach * 0.3, dy: 10, rotRad: -0.07, scaleX: 1.08 },
          head: { dx: 4, dy: 8, rotRad: 0.02, scaleX: 1 },
          springPreset: { scaleX: 1.18, scaleY: 0.83, stiffness: 340, damping: 19 },
          afterimage: isExceeded
            ? { count: rangeSpaces >= 2 ? 6 : 4, spacingMs: 26, alpha: 0.38, color: '#38bdf8' }
            : { count: rangeSpaces >= 2 ? 4 : 2, spacingMs: 32, alpha: 0.20, color: '#cbd5e1' },
          vfx: isExceeded
            ? {
              type: 'ryu_ashi_barai_ki_sweep',
              color: '#38bdf8',
              accent: '#ffffff',
              reachPx: smearReach,
              isExceeded: true,
              followSlide: true,
              style: 'karate_heel_slide',
            }
            : {
              type: 'physical_sweep_dust',
              color: '#cbd5e1',
              accent: '#ffffff',
              reachPx: smearReach,
              isExceeded: false,
              followSlide: true,
              style: 'karate_heel_slide',
            },
          hitstopSec: hitstop,
          shake,
        };
      }
      return {
        ...attackBase,
        poseKind: 'low_sweep',
        frameKey: 'idle',
        frameSequence: null,
        durationSec: 0.42,
        lungePx: 30,
        pelvis: { dx: 12 + ikReach * 0.55, dy: 14, rotRad: -0.06, scaleX: 1.16 },
        waist: { dx: 8 + ikReach * 0.3, dy: 10, rotRad: -0.08, scaleX: 1.08 },
        head: { dx: 4, dy: 8, rotRad: 0.02, scaleX: 1 },
        springPreset: { scaleX: 1.18, scaleY: 0.84, stiffness: 360, damping: 20 },
        afterimage: { count: 2, spacingMs: 28, alpha: 0.24, color: primaryTrailColor },
        vfx: { type: 'sweep_arc', color: primaryTrailColor, accent: '#ffffff', reachPx: smearReach },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'cross') {
      if (isCammy) {
        // Cammy Spin Knuckle Backfist (& Backflip on After: Retreat 3)
        return {
          ...attackBase,
          poseKind: 'cammy_spin_knuckle_backfist',
          durationSec: 0.36,
          lungePx: 26,
          pelvis: { dx: 8 + ikReach * 0.3, dy: 3, rotRad: 0.08, scaleX: 1.06 },
          waist: { dx: 20 + ikReach * 0.55, dy: 2, rotRad: 0.16, scaleX: 1.10 },
          head: { dx: 18, dy: 2, rotRad: 0.10, scaleX: 1 },
          springPreset: { scaleX: 1.14, scaleY: 0.90, stiffness: 410, damping: 24 },
          vfx: { type: 'strike_slash', color: '#10b981', accent: '#ff2a4b', reachPx: smearReach },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : 'light',
        };
      }
      if (isZangief) {
        // Zangief Heavy Chop (& Step-Back on After: Retreat 3): Thunderous open-palm chest slap that echoes across the arena
        return {
          ...attackBase,
          poseKind: 'zangief_heavy_chest_chop',
          durationSec: 0.40,
          lungePx: 22,
          pelvis: { dx: 8 + ikReach * 0.3, dy: 6, rotRad: 0.06, scaleX: 1.12 },
          waist: { dx: 22 + ikReach * 0.55, dy: 4, rotRad: 0.18, scaleX: 1.18 },
          head: { dx: 18, dy: 3, rotRad: 0.10, scaleX: 1.04 },
          springPreset: { scaleX: 1.18, scaleY: 0.86, stiffness: 380, damping: 22 },
          vfx: { type: 'ki_shockwave', color: '#ef4444', accent: '#fde047', reachPx: smearReach },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : 'medium',
        };
      }
      if (isGoldenAxe) {
        // Golden Axe Weapon Cross Slash: Crisp horizontal blade/axe cut before disengaging
        return {
          ...attackBase,
          poseKind: isAx
            ? 'ax_cross_broadsword_cut'
            : (isTyris ? 'tyris_cross_saber_cut' : (isGilius ? 'gilius_cross_axe_hack' : 'deathadder_cross_golden_axe_slash')),
          frameKey: (isTyris || isAx || isGilius) ? 'strike_extend' : 'idle',
          frameSequence: (isTyris || isAx || isGilius) ? [{ at: 0.0, frameKey: 'coil_low' }, { at: 0.10, frameKey: 'strike_extend' }, { at: 0.78, frameKey: 'idle' }] : null,
          weaponTrail: isTyris || isAx || isGilius,
          impactZone: 'mid',
          durationSec: 0.38,
          lungePx: 26,
          pelvis: { dx: 10 + ikReach * 0.35, dy: 4, rotRad: 0.08, scaleX: 1.10 },
          waist: { dx: 22 + ikReach * 0.55, dy: 3, rotRad: 0.18, scaleX: 1.14 },
          head: { dx: 18, dy: 2, rotRad: 0.10, scaleX: 1 },
          springPreset: { scaleX: 1.16, scaleY: 0.88, stiffness: 400, damping: 22 },
          afterimage: { count: 3, spacingMs: 22, alpha: 0.30, color: isExceeded ? primaryTrailColor : '#cbd5e1' },
          vfx: {
            type: 'ga_weapon_slash',
            color: isDeathAdder ? '#f59e0b' : (isExceeded ? primaryTrailColor : '#cbd5e1'),
            accent: gaWeaponAccent,
            style: isTyris ? 'longsword_lunge' : (isAx ? 'broadsword_cleave' : 'axe_cleave'),
            isExceeded,
            reachPx: smearReach,
          },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : 'light',
        };
      }
      if (isRyu || isKen) {
        return {
          ...attackBase,
          poseKind: isKen ? 'ken_backfist_tag' : 'ryu_cr_mk_poke',
          torsoTorqueRad: isRyu ? 0.14 : 0,
          frameKey: 'cross_strike',
          frameSequence: [
            { at: 0.0, frameKey: 'cross_windup' },
            { at: 0.15, frameKey: 'cross_strike' },
            { at: 0.76, frameKey: 'cross_windup' },
            { at: 0.88, frameKey: 'idle' },
          ],
          hitstopTriggerU: 0.17,
          durationSec: isKen ? 0.58 : 0.56,
          lungePx: isKen ? 28 : 24,
          pelvis: { dx: 8 + ikReach * 0.35, dy: isKen ? 2 : 5, rotRad: 0.06, scaleX: 1.07 },
          waist: { dx: (isKen ? 22 : 18) + ikReach * 0.55, dy: isKen ? 2 : 3, rotRad: 0.15, scaleX: 1.09 },
          head: { dx: 18, dy: 2, rotRad: 0.08, scaleX: 1 },
          springPreset: { scaleX: 1.15, scaleY: 0.89, stiffness: 380, damping: 22 },
          afterimage: isExceeded
            ? { count: 4, spacingMs: 24, alpha: 0.38, color: isKen ? '#ff5f38' : '#38bdf8' }
            : (isKen ? { count: 2, spacingMs: 30, alpha: 0.22, color: '#cbd5e1' } : null),
          vfx: isExceeded
            ? {
              type: isKen ? 'ken_crimson_cross_whip' : 'ryu_denjin_cross_lance',
              color: isKen ? '#ff5f38' : '#38bdf8',
              accent: isKen ? '#fde047' : '#ffffff',
              reachPx: smearReach,
              isExceeded: true,
            }
            : {
              type: 'physical_cross_snap',
              color: '#e2e8f0',
              accent: '#ffffff',
              reachPx: smearReach,
              isExceeded: false,
            },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : 'light',
        };
      }
      return {
        ...attackBase,
        poseKind: 'cross_strike',
        frameKey: 'idle',
        frameSequence: null,
        durationSec: 0.38,
        lungePx: 24,
        pelvis: { dx: 8 + ikReach * 0.35, dy: 4, rotRad: 0.06, scaleX: 1.07 },
        waist: { dx: 18 + ikReach * 0.55, dy: 3, rotRad: 0.15, scaleX: 1.10 },
        head: { dx: 16, dy: 2, rotRad: 0.08, scaleX: 1 },
        springPreset: { scaleX: 1.14, scaleY: 0.89, stiffness: 380, damping: 22 },
        afterimage: { count: 2, spacingMs: 26, alpha: 0.24, color: primaryTrailColor },
        vfx: { type: 'strike_slash', color: primaryTrailColor, accent: '#ffffff', reachPx: smearReach },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'light',
      };
    }

    if (cKey === 'grasp') {
      if (isCammy) {
        // Cammy Hooligan Neck-Scissors: Steps inside guard, wraps red-booted legs around head, and somersaults to toss them 2 tiles
        return {
          ...attackBase,
          poseKind: 'cammy_hooligan_neck_scissors',
          durationSec: 0.40,
          hopHeight: 34,
          airWindow: [0.08, 0.88],
          lungePx: 28,
          wholeSpinRad: reduced ? 0 : -Math.PI * 2,
          spinWindow: [0.12, 0.84],
          pelvis: { dx: 12, dy: -4, rotRad: -0.14, scaleX: 1.08 },
          waist: { dx: 18 + ikReach * 0.45, dy: -2, rotRad: -0.22, scaleX: 1.12 },
          head: { dx: 14, dy: 2, rotRad: -0.18, scaleX: 1 },
          springPreset: { scaleX: 0.88, scaleY: 1.16, stiffness: 400, damping: 20 },
          afterimage: { count: 3, spacingMs: 20, alpha: 0.38, color: '#10b981' },
          vfx: { type: 'strike_slash', color: '#10b981', accent: '#ff2a4b', reachPx: smearReach },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : 'medium',
        };
      }
      if (isZangief) {
        // Zangief Bearing-Down Headbutt / Toss: Snatches opponent by collar with one massive hand, headbutts them, and heaves them across stage
        return {
          ...attackBase,
          poseKind: 'zangief_headbutt_collar_toss',
          durationSec: 0.40,
          hopHeight: 10,
          lungePx: 28,
          pelvis: { dx: 12, dy: 8, rotRad: 0.10, scaleX: 1.14 },
          waist: { dx: 20 + ikReach * 0.45, dy: 6, rotRad: 0.20, scaleX: 1.20 },
          head: { dx: 26, dy: 8, rotRad: 0.26, scaleX: 1.08 },
          springPreset: { scaleX: 1.22, scaleY: 0.82, stiffness: 380, damping: 20 },
          vfx: { type: 'ground_crater', color: '#ef4444', accent: '#fde047', reachPx: smearReach },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : 'heavy',
        };
      }
      if (isGoldenAxe) {
        return {
          ...attackBase,
          poseKind: isAx
            ? 'ax_hilt_check_toss'
            : (isTyris ? 'tyris_pommel_trip_throw' : (isGilius ? 'gilius_horned_tussle_throw' : 'deathadder_tyrant_collar_toss')),
          frameKey: (isTyris || isAx || isGilius) ? 'strike_extend' : 'idle',
          frameSequence: (isTyris || isAx || isGilius) ? [{ at: 0.0, frameKey: 'coil_low' }, { at: 0.14, frameKey: 'strike_extend' }, { at: 0.80, frameKey: 'idle' }] : null,
          torsoTorqueRad: (isTyris || isAx || isGilius) ? 0.18 : 0,
          isThrowAttack: isAx || isTyris || isGilius,
          clearanceRatio: (isAx || isGilius) ? 0.34 : undefined,
          durationSec: 0.40,
          hopHeight: isDeathAdder ? 12 : 6,
          lungePx: 28,
          pelvis: { dx: 12, dy: 8, rotRad: 0.10, scaleX: isDeathAdder || isGilius ? 1.14 : 1.08 },
          waist: { dx: 20 + ikReach * 0.45, dy: 6, rotRad: 0.18, scaleX: isDeathAdder || isGilius ? 1.18 : 1.12 },
          head: { dx: 18, dy: 6, rotRad: 0.14, scaleX: 1.04 },
          springPreset: { scaleX: 1.18, scaleY: 0.84, stiffness: 380, damping: 20 },
          vfx: { type: 'ground_crater', color: primaryTrailColor, accent: gaWeaponAccent, reachPx: smearReach },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : (isDeathAdder || isGilius ? 'heavy' : 'medium'),
        };
      }
      return {
        ...attackBase,
        poseKind: isKen ? 'ken_knee_throw' : (isRyu ? 'ryu_seoi_nage' : 'throw_slam'),
        frameKey: isRyu ? 'metsu_charge' : (isKen ? 'hadoken_windup' : 'idle'),
        frameSequence: isRyu
          ? [
            { at: 0.0, frameKey: 'cross_windup' },
            { at: 0.14, frameKey: 'metsu_charge' },
            { at: 0.78, frameKey: 'cross_strike' },
            { at: 0.90, frameKey: 'idle' },
          ]
          : (isKen
            ? [
              { at: 0.0, frameKey: 'cross_windup' },
              { at: 0.14, frameKey: 'hadoken_windup' },
              { at: 0.78, frameKey: 'cross_strike' },
              { at: 0.90, frameKey: 'idle' },
            ]
            : null),
        torsoTorqueRad: isRyu ? 0.18 : 0,
        isThrowAttack: true,
        clearanceRatio: 0.32,
        durationSec: 0.36,
        hopHeight: 0,
        lungePx: 26,
        pelvis: { dx: 10, dy: 8, rotRad: 0.08, scaleX: 1.06 },
        waist: { dx: 16 + ikReach * 0.45, dy: 6, rotRad: 0.16, scaleX: 1.08 },
        head: { dx: 12, dy: 6, rotRad: 0.1, scaleX: 1 },
        springPreset: { scaleX: 1.12, scaleY: 0.9, stiffness: 380, damping: 22 },
        hitstopSec: hitstop,
        shake: reduced ? 'none' : 'light',
      };
    }

    if (cKey === 'assault') {
      if (isCammy) {
        // Cammy Knee Bullet Rush Impact: Drives a rapid knee into opponent's midsection and resets into an aggressive crouch
        return {
          ...attackBase,
          poseKind: 'cammy_knee_bullet_strike',
          durationSec: 0.34,
          hopHeight: 16,
          lungePx: 28,
          cammyCrossUpHeelFlash: isCammyCrossUpActive,
          pelvis: { dx: 12, dy: 10, rotRad: 0.10, scaleX: 1.10 },
          waist: { dx: 20 + ikReach * 0.4, dy: 8, rotRad: 0.18, scaleX: 1.12 },
          head: { dx: 18, dy: 8, rotRad: 0.14, scaleX: 1 },
          springPreset: { scaleX: 1.16, scaleY: 0.86, stiffness: 400, damping: 22 },
          vfx: { type: 'strike_slash', color: '#10b981', accent: '#ff2a4b', reachPx: smearReach },
          hitstopSec: hitstop,
          shake,
        };
      }
      if (isZangief) {
        // Zangief Shoulder Tackle Impact: Bulldozes into opponent, knocking the wind out of them while looming over them
        return {
          ...attackBase,
          poseKind: 'zangief_shoulder_tackle_impact',
          durationSec: 0.38,
          hopHeight: 6,
          lungePx: 30,
          pelvis: { dx: 14, dy: 8, rotRad: 0.10, scaleX: 1.18 },
          waist: { dx: 24 + ikReach * 0.45, dy: 6, rotRad: 0.20, scaleX: 1.24 },
          head: { dx: 22, dy: 6, rotRad: 0.16, scaleX: 1.06 },
          springPreset: { scaleX: 1.24, scaleY: 0.80, stiffness: 360, damping: 18 },
          vfx: { type: 'ground_crater', color: '#ef4444', accent: '#fde047', reachPx: smearReach },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : 'heavy',
        };
      }
      if (isGoldenAxe) {
        return {
          ...attackBase,
          poseKind: isAx
            ? 'ax_assault_overhead_cleave'
            : (isTyris ? 'tyris_assault_saber_lunge' : (isGilius ? 'gilius_assault_axe_chop' : 'deathadder_assault_golden_cleave')),
          frameKey: (isTyris || isAx || isGilius) ? 'strike_extend' : 'idle',
          frameSequence: (isTyris || isAx || isGilius) ? [{ at: 0.0, frameKey: 'coil_low' }, { at: 0.14, frameKey: 'strike_extend' }, { at: 0.80, frameKey: 'idle' }] : null,
          weaponTrail: isTyris || isAx || isGilius,
          torsoTorqueRad: (isTyris || isAx || isGilius) ? 0.22 : 0,
          impactZone: 'overhead',
          durationSec: 0.38,
          hopHeight: isTyris ? 16 : 10,
          lungePx: 30,
          pelvis: { dx: 12, dy: 8, rotRad: 0.10, scaleX: 1.14 },
          waist: { dx: 22 + ikReach * 0.45, dy: 6, rotRad: 0.22, scaleX: 1.18 },
          head: { dx: 20, dy: 6, rotRad: 0.16, scaleX: 1.02 },
          springPreset: { scaleX: 1.18, scaleY: 0.84, stiffness: 380, damping: 20 },
          vfx: {
            type: 'ga_weapon_slash',
            color: isDeathAdder ? '#f59e0b' : (isExceeded ? primaryTrailColor : '#cbd5e1'),
            accent: gaWeaponAccent,
            style: isTyris ? 'longsword_lunge' : (isAx ? 'broadsword_cleave' : 'axe_overhead'),
            isExceeded,
            reachPx: smearReach,
          },
          hitstopSec: hitstop,
          shake,
        };
      }
      return {
        ...attackBase,
        poseKind: isKen ? 'thunder_kick_chop' : 'collarbone_breaker',
        frameKey: (isRyu || isKen) ? 'cross_strike' : 'idle',
        frameSequence: (isRyu || isKen)
          ? [
            { at: 0.0, frameKey: 'cross_windup' },
            { at: 0.14, frameKey: 'cross_strike' },
            { at: 0.82, frameKey: 'idle' },
          ]
          : null,
        torsoTorqueRad: (isRyu || isKen) ? 0.14 : 0,
        durationSec: 0.34,
        hopHeight: isKen ? 16 : 6,
        lungePx: 26,
        pelvis: { dx: 8, dy: 10, rotRad: 0.06, scaleX: 1.06 },
        waist: { dx: 18 + ikReach * 0.4, dy: 8, rotRad: 0.18, scaleX: 1.08 },
        head: { dx: 18, dy: 10, rotRad: 0.14, scaleX: 1 },
        springPreset: { scaleX: 1.14, scaleY: 0.88, stiffness: 380, damping: 22 },
        vfx: { type: 'overhead_crash', color: primaryTrailColor, accent: '#ffffff', reachPx: smearReach },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'dive') {
      if (isCammy) {
        // Cammy Cannon Leap Drop: Drops a red-boot heel kick onto their crown (with sharp green heel flash if crossed up)
        return {
          ...attackBase,
          poseKind: 'cammy_cannon_leap_heel_drop',
          durationSec: 0.34,
          hopHeight: 30,
          lungePx: 28,
          cammyCrossUpHeelFlash: isCammyCrossUpActive,
          pelvis: { dx: 12 + ikReach * 0.4, dy: 4, rotRad: 0.14, scaleX: 1.08 },
          waist: { dx: 18 + ikReach * 0.35, dy: 4, rotRad: 0.20, scaleX: 1.10 },
          head: { dx: 16, dy: 4, rotRad: 0.12, scaleX: 1 },
          springPreset: { scaleX: 1.18, scaleY: 0.84, stiffness: 380, damping: 20 },
          vfx: { type: 'overhead_crash', color: '#10b981', accent: '#ff2a4b', reachPx: smearReach },
          hitstopSec: hitstop,
          shake,
        };
      }
      if (isZangief) {
        // Zangief Flying Body Press Slam: 400-pound belly-flop onto the target
        return {
          ...attackBase,
          poseKind: 'zangief_flying_body_press_slam',
          durationSec: 0.42,
          hopHeight: 26,
          lungePx: 30,
          pelvis: { dx: 14 + ikReach * 0.4, dy: 12, rotRad: 0.18, scaleX: 1.22 },
          waist: { dx: 22 + ikReach * 0.4, dy: 12, rotRad: 0.24, scaleX: 1.26 },
          head: { dx: 20, dy: 10, rotRad: 0.18, scaleX: 1.08 },
          springPreset: { scaleX: 1.28, scaleY: 0.74, stiffness: 340, damping: 16 },
          vfx: { type: 'ground_crater', color: '#ef4444', accent: '#fde047', reachPx: smearReach },
          hitstopSec: reduced ? 0 : 0.22,
          shake: reduced ? 'none' : 'heavy',
        };
      }
      if (isGoldenAxe) {
        return {
          ...attackBase,
          poseKind: isAx
            ? 'ax_leaping_broadsword_drop'
            : (isTyris ? 'tyris_leaping_longsword_dive' : (isGilius ? 'gilius_leaping_axe_drop' : 'deathadder_leaping_golden_cleave')),
          frameKey: (isTyris || isAx || isGilius) ? 'strike_extend' : 'idle',
          frameSequence: (isTyris || isAx || isGilius) ? [{ at: 0.0, frameKey: 'coil_low' }, { at: 0.14, frameKey: 'strike_extend' }, { at: 0.82, frameKey: 'idle' }] : null,
          weaponTrail: isTyris || isAx || isGilius,
          torsoTorqueRad: (isTyris || isAx || isGilius) ? 0.22 : 0,
          durationSec: 0.38,
          hopHeight: isTyris ? 34 : 24,
          lungePx: 30,
          pelvis: { dx: 12 + ikReach * 0.4, dy: 6, rotRad: 0.14, scaleX: 1.14 },
          waist: { dx: 20 + ikReach * 0.4, dy: 6, rotRad: 0.22, scaleX: 1.18 },
          head: { dx: 18, dy: 6, rotRad: 0.14, scaleX: 1.02 },
          springPreset: { scaleX: 1.20, scaleY: 0.82, stiffness: 370, damping: 19 },
          vfx: {
            type: 'ga_weapon_slash',
            color: isDeathAdder ? '#f59e0b' : (isExceeded ? primaryTrailColor : '#cbd5e1'),
            accent: gaWeaponAccent,
            style: 'axe_overhead',
            isExceeded,
            reachPx: smearReach,
          },
          hitstopSec: hitstop,
          shake,
        };
      }
      return {
        ...attackBase,
        poseKind: 'dive_impact',
        frameKey: isRyu ? 'side_kick' : (isKen ? 'sweep_flare' : 'idle'),
        frameSequence: isRyu
          ? [
            { at: 0.0, frameKey: 'cross_retreat' },
            { at: 0.16, frameKey: 'side_kick' },
            { at: 0.84, frameKey: 'idle' },
          ]
          : (isKen
            ? [
              { at: 0.0, frameKey: 'cross_retreat' },
              { at: 0.16, frameKey: 'sweep_flare' },
              { at: 0.84, frameKey: 'idle' },
            ]
            : null),
        torsoTorqueRad: (isRyu || isKen) ? 0.12 : 0,
        durationSec: 0.34,
        hopHeight: 20,
        lungePx: 28,
        pelvis: { dx: 10 + ikReach * 0.4, dy: 4, rotRad: 0.1, scaleX: 1.06 },
        waist: { dx: 16 + ikReach * 0.35, dy: 4, rotRad: 0.16, scaleX: 1.08 },
        head: { dx: 14, dy: 4, rotRad: 0.1, scaleX: 1 },
        springPreset: { scaleX: 1.16, scaleY: 0.86, stiffness: 360, damping: 20 },
        vfx: { type: 'strike_slash', color: primaryTrailColor, accent: '#ffffff', reachPx: smearReach },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'spike') {
      if (isCammy) {
        // Cammy Guillotine Axe Kick: Raises leg straight vertical, flashes white with brief focus armor, brings red-booted heel crashing down
        return {
          ...attackBase,
          poseKind: 'cammy_guillotine_axe_kick',
          durationSec: 0.38,
          hopHeight: 16,
          lungePx: 28,
          pelvis: { dx: 10 + ikReach * 0.5, dy: 6, rotRad: 0.14, scaleX: 1.10 },
          waist: { dx: 22 + ikReach * 0.55, dy: 4, rotRad: 0.20, scaleX: 1.14 },
          head: { dx: 14, dy: 4, rotRad: 0.12, scaleX: 1 },
          springPreset: { scaleX: 0.86, scaleY: 1.18, stiffness: 390, damping: 20 },
          flashWhiteMs: reduced ? 0 : 55,
          flashColorHex: '#ffffff',
          vfx: { type: 'armor_pierce', color: '#10b981', accent: '#ff2a4b', reachPx: smearReach },
          hitstopSec: hitstop,
          shake,
        };
      }
      if (isZangief) {
        // Zangief Double Hammer Fist: Clenches both fists overhead, tanks a light hit with a metallic clang, slams both arms down onto shoulders
        return {
          ...attackBase,
          poseKind: 'zangief_double_hammer_fist',
          durationSec: 0.42,
          lungePx: 26,
          pelvis: { dx: 10 + ikReach * 0.5, dy: 10, rotRad: 0.10, scaleX: 1.16 },
          waist: { dx: 24 + ikReach * 0.55, dy: 8, rotRad: 0.22, scaleX: 1.24 },
          head: { dx: 18, dy: 8, rotRad: 0.16, scaleX: 1.06 },
          springPreset: { scaleX: 1.24, scaleY: 0.78, stiffness: 360, damping: 18 },
          flashWhiteMs: reduced ? 0 : 60,
          flashColorHex: '#ffd166',
          vfx: { type: 'overhead_crash', color: '#ef4444', accent: '#ffd166', reachPx: smearReach },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : 'heavy',
        };
      }
      if (isGoldenAxe) {
        return {
          ...attackBase,
          poseKind: isAx
            ? 'ax_broadsword_pierce'
            : (isTyris ? 'tyris_longsword_thrust' : (isGilius ? 'gilius_axe_hook_spike' : 'deathadder_golden_axe_pierce')),
          frameKey: (isTyris || isAx || isGilius) ? 'strike_extend' : 'idle',
          frameSequence: (isTyris || isAx || isGilius) ? [{ at: 0.0, frameKey: 'coil_low' }, { at: 0.14, frameKey: 'strike_extend' }, { at: 0.84, frameKey: 'idle' }] : null,
          weaponTrail: isTyris || isAx || isGilius,
          torsoTorqueRad: (isTyris || isAx || isGilius) ? 0.22 : 0,
          impactZone: 'mid',
          durationSec: 0.38,
          lungePx: 28,
          pelvis: { dx: 10 + ikReach * 0.5, dy: 6, rotRad: 0.10, scaleX: 1.14 },
          waist: { dx: 24 + ikReach * 0.55, dy: 4, rotRad: 0.20, scaleX: 1.18 },
          head: { dx: 18, dy: 4, rotRad: 0.12, scaleX: 1.02 },
          springPreset: { scaleX: 1.20, scaleY: 0.84, stiffness: 380, damping: 20 },
          vfx: {
            type: 'ga_weapon_slash',
            color: isDeathAdder ? '#f59e0b' : (isExceeded ? primaryTrailColor : '#cbd5e1'),
            accent: gaWeaponAccent,
            style: isTyris || isAx ? 'longsword_lunge' : 'axe_cleave',
            isExceeded,
            reachPx: smearReach,
          },
          hitstopSec: hitstop,
          shake,
        };
      }
      return {
        ...attackBase,
        poseKind: isKen ? 'ken_roundhouse' : (isRyu ? 'ryu_side_kick' : 'piercing_kick'),
        frameKey: isRyu ? 'side_kick' : (isKen ? 'sweep_flare' : 'idle'),
        frameSequence: isRyu
          ? [
            { at: 0.0, frameKey: 'cross_windup' },
            { at: 0.14, frameKey: 'side_kick' },
            { at: 0.82, frameKey: 'idle' },
          ]
          : (isKen
            ? [
              { at: 0.0, frameKey: 'cross_windup' },
              { at: 0.14, frameKey: 'sweep_flare' },
              { at: 0.82, frameKey: 'idle' },
            ]
            : null),
        torsoTorqueRad: (isRyu || isKen) ? 0.18 : 0,
        durationSec: 0.34,
        lungePx: 24,
        pelvis: { dx: 8 + ikReach * 0.5, dy: 2, rotRad: isKen ? 0.12 : -0.06, scaleX: 1.08 },
        waist: { dx: (isKen ? 22 : 16) + ikReach * 0.55, dy: 2, rotRad: isKen ? 0.16 : -0.1, scaleX: 1.12 },
        head: { dx: 10, dy: 2, rotRad: -0.08, scaleX: 1 },
        springPreset: { scaleX: 1.16, scaleY: 0.88, stiffness: 380, damping: 20 },
        vfx: { type: 'armor_pierce', color: '#f7c65a', accent: primaryTrailColor, reachPx: smearReach },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'focus') {
      if (isCammy) {
        // Cammy Delta Red Counter-Strike: Holds tight martial arts parry stance, absorbs two hits without flinching, delivers pinpoint palm strike to solar plexus
        return {
          ...attackBase,
          poseKind: 'cammy_delta_red_counter_strike',
          durationSec: 0.40,
          lungePx: 28,
          pelvis: { dx: 10, dy: 8, rotRad: 0.06, scaleX: 1.10 },
          waist: { dx: 22 + ikReach * 0.45, dy: 6, rotRad: 0.16, scaleX: 1.14 },
          head: { dx: 18, dy: 4, rotRad: 0.10, scaleX: 1 },
          springPreset: { scaleX: 1.18, scaleY: 0.86, stiffness: 380, damping: 20 },
          vfx: { type: 'focus_ink', color: '#10b981', accent: '#ff2a4b', reachPx: smearReach },
          hitstopSec: hitstop,
          shake,
        };
      }
      if (isZangief) {
        // Zangief Muscle Flex & Clothesline: Puffs out chest and flexes—turning bright red with Iron Wall foot chains—before unwinding a devastating lariat
        return {
          ...attackBase,
          poseKind: 'zangief_muscle_flex_clothesline',
          durationSec: 0.44,
          lungePx: 30,
          ironWallChains: true,
          pelvis: { dx: 12, dy: 8, rotRad: 0.08, scaleX: 1.18 },
          waist: { dx: 24 + ikReach * 0.45, dy: 6, rotRad: 0.22, scaleX: 1.26 },
          head: { dx: 20, dy: 4, rotRad: 0.14, scaleX: 1.08 },
          springPreset: { scaleX: 1.24, scaleY: 0.80, stiffness: 360, damping: 18 },
          flashWhiteMs: reduced ? 0 : 85,
          flashColorHex: '#ff2a2a',
          vfx: { type: 'iron_wall_chains', color: '#ef4444', accent: '#fde047', reachPx: smearReach },
          hitstopSec: hitstop,
          shake: reduced ? 'none' : 'heavy',
        };
      }
      if (isGoldenAxe) {
        return {
          ...attackBase,
          poseKind: isAx
            ? 'ax_broadsword_focus_counter'
            : (isTyris ? 'tyris_longsword_focus_riposte' : (isGilius ? 'gilius_iron_axe_counter' : 'deathadder_tyrant_focus_cleave')),
          frameKey: (isTyris || isAx || isGilius) ? 'strike_extend' : 'idle',
          frameSequence: (isTyris || isAx || isGilius) ? [{ at: 0.0, frameKey: 'coil_low' }, { at: 0.16, frameKey: 'strike_extend' }, { at: 0.84, frameKey: 'idle' }] : null,
          weaponTrail: isTyris || isAx || isGilius,
          torsoTorqueRad: (isTyris || isAx || isGilius) ? 0.22 : 0,
          durationSec: 0.42,
          lungePx: 28,
          pelvis: { dx: 10, dy: 8, rotRad: 0.08, scaleX: isDeathAdder || isGilius ? 1.16 : 1.10 },
          waist: { dx: 22 + ikReach * 0.45, dy: 6, rotRad: 0.18, scaleX: isDeathAdder || isGilius ? 1.22 : 1.14 },
          head: { dx: 18, dy: 4, rotRad: 0.12, scaleX: 1.04 },
          springPreset: { scaleX: 1.20, scaleY: 0.84, stiffness: 370, damping: 19 },
          flashWhiteMs: reduced ? 0 : 65,
          flashColorHex: isDeathAdder ? '#fde047' : primaryTrailColor,
          vfx: {
            type: 'ga_weapon_slash',
            color: isDeathAdder ? '#f59e0b' : (isExceeded ? primaryTrailColor : '#e2e8f0'),
            accent: gaWeaponAccent,
            style: isAx ? 'broadsword_riposte' : (isTyris ? 'longsword_lunge' : 'axe_cleave'),
            isExceeded,
            reachPx: smearReach,
          },
          hitstopSec: hitstop,
          shake,
        };
      }
      return {
        ...attackBase,
        poseKind: isKen ? 'focus_backfist' : 'focus_palm',
        frameKey: (isRyu || isKen) ? 'cross_strike' : 'idle',
        frameSequence: (isRyu || isKen)
          ? [
            { at: 0.0, frameKey: 'cross_retreat' },
            { at: 0.22, frameKey: 'hadoken_windup' },
            { at: 0.34, frameKey: 'cross_strike' },
            { at: 0.86, frameKey: 'idle' },
          ]
          : null,
        torsoTorqueRad: (isRyu || isKen) ? 0.14 : 0,
        durationSec: 0.4,
        lungePx: 28,
        pelvis: { dx: 10, dy: 8, rotRad: 0.04, scaleX: 1.1 },
        waist: { dx: 20 + ikReach * 0.45, dy: 6, rotRad: isKen ? 0.2 : 0.12, scaleX: 1.12 },
        head: { dx: 18, dy: 4, rotRad: 0.08, scaleX: 1 },
        springPreset: { scaleX: 1.18, scaleY: 0.86, stiffness: 360, damping: 20 },
        vfx: { type: 'focus_ink', color: primaryTrailColor, reachPx: smearReach },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'one_inch_punch') {
      return {
        ...attackBase,
        poseKind: 'one_inch_punch',
        frameKey: isRyu ? 'hadoken_cast' : 'idle',
        frameSequence: isRyu
          ? [
            { at: 0.0, frameKey: 'hadoken_windup' },
            { at: 0.16, frameKey: 'hadoken_cast' },
            { at: 0.82, frameKey: 'idle' },
          ]
          : null,
        torsoTorqueRad: 0.18,
        durationSec: 0.38,
        lungePx: 20,
        pelvis: { dx: 10, dy: 8, rotRad: 0.05, scaleX: 1.12 },
        waist: { dx: 22 + ikReach * 0.4, dy: 4, rotRad: 0.15, scaleX: 1.16 },
        head: { dx: 20, dy: 4, rotRad: 0.08, scaleX: 1 },
        springPreset: { scaleX: 1.22, scaleY: 0.84, stiffness: 400, damping: 18 },
        vfx: { type: 'ki_shockwave', color: '#38bdf8', reachPx: smearReach },
        hitstopSec: reduced ? 0 : 0.18,
        shake: reduced ? 'none' : 'heavy',
      };
    }

    if (cKey === 'donkey_kick' || cKey === 'axe_kick' || cKey === 'knee_bash') {
      const isKenKnee = isKen && cKey === 'knee_bash';
      const kenKickFrame = isKenKnee ? 'cross_strike' : 'sweep_flare';
      return {
        ...attackBase,
        poseKind: cKey,
        frameKey: isRyu ? 'side_kick' : (isKen ? kenKickFrame : 'idle'),
        frameSequence: isRyu
          ? [
            { at: 0.0, frameKey: 'cross_windup' },
            { at: 0.14, frameKey: 'side_kick' },
            { at: 0.82, frameKey: 'idle' },
          ]
          : (isKen
            ? [
              { at: 0.0, frameKey: isKenKnee ? 'sweep_windup' : 'cross_windup' },
              { at: 0.14, frameKey: kenKickFrame },
              { at: 0.82, frameKey: 'idle' },
            ]
            : null),
        torsoTorqueRad: (isRyu || isKen) ? 0.20 : 0,
        durationSec: 0.36,
        hopHeight: cKey === 'axe_kick' ? 18 : 10,
        lungePx: 28,
        pelvis: { dx: 10 + ikReach * 0.5, dy: cKey === 'axe_kick' ? 10 : 4, rotRad: 0.08, scaleX: 1.08 },
        waist: { dx: 18 + ikReach * 0.5, dy: 4, rotRad: 0.14, scaleX: 1.1 },
        head: { dx: 14, dy: 4, rotRad: 0.08, scaleX: 1 },
        springPreset: { scaleX: 1.16, scaleY: 0.88, stiffness: 380, damping: 20 },
        vfx: { type: 'strike_slash', color: isKen ? '#ff7b54' : '#38bdf8', reachPx: smearReach },
        hitstopSec: hitstop,
        shake,
      };
    }

    if (cKey === 'block') {
      if (isCammy) {
        // Cammy Tactical Guard: Crosses gauntleted forearms tight over face and braces stance, deflecting heavy blows with sharp sparks
        return {
          ...base,
          poseKind: 'cammy_tactical_guard',
          durationSec: 0.32,
          pelvis: { dx: -2, dy: 7, rotRad: -0.05, scaleX: 1.06 },
          waist: { dx: -6, dy: 6, rotRad: -0.08, scaleX: 1.08 },
          head: { dx: -4, dy: 6, rotRad: -0.06, scaleX: 1 },
          springPreset: { scaleX: 1.14, scaleY: 0.88, stiffness: 380, damping: 24 },
          vfx: { type: 'armor_gold_clang', color: '#10b981', accent: '#ff2a4b' },
        };
      }
      if (isZangief) {
        // Zangief Iron Curtain: Plants both boots wide with Iron Wall chains and crosses his massive arms like steel girders
        return {
          ...base,
          poseKind: 'zangief_iron_curtain_block',
          durationSec: 0.36,
          ironWallChains: true,
          pelvis: { dx: 0, dy: 8, rotRad: -0.02, scaleX: 1.14 },
          waist: { dx: -2, dy: 6, rotRad: -0.04, scaleX: 1.20 },
          head: { dx: -2, dy: 4, rotRad: -0.02, scaleX: 1.06 },
          springPreset: { scaleX: 1.18, scaleY: 0.86, stiffness: 420, damping: 26 },
          vfx: { type: 'iron_wall_chains', color: '#ef4444', accent: '#94a3b8' },
        };
      }
      if (isGoldenAxe) {
        return {
          ...base,
          poseKind: isAx
            ? 'ax_broadsword_guard'
            : (isTyris ? 'tyris_longsword_parry' : (isGilius ? 'gilius_axe_iron_guard' : 'deathadder_golden_axe_guard')),
          frameKey: (isTyris || isAx || isGilius) ? 'recoil_guard' : 'idle',
          durationSec: 0.34,
          pelvis: { dx: -2, dy: 7, rotRad: -0.04, scaleX: isDeathAdder || isGilius ? 1.12 : 1.06 },
          waist: { dx: -4, dy: 6, rotRad: -0.07, scaleX: isDeathAdder || isGilius ? 1.16 : 1.08 },
          head: { dx: -3, dy: 5, rotRad: -0.05, scaleX: 1.02 },
          springPreset: { scaleX: 1.16, scaleY: 0.86, stiffness: 400, damping: 24 },
          vfx: { type: 'armor_gold_clang', color: isDeathAdder ? '#fde047' : primaryTrailColor, accent: '#ffffff' },
        };
      }
      return {
        ...base,
        poseKind: 'guard_brace',
        frameKey: (isRyu || isKen) ? 'cross_retreat' : 'idle',
        frameSequence: (isRyu || isKen)
          ? [{ at: 0.0, frameKey: 'cross_retreat' }, { at: 0.84, frameKey: 'idle' }]
          : null,
        durationSec: 0.32,
        pelvis: { dx: -2, dy: 6, rotRad: -0.04, scaleX: 1.04 },
        waist: { dx: -6, dy: 6, rotRad: isKen ? -0.08 : -0.04, scaleX: 1.06 },
        head: { dx: -4, dy: 6, rotRad: -0.04, scaleX: 1 },
        springPreset: { scaleX: 1.14, scaleY: 0.88, stiffness: 360, damping: 22 },
      };
    }

    // Fallback attack
    return {
      ...attackBase,
      poseKind: 'generic_strike',
      durationSec: 0.34,
      lungePx: 22,
      pelvis: { dx: 6, dy: 4, rotRad: 0.05, scaleX: 1.04 },
      waist: { dx: 16 + ikReach * 0.45, dy: 4, rotRad: 0.14, scaleX: 1.08 },
      head: { dx: 14, dy: 3, rotRad: 0.08, scaleX: 1 },
      springPreset: { scaleX: 1.14, scaleY: 0.88, stiffness: 380, damping: 20 },
      vfx: { type: 'strike_slash', color: primaryTrailColor, reachPx: smearReach },
      hitstopSec: hitstop,
      shake,
    };
  }

  if (phase === 'hit_defend') {
    const dmg = Number(ctx.damageDealt) || 0;
    const effArm = Number(ctx.effectiveArmor) || 0;
    const isStunned = ctx.stunned !== undefined ? !!ctx.stunned : !!ctx.guardBroken;
    const blockedZero = dmg <= 0 || cKey === 'block';
    const iz = ctx.impactZone || inferImpactZone(ctx.attackerCardKey || '') || 'mid';
    const izMap = {
      low: { pelvis: { dx: -12, dy: 4, rotRad: 0.08, scaleX: 1.02 }, waist: { dx: 8, dy: 4, rotRad: 0.20, scaleX: 0.98 }, head: { dx: 10, dy: 2, rotRad: 0.24, scaleX: 0.96 }, hopHeight: 10, spring: { scaleX: 1.12, scaleY: 0.88, stiffness: 360, damping: 20 } },
      mid: { pelvis: { dx: -8, dy: 6, rotRad: -0.08, scaleX: 1.02 }, waist: { dx: -18, dy: 6, rotRad: -0.16, scaleX: 0.96 }, head: { dx: -24, dy: 4, rotRad: -0.20, scaleX: 0.94 }, hopHeight: 0, spring: { scaleX: 1.18, scaleY: 0.85, stiffness: 350, damping: 18 } },
      overhead: { pelvis: { dx: -4, dy: 12, rotRad: 0.04, scaleX: 1.06 }, waist: { dx: -4, dy: 10, rotRad: 0.08, scaleX: 1.04 }, head: { dx: -2, dy: 8, rotRad: 0.10, scaleX: 1.02 }, hopHeight: 0, spring: { scaleX: 1.24, scaleY: 0.76, stiffness: 330, damping: 16 } },
      uppercut: { pelvis: { dx: -6, dy: -10, rotRad: -0.10, scaleX: 0.96 }, waist: { dx: -14, dy: -8, rotRad: -0.20, scaleX: 0.92 }, head: { dx: -18, dy: -8, rotRad: -0.26, scaleX: 0.90 }, hopHeight: 30, spring: { scaleX: 0.86, scaleY: 1.18, stiffness: 360, damping: 18 } },
      projectile: { pelvis: { dx: -8, dy: 4, rotRad: -0.06, scaleX: 1.02 }, waist: { dx: -16, dy: 4, rotRad: -0.12, scaleX: 0.98 }, head: { dx: -20, dy: 2, rotRad: -0.16, scaleX: 0.96 }, hopHeight: 0, spring: { scaleX: 1.14, scaleY: 0.88, stiffness: 360, damping: 20 } },
    };
    const izSpec = izMap[iz] || izMap.mid;

    // 1. Armor (0 damage taken or Block brace) = Metallic / Golden (or Red Cyclone Super-Armor + Iron Wall chains) Flash + Zero Knockback
    if (blockedZero) {
      return {
        ...base,
        track: 2,
        poseKind: isCammy && cKey === 'block'
          ? 'cammy_tactical_guard'
          : (isZangief && cKey === 'block'
            ? 'zangief_iron_curtain_block'
            : (isGoldenAxe && cKey === 'block'
              ? (isAx ? 'ax_broadsword_guard' : (isTyris ? 'tyris_longsword_parry' : (isGilius ? 'gilius_axe_iron_guard' : 'deathadder_golden_axe_guard')))
              : 'guard_brace')),
        frameKey: (isTyris || isAx || isGilius) ? 'recoil_guard' : ((isRyu || isKen) ? 'cross_retreat' : 'idle'),
        durationSec: 0.32,
        lungePx: 0,
        ironWallChains: isZangiefIronWallCard,
        pelvis: { dx: -2, dy: 6, rotRad: -0.03, scaleX: isZangief ? 1.09 : 1.05 },
        waist: { dx: -4, dy: 5, rotRad: isKen ? -0.06 : -0.03, scaleX: isZangief ? 1.12 : 1.07 },
        head: { dx: -2, dy: 4, rotRad: -0.03, scaleX: 1 },
        springPreset: { scaleX: 1.12, scaleY: 0.9, stiffness: 400, damping: 24 },
        flashWhiteMs: reduced ? 0 : 75,
        flashColorHex: isZangief ? '#ff2a2a' : '#ffd166',
        vfx: isZangiefIronWallCard
          ? { type: 'iron_wall_chains', color: '#ff2a2a', accent: '#94a3b8' }
          : { type: 'armor_gold_clang', color: isZangief ? '#ff2a2a' : '#ffd166', accent: '#ffffff' },
        hitstopSec: reduced ? 0 : 0.09,
        shake: 'none',
      };
    }

    // 2. Stunned (Damage > Guard && !stunImmune) = Heavy Reel / Crumple + impactZone recoil
    if (isStunned) {
      return applyStatKeywordModifiers({
        ...base,
        track: 1,
        frameKey: (isTyris || isAx || isGilius) ? 'recoil_guard' : ((isRyu || isKen) ? 'cross_retreat' : 'idle'),
        impactZone: iz,
        poseKind: 'heavy_crumple_reel',
        durationSec: 0.46,
        hopHeight: izSpec.hopHeight,
        lungePx: -18,
        pelvis: izSpec.pelvis,
        waist: izSpec.waist,
        head: izSpec.head,
        springPreset: { ...izSpec.spring, velImpulseX: 4.0, velImpulseY: -4.0 },
        flashWhiteMs: reduced ? 0 : 85,
        flashColorHex: '#ffffff',
        desaturate: 0.45,
        shudderHz: reduced ? 0 : 38,
        hitstopSec: reduced ? 0 : 0.18,
        cameraPunch: reduced ? 0 : 0.038,
      }, ctx);
    }

    // 3. Guard Holds (Took damage, NOT stunned) = "Super Armor" Grit!
    // Zangief flashes bright crimson super-armor when eating a hit without staggering (with Iron Wall chains on Focus/Block/Lariat/Blizzard).
    const armorAbsorbed = effArm > 0 || isZangief;
    const gritFlashColor = isZangief ? '#ff2a2a' : (armorAbsorbed ? '#ffd166' : '#ffffff');
    return {
      ...base,
      track: 2,
      frameKey: (isTyris || isAx || isGilius) ? 'recoil_guard' : ((isRyu || isKen) ? 'cross_retreat' : 'idle'),
      poseKind: 'super_armor_grit',
      durationSec: 0.28,
      lungePx: armorAbsorbed ? 0 : -4,
      ironWallChains: isZangiefIronWallCard,
      pelvis: { dx: -3, dy: 3, rotRad: -0.03, scaleX: 1.02 },
      waist: { dx: -8, dy: 2, rotRad: -0.07, scaleX: 1.01 },
      head: { dx: -11, dy: 1, rotRad: -0.1, scaleX: 1 },
      springPreset: { scaleX: 1.11, scaleY: 0.91, velImpulseX: 1.6, velImpulseY: -1.6, stiffness: 400, damping: 24 },
      flashWhiteMs: reduced ? 0 : 65,
      flashColorHex: gritFlashColor,
      vfx: isZangiefIronWallCard
        ? { type: 'iron_wall_chains', color: '#ff2a2a', accent: '#fde047' }
        : (armorAbsorbed
          ? { type: 'armor_gold_clang', color: gritFlashColor, accent: '#fde047' }
          : { type: 'guard_grit_spark', color: primaryTrailColor }),
      hitstopSec: reduced ? 0 : 0.11,
      shudderHz: reduced ? 0 : 18,
    };
  }

  if (phase === 'after') {
    if (cKey === 'cross') {
      return resolveStandeeChoreography(charKey, cKey, 'move', {
        ...ctx,
        moveKind: 'cross_retreat',
        spacesMoved: 3,
      });
    }
    if (cKey === 'atomic_suplex' && criticalPaid) {
      // Critical, After: Close 3 — earth-shaking dash right back into their face
      return {
        ...base,
        track: 0,
        poseKind: 'zangief_critical_stomp_chase',
        durationSec: 0.36,
        hopHeight: 14,
        pelvis: { dx: 10, dy: 6, rotRad: 0.08, scaleX: 1.10 },
        waist: { dx: 18, dy: 4, rotRad: 0.14, scaleX: 1.14 },
        head: { dx: 20, dy: 2, rotRad: 0.12, scaleX: 1.04 },
        springPreset: { scaleX: 1.16, scaleY: 0.86, stiffness: 360, damping: 20 },
        afterimage: { count: 3, spacingMs: 22, alpha: 0.38, color: '#ff2a2a' },
        vfx: { type: 'ground_crater', color: '#ff2a2a', accent: '#fde047' },
        cameraPunch: reduced ? 0 : 0.03,
      };
    }
    if (cKey === 'metsu_hadoken') {
      return {
        ...base,
        track: 0,
        poseKind: 'metsu_followup_step',
        durationSec: 0.30,
        hopHeight: 6,
        pelvis: { dx: 6, dy: 2, rotRad: 0.04, scaleX: 1.02 },
        waist: { dx: 10, dy: 1, rotRad: 0.06, scaleX: 1.02 },
        head: { dx: 10, dy: 0, rotRad: 0.04, scaleX: 1 },
        afterimage: { count: 2, spacingMs: 26, alpha: 0.28, color: '#38bdf8' },
      };
    }
    if (cKey === 'banishing_flat') {
      // After: Close 2 stomp follow-up
      return {
        ...base,
        track: 0,
        poseKind: 'zangief_critical_stomp_chase',
        durationSec: 0.32,
        hopHeight: 10,
        pelvis: { dx: 8, dy: 4, rotRad: 0.06, scaleX: 1.08 },
        waist: { dx: 14, dy: 3, rotRad: 0.10, scaleX: 1.10 },
        head: { dx: 16, dy: 2, rotRad: 0.08, scaleX: 1.02 },
        afterimage: { count: 2, spacingMs: 24, alpha: 0.32, color: '#22c55e' },
        vfx: { type: 'ground_crater', color: '#22c55e', accent: '#fde047' },
      };
    }
    return {
      ...base,
      poseKind: 'recovery',
      durationSec: 0.25,
      pelvis: { dx: 0, dy: 2, rotRad: 0, scaleX: 1 },
      waist: { dx: 2, dy: 1, rotRad: 0.03, scaleX: 1 },
      head: { dx: 2, dy: 0, rotRad: 0.02, scaleX: 1 },
    };
  }

  if (phase === 'cleanup') {
    return {
      ...base,
      poseKind: 'cleanup',
      durationSec: 0.24,
      pelvis: { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
      waist: { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
      head: { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
    };
  }

  if (phase === 'stunned') {
    return {
      ...base,
      frameKey: (isTyris || isAx || isGilius) ? 'recoil_guard' : ((isRyu || isKen) ? 'cross_retreat' : 'idle'),
      poseKind: 'stunned',
      durationSec: 0.48,
      lungePx: -16,
      pelvis: { dx: -8, dy: 10, rotRad: -0.1, scaleX: 1 },
      waist: { dx: -18, dy: 8, rotRad: -0.18, scaleX: 0.95 },
      head: { dx: -24, dy: 10, rotRad: -0.25, scaleX: 0.93 },
      desaturate: 0.62,
      shudderHz: reduced ? 0 : 26,
      hitstopSec: reduced ? 0 : 0.14,
      cameraPunch: reduced ? 0 : 0.035,
    };
  }

  // Idle breathing specification (character-distinct Ryu, Ken, Cammy, Zangief & Golden Axe heroes/boss)
  const isExceededIdle = !!ctx.exceeded;
  const idleFreqHz = isExceededIdle
    ? (isCammy || isTyris ? 2.30 : (isKen || isAx ? 2.05 : (isRyu ? 1.55 : (isZangief || isDeathAdder ? 1.32 : (isGilius ? 1.50 : 1.75)))))
    : (isCammy || isTyris ? 1.80 : (isKen || isAx ? 1.55 : (isRyu ? 1.05 : (isZangief || isDeathAdder ? 0.90 : (isGilius ? 1.12 : 1.25)))));
  const idleAmpScale = isExceededIdle
    ? (isZangief || isDeathAdder ? 0.036 : (isKen || isCammy || isTyris ? 0.032 : (isAx || isGilius ? 0.028 : 0.022)))
    : (isZangief || isDeathAdder ? 0.026 : (isKen || isCammy || isTyris ? 0.024 : (isAx || isGilius ? 0.020 : 0.014)));
  const idleLeanPx = isExceededIdle
    ? (isCammy || isTyris ? 4.6 : (isKen || isAx ? 4.0 : 2.8))
    : (isCammy || isTyris ? 2.8 : (isKen || isAx ? 2.2 : 1.2));

  return {
    ...base,
    poseKind: isExceededIdle ? 'exceed_idle' : 'idle',
    durationSec: 1.0,
    idleFreqHz,
    idleAmpScale,
    idleLeanPx,
    pelvis: isExceededIdle ? { dx: isCammy ? 5 : 3, dy: 5, rotRad: 0.04, scaleX: isZangief ? 1.06 : 1.03 } : { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
    waist: isExceededIdle ? { dx: isCammy ? 9 : 7, dy: 4, rotRad: 0.08, scaleX: isZangief ? 1.08 : 1.04 } : { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
    head: isExceededIdle ? { dx: isCammy ? 11 : 9, dy: 3, rotRad: 0.06, scaleX: 1 } : { dx: 0, dy: 0, rotRad: 0, scaleX: 1 },
    criticalAura: criticalPaid || isExceededIdle,
  };
}

function resolveStandeeChoreography(characterKey, cardKey, phase, ctx = {}) {
  const res = _resolveStandeeChoreographyCore(characterKey, cardKey, phase, ctx);
  if (res && phase === 'hit_attack' && !res.impactZone) {
    res.impactZone = inferImpactZone(cardKey);
  }
  return applyStatKeywordModifiers(res, ctx);
}
