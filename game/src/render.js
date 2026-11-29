// SALTWORK — rendering. All art is canvas paths: flat poster shapes, thick
// outlines, three colours per fighter. Design resolution is always 1280x720;
// the stage, HUD and fighters share one coordinate space.
class StageRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cracks = StageRenderer.makeCracks();
    this.smoke = [];   // Cinder's vent smoke puffs, trailing a frame behind
  }

  static makeCracks() {
    // Seeded cracks in the salt so every run draws the same flat.
    let seed = 20261129;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const cracks = [];
    for (let i = 0; i < 26; i++) {
      let x = 40 + rnd() * 1200;
      let y = 628 + rnd() * 78;
      const pts = [[x, y]];
      for (let s = 0; s < 4; s++) { x += (rnd() - 0.5) * 90; y += rnd() * 26; pts.push([x, y]); }
      cracks.push(pts);
    }
    return cracks;
  }

  render(game) {
    const ctx = this.ctx;
    // Screen shake moves the world only: the HUD and banners stay pinned
    // to the frame, so a shaking slam frame never clips the gauges or
    // the timer off the top of the screen.
    ctx.save();
    if (game.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
    }
    this.drawStage(ctx, game);
    this.drawReflections(ctx, game);
    this.drawProjectiles(ctx, game);
    this.drawParticles(ctx, game);
    for (const f of [game.p1, game.p2]) this.drawFighter(ctx, f, game);
    this.drawAttackFx(ctx, game);
    this.drawSpark(ctx, game);
    this.drawGeyser(ctx, game);
    ctx.restore();
    this.drawHud(ctx, game);
    this.drawOverlays(ctx, game);
    // White flash (Furnace Slam) sits above the world, under the HUD text.
    if (game.flash > 0.01) {
      ctx.fillStyle = `rgba(255,255,240,${Math.min(0.85, game.flash)})`;
      ctx.fillRect(0, 0, 1280, 720);
      this.drawHud(ctx, game);
      this.drawOverlays(ctx, game);
    }
    // The SLAM! banner goes on last of all: above both fighters' heads,
    // above the flash wash, so no body can ever cut it in half.
    this.drawSlamBanner(ctx, game);
    // A clash gets its own banner instead of the slam one.
    this.drawClashBanner(ctx, game);
  }

  // The drifting salt spark: a small glowing coal with a pulsing ring, so
  // it reads as something to click even at thumbnail size. The ring is
  // drawn twice — a bright inner ring and a fainter outer one, both
  // breathing with the frame count — because the dot alone is 2px in a
  // shrunken still. It is only drawn while it drifts; once clicked it
  // is spent until it comes back.
  drawSpark(ctx, game) {
    const s = game.spark;
    if (!s || s.state !== 'drift') return;
    const pulse = 0.6 + 0.4 * Math.sin(game.frameCount * 0.15);
    const halo = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, 40);
    halo.addColorStop(0, `rgba(255, 240, 180, ${0.85 * pulse})`);
    halo.addColorStop(0.5, `rgba(255, 200, 90, ${0.35 * pulse})`);
    halo.addColorStop(1, 'rgba(255, 200, 90, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(s.x, s.y, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(s.x, s.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255, 210, 63, ${0.95 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(s.x, s.y, 20 + 4 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgba(255, 240, 180, ${0.55 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, 28 + 4 * pulse, 0, Math.PI * 2); ctx.stroke();
  }

  // The geyser: a telegraph ring on the marked spot while it charges, then
  // a tall plume of torn salt while it erupts.
  drawGeyser(ctx, game) {
    const g = game.spark && game.spark.geyser;
    if (!g) return;
    if (g.state === 'telegraph') {
      const pulse = 0.55 + 0.3 * Math.sin(g.frames * 0.4);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#8a3d00';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.ellipse(g.x, GROUND_Y + 6, 68, 14, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      // Pulsing amber heart inside the ring, plus chevrons pointing down
      // at the spot so the mark reads as a warning, not decoration.
      ctx.fillStyle = `rgba(255, 140, 40, ${0.5 * pulse})`;
      ctx.beginPath(); ctx.ellipse(g.x, GROUND_Y + 6, 34, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(138, 61, 0, ${0.9 * pulse})`;
      for (let i = 0; i < 3; i++) {
        const cy = GROUND_Y - 52 - i * 18;
        ctx.beginPath();
        ctx.moveTo(g.x - 12, cy);
        ctx.lineTo(g.x + 12, cy);
        ctx.lineTo(g.x, cy + 12);
        ctx.closePath(); ctx.fill();
      }
    } else if (g.state === 'erupt') {
      // A plume of torn salt: stacked soft ellipses rising from the mark,
      // growing over the first frames and leaning slightly with the wind.
      // Narrow and translucent enough that a fighter caught in it still
      // shows through — the plume must not swallow the victim.
      const h = Math.min(220, 14 + g.frames * 12);
      for (let i = 0; i < 6; i++) {
        const k = i / 6;
        const py = GROUND_Y - 20 - k * h;
        const rx = 18 + k * 26;
        ctx.fillStyle = `rgba(244, 241, 230, ${0.62 - k * 0.38})`;
        ctx.beginPath(); ctx.ellipse(g.x + k * 18 - 6, py, rx, 16 + k * 7, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath(); ctx.ellipse(g.x + 8, GROUND_Y - h - 14, 16, 10, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // CLASH! banner: white with a dark outline, above both fighters' heads,
  // drawn last so it sits above the clash flash. A white starburst marks
  // the impact point between the two fighters.
  drawClashBanner(ctx, game) {
    if (!game.clash || !game.clash.active) return;
    const midX = (game.p1.x + game.p2.x) / 2;
    const topY = Math.min(game.p1.y - game.p1.height, game.p2.y - game.p2.height);
    const midY = (game.p1.y + game.p2.y) / 2 - 90;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(midX + Math.cos(a) * 14, midY + Math.sin(a) * 14);
      ctx.lineTo(midX + Math.cos(a) * 52, midY + Math.sin(a) * 52);
      ctx.stroke();
    }
    ctx.font = 'bold 72px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#23211e';
    ctx.strokeText('CLASH!', midX, topY - 36);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('CLASH!', midX, topY - 36);
    ctx.restore();
  }

  // 64px SLAM! banner with a 4px dark outline, centred above both
  // fighters' heads while a slam is connecting.
  drawSlamBanner(ctx, game) {
    if (game.rounds.phase !== 'fight') return;
    if (game.clash && game.clash.active) return; // the clash gets its own banner
    for (const f of [game.p1, game.p2]) {
      if (f.state !== 'attack' || !f.attack || f.attack.id !== 'slam') continue;
      const m = f.attack;
      const active = f.attackFrame > m.startup && f.attackFrame <= m.startup + m.active;
      if (!active) continue;
      const midX = (game.p1.x + game.p2.x) / 2;
      const topY = Math.min(game.p1.y - game.p1.height, game.p2.y - game.p2.height);
      ctx.save();
      ctx.font = 'bold 64px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#23211e';
      ctx.strokeText('SLAM!', midX, topY - 36);
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('SLAM!', midX, topY - 36);
      ctx.restore();
    }
  }

  drawStage(ctx, game) {
    // The second arena: the sluice gates at night, same flat, same
    // geometry (horizon y=330, ground y=620) so the fight reads the same.
    if (game.stage === 1) {
      this.drawStageSluice(ctx, game);
      return;
    }
    // Dusk sky: mauve to ember at the horizon (y = 330, just under half
    // the frame so the fighters own the lower half).
    const sky = ctx.createLinearGradient(0, 0, 0, 330);
    sky.addColorStop(0, '#3d3a52');
    sky.addColorStop(0.55, '#8a5a52');
    sky.addColorStop(1, '#e08a4c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, 330);
    // Low sun, half-sunk on the horizon and shifted 180px left of the
    // action axis so it stops flattening the exchange; dimmed ~20%.
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = '#e8b878';
    ctx.beginPath(); ctx.arc(460, 330, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2ddb8';
    ctx.beginPath(); ctx.arc(460, 330, 36, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Distant drain towers, desaturated graphite silhouettes.
    ctx.fillStyle = '#4a4552';
    for (const [x, w, h] of [[120, 26, 120], [180, 18, 90], [1050, 30, 140], [1120, 20, 100]]) {
      ctx.fillRect(x, 330 - h, w, h);
      ctx.fillRect(x - 6, 330 - h - 14, w + 12, 14);
    }
    // Salt flat: ivory with a thin water film sheen.
    const flat = ctx.createLinearGradient(0, 330, 0, 720);
    flat.addColorStop(0, '#e8e0cc');
    flat.addColorStop(0.35, '#ddd3ba');
    flat.addColorStop(1, '#c9bda0');
    ctx.fillStyle = flat;
    ctx.fillRect(0, 330, 1280, 390);
    // Ground line.
    ctx.strokeStyle = '#8a7f66';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, GROUND_Y); ctx.lineTo(1280, GROUND_Y); ctx.stroke();
    // Cracks.
    ctx.strokeStyle = 'rgba(122, 106, 82, 0.32)';
    ctx.lineWidth = 2;
    for (const pts of this.cracks) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }
    // Water film band just above the ground line.
    ctx.fillStyle = 'rgba(255, 244, 214, 0.18)';
    ctx.fillRect(0, 598, 1280, 20);
  }

  // Second stage — SLUICE GATES at night: the same salt flat further down
  // the drain, under a desaturated indigo sky and a pale moon. The ground
  // is a darker, cooler salt so Cinder's ember orange and Squall's teal
  // still read at thumbnail size, and the gates stand well off the action
  // axis so they never fight the fighters.
  drawStageSluice(ctx, game) {
    const sky = ctx.createLinearGradient(0, 0, 0, 330);
    sky.addColorStop(0, '#1e2233');
    sky.addColorStop(0.55, '#3d3a55');
    sky.addColorStop(1, '#6b5570');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, 330);
    // Pale moon, high and right of the action axis, dimmed.
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#e8e4d2';
    ctx.beginPath(); ctx.arc(900, 120, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4f1e6';
    ctx.beginPath(); ctx.arc(900, 120, 24, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Sluice gates: tall steel frames with horizontal slats, standing in
    // the drain channel at both ends of the flat.
    for (const gx of [110, 1080]) {
      ctx.fillStyle = '#33363f';
      ctx.fillRect(gx, 150, 90, 180);
      ctx.fillStyle = '#23211e';
      for (let s = 0; s < 5; s++) ctx.fillRect(gx + 8, 168 + s * 32, 74, 10);
      ctx.fillStyle = '#4a4f5a';
      ctx.fillRect(gx - 8, 140, 106, 12);
      ctx.fillRect(gx - 8, 318, 106, 12);
    }
    // Low pump house on the horizon, centre-back, behind the exchange.
    ctx.fillStyle = '#33363f';
    ctx.fillRect(560, 262, 160, 68);
    ctx.fillRect(600, 240, 80, 24);
    ctx.fillStyle = '#6b5570';
    ctx.fillRect(580, 282, 28, 20);
    ctx.fillRect(672, 282, 28, 20);
    // Night salt: darker, cooler ivory, same horizon and ground line.
    const flat = ctx.createLinearGradient(0, 330, 0, 720);
    flat.addColorStop(0, '#cfc7b4');
    flat.addColorStop(0.35, '#b3ab97');
    flat.addColorStop(1, '#8f8878');
    ctx.fillStyle = flat;
    ctx.fillRect(0, 330, 1280, 390);
    ctx.strokeStyle = '#6b6252';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, GROUND_Y); ctx.lineTo(1280, GROUND_Y); ctx.stroke();
    // Cracks (same seeded set as the dusk flat).
    ctx.strokeStyle = 'rgba(90, 82, 66, 0.35)';
    ctx.lineWidth = 2;
    for (const pts of this.cracks) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }
    // Moonlit water film band just above the ground line.
    ctx.fillStyle = 'rgba(200, 210, 235, 0.14)';
    ctx.fillRect(0, 598, 1280, 20);
  }

  // One shared body outline per fighter, used for the hit-flash clip and
  // for the mirrored copy in the water film. Legs and weapons stay out:
  // the flash and the reflection read as the body, not the kit.
  bodyPath(ctx, f) {
    const x = f.x, feet = f.y, w = f.width, h = f.height, top = feet - h;
    ctx.beginPath();
    if (f.id === 'cinder') {
      ctx.moveTo(x - w / 2, feet - 30);
      ctx.lineTo(x - w / 2 - 4, top + 34);
      ctx.lineTo(x - w / 2 + 6, top + 6);
      ctx.lineTo(x + w / 2 - 6, top + 6);
      ctx.lineTo(x + w / 2 + 4, top + 34);
      ctx.lineTo(x + w / 2, feet - 30);
      ctx.closePath();
      ctx.rect(x - 16, top - 22, 32, 26);
    } else {
      ctx.moveTo(x, top);
      ctx.lineTo(x - w / 2 - 6, feet - 34);
      ctx.lineTo(x + w / 2 + 6, feet - 34);
      ctx.closePath();
      ctx.arc(x, top - 8, 15, 0, Math.PI * 2);
    }
  }

  drawReflections(ctx, game) {
    // The water film mirrors both fighters: an elliptical contact shadow
    // (~15% black) at the feet, plus a real mirrored copy of each body
    // squashed to a third and clipped to the ground band at 12% alpha.
    // No flat quads: the old rectangles read as pale plates under the feet.
    for (const f of [game.p1, game.p2]) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
      ctx.beginPath();
      ctx.ellipse(f.x, GROUND_Y + 10, f.width * 0.62, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      if (f.state !== 'down') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, GROUND_Y + 2, 1280, 58);
        ctx.clip();
        ctx.globalAlpha = 0.12;
        ctx.translate(0, GROUND_Y);
        ctx.scale(1, -0.35);
        ctx.translate(0, -GROUND_Y);
        this.bodyPath(ctx, f);
        ctx.fillStyle = f.palette.main;
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  // A fighter lying on the ground after a KO: a body with volume, not a
  // flat bar. The torso is a wedge — deep at the chest, tapering to the
  // hips — the knees stay bent with one foot planted, and one arm is
  // flung out across the salt. The body lies along the knockback
  // direction (away from the winner).
  drawDownFighter(ctx, f, game) {
    const p = f.palette;
    const x = f.x, feet = f.y;
    const fall = f.facing; // faces the winner, so the body fell backwards
    const hx = x + fall * -58; // head end: away from the winner
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#23211e';
    // Bent legs: each leg runs hip to knee to foot, one knee jacked up
    // high, the other folded flat, so the fall reads as a body and not
    // a plank. Boots at the feet.
    const hipX = x + fall * 52;
    const knee1X = hipX + fall * 22, knee1Y = feet - 34;
    const knee2X = hipX + fall * 30, knee2Y = feet - 14;
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(hipX, feet - 14);
    ctx.lineTo(knee1X, knee1Y);
    ctx.lineTo(knee1X + fall * 26, feet - 26);
    ctx.moveTo(hipX, feet - 22);
    ctx.lineTo(knee2X, knee2Y);
    ctx.lineTo(knee2X + fall * 34, feet - 6);
    ctx.stroke();
    ctx.fillStyle = p.dark;
    ctx.fillRect(knee1X + fall * 22, feet - 34, 16, 10);
    ctx.fillRect(knee2X + fall * 30, feet - 14, 16, 10);
    // Torso wedge: chest deep at the head end, tapering down to the hips.
    ctx.fillStyle = p.main;
    ctx.strokeStyle = '#23211e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hipX, feet - 6);
    ctx.lineTo(hx + fall * 10, feet - 40);
    ctx.lineTo(hx + fall * -8, feet - 38);
    ctx.lineTo(hipX - fall * 4, feet - 26);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Belly shading: a darker band along the wedge's lower edge gives
    // the torso a round side instead of a flat face.
    ctx.fillStyle = p.dark;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(hipX, feet - 6);
    ctx.lineTo(hx + fall * 10, feet - 40);
    ctx.lineTo(hx + fall * 4, feet - 28);
    ctx.lineTo(hipX - fall * 4, feet - 14);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    // Head resting on the salt at the far end.
    ctx.fillStyle = p.dark;
    ctx.beginPath(); ctx.arc(hx, feet - 20, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (f.id === 'cinder') {
      ctx.fillStyle = p.trim;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(x + fall * (34 - i * 26), feet - 16, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.fillStyle = p.trim;
      ctx.beginPath();
      ctx.moveTo(hx - 13, feet - 28); ctx.lineTo(hx + 13, feet - 28); ctx.lineTo(hx, feet - 44);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.light;
      ctx.fillRect(x + fall * 8, feet - 28, 16, 12);
      ctx.strokeRect(x + fall * 8, feet - 28, 16, 12);
    }
    // One arm flung out across the salt, elbow bent, hand open on the flat.
    ctx.strokeStyle = p.main;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x - fall * 10, feet - 22);
    ctx.lineTo(x - fall * 34, feet - 38);
    ctx.lineTo(x - fall * 52, feet - 30);
    ctx.stroke();
    ctx.fillStyle = p.dark;
    ctx.beginPath(); ctx.arc(x - fall * 54, feet - 29, 6, 0, Math.PI * 2); ctx.fill();
  }

  drawFighter(ctx, f, game) {
    const p = f.palette;
    const x = f.x, feet = f.y, w = f.width, h = f.height, top = feet - h;
    const dir = f.facing;
    ctx.save();
    // Knocked-down loser lies flat on the salt: a dedicated horizontal
    // pose, not the standing body rotated 90 degrees.
    if (f.state === 'down') {
      this.drawDownFighter(ctx, f, game);
      ctx.restore();
      return;
    }
    // Hit reactions, drawn so they read in a still, not just in code:
    // a heavy-hit lean, a flinch in hitstun (body jerked back, both arms
    // thrown up), a tilted, splayed body while launched, and a crouched
    // guard in blockstun. The lean and the pose stack on a heavy hit.
    let poseRot = 0;
    let poseDrop = 0;
    if (f.state === 'hitstun') poseRot = -dir * 0.16;
    else if (f.state === 'launched') poseRot = -dir * 0.5;
    else if (f.state === 'blockstun') poseDrop = 12;
    if (f.leanFrames > 0) poseRot += -dir * 0.26;
    if (poseRot !== 0 || poseDrop !== 0) {
      ctx.translate(0, poseDrop);
      ctx.translate(x, feet);
      ctx.rotate(poseRot);
      ctx.translate(-x, -feet);
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#23211e';
    ctx.fillStyle = p.main;

    if (f.id === 'cinder') {
      // Squat furnace-keeper: wide low coat, shoulders wider than hips,
      // hem ending above the knees so the legs read.
      ctx.beginPath();
      ctx.moveTo(x - w / 2, feet - 30);
      ctx.lineTo(x - w / 2 - 4, top + 34);
      ctx.lineTo(x - w / 2 + 6, top + 6);
      ctx.lineTo(x + w / 2 - 6, top + 6);
      ctx.lineTo(x + w / 2 + 4, top + 34);
      ctx.lineTo(x + w / 2, feet - 30);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Riveted iron coat: brass rivet dots down the front.
      ctx.fillStyle = p.trim;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.arc(x + dir * 8, top + 26 + i * 24, 4, 0, Math.PI * 2); ctx.fill();
      }
      // Head + furnace vent on the back, leaking orange smoke (trailing shape
      // drawn at the previous frame's position so motion reads in a still).
      ctx.fillStyle = p.dark;
      ctx.fillRect(x - 16, top - 22, 32, 26);
      ctx.strokeRect(x - 16, top - 22, 32, 26);
      ctx.fillStyle = '#ff7a1a';
      ctx.fillRect(x - 4, top - 14, 8, 5);
      // Vent smoke: puffs behind the body, lagging one frame.
      ctx.fillStyle = 'rgba(255, 122, 26, 0.75)';
      for (let i = 0; i < 3; i++) {
        const sx = f.prevX - dir * (26 + i * 16);
        const sy = f.prevY - h - 18 - i * 12;
        ctx.beginPath(); ctx.arc(sx, sy, 9 - i * 2, 0, Math.PI * 2); ctx.fill();
      }
      // Separated legs: two dark legs splayed stance-wide with a clear
      // gap of salt between them, heavy boots planted on the ground.
      ctx.strokeStyle = p.dark;
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(x - 26, feet - 34);
      ctx.lineTo(x - 38, feet - 4);
      ctx.moveTo(x + 26, feet - 34);
      ctx.lineTo(x + 38, feet - 4);
      ctx.stroke();
      ctx.fillStyle = p.dark;
      ctx.fillRect(x - 52, feet - 10, 30, 10);
      ctx.fillRect(x + 22, feet - 10, 30, 10);
      // Coal shovel, gripped: the forward arm reaches from the shoulder
      // to the handle, fist closed around it.
      const hx = x + dir * (w / 2 - 6);
      const gripX = hx + dir * 26, gripY = top + 62;
      ctx.strokeStyle = p.main;
      ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(x + dir * 28, top + 48); ctx.lineTo(gripX, gripY); ctx.stroke();
      ctx.fillStyle = p.dark;
      ctx.beginPath(); ctx.arc(gripX, gripY, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#6b4a2a';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(hx, top + 44); ctx.lineTo(hx + dir * 52, top + 78); ctx.stroke();
      // Filled spade blade: broad steel spade with a pointed tip and a
      // centre ridge, not a thin arrowhead.
      const bx = hx + dir * 52, by = top + 78;
      ctx.fillStyle = '#9aa0a8';
      ctx.strokeStyle = '#23211e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx, by - 16);
      ctx.lineTo(bx + dir * 26, by - 8);
      ctx.lineTo(bx + dir * 34, by + 12);
      ctx.lineTo(bx + dir * 14, by + 30);
      ctx.lineTo(bx, by + 16);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(bx + dir * 6, by - 10); ctx.lineTo(bx + dir * 16, by + 20); ctx.stroke();
      // Block pose: shovel raised across the body.
      if (f.blocking) {
        ctx.strokeStyle = 'rgba(207, 232, 255, 0.9)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x + dir * (w / 2 + 6), top + 8); ctx.lineTo(x + dir * (w / 2 + 6), feet - 8); ctx.stroke();
      }
    } else {
      // Tall kite-runner: tall narrow triangle, coat tails and scarf trailing.
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x - w / 2 - 6, feet - 34);
      ctx.lineTo(x + w / 2 + 6, feet - 34);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Patched canvas coat: chalk-white patches.
      ctx.fillStyle = p.light;
      ctx.fillRect(x - 14, top + 44, 20, 18);
      ctx.fillRect(x + 2, top + 84, 16, 14);
      ctx.strokeRect(x - 14, top + 44, 20, 18);
      // Head + kite cap.
      ctx.fillStyle = p.dark;
      ctx.beginPath(); ctx.arc(x, top - 8, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.trim;
      ctx.beginPath();
      ctx.moveTo(x - 15, top - 14); ctx.lineTo(x + 15, top - 14); ctx.lineTo(x, top - 34);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Scarf trailing behind, drawn from the previous frame's position.
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(f.prevX - dir * 10, f.prevY - h + 26);
      ctx.lineTo(f.prevX - dir * 44, f.prevY - h + 34);
      ctx.lineTo(f.prevX - dir * 70, f.prevY - h + 22);
      ctx.stroke();
      // Separated legs: two dark legs in a running stance with a clear
      // gap of salt between them, light boots on the ground.
      ctx.strokeStyle = p.dark;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(x - 12, feet - 38);
      ctx.lineTo(x - 22, feet - 4);
      ctx.moveTo(x + 12, feet - 38);
      ctx.lineTo(x + 24, feet - 4);
      ctx.stroke();
      ctx.fillStyle = p.light;
      ctx.fillRect(x - 34, feet - 9, 26, 9);
      ctx.fillRect(x + 10, feet - 9, 26, 9);
      // Ribbon-blade of torn sailcloth: the forward arm grips the hilt,
      // the blade is a filled band with a bright honed edge.
      const bx = x + dir * (w / 2 - 4);
      const gripX = bx + dir * 10, gripY = top + 56;
      ctx.strokeStyle = p.main;
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(x + dir * 18, top + 52); ctx.lineTo(gripX, gripY); ctx.stroke();
      ctx.fillStyle = p.dark;
      ctx.beginPath(); ctx.arc(gripX, gripY, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.light;
      ctx.strokeStyle = '#23211e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, top + 48);
      ctx.quadraticCurveTo(bx + dir * 34, top + 52, bx + dir * 62, top + 38);
      ctx.quadraticCurveTo(bx + dir * 34, top + 64, bx, top + 60);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Honed edge: a bright line along the blade's cutting side.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx + dir * 4, top + 49);
      ctx.quadraticCurveTo(bx + dir * 34, top + 53, bx + dir * 58, top + 40);
      ctx.stroke();
      // Block pose: blade held vertical.
      if (f.blocking) {
        ctx.strokeStyle = 'rgba(207, 232, 255, 0.9)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x + dir * (w / 2 + 6), top + 8); ctx.lineTo(x + dir * (w / 2 + 6), feet - 8); ctx.stroke();
      }
    }
    // Reaction extras, drawn after the body so they sit on top of it.
    if (f.state === 'hitstun') {
      // Both arms thrown up, hands open: the flinch reads at a glance.
      ctx.strokeStyle = p.main;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x + dir * 20, top + 46);
      ctx.lineTo(x + dir * 52, top - 6);
      ctx.moveTo(x - dir * 20, top + 46);
      ctx.lineTo(x - dir * 52, top - 2);
      ctx.stroke();
      ctx.fillStyle = p.dark;
      ctx.beginPath(); ctx.arc(x + dir * 54, top - 8, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x - dir * 54, top - 4, 6, 0, Math.PI * 2); ctx.fill();
    } else if (f.state === 'launched') {
      // Limbs splayed wide in the air.
      ctx.strokeStyle = p.main;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x + dir * 16, top + 50);
      ctx.lineTo(x + dir * 58, top + 18);
      ctx.moveTo(x - dir * 16, top + 50);
      ctx.lineTo(x - dir * 58, top + 22);
      ctx.stroke();
    } else if (f.state === 'blockstun') {
      // Guard arc: a pale blue shimmer held in front of the body.
      ctx.strokeStyle = 'rgba(207, 232, 255, 0.95)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(x + dir * (w / 2 + 14), top + 70, 52, -1.2, 1.2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(207, 232, 255, 0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x + dir * (w / 2 + 14), top + 70, 64, -1.0, 1.0);
      ctx.stroke();
    }
    // Warm rim light on the sun side (the sun sits left of the action):
    // a thin ember edge hugging the body's own left outline so the
    // fighters lift off the flat instead of floating a stray line.
    ctx.strokeStyle = 'rgba(255, 205, 130, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (f.id === 'cinder') {
      ctx.moveTo(x - w / 2 + 4, top + 10);
      ctx.lineTo(x - w / 2 - 3, top + 34);
      ctx.lineTo(x - w / 2 - 1, feet - 32);
    } else {
      ctx.moveTo(x - 4, top + 6);
      ctx.lineTo(x - w / 2 - 4, feet - 36);
    }
    ctx.stroke();
    // Hit flash, rim-only: a bright gold rim traced round the body's own
    // outline, and nothing else. No wash over the body at all, so each
    // fighter keeps his core colours in the hit frame — Squall stays
    // teal, Cinder stays iron — and the flash still reads at a glance.
    if (f.flashFrames > 0) {
      const k = f.flashFrames / 6;
      ctx.save();
      this.bodyPath(ctx, f);
      ctx.globalAlpha = 0.95 * k;
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    // No foot-level name chips: the HUD already names both fighters, and
    // a chip under the feet gets clipped by shockwave rings and dust.
    ctx.restore();
  }

  drawProjectiles(ctx, game) {
    for (const pr of game.projectiles) {
      if (pr.landed) {
        // Glowing patch where the ember landed.
        const pulse = 0.5 + 0.3 * Math.sin(pr.life * 0.2);
        ctx.fillStyle = `rgba(255, 140, 40, ${pulse})`;
        ctx.beginPath(); ctx.ellipse(pr.x, GROUND_Y + 6, 55, 14, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255, 210, 63, 0.9)';
        ctx.beginPath(); ctx.ellipse(pr.x, GROUND_Y + 6, 28, 8, 0, 0, Math.PI * 2); ctx.fill();
        // Ignition flames licking up from the patch.
        ctx.fillStyle = 'rgba(255, 122, 26, 0.9)';
        for (const [fx, fh] of [[-16, 22], [0, 30], [16, 20]]) {
          ctx.beginPath();
          ctx.moveTo(pr.x + fx - 7, GROUND_Y);
          ctx.quadraticCurveTo(pr.x + fx, GROUND_Y - fh, pr.x + fx + 7, GROUND_Y);
          ctx.closePath(); ctx.fill();
        }
      } else {
        // Lobbed ember, tripled: a glowing coal with a halo and a 6px trail.
        const halo = ctx.createRadialGradient(pr.x, pr.y, 4, pr.x, pr.y, 46);
        halo.addColorStop(0, 'rgba(255, 170, 60, 0.85)');
        halo.addColorStop(0.5, 'rgba(255, 122, 26, 0.35)');
        halo.addColorStop(1, 'rgba(255, 122, 26, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, 46, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 122, 26, 0.8)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        for (let i = 0; i < pr.trail.length; i++) {
          const [tx, ty] = pr.trail[i];
          if (i === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
        }
        ctx.stroke();
        ctx.fillStyle = '#ff7a1a';
        ctx.beginPath(); ctx.arc(pr.x, pr.y, 33, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#7a2d00';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath(); ctx.arc(pr.x, pr.y, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff3d6';
        ctx.beginPath(); ctx.arc(pr.x - 6, pr.y - 6, 7, 0, Math.PI * 2); ctx.fill();
      }
      // Telegraph, drawn last so it sits on top: a dashed ring on the
      // landing spot while the ember is in the air, fading for a few
      // frames after it ignites. The ring is wider than the fire patch
      // so it stays visible around the flames, and dark ember so it
      // reads against the pale salt instead of washing into it.
      if (!pr.landed || pr.life < 20) {
        const teleA = pr.landed ? 0.7 * (1 - pr.life / 20) : 0.55 + 0.25 * Math.sin(pr.life * 0.3);
        ctx.save();
        ctx.globalAlpha = Math.max(0, teleA);
        ctx.strokeStyle = '#8a3d00';
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.ellipse(pr.landX, GROUND_Y + 6, 68, 14, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
  }

  drawParticles(ctx, game) {
    for (const pt of game.particles) {
      // Dust and geyser salt are soft ellipses at low opacity, not squares:
      // a square reads as debris on the pale flat. Sparks stay square.
      const baseAlpha = pt.alpha !== undefined ? pt.alpha : 1;
      ctx.globalAlpha = Math.max(0, baseAlpha * (pt.life / pt.maxLife));
      ctx.fillStyle = pt.color;
      if (pt.shape === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, pt.size, pt.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Attack VFX arcs are drawn to exactly each move's hitbox length.
  // Nothing draws here once a round has ended: an attack frozen mid-swing
  // would leave its SLAM text and shockwave ring hanging over the KO banner.
  drawAttackFx(ctx, game) {
    if (game.rounds.phase !== 'fight') return;
    for (const f of [game.p1, game.p2]) {
      if (f.state !== 'attack' || !f.attack) continue;
      const m = f.attack;
      const active = f.attackFrame > m.startup && f.attackFrame <= m.startup + m.active;
      const winding = f.attackFrame <= m.startup;
      const cx = f.frontX();
      const cy = f.y - f.height * 0.55;
      ctx.save();
      if (m.id === 'sweep' && (active || winding)) {
        ctx.strokeStyle = m.color;
        ctx.lineWidth = active ? 10 : 4;
        ctx.globalAlpha = active ? 1 : 0.45;
        ctx.beginPath();
        ctx.arc(cx, cy, m.range, f.facing === 1 ? -0.5 : Math.PI - 0.5, f.facing === 1 ? 0.5 : Math.PI + 0.5);
        ctx.stroke();
      } else if (m.id === 'cut' && (active || winding)) {
        ctx.strokeStyle = m.color;
        ctx.lineWidth = active ? 5 : 2;
        ctx.globalAlpha = active ? 1 : 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, m.range, f.facing === 1 ? -1.1 : Math.PI - 1.1, f.facing === 1 ? 0.3 : Math.PI + 0.3);
        ctx.stroke();
        // Blade afterimage.
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(cx - f.facing * 18, cy + 8, m.range * 0.9, f.facing === 1 ? -1.0 : Math.PI - 1.0, f.facing === 1 ? 0.2 : Math.PI + 0.2);
        ctx.stroke();
      } else if (m.id === 'slam' && active) {
        // Expanding shockwave ring, drawn to the slam's range and beyond.
        // The SLAM! banner itself is drawn later, above the fighters and
        // above the hit flash, so a body can never cut it in half.
        const t = (f.attackFrame - m.startup) / m.active;
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 8;
        ctx.globalAlpha = 1 - t * 0.6;
        ctx.beginPath(); ctx.ellipse(cx + f.facing * 20, GROUND_Y, 30 + t * 150, 10 + t * 26, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(cx + f.facing * 20, GROUND_Y, 18 + t * 110, 7 + t * 18, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (m.id === 'updraft' && active) {
        // Vertical spiral of torn salt rising 80px up.
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 4;
        for (let i = 0; i < 5; i++) {
          const yy = cy + 30 - i * 26;
          const rr = 14 + i * 9;
          ctx.globalAlpha = 1 - i * 0.16;
          ctx.beginPath(); ctx.arc(cx + f.facing * 30, yy, rr, i * 0.9, i * 0.9 + 2.2); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (m.id === 'dash' && active) {
        // Motion streak to the dash's full 180px range.
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 6;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.moveTo(f.x - f.facing * 150, cy);
        ctx.lineTo(f.x + f.facing * 20, cy);
        ctx.stroke();
        // Three ghost silhouettes behind the runner.
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = f.palette.main;
        for (const g of f.ghosts) {
          ctx.fillRect(g.x - f.width / 2, g.y - f.height, f.width, f.height);
        }
        ctx.globalAlpha = 1;
      } else if (m.id === 'throw' && active) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(cx + f.facing * 20, cy, 26, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 22px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('THROW!', cx + f.facing * 30, cy - 46);
      }
      ctx.restore();
    }
  }

  drawHud(ctx, game) {
    // No HUD on the menu screens: the gauges and timer would sit behind
    // the select title and the controls panel. The win screen keeps it —
    // the final bars and pips are the match result.
    if (game.state === 'select' || game.state === 'controls') return;
    // Segmented iron pressure gauges with rivets.
    this.drawGauge(ctx, game, 48, 28, 472, 36, game.p1.hp, COMBAT.maxHp, '#ff7a1a', false, game.p1);
    this.drawGauge(ctx, game, 1280 - 48 - 472, 28, 472, 36, game.p2.hp, COMBAT.maxHp, '#2ec4b6', true, game.p2);
    // Timer + round pips, centred x=640.
    ctx.fillStyle = '#23211e';
    ctx.beginPath(); ctx.arc(640, 46, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d8c9a3';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(game.rounds.timeLeft()), 640, 47);
    ctx.textBaseline = 'alphabetic';
    // Round pips: one dot per round won, under the timer.
    for (let i = 0; i < COMBAT.roundsToWin; i++) {
      ctx.fillStyle = i < game.p1.wins ? '#ff7a1a' : '#8a7f66';
      ctx.beginPath(); ctx.arc(600 - i * 20, 84, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#23211e'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = i < game.p2.wins ? '#2ec4b6' : '#8a7f66';
      ctx.beginPath(); ctx.arc(680 + i * 20, 84, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#23211e'; ctx.lineWidth = 2; ctx.stroke();
    }
    // Fighter names above the gauges. On the night stage the sky is dark,
    // so the names go light; on the dusk flat they stay dark.
    ctx.fillStyle = game.stage === 1 ? '#f4f1e6' : '#23211e';
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('P1  CINDER', 48, 20);
    ctx.textAlign = 'right';
    ctx.fillText('SQUALL  P2', 1232, 20);
    ctx.textAlign = 'center';
    // Combo counters, bottom corners on the empty salt: never over the
    // bars, the timer or the exchange. Only shown at two hits or more.
    this.drawCombo(ctx, game, game.p1, 48, 'left');
    this.drawCombo(ctx, game, game.p2, 1232, 'right');
    // Stage name, bottom centre, small and dark on the salt.
    ctx.fillStyle = 'rgba(35, 33, 30, 0.65)';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(game.stage === 0 ? 'STAGE — DUSK FLAT' : 'STAGE — SLUICE GATES', 640, 700);
    ctx.textAlign = 'left';
  }

  // A combo counter in the fighter's own colour with a dark outline, so
  // it holds against the pale salt at thumbnail size.
  drawCombo(ctx, game, fighter, x, align) {
    const c = game.combo && game.combo[fighter.id];
    if (!c || c.count < 2) return;
    ctx.save();
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#23211e';
    ctx.strokeText(`x${c.count} COMBO`, x, 700);
    ctx.fillStyle = fighter.id === 'cinder' ? '#ff7a1a' : '#2ec4b6';
    ctx.fillText(`x${c.count} COMBO`, x, 700);
    ctx.restore();
  }

  drawGauge(ctx, game, x, y, w, h, hp, maxHp, color, mirrored, fighter) {
    // Iron frame.
    ctx.fillStyle = '#3a3f44';
    ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
    ctx.strokeStyle = '#23211e';
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
    // Segments: twelve per gauge, lit in proportion to the HP number, so
    // the bar and the number always agree (78 HP lights 9 of 12, not 10).
    const segments = 12;
    const lit = hp <= 0 ? 0 : Math.max(1, Math.floor((hp / maxHp) * segments));
    const segW = w / segments;
    for (let i = 0; i < segments; i++) {
      const filled = i < lit;
      const sx = mirrored ? x + w - (i + 1) * segW : x + i * segW;
      ctx.fillStyle = filled ? color : '#57534a';
      ctx.fillRect(sx + 2, y + 2, segW - 4, h - 4);
    }
    // Rivets at the corners.
    ctx.fillStyle = '#d8c9a3';
    for (const [rx, ry] of [[x - 4, y - 4], [x + w + 4, y - 4], [x - 4, y + h + 4], [x + w + 4, y + h + 4]]) {
      ctx.beginPath(); ctx.arc(rx, ry, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    // HP number at the gauge's outer end. Light on the night stage, dark
    // on the dusk flat — it sits on the sky either way.
    ctx.fillStyle = game.stage === 1 ? '#f4f1e6' : '#23211e';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = mirrored ? 'right' : 'left';
    ctx.fillText(String(hp), mirrored ? x + w : x, y + h + 20);
    ctx.textAlign = 'center';
  }

  drawOverlays(ctx, game) {
    const phase = game.rounds.phase;
    ctx.textAlign = 'center';
    if (game.state === 'select') {
      this.drawSelect(ctx, game);
      ctx.textAlign = 'left';
      return;
    }
    if (game.state === 'controls') {
      this.drawControls(ctx, game);
      ctx.textAlign = 'left';
      return;
    }
    if (game.state === 'title') {
      ctx.fillStyle = 'rgba(35, 33, 30, 0.55)';
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = '#fff3d6';
      ctx.font = 'bold 96px monospace';
      ctx.fillText('SALTWORK', 640, 250);
      ctx.font = 'bold 26px monospace';
      ctx.fillStyle = '#ffb347';
      ctx.fillText('A TWO-PLAYER DUEL ON THE SALT FLAT', 640, 300);
      ctx.fillStyle = '#f4f1e6';
      ctx.font = '20px monospace';
      ctx.fillText('CINDER — WASD move · F sweep · G lob · H slam · R throw', 640, 380);
      ctx.fillText('SQUALL — arrows move · , cut · . dash · / updraft · ; throw', 640, 412);
      ctx.fillText('Hold back to block (20% chip) · Best of three · 60 seconds', 640, 444);
      ctx.fillText('N switches stage · click the drifting spark for a salt geyser', 640, 476);
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(game.stage === 0 ? 'STAGE: DUSK FLAT' : 'STAGE: SLUICE GATES', 640, 508);
      ctx.fillStyle = '#f4f1e6';
      ctx.font = '20px monospace';
      ctx.fillText('C — CONTROLS (REBIND KEYS) · N — SWITCH STAGE', 640, 540);
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(game.blinkOn ? 'CLICK OR PRESS ANY KEY — CHOOSE YOUR FIGHTER' : '', 640, 580);
    } else if (phase === 'intro' && game.state !== 'win') {
      ctx.fillStyle = 'rgba(35, 33, 30, 0.45)';
      ctx.fillRect(0, 300, 1280, 90);
      ctx.fillStyle = '#fff3d6';
      ctx.font = 'bold 52px monospace';
      ctx.fillText(`ROUND ${game.rounds.round}`, 640, 345);
      ctx.font = 'bold 26px monospace';
      ctx.fillStyle = '#ffb347';
      ctx.fillText('FIGHT!', 640, 380);
    } else if (phase === 'roundEnd' && game.state !== 'win') {
      const winner = game.rounds.roundWinner;
      if (winner) {
        // No banner bar behind the text: the headline and the K.O. line
        // sit straight on the stage, each with a dark outline so it
        // holds against sky and salt alike — the orange headline would
        // sink into the dusk horizon without one.
        ctx.font = 'bold 56px monospace';
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#23211e';
        ctx.strokeText(`${winner.name} WINS THE ROUND`, 640, 330);
        ctx.fillStyle = winner.id === 'cinder' ? '#ff7a1a' : '#2ec4b6';
        ctx.fillText(`${winner.name} WINS THE ROUND`, 640, 330);
        ctx.font = '22px monospace';
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#23211e';
        ctx.strokeText(game.rounds.roundEndReason, 640, 366);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(game.rounds.roundEndReason, 640, 366);
      }
    } else if (game.state === 'win') {
      const winner = game.rounds.matchWinner;
      ctx.fillStyle = 'rgba(35, 33, 30, 0.62)';
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = winner.id === 'cinder' ? '#ff7a1a' : '#2ec4b6';
      ctx.font = 'bold 72px monospace';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#23211e';
      ctx.strokeText(`${winner.name} WINS THE DUEL`, 640, 300);
      ctx.fillText(`${winner.name} WINS THE DUEL`, 640, 300);
      ctx.fillStyle = '#f4f1e6';
      ctx.font = '24px monospace';
      ctx.fillText(`${game.p1.wins} — ${game.p2.wins}  ·  ${game.rounds.roundEndReason || 'best of three'}`, 640, 352);
      ctx.fillStyle = '#fff3d6';
      ctx.font = '20px monospace';
      ctx.fillText('the salt keeps the score', 640, 388);
      // Two working buttons: rematch with the same fighters, or back to
      // character select. Click zones are recorded for the click handler.
      game.uiRects.rematchBtn = { x: 390, y: 440, w: 220, h: 64 };
      game.uiRects.selectBtn = { x: 670, y: 440, w: 220, h: 64 };
      this.drawButton(ctx, game.uiRects.rematchBtn, 'REMATCH  (R)', '#ff7a1a');
      this.drawButton(ctx, game.uiRects.selectBtn, 'SELECT  (B)', '#2ec4b6');
    }
    ctx.textAlign = 'left';
  }

  // A labelled button: filled block, dark outline, centred bold text.
  drawButton(ctx, box, label, color) {
    ctx.fillStyle = color;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = '#23211e';
    ctx.lineWidth = 3;
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = '#23211e';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, box.x + box.w / 2, box.y + box.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }

  // A fighter portrait for the select cards: the same silhouette and
  // colours as the in-fight body, drawn large enough to tell apart.
  drawSelectPortrait(ctx, id, cx, cy, s) {
    const p = id === 'cinder'
      ? { main: '#4a4f55', dark: '#2b2e33', trim: '#d8a24a', light: '#ff7a1a' }
      : { main: '#2e7f7a', dark: '#1e4f4c', trim: '#2ec4b6', light: '#f4f1e6' };
    ctx.save();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#23211e';
    if (id === 'cinder') {
      ctx.fillStyle = p.main;
      ctx.beginPath();
      ctx.moveTo(cx - 55 * s, cy + 70 * s);
      ctx.lineTo(cx - 59 * s, cy - 16 * s);
      ctx.lineTo(cx - 49 * s, cy - 44 * s);
      ctx.lineTo(cx + 49 * s, cy - 44 * s);
      ctx.lineTo(cx + 59 * s, cy - 16 * s);
      ctx.lineTo(cx + 55 * s, cy + 70 * s);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.trim;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.arc(cx + 8 * s, cy - 24 * s + i * 24 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = p.dark;
      ctx.fillRect(cx - 16 * s, cy - 72 * s, 32 * s, 26 * s);
      ctx.strokeRect(cx - 16 * s, cy - 72 * s, 32 * s, 26 * s);
      ctx.fillStyle = '#ff7a1a';
      ctx.fillRect(cx - 4 * s, cy - 64 * s, 8 * s, 5 * s);
      ctx.strokeStyle = '#6b4a2a';
      ctx.lineWidth = 6 * s;
      ctx.beginPath(); ctx.moveTo(cx + 40 * s, cy - 6 * s); ctx.lineTo(cx + 92 * s, cy + 28 * s); ctx.stroke();
      ctx.fillStyle = '#9aa0a8';
      ctx.strokeStyle = '#23211e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + 92 * s, cy + 12 * s);
      ctx.lineTo(cx + 118 * s, cy + 20 * s);
      ctx.lineTo(cx + 126 * s, cy + 40 * s);
      ctx.lineTo(cx + 106 * s, cy + 58 * s);
      ctx.lineTo(cx + 92 * s, cy + 44 * s);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = p.main;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 78 * s);
      ctx.lineTo(cx - 41 * s, cy + 66 * s);
      ctx.lineTo(cx + 41 * s, cy + 66 * s);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.light;
      ctx.fillRect(cx - 14 * s, cy - 34 * s, 20 * s, 18 * s);
      ctx.strokeRect(cx - 14 * s, cy - 34 * s, 20 * s, 18 * s);
      ctx.fillStyle = p.dark;
      ctx.beginPath(); ctx.arc(cx, cy - 86 * s, 15 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = p.trim;
      ctx.beginPath();
      ctx.moveTo(cx - 15 * s, cy - 92 * s); ctx.lineTo(cx + 15 * s, cy - 92 * s); ctx.lineTo(cx, cy - 112 * s);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 7 * s;
      ctx.beginPath();
      ctx.moveTo(cx - 10 * s, cy - 52 * s);
      ctx.lineTo(cx - 44 * s, cy - 44 * s);
      ctx.lineTo(cx - 70 * s, cy - 56 * s);
      ctx.stroke();
      ctx.fillStyle = p.light;
      ctx.strokeStyle = '#23211e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + 30 * s, cy - 30 * s);
      ctx.quadraticCurveTo(cx + 64 * s, cy - 26 * s, cx + 92 * s, cy - 40 * s);
      ctx.quadraticCurveTo(cx + 64 * s, cy - 14 * s, cx + 30 * s, cy - 18 * s);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // Character select: two portrait cards with names, taglines and the
  // three-move list with live key labels, plus FIGHT and CONTROLS.
  drawSelect(ctx, game) {
    ctx.fillStyle = 'rgba(35, 33, 30, 0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#fff3d6';
    ctx.font = 'bold 52px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CHOOSE YOUR FIGHTER', 640, 96);
    ctx.fillStyle = '#ffb347';
    ctx.font = '20px monospace';
    ctx.fillText('P1 PICKS — P2 TAKES THE OTHER FIGHTER', 640, 128);
    const cards = [
      { id: 'cinder', x: 180, label: 'P1' },
      { id: 'squall', x: 700, label: 'P2' },
    ];
    game.uiRects.cinderCard = { x: 180, y: 150, w: 400, h: 400 };
    game.uiRects.squallCard = { x: 700, y: 150, w: 400, h: 400 };
    for (const card of cards) {
      const picked = game.select.p1 === card.id;
      const other = game.select.p2 === card.id;
      ctx.fillStyle = '#2b2e33';
      ctx.fillRect(card.x, 150, 400, 400);
      ctx.strokeStyle = picked ? '#ffd23f' : '#8a7f66';
      ctx.lineWidth = picked ? 5 : 3;
      ctx.strokeRect(card.x, 150, 400, 400);
      this.drawSelectPortrait(ctx, card.id, card.x + 200, 270, 0.85);
      const def = FIGHTER_DEFS[card.id];
      ctx.fillStyle = picked ? '#ffd23f' : '#f4f1e6';
      ctx.font = 'bold 36px monospace';
      ctx.fillText(def.name, card.x + 200, 420);
      ctx.fillStyle = '#ffb347';
      ctx.font = '18px monospace';
      ctx.fillText(def.tag, card.x + 200, 444);
      // The three-move list with the keys that fire them right now.
      const moves = MOVE_TABLE[card.id];
      const order = card.id === 'cinder' ? ['sweep', 'lob', 'slam'] : ['cut', 'dash', 'updraft'];
      ctx.fillStyle = '#f4f1e6';
      ctx.font = '19px monospace';
      ctx.textAlign = 'left';
      let my = 470;
      for (const mid of order) {
        const m = moves[mid];
        ctx.fillText(`${keyLabel(game.moveKey(card.id, mid))}  ${m.name}`, card.x + 36, my);
        my += 24;
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = '#8a7f66';
      ctx.font = '16px monospace';
      ctx.fillText(picked ? '★ P1 — YOUR FIGHTER' : (other ? 'P2 — THE RIVAL' : ''), card.x + 200, 544);
    }
    game.uiRects.fightBtn = { x: 440, y: 580, w: 220, h: 60 };
    game.uiRects.controlsBtn = { x: 700, y: 580, w: 220, h: 60 };
    this.drawButton(ctx, game.uiRects.fightBtn, 'FIGHT!  (ENTER)', '#ff7a1a');
    this.drawButton(ctx, game.uiRects.controlsBtn, 'CONTROLS  (C)', '#2ec4b6');
    ctx.fillStyle = '#f4f1e6';
    ctx.font = '18px monospace';
    ctx.fillText('A / D OR ← / → TO PICK · CLICK A CARD TO CHOOSE · ESC FOR TITLE', 640, 680);
    ctx.textAlign = 'left';
  }

  // Controls screen: every binding as a row; click one, then press a key.
  drawControls(ctx, game) {
    ctx.fillStyle = 'rgba(35, 33, 30, 0.72)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#fff3d6';
    ctx.font = 'bold 44px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CONTROLS', 640, 84);
    ctx.fillStyle = '#ffb347';
    ctx.font = '20px monospace';
    ctx.fillText(game.controls.listening
      ? 'PRESS A KEY FOR THE HIGHLIGHTED BINDING — ESC CANCELS'
      : 'CLICK A BINDING, THEN PRESS ITS NEW KEY', 640, 118);
    const rows = [];
    const cols = [
      { player: 'cinder', x: 180, title: 'CINDER — P1' },
      { player: 'squall', x: 700, title: 'SQUALL — P2' },
    ];
    const actions = [
      ['left', 'MOVE LEFT'], ['right', 'MOVE RIGHT'], ['jump', 'JUMP'],
    ];
    for (const col of cols) {
      ctx.fillStyle = col.player === 'cinder' ? '#ff7a1a' : '#2ec4b6';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(col.title, col.x + 200, 158);
      const list = actions.slice();
      const order = col.player === 'cinder' ? ['sweep', 'lob', 'slam'] : ['cut', 'dash', 'updraft'];
      for (const mid of order) list.push([mid, MOVE_TABLE[col.player][mid].name.toUpperCase()]);
      list.push(['throw', 'SALT THROW']);
      let ry = 180;
      for (const [action, label] of list) {
        const box = { x: col.x, y: ry, w: 400, h: 44, player: col.player, action };
        rows.push(box);
        const listening = game.controls.listening
          && game.controls.listening.player === col.player
          && game.controls.listening.action === action;
        ctx.fillStyle = listening ? '#ffd23f' : '#3a3f44';
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.strokeStyle = listening ? '#23211e' : '#8a7f66';
        ctx.lineWidth = listening ? 4 : 2;
        ctx.strokeRect(box.x, box.y, box.w, box.h);
        ctx.fillStyle = listening ? '#23211e' : '#f4f1e6';
        ctx.font = '19px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(label, box.x + 16, box.y + 29);
        ctx.textAlign = 'right';
        ctx.font = 'bold 20px monospace';
        ctx.fillText(listening ? 'PRESS A KEY…' : keyLabel(game.bindings[col.player][action]), box.x + box.w - 16, box.y + 29);
        ctx.textAlign = 'center';
        ry += 54;
      }
    }
    game.uiRects.bindingRows = rows;
    game.uiRects.controlsBack = { x: 530, y: 626, w: 220, h: 54 };
    this.drawButton(ctx, game.uiRects.controlsBack, 'BACK  (ESC)', '#d8c9a3');
    ctx.textAlign = 'left';
  }
}
