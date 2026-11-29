// SALTWORK — move table. Every attack is data: its key, pixel range, damage,
// startup / active / recovery frames, and what its VFX arc looks like.
// The trail IS the hitbox: render draws each arc to exactly its range.
const MOVE_TABLE = {
  cinder: {
    sweep: {
      id: 'sweep', name: 'Shovel Sweep', key: 'KeyF', range: 92, damage: 8,
      startup: 9, active: 4, recover: 12, kind: 'melee', arc: 'flat',
      color: '#ff7a1a', note: 'flat orange arc, dust off the salt',
    },
    lob: {
      id: 'lob', name: 'Cinder Lob', key: 'KeyG', range: 220, damage: 12,
      startup: 17, active: 36, recover: 14, kind: 'lob', arc: 'lobbed',
      color: '#ffb347', note: 'lobbed ember arc, glowing patch where it lands',
    },
    slam: {
      id: 'slam', name: 'Furnace Slam', key: 'KeyH', range: 60, damage: 22,
      startup: 22, active: 6, recover: 20, kind: 'melee', arc: 'shockwave',
      color: '#ffd23f', note: 'expanding shockwave ring, white flash, screen shake',
    },
    throw: {
      id: 'throw', name: 'Salt Throw', key: 'KeyR', range: 40, damage: 8,
      startup: 6, active: 3, recover: 14, kind: 'throw', arc: 'grab',
      color: '#e8e0cc', note: 'close grab, cannot be blocked',
    },
  },
  squall: {
    cut: {
      id: 'cut', name: 'Ribbon Cut', key: 'Comma', range: 74, damage: 6,
      startup: 6, active: 3, recover: 8, kind: 'melee', arc: 'crescent',
      color: '#2ec4b6', note: 'thin teal crescent, blade afterimage',
    },
    dash: {
      id: 'dash', name: 'Gust Dash', key: 'Period', range: 180, damage: 10,
      startup: 8, active: 10, recover: 12, kind: 'dash', arc: 'streak',
      color: '#7fe3d8', note: 'motion streak, three ghost silhouettes',
    },
    updraft: {
      id: 'updraft', name: 'Updraft', key: 'Slash', range: 80, damage: 18,
      startup: 16, active: 6, recover: 18, kind: 'melee', arc: 'spiral',
      color: '#f4f1e6', note: 'vertical spiral of torn salt, opponent launched upward',
    },
    throw: {
      id: 'throw', name: 'Salt Throw', key: 'Semicolon', range: 40, damage: 8,
      startup: 6, active: 3, recover: 14, kind: 'throw', arc: 'grab',
      color: '#e8e0cc', note: 'close grab, cannot be blocked',
    },
  },
};

// Universal combat numbers (design resolution 1280x720, 60 fps fixed step).
const COMBAT = {
  maxHp: 100,
  roundSeconds: 60,
  roundsToWin: 2,
  blockChip: 0.2,          // blocked hits still deal 20% as chip damage
  walkSpeedCinder: 3.2,
  walkSpeedSquall: 3.8,
  jumpVelocity: -13,
  gravity: 0.8,
  minSeparation: 70,       // fighters never overlap closer than this, centre to centre
  throwRange: 40,
};
