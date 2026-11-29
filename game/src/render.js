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
      let y = 566 + rnd() * 130;
      const pts = [[x, y]];
      for (let s = 0; s < 4; s++) { x += (rnd() - 0.5) * 90; y += rnd() * 26; pts.push([x, y]); }
      cracks.push(pts);
    }
    return cracks;
  }

  render(game) {
    const ctx = this.ctx;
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
    this.drawHud(ctx, game);
    this.drawOverlays(ctx, game);
    ctx.restore();
    // White flash (Furnace Slam) sits above the world, under the HUD text.
    if (game.flash > 0.01) {
      ctx.fillStyle = `rgba(255,255,240,${Math.min(0.85, game.flash)})`;
      ctx.fillRect(0, 0, 1280, 720);
      this.drawHud(ctx, game);
      this.drawOverlays(ctx, game);
    }
  }

  drawStage(ctx, game) {
    // Dusk sky: mauve to ember at the horizon (lower third, y ~ 480).
    const sky = ctx.createLinearGradient(0, 0, 0, 480);
    sky.addColorStop(0, '#3d3a52');
    sky.addColorStop(0.55, '#8a5a52');
    sky.addColorStop(1, '#e08a4c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, 480);
    // Low sun, half-sunk.
    ctx.fillStyle = '#ffcf8a';
    ctx.beginPath(); ctx.arc(640, 470, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(640, 470, 40, 0, Math.PI * 2); ctx.fill();
    // Distant drain towers, desaturated graphite silhouettes.
    ctx.fillStyle = '#4a4552';
    for (const [x, w, h] of [[120, 26, 120], [180, 18, 90], [1050, 30, 140], [1120, 20, 100]]) {
      ctx.fillRect(x, 480 - h, w, h);
      ctx.fillRect(x - 6, 480 - h - 14, w + 12, 14);
    }
    // Salt flat: ivory with a thin water film sheen.
    const flat = ctx.createLinearGradient(0, 480, 0, 720);
    flat.addColorStop(0, '#e8e0cc');
    flat.addColorStop(0.35, '#ddd3ba');
    flat.addColorStop(1, '#c9bda0');
    ctx.fillStyle = flat;
    ctx.fillRect(0, 480, 1280, 240);
    // Ground line.
    ctx.strokeStyle = '#8a7f66';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, GROUND_Y); ctx.lineTo(1280, GROUND_Y); ctx.stroke();
    // Cracks.
    ctx.strokeStyle = 'rgba(122, 106, 82, 0.55)';
    ctx.lineWidth = 2;
    for (const pts of this.cracks) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }
    // Water film band just above the ground line.
    ctx.fillStyle = 'rgba(255, 244, 214, 0.25)';
    ctx.fillRect(0, 540, 1280, 22);
  }

  drawReflections(ctx, game) {
    // The water film mirrors both fighters, squashed and faint.
    ctx.save();
    ctx.globalAlpha = 0.16;
    for (const f of [game.p1, game.p2]) {
      const w = f.width * 0.9, h = f.height * 0.34;
      ctx.fillStyle = f.palette.main;
      ctx.fillRect(f.x - w / 2, GROUND_Y + 4, w, h);
      ctx.fillStyle = f.palette.trim;
      ctx.fillRect(f.x - w / 2, GROUND_Y + 4 + h * 0.5, w, 4);
    }
    ctx.restore();
  }

  drawFighter(ctx, f, game) {
    const p = f.palette;
    const x = f.x, feet = f.y, w = f.width, h = f.height, top = feet - h;
    const dir = f.facing;
    ctx.save();
    // Knocked-down loser lies flat.
    if (f.state === 'down') {
      ctx.translate(x, feet);
      ctx.rotate(dir * Math.PI / 2 * 0.92);
      ctx.translate(-x, -feet);
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#23211e';
    ctx.fillStyle = p.main;

    if (f.id === 'cinder') {
      // Squat furnace-keeper: wide low rectangle, shoulders wider than hips.
      ctx.beginPath();
      ctx.moveTo(x - w / 2, feet);
      ctx.lineTo(x - w / 2 - 4, top + 34);
      ctx.lineTo(x - w / 2 + 6, top + 6);
      ctx.lineTo(x + w / 2 - 6, top + 6);
      ctx.lineTo(x + w / 2 + 4, top + 34);
      ctx.lineTo(x + w / 2, feet);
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
      // Short legs.
      ctx.fillStyle = p.dark;
      ctx.fillRect(x - 34, feet - 22, 24, 22);
      ctx.fillRect(x + 10, feet - 22, 24, 22);
      // Coal shovel: handle + blade reaching forward.
      const hx = x + dir * (w / 2 - 6);
      ctx.strokeStyle = '#6b4a2a';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(hx, top + 44); ctx.lineTo(hx + dir * 52, top + 78); ctx.stroke();
      ctx.fillStyle = '#8a8f96';
      ctx.beginPath();
      ctx.moveTo(hx + dir * 52, top + 66);
      ctx.lineTo(hx + dir * 78, top + 84);
      ctx.lineTo(hx + dir * 52, top + 96);
      ctx.closePath(); ctx.fill(); ctx.stroke();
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
      ctx.lineTo(x - w / 2 - 6, feet);
      ctx.lineTo(x + w / 2 + 6, feet);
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
      // Ribbon-blade of torn sailcloth, thin and forward.
      const bx = x + dir * (w / 2 - 4);
      ctx.strokeStyle = p.light;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bx, top + 52);
      ctx.quadraticCurveTo(bx + dir * 34, top + 62, bx + dir * 62, top + 44);
      ctx.stroke();
      // Block pose: blade held vertical.
      if (f.blocking) {
        ctx.strokeStyle = 'rgba(207, 232, 255, 0.9)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x + dir * (w / 2 + 6), top + 8); ctx.lineTo(x + dir * (w / 2 + 6), feet - 8); ctx.stroke();
      }
    }
    // White hit flash over the body, fading with its remaining frames.
    if (f.flashFrames > 0) {
      ctx.globalAlpha = 0.65 * (f.flashFrames / 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - w / 2 - 4, top - 24, w + 8, h + 24);
      ctx.globalAlpha = 1;
    }
    // Name tag under the fighter.
    ctx.fillStyle = '#23211e';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(f.name, x, feet + 24);
    ctx.restore();
  }

  drawProjectiles(ctx, game) {
    for (const pr of game.projectiles) {
      if (pr.landed) {
        // Glowing patch where the ember landed.
        const pulse = 0.5 + 0.3 * Math.sin(pr.life * 0.2);
        ctx.fillStyle = `rgba(255, 140, 40, ${pulse})`;
        ctx.beginPath(); ctx.ellipse(pr.x, GROUND_Y + 6, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255, 210, 63, 0.9)';
        ctx.beginPath(); ctx.ellipse(pr.x, GROUND_Y + 6, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        // Lobbed ember: glowing arc trail behind the flying coal.
        ctx.strokeStyle = 'rgba(255, 122, 26, 0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < pr.trail.length; i++) {
          const [tx, ty] = pr.trail[i];
          if (i === 0) ctx.moveTo(tx, ty); else ctx.lineTo(tx, ty);
        }
        ctx.stroke();
        ctx.fillStyle = '#ff7a1a';
        ctx.beginPath(); ctx.arc(pr.x, pr.y, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath(); ctx.arc(pr.x, pr.y, 6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawParticles(ctx, game) {
    for (const pt of game.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  // Attack VFX arcs are drawn to exactly each move's hitbox length.
  drawAttackFx(ctx, game) {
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
        const t = (f.attackFrame - m.startup) / m.active;
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 8;
        ctx.globalAlpha = 1 - t * 0.6;
        ctx.beginPath(); ctx.ellipse(cx + f.facing * 20, GROUND_Y, 30 + t * 150, 10 + t * 26, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(cx + f.facing * 20, GROUND_Y, 18 + t * 110, 7 + t * 18, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#ff7a1a';
        ctx.font = 'bold 26px monospace';
        ctx.textAlign = 'center';
        ctx.globalAlpha = 1;
        ctx.fillText('SLAM!', cx + f.facing * 60, cy - 60);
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
    // Segmented iron pressure gauges with rivets.
    this.drawGauge(ctx, 48, 28, 472, 36, game.p1.hp, COMBAT.maxHp, '#ff7a1a', false, game.p1);
    this.drawGauge(ctx, 1280 - 48 - 472, 28, 472, 36, game.p2.hp, COMBAT.maxHp, '#2ec4b6', true, game.p2);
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
      ctx.beginPath(); ctx.arc(600 - i * 18, 84, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i < game.p2.wins ? '#2ec4b6' : '#8a7f66';
      ctx.beginPath(); ctx.arc(680 + i * 18, 84, 7, 0, Math.PI * 2); ctx.fill();
    }
    // Fighter names above the gauges.
    ctx.fillStyle = '#23211e';
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('P1  CINDER', 48, 20);
    ctx.textAlign = 'right';
    ctx.fillText('SQUALL  P2', 1232, 20);
    ctx.textAlign = 'center';
  }

  drawGauge(ctx, x, y, w, h, hp, maxHp, color, mirrored, fighter) {
    // Iron frame.
    ctx.fillStyle = '#3a3f44';
    ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
    ctx.strokeStyle = '#23211e';
    ctx.lineWidth = 3;
    ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
    // Segments: one per 10 HP.
    const segments = maxHp / 10;
    const segW = w / segments;
    for (let i = 0; i < segments; i++) {
      const filled = hp > i * 10;
      const sx = mirrored ? x + w - (i + 1) * segW : x + i * segW;
      ctx.fillStyle = filled ? color : '#57534a';
      ctx.fillRect(sx + 2, y + 2, segW - 4, h - 4);
    }
    // Rivets at the corners.
    ctx.fillStyle = '#d8c9a3';
    for (const [rx, ry] of [[x - 4, y - 4], [x + w + 4, y - 4], [x - 4, y + h + 4], [x + w + 4, y + h + 4]]) {
      ctx.beginPath(); ctx.arc(rx, ry, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    // HP number at the gauge's outer end.
    ctx.fillStyle = '#23211e';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = mirrored ? 'right' : 'left';
    ctx.fillText(String(hp), mirrored ? x + w : x, y + h + 20);
    ctx.textAlign = 'center';
  }

  drawOverlays(ctx, game) {
    const phase = game.rounds.phase;
    ctx.textAlign = 'center';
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
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(game.blinkOn ? 'CLICK OR PRESS ANY KEY TO START' : '', 640, 520);
    } else if (phase === 'intro') {
      ctx.fillStyle = 'rgba(35, 33, 30, 0.45)';
      ctx.fillRect(0, 300, 1280, 90);
      ctx.fillStyle = '#fff3d6';
      ctx.font = 'bold 52px monospace';
      ctx.fillText(`ROUND ${game.rounds.round}`, 640, 345);
      ctx.font = 'bold 26px monospace';
      ctx.fillStyle = '#ffb347';
      ctx.fillText('FIGHT!', 640, 380);
    } else if (phase === 'roundEnd') {
      const winner = game.rounds.roundWinner;
      if (winner) {
        ctx.fillStyle = 'rgba(35, 33, 30, 0.5)';
        ctx.fillRect(0, 270, 1280, 110);
        ctx.fillStyle = winner.id === 'cinder' ? '#ff7a1a' : '#2ec4b6';
        ctx.font = 'bold 56px monospace';
        ctx.fillText(`${winner.name} WINS THE ROUND`, 640, 330);
        ctx.fillStyle = '#f4f1e6';
        ctx.font = '22px monospace';
        ctx.fillText(game.rounds.roundEndReason, 640, 366);
      }
    } else if (game.state === 'win') {
      const winner = game.rounds.matchWinner;
      ctx.fillStyle = 'rgba(35, 33, 30, 0.62)';
      ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = winner.id === 'cinder' ? '#ff7a1a' : '#2ec4b6';
      ctx.font = 'bold 72px monospace';
      ctx.fillText(`${winner.name} WINS THE DUEL`, 640, 320);
      ctx.fillStyle = '#f4f1e6';
      ctx.font = '24px monospace';
      ctx.fillText(`${game.p1.wins} — ${game.p2.wins}  ·  the salt keeps the score`, 640, 380);
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(game.blinkOn ? 'PRESS R TO FIGHT AGAIN' : '', 640, 450);
    }
    ctx.textAlign = 'left';
  }
}
