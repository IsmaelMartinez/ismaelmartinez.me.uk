/**
 * Tank Duel — Scorched Earth style artillery game.
 *
 * Pure game rules live in terrain.ts / physics.ts / ai.ts / weapons.ts, and the
 * match itself — rounds, turns, when a round ends, when the match ends, how the
 * ledger is fed — in the DOM-free match.ts. This module owns DOM wiring,
 * presentation and canvas rendering: it drives the match, draws whatever it
 * says, and turns its events into floaters, sound, shake and overlays. It
 * expects the markup defined in src/pages/[lang]/fun/tanks.astro.
 *
 * What the battlefield looks like is scene.ts (with backdrops.ts and soil.ts
 * behind it); the tanks, shells and blasts are art.ts.
 */
import {
  createGameLoop,
  initScoreboard,
  setupHiDpiCanvas,
  createGameAudio,
  wireSoundToggles,
  createEffects,
  drawBlast,
  createToaster,
  clamp,
  hash01,
  mountCabinet,
  listenUntilSwap
} from '../engine';
import { TANKS_MUSIC, STINGER_SECONDS, INTRO_BEATS, BASE_TEMPO } from './music';
import { markDone } from '../engine/progress';
import type { ArenaType } from './terrain';
import { submitsToBoard, type TankMode } from './scoring';
import type { Difficulty } from './ai';
import { flightLine } from './physics';
import { WEAPONS, WEAPON_IDS, type WeaponId } from './weapons';
import { SOILS } from './soil';
import { createScene } from './scene';
import {
  BLAST_TIME,
  PLUME_TIME,
  drawAim,
  straightLine,
  drawAloft,
  drawEmbers,
  drawGlare,
  drawMuzzle,
  drawPlate,
  drawPlume,
  drawShell,
  drawTank,
  drawTrail,
  drawWind,
  label,
  loadTanks
} from './art';
import { createDuelPanel, type DuelWords } from './duel/panel';
import { layGun, matchOver as decided, moveOf, openMatch, replay, spent, theirMoves, type Move } from './duel/moves';
import type { Duel } from './duel/link';
import {
  createMatch,
  resetMatch,
  rollTerrain,
  startRound,
  tickMatch,
  fire,
  isHumanTurn,
  barrelTip,
  WIDTH,
  HEIGHT,
  TANK_H,
  WINS_PER_MATCH,
  type Award,
  type MatchEvent
} from './match';

const SKY_MARGIN = 20; // backdrop overdraw so screen shake never shows an edge
/** Colour of the "+NN" award floaters, kept clear of the red damage popups. */
const AWARD_COLOR = '#ffd23f';
const LOSS_COLOR = '#ff6d63';
/** Each side's paint, light enough to read on the sky. */
const NAME_COLORS = ['#8cc4ff', '#ff9aa0'];
/** Seconds a barrel takes to run back out after firing. */
const RECOIL_TIME = 0.35;
/** Seconds a friend's gun is seen laid before it fires, on a match from two devices. */
const LAY_TIME = 0.8;
/** Seconds the last blast and what it paid are watched before the round's card covers them. */
const CARD_WAIT = 1.2;
/** Seconds between one award and the next when a round pays several at once. */
const AWARD_GAP = 0.25;
/** A card opens under a hand still on the trigger, so its button is deaf this long. */
const CARD_SETTLE_MS = 400;

export function initTanksGame(): void {
  const mounted = mountCabinet('tanks-root');
  if (!mounted) return;
  loadTanks();
  const { root, canvas, ctx, el } = mounted;
  const startOverlay = el('start-overlay');
  const roundOverlay = el('round-overlay');
  const roundEmoji = el('round-emoji');
  const roundMessage = el('round-message');
  const matchScoreEl = el('match-score');
  const nextRoundBtn = el('next-round-btn') as HTMLButtonElement;
  const playAgainBtn = el('play-again-btn') as HTMLButtonElement;
  const endMatchBtn = el('end-match-btn') as HTMLButtonElement;
  const vsCpuBtn = el('vs-cpu-btn') as HTMLButtonElement;
  const twoPlayerBtn = el('two-player-btn') as HTMLButtonElement;
  const duelBtn = el('duel-btn') as HTMLButtonElement;
  const angleSlider = el('angle-slider') as HTMLInputElement;
  const powerSlider = el('power-slider') as HTMLInputElement;
  const angleValue = el('angle-value');
  const powerValue = el('power-value');
  const fireBtn = el('fire-btn') as HTMLButtonElement;
  const p1Label = el('p1-label');
  const p2Label = el('p2-label');
  const p1Wins = el('p1-wins');
  const p2Wins = el('p2-wins');
  const scoreEl = el('score');
  const score2Item = el('score2-item');
  const score2El = el('score2');
  const bestItem = el('best-item');
  const bestEl = el('best');
  const localScoresEl = el('local-scores');
  const localP1El = el('local-p1');
  const localP2El = el('local-p2');
  const weaponNote = el('weapon-note');
  const { show: showToast } = createToaster(el('toast-area'));
  const weaponButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.weapon-btn'));
  const difficultyButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>('.difficulty-btn')
  );
  const arenaButtons = Array.from(
    root.querySelectorAll<HTMLButtonElement>('.arena-btn')
  );

  const strings = {
    player1: root.dataset.tPlayer1 || 'Player 1',
    player2: root.dataset.tPlayer2 || 'Player 2',
    cpu: root.dataset.tCpu || 'CPU',
    winsRound: root.dataset.tWinsRound || '{player} wins the round!',
    winsMatch: root.dataset.tWinsMatch || '{player} wins the match!',
    draw: root.dataset.tDraw || 'Mutual destruction!',
    wind: root.dataset.tWind || 'Wind',
    matchScore: root.dataset.tMatchScore || 'Match score',
    newRecord: root.dataset.tNewRecord || 'New record!'
  };
  const words: DuelWords = JSON.parse(root.dataset.tDuel || '{}');

  // The weather's specks. These draws stand at the head of the page's random
  // sequence, so the first battlefield a seed rolls depends on their number.
  const motes = Array.from({ length: 60 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT * 0.55,
    r: 0.5 + Math.random() * 1.2
  }));

  // The match, which owns the heightmap and the uncarveable mask beside it, is
  // created before setupHiDpiCanvas so the scene can read its terrain when
  // onApply bakes. Creating it draws no randomness, so it costs the seeded
  // sequence nothing to stand this early.
  const match = createMatch({ onEvent: handleEvent });
  const scene = createScene(match, motes);
  const hiDpi = setupHiDpiCanvas(canvas, ctx, WIDTH, HEIGHT, {
    onApply: dpr => scene.rebuild(dpr)
  });

  const fx = createEffects({
    gravityScale: 420,
    cullBelowY: HEIGHT + 10,
    floaterSize: 13,
    floaterRise: 22,
    floaterLife: 1,
    sparks: true
  });
  let smoke: { x: number; y: number; r: number; vx: number; life: number; maxLife: number }[] = [];
  let muzzleFlash: { x: number; y: number; angle: number; t: number } | null = null;
  /** Blasts of this round whose smoke has not cleared yet. */
  let plumes: { x: number; y: number; r: number; age: number }[] = [];
  /** Hull slope and barrel kick per tank: pose, which the rules never read. */
  const tilt = [0, 0];
  const recoil = [0, 0];
  /** The gun as it is drawn: it follows a hand at once, and is seen to swing when the other side lays it. */
  const gun = [0, 0];
  let clock = 0;
  /** Enlarges the words on the canvas where the board is shown small. */
  let textScale = 1;
  let shake = 0;
  /** Damage-flash timer per tank index; a render cue, so it stays out here. */
  const flash = [0, 0];
  // Player 0's ledger total is what the header shows and what a vs-CPU match
  // submits — the same number by construction. The ledger itself belongs to the
  // match, which is the only thing that pays into it.
  const ledger = match.ledger;

  const board = initScoreboard(document.getElementById('highscores'));

  // A match with a friend on another device (see duel/moves.ts).
  let duel: Duel | null = null;
  /** The friend's shot that is about to be fired here, and how long it still waits. */
  let incoming: { move: Move; wait: number } | null = null;

  /** The round's card, while the end of the round is still being watched. */
  let card: { wait: number; open: () => void } | null = null;
  let cardAt = 0;
  /** Awards already counted that wait their turn to be floated. */
  let dues: { player: number; points: number; wait: number }[] = [];

  const audio = createGameAudio(TANKS_MUSIC);
  wireSoundToggles(audio);

  // The round-over overlay's hush: the round's stinger plays over the ducked
  // march, then the march is muffled behind the overlay until the next round. The
  // muffle waits for the stinger, because the pause filter sits after the
  // whole music mix and would muffle the stinger too.
  let hush: ReturnType<typeof setTimeout> | null = null;

  function roundCue(winner: number | null) {
    // Against the CPU a round is won or lost from the player's seat; in two
    // player one person's win is the other's loss, so it is neutral, as is a
    // mutual destruction in either mode.
    const cue = winner === null || match.mode === '2p' ? 'round' : winner === match.seat ? 'roundWon' : 'roundLost';
    audio.playStinger(cue);
    hush = setTimeout(() => {
      hush = null;
      audio.setPaused(true);
    }, STINGER_SECONDS * 1000);
  }

  function liftHush() {
    if (hush !== null) clearTimeout(hush);
    hush = null;
    audio.setPaused(false);
  }

  // The match's opening (see music.ts): while the intro plays, the arena's
  // scene waits for the intro's last beat, so the move lands on its last bar
  // line, and the first round plays no `roundStart` of its own.
  let arenaCue: ReturnType<typeof setTimeout> | null = null;
  let introOpens = false;

  function openMusic(arena: ArenaType) {
    if (arenaCue !== null) clearTimeout(arenaCue);
    arenaCue = null;
    audio.start();
    introOpens = audio.section()?.name === 'intro';
    if (!introOpens) {
      audio.setScene(arena);
      return;
    }
    arenaCue = setTimeout(
      () => {
        arenaCue = null;
        audio.setScene(arena);
      },
      ((INTRO_BEATS - 1) * 60 * 1000) / BASE_TEMPO
    );
  }

  function stopMusic() {
    if (arenaCue !== null) clearTimeout(arenaCue);
    arenaCue = null;
    audio.stop();
  }

  /**
   * Match point is this cabinet's Sudden Death (see music.ts): with either
   * side one round from the match, the arena's march gives way to the danger
   * order, the quickstep. Read at every round start, so a new match (both
   * tallies back at zero) goes back to its arena's march.
   */
  function syncMatchPoint() {
    audio.setDanger(match.wins.some(w => w === WINS_PER_MATCH - 1));
  }

  /** The slope under a tank's tracks, eased off so a cliff cannot stand it up. */
  function slopeUnder(x: number): number {
    const at = (dx: number) => match.ground[clamp(Math.round(x + dx), 0, WIDTH - 1)];
    return clamp(Math.atan2(at(14) - at(-14), 28) * 0.8, -0.42, 0.42);
  }

  function fitText() {
    const shown = canvas.clientWidth || WIDTH;
    textScale = clamp((WIDTH / shown) * 0.82, 1, 1.75);
  }

  const playerName = (i: number) =>
    match.mode === 'online' ? (i === match.seat ? words.you : words.friend) : i === 1 && match.mode === 'cpu' ? strings.cpu : i === 1 ? strings.player2 : strings.player1;

  /** Whose gun the controls show: against the CPU always the player's own, so its aim is not read off them. */
  const atControls = () => match.tanks[match.mode === 'cpu' ? match.seat : match.current];

  /** Says on the page whose turn it is, for the colours there. A shot in the air is still its owner's turn. */
  function syncTurn() {
    if (match.phase === 'aim' || match.phase === 'cpu-think') root.dataset.turn = match.current.toString();
    else if (match.phase !== 'fly') delete root.dataset.turn;
  }

  function syncWeapons() {
    const tank = atControls();
    const enabled = isHumanTurn(match);
    for (const btn of weaponButtons) {
      const id = btn.dataset.weapon as WeaponId;
      const ammo = tank ? tank.ammo[id] : WEAPONS[id].ammo;
      const ammoEl = btn.querySelector('.weapon-ammo');
      if (ammoEl) ammoEl.textContent = ammo === Infinity ? '∞' : `×${ammo}`;
      const chosen = !!tank && tank.weapon === id;
      btn.classList.toggle('active', chosen);
      btn.setAttribute('aria-pressed', chosen.toString());
      if (chosen) weaponNote.textContent = document.getElementById(`weapon-${id}-note`)?.textContent ?? '';
      btn.disabled = !enabled || ammo <= 0;
    }
  }

  function syncControls() {
    const tank = atControls();
    if (tank) {
      angleSlider.value = Math.round(tank.angle).toString();
      powerSlider.value = Math.round(tank.power).toString();
      angleValue.textContent = `${Math.round(tank.angle)}°`;
      powerValue.textContent = Math.round(tank.power).toString();
    }
    const enabled = isHumanTurn(match);
    angleSlider.disabled = !enabled;
    powerSlider.disabled = !enabled;
    fireBtn.disabled = !enabled;
    syncTurn();
    syncWeapons();
  }

  /** Repaints both score readouts and, for the player's own gains vs the CPU,
   *  banks the run so a closed tab keeps the record. */
  function syncScores(player: number) {
    scoreEl.textContent = ledger.total(match.seat).toString();
    score2El.textContent = ledger.total(1).toString();
    // Only a vs-CPU run banks. Two-player totals are farmable (one person can
    // drive both tanks), so they must never touch the personal best that feeds
    // the arcade floor's attract screens, any more than the world board.
    if (player !== 0 || !submitsToBoard(match.mode)) return;
    const { best, newRecord } = board.bank(ledger.total(0));
    bestEl.textContent = best.toString();
    if (newRecord) showToast(`🏅 ${strings.newRecord}`);
  }

  /** Whether a player's running total is on the header. The CPU's is not (its
   *  readout is the one `startMatch` hides vs the CPU), so its gains move a
   *  number nobody can see and are banked without announcing themselves. */
  const scoreShown = (player: number) => player === match.seat || !score2Item.hidden;

  /**
   * Floats a word over a tank, on a line of its own: above whatever is still in
   * the air there, or under it all where a high hill leaves no more sky.
   */
  function say(player: number, text: string, color: string) {
    const tank = match.tanks[player];
    const half = text.length * 5.2 * textScale;
    const x = clamp(tank.x, half, WIDTH - half);
    const line = 20 * textScale;
    const top = 34;
    const near = fx.floaters.filter(f => Math.abs(f.x - x) < 60 * textScale).map(f => f.y);
    const taken = (at: number) => near.some(f => Math.abs(f - at) < line);
    let y = Math.max(top, tank.y - TANK_H - 52 * textScale);
    while (y > top && taken(y)) y--;
    if (taken(y)) y = Math.max(...near) + line;
    fx.floater(x, y, text, color, { size: 17 });
  }

  /**
   * Announces a gain over the tank that earned it and folds it into the
   * readouts. The floater says "your score moved", so it belongs to the
   * scorer's tank — drawn over the tank that was hit it read as the victim
   * being paid. `wait` holds back the floater alone, never the score.
   */
  function award(player: number | null, points: number, wait = 0) {
    if (player === null || points <= 0) return;
    if (scoreShown(player)) {
      if (wait > 0) dues.push({ player, points, wait });
      else say(player, `+${points}`, AWARD_COLOR);
    }
    syncScores(player);
  }

  /** Puts up the round's card, if one is waiting. */
  function openCard() {
    const opening = card;
    card = null;
    opening?.open();
  }

  /**
   * The header as the start screen should read: no running totals, the shared
   * best on show and the second player's score put away. Called at init and
   * again whenever the start overlay comes back, since the mode-dependent
   * layout `startMatch` sets would otherwise still be advertising the last
   * match's "P2 SCORE" over the start screen.
   */
  function idleScores() {
    scoreEl.textContent = '0';
    score2El.textContent = '0';
    bestEl.textContent = board.best().toString();
    score2Item.hidden = true;
    bestItem.hidden = false;
  }

  function startMatch(selectedMode: TankMode) {
    resetMatch(match, selectedMode);
    layOut();
    // Each arena has its own march, a scene named as the arena is (see music.ts).
    openMusic(match.arena);
    startRound(match);
  }

  /** Puts the header and the cards as a match of this mode begins. */
  function layOut() {
    card = null;
    // A best-of-five match is a long run: beginRun arms the one-time record
    // celebration, and banking every award means walking away at 2–0 still
    // keeps whatever the run was worth. Both modes begin a run; only vs-CPU
    // banks into it (see syncScores).
    board.beginRun();
    p1Label.textContent = playerName(0);
    p2Label.textContent = playerName(1);
    p1Wins.textContent = '0';
    p2Wins.textContent = '0';
    scoreEl.textContent = '0';
    score2El.textContent = '0';
    bestEl.textContent = board.best().toString();
    // The second score belongs to the other human; the shared best has nothing
    // to say about a two-player match, so they swap places.
    score2Item.hidden = match.mode !== '2p';
    bestItem.hidden = match.mode !== 'cpu';
    startOverlay.style.display = 'none';
    roundOverlay.style.display = 'none';
  }

  /** The match on two devices: a new one, or the one this device was reloaded out of. */
  function startDuel(link: Duel) {
    duel = link;
    incoming = null;
    match.arena = link.seat.arena;
    match.difficulty = link.seat.level;
    match.seat = link.seat.side === 'host' ? 0 : 1;
    const { record } = link.seat;
    // Shots of this match exist already only when it is being carried on.
    if (!record.mine.moves.length && !record.played) {
      openMatch(match, link.seed, record.mine.game, match.seat);
      layOut();
      openMusic(match.arena);
      startRound(match);
      return;
    }
    let last: Extract<MatchEvent, { type: 'roundOver' }> | null = null;
    // Played again to find its place, with nothing of it shown or heard.
    match.on = event => {
      if (event.type === 'roundOver') last = event;
    };
    const agreed = replay(match, record, link.seed);
    match.on = handleEvent;
    layOut();
    if (!agreed) {
      panel.stop('astray');
      return;
    }
    openMusic(match.arena);
    showRound();
    introOpens = false;
    p1Wins.textContent = match.wins[0].toString();
    p2Wins.textContent = match.wins[1].toString();
    syncScores(match.seat);
    syncControls();
    if (last && match.phase === 'round-over') showRoundOver((last as { winner: number | null }).winner, decided(match), [], 0);
  }

  /** Fires the friend's next shot here, once it has come and its gun has been seen to move. */
  function followFriend(dt: number) {
    if (!duel || match.phase !== 'aim' || match.current === match.seat) return;
    if (!incoming) {
      const move = duel.take();
      if (!move) return;
      if (!layGun(match, move)) {
        panel.stop('astray');
        return;
      }
      incoming = { move, wait: LAY_TIME };
      syncControls();
    } else if ((incoming.wait -= dt) <= 0) {
      incoming = null;
      fire(match);
    }
  }

  function syncDuel() {
    if (!duel) return;
    const over = match.phase === 'round-over';
    if (duel.seat.record.theirs?.left) panel.status(words.leftText);
    else if (!duel.online()) panel.status(words.offline);
    else if (over) panel.status('');
    else panel.status(match.current === match.seat ? words.yourTurn : words.friendTurn);
  }

  /** Fires this device's gun, and tells the friend first where there is one. */
  function shoot() {
    if (!isHumanTurn(match) || panel.asking) return;
    const tank = match.tanks[match.current];
    if (tank.ammo[tank.weapon] <= 0) return;
    if (duel && spent(duel.seat.record)) {
      panel.stop('spent');
      return;
    }
    duel?.shot(moveOf(match));
    fire(match);
  }

  /** The start card again, over fresh ground for whatever is picked next. */
  function toStart() {
    if (duel) {
      duel = null;
      incoming = null;
      match.seat = 0;
      match.mode = 'cpu';
      match.random = Math.random;
      // The match was on the friend's choices; the card still shows this player's own.
      const level = difficultyButtons.find(b => b.classList.contains('active'))?.dataset.difficulty;
      const arena = arenaButtons.find(b => b.classList.contains('active'))?.dataset.arena;
      if (isDifficulty(level)) match.difficulty = level;
      if (isArena(arena)) match.arena = arena;
      liftHush();
      stopMusic();
    }
    card = null;
    dues = [];
    roundOverlay.style.display = 'none';
    localScoresEl.style.display = 'none';
    board.hide();
    idleScores();
    p1Label.textContent = strings.player1;
    p2Label.textContent = strings.player2;
    startOverlay.style.display = 'flex';
    match.phase = 'idle';
    // Picking an arena rolls new ground under the start card, and last match's
    // tanks would drop onto it and take fall damage in full view.
    match.tanks = [];
    match.shots = [];
    match.blasts = [];
    syncControls();
  }

  function spawnDirt(x: number, y: number, radius: number) {
    // A directional wind-blown cone, not the shared radial burst — the
    // spawn math stays local and hands finished particles to emit().
    const count = Math.round(radius / 3);
    const dirt = SOILS[match.arena].dirt;
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
      const speed = 60 + Math.random() * radius * 3.2;
      fx.emit({
        x: x + (Math.random() - 0.5) * radius * 0.8,
        y,
        vx: Math.cos(angle) * speed + match.wind * 0.3,
        vy: Math.sin(angle) * speed,
        life: 0.5 + Math.random() * 0.5,
        maxLife: 1,
        color: Math.random() < 0.5 ? dirt[0] : dirt[1],
        size: 0.8 + Math.random() * 1.7,
        gravity: 1,
        shape: 'circle'
      });
    }
    // The heavier spray: more clods and a fan of sparks. Rolled from hash01,
    // because every Math.random draw here would move the next wind.
    const salt = Math.floor(x * 13 + y);
    for (let i = 0; i < radius * 0.9; i++) {
      const spark = i % 3 === 0;
      const angle = -Math.PI / 2 + (hash01(i, salt) - 0.5) * (spark ? 2.8 : 2.2);
      const speed = (spark ? 150 : 70) + hash01(i, salt + 1) * radius * 4.4;
      const life = 0.45 + hash01(i, salt + 2) * (spark ? 0.45 : 0.75);
      fx.emit({
        x: x + (hash01(i, salt + 3) - 0.5) * radius,
        y: y - 2,
        vx: Math.cos(angle) * speed + match.wind * 0.3,
        vy: Math.sin(angle) * speed,
        life,
        color: spark ? (i % 2 ? '#fff3b0' : '#ff9226') : i % 2 ? dirt[0] : dirt[1],
        size: spark ? 1.1 : 1.2 + hash01(i, salt + 4) * 2,
        gravity: spark ? 0.6 : 1,
        shape: spark ? 'square' : 'circle'
      });
    }
  }

  /** Draws the round as it stands, with nothing left over from the one before. */
  function showRound() {
    card = null;
    dues = [];
    scene.newGround();
    fitText();
    fx.clear();
    smoke = [];
    plumes = [];
    for (let i = 0; i < 2; i++) {
      recoil[i] = 0;
      tilt[i] = slopeUnder(match.tanks[i].x);
      gun[i] = match.tanks[i].angle;
    }
    muzzleFlash = null;
    flash[0] = 0;
    flash[1] = 0;
  }

  /**
   * The presentation half of every match event, called by the match at the
   * exact moment the old inline code ran. That timing is the contract: the
   * dirt burst an impact spawns draws from the same `Math.random` the terrain
   * roll and the wind draw from, so an event handled a step late would move
   * those draws and change the seeded battlefield. Nothing here may write back
   * into the match.
   */
  function handleEvent(event: MatchEvent) {
    switch (event.type) {
      case 'roundStart':
        liftHush();
        syncMatchPoint();
        // The intro is the first round's opening; every later round has the bugle call.
        if (introOpens) introOpens = false;
        else audio.playStinger('roundStart');
        showRound();
        return;
      case 'turn':
        fitText();
        syncControls();
        syncDuel();
        // Two people at one screen: the controls are now the other one's.
        if (match.mode === '2p' && match.phase === 'aim') say(match.current, playerName(match.current), NAME_COLORS[match.current]);
        return;
      case 'fire':
        muzzleFlash = { x: event.x, y: event.y, angle: match.tanks[match.current].angle, t: 0.12 };
        recoil[match.current] = 1;
        audio.playSfx('blip');
        syncControls();
        return;
      case 'bounce':
        audio.playSfx('blip');
        return;
      case 'impact':
        audio.playSfx('explosion');
        scene.scar(event.x, event.y, event.radius);
        plumes.push({ x: event.x, y: event.y, r: event.radius, age: 0 });
        spawnDirt(event.x, event.y, event.radius);
        shake = Math.min(0.6, shake + event.radius / 160);
        return;
      case 'damage':
        flash[event.target] = 0.35;
        // The red loss floats over the tank that took it; the gold gain floats
        // over the tank that earned it.
        say(event.target, `-${event.amount}`, LOSS_COLOR);
        award(event.shooter, event.points);
        return;
      case 'directHit':
        award(event.shooter, event.points);
        return;
      case 'roundOver':
        showRoundOver(event.winner, event.matchOver, event.awards);
    }
  }

  function showRoundOver(winner: number | null, matchOver: boolean, awards: Award[], wait = CARD_WAIT) {
    if (winner !== null) {
      (winner === 0 ? p1Wins : p2Wins).textContent = match.wins[winner].toString();
    }
    // A trophy is for someone in this room. Only the CPU taking a vs-CPU
    // match keeps the loss sting; every other finish, including a 2P match
    // decided either way, is a win for whoever is watching it end.
    // From two devices each has a player of its own, so one wins and one loses.
    const lostMatch = matchOver && match.mode !== '2p' && winner !== match.seat;
    if (matchOver) {
      // The match's last word is the beeper's (see music.ts): a two-player
      // ending names no loser. Muted, the effects sting marks it instead.
      const ending = match.mode === '2p' ? 'matchOver' : lostMatch ? 'matchLost' : 'matchWon';
      if (!audio.playEnding(ending)) {
        audio.playSfx(lostMatch ? 'gameover' : 'score');
        audio.stop();
      }
    } else {
      roundCue(winner);
    }
    // In the order the ledger paid them: the round bonus, then the surviving
    // armour a finished match folds in.
    awards.forEach(({ player, points }, i) => award(player, points, i * AWARD_GAP));
    // Two-player only. A vs-CPU match reaches the board below whatever its
    // result, and `commit()` marks the chain from there, so the rule for this
    // cabinet is the same as every other one: score something and the next
    // cabinet appears. A completed 2P match never submits, so it needs this
    // direct call or the chain's first link would stall for anyone who only
    // ever plays two-player (the score argument is a sentinel — markDone only
    // needs it above zero).
    if (matchOver && match.mode !== 'cpu') markDone('tanks', 1);
    roundEmoji.textContent = matchOver
      ? lostMatch
        ? match.mode === 'cpu' ? '🤖' : '💥'
        : '🏆'
      : winner === null
        ? '☠️'
        : '💥';
    roundMessage.textContent =
      winner === null
        ? strings.draw
        : match.mode === 'online'
          ? words[`${winner === match.seat ? 'you' : 'friend'}${matchOver ? 'Match' : 'Round'}`]
          : (matchOver ? strings.winsMatch : strings.winsRound).replace('{player}', playerName(winner));
    if (winner === null) delete roundMessage.dataset.winner;
    else roundMessage.dataset.winner = winner.toString();
    nextRoundBtn.style.display = matchOver ? 'none' : 'inline-block';
    playAgainBtn.style.display = matchOver ? 'inline-block' : 'none';
    // A match on two devices has its own way out, under the picture.
    endMatchBtn.style.display = matchOver || match.mode === 'online' ? 'none' : 'inline-block';
    // The number the run submits is the one the player watched accumulate.
    const finalScore = ledger.total(0);
    // Vs the CPU it is shown at every match end, won or lost: a losing run that
    // earned 900 points is still a finished run worth that much.
    const submits = matchOver && submitsToBoard(match.mode);
    matchScoreEl.textContent = `🏅 ${strings.matchScore}: ${finalScore}`;
    matchScoreEl.style.display = submits ? 'block' : 'none';
    // Two-player ends on both totals side by side instead, under a note saying
    // where they stop.
    localP1El.textContent = `${playerName(0)}: ${ledger.total(0)}`;
    localP2El.textContent = `${playerName(1)}: ${ledger.total(1)}`;
    localScoresEl.style.display = matchOver && match.mode !== 'cpu' ? 'block' : 'none';
    card = {
      wait,
      open() {
        roundOverlay.style.display = 'flex';
        cardAt = performance.now();
        // For whoever plays on the keyboard, unless a question is up over it.
        if (!panel.asking) (matchOver ? playAgainBtn : nextRoundBtn).focus({ preventScroll: true });
        // After the overlay is visible, so the initials input can take focus. The
        // gate is vs-CPU alone and is load-bearing: two-player scores can be farmed
        // trivially (one person drives both tanks), so they never reach the shared
        // board. It is deliberately NOT also gated on winning — `qualifies()`
        // decides whether to interrupt for initials, never whether a run counts.
        // Floor progress is marked above, independent of this gate.
        if (submits) board.show(finalScore);
      }
    };
    if (wait <= 0) openCard();
  }

  /** Calls a match off between rounds. Against the CPU it still counts for what it has made. */
  function endMatch() {
    liftHush();
    stopMusic();
    if (match.mode === '2p') {
      toStart();
      return;
    }
    roundEmoji.textContent = '🏁';
    roundMessage.textContent = words.leftTitle;
    delete roundMessage.dataset.winner;
    nextRoundBtn.style.display = 'none';
    endMatchBtn.style.display = 'none';
    playAgainBtn.style.display = 'inline-block';
    matchScoreEl.style.display = 'block';
    playAgainBtn.focus({ preventScroll: true });
    board.show(ledger.total(0));
  }

  function update(dt: number) {
    shake = Math.max(0, shake - dt);
    if (muzzleFlash) {
      muzzleFlash.t -= dt;
      if (muzzleFlash.t <= 0) muzzleFlash = null;
    }
    for (let i = 0; i < flash.length; i++) flash[i] = Math.max(0, flash[i] - dt);

    if (!scene.still) clock += dt;
    scene.tick(dt);
    for (const plume of plumes) plume.age += dt;
    plumes = plumes.filter(plume => plume.age < PLUME_TIME);
    match.tanks.forEach((tank, i) => {
      recoil[i] = Math.max(0, recoil[i] - dt / RECOIL_TIME);
      tilt[i] += (slopeUnder(tank.x) - tilt[i]) * Math.min(1, dt * 9);
    });

    fx.update(dt);
    for (const due of dues) {
      due.wait -= dt;
      if (due.wait <= 0) say(due.player, `+${due.points}`, AWARD_COLOR);
    }
    dues = dues.filter(due => due.wait > 0);
    if (card && (card.wait -= dt) <= 0) openCard();
    // Battle damage: a badly mauled tank trails smoke until the round ends.
    for (const tank of match.tanks) {
      if (tank.hp > 0 && tank.hp <= 35 && Math.random() < dt * 7) {
        smoke.push({
          x: tank.x + (Math.random() - 0.5) * 10,
          y: tank.y - TANK_H - 4,
          r: 1.5 + Math.random() * 1.5,
          vx: 4 + Math.random() * 8,
          life: 1.1 + Math.random() * 0.6,
          maxLife: 1.7
        });
      }
    }
    smoke = smoke.filter(s => {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y -= 20 * dt;
      s.r += 3.5 * dt;
      return s.life > 0;
    });

    // Blasts, the CPU's turn, shells and falls — everything that decides what
    // happens next — belong to the match, which calls back into handleEvent as
    // it goes. It runs last so the smoke above keeps drawing from the same
    // point in the random sequence it always did.
    followFriend(dt);
    tickMatch(match, dt);
    const laying = match.phase === 'cpu-think' || !!incoming;
    match.tanks.forEach((tank, i) => {
      const swing = laying && i === match.current ? Math.min(1, dt * 12) : 1;
      gun[i] += (tank.angle - gun[i]) * swing;
    });
    panel.check();
  }

  /** Floaters are drawn here from the engine's own list, because over a bright
   *  sky the shared fill needs a dark edge to be read. */
  function drawFloaters() {
    for (const f of fx.floaters) {
      ctx.globalAlpha = clamp(f.life / 0.4, 0, 1);
      const pop = 1 + Math.max(0, f.life - 0.85) * 3;
      label(ctx, f.text, f.x, f.y, f.size * pop * textScale, f.color);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.save();
    if (shake > 0) {
      // Reduced motion shakes by nothing
      // but still draws: this stream also feeds the game, which must not change.
      const amp = scene.still ? 0 : shake * 18;
      // Whole-pixel jitter keeps the backdrop blit on the device-pixel grid
      // (a fractional offset would bilinear-blur the baked layer), and only
      // the exposed margin strips need a fill — the blit repaints the
      // whole interior anyway.
      ctx.translate(
        Math.round((Math.random() - 0.5) * amp),
        Math.round((Math.random() - 0.5) * amp)
      );
      scene.drawEdges(ctx, SKY_MARGIN);
    }

    scene.drawBehind(ctx);
    scene.drawGround(ctx);
    scene.drawWeather(ctx);

    for (const plume of plumes) drawEmbers(ctx, match.ground, plume.x, plume.r, plume.age);

    const turnOpen = match.phase === 'aim' || match.phase === 'cpu-think';
    match.tanks.forEach((tank, index) =>
      drawTank(ctx, tank, {
        index,
        clock,
        angle: gun[index],
        tilt: tilt[index],
        recoil: recoil[index],
        flashing: flash[index] > 0 && Math.floor(flash[index] * 16) % 2 === 0,
        wind: match.wind
      })
    );

    if (muzzleFlash) drawMuzzle(ctx, muzzleFlash.x, muzzleFlash.y, muzzleFlash.angle, muzzleFlash.t / 0.12);

    for (const s of smoke) {
      ctx.globalAlpha = Math.max(0, (s.life / s.maxLife) * 0.5);
      ctx.fillStyle = '#6d6678';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Thrown earth starts inside the fire and comes out of it.
    fx.drawParticles(ctx);
    for (const plume of plumes) drawPlume(ctx, plume.x, plume.y, plume.r, plume.age, match.wind);
    for (const plume of plumes) {
      drawGlare(ctx, plume.x, plume.y, plume.r, plume.age);
      drawBlast(ctx, plume.x, plume.y, plume.r, plume.age / BLAST_TIME, Math.floor(plume.x * 7 + plume.y * 3));
    }

    // Under the shells: a lob over the middle must not vanish behind the plate.
    const plate = match.phase === 'idle' ? 0 : drawWind(ctx, strings.wind, match.wind, WIDTH / 2, textScale, clock);

    for (const shot of match.shots) {
      drawTrail(ctx, shot);
      drawShell(ctx, shot);
      drawAloft(ctx, shot);
    }

    // Everything a player reads goes on last, over the smoke and the fire.
    match.tanks.forEach((tank, index) =>
      drawPlate(ctx, tank, index, playerName(index), textScale, turnOpen && index === match.current, clock)
    );
    if (isHumanTurn(match) && match.difficulty !== 'veteran') {
      const tank = match.tanks[match.current];
      const line =
        match.difficulty === 'rookie'
          ? flightLine(match.ground, barrelTip(tank), tank.angle, tank.power, match.wind)
          : straightLine(tank);
      drawAim(ctx, line, match.current, clock, { half: plate, foot: 8 + 25 * textScale });
    }
    drawFloaters();

    ctx.restore();
  }

  // --- Input wiring ---

  // Drag anywhere on the battlefield to aim: the vector from the turret to
  // the pointer sets angle and power. Touch-friendly; sliders fine-tune.
  let aiming = false;

  function aimFromPointer(e: PointerEvent) {
    const tank = match.tanks[match.current];
    if (!tank) return;
    const p = hiDpi.toLogical(e);
    const dx = p.x - tank.x;
    const dy = tank.y - TANK_H - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return;
    tank.angle = clamp((Math.atan2(dy, dx) * 180) / Math.PI, 5, 175);
    tank.power = clamp(dist / 3.2, 10, 100);
    syncControls();
  }

  canvas.addEventListener('pointerdown', e => {
    if (!isHumanTurn(match)) return;
    aiming = true;
    canvas.setPointerCapture(e.pointerId);
    aimFromPointer(e);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    if (aiming && isHumanTurn(match)) aimFromPointer(e);
  });
  canvas.addEventListener('pointerup', () => {
    aiming = false;
  });
  canvas.addEventListener('pointercancel', () => {
    aiming = false;
  });

  angleSlider.addEventListener('input', () => {
    if (!isHumanTurn(match)) return;
    match.tanks[match.current].angle = parseInt(angleSlider.value, 10);
    angleValue.textContent = `${angleSlider.value}°`;
  });

  powerSlider.addEventListener('input', () => {
    if (!isHumanTurn(match)) return;
    match.tanks[match.current].power = parseInt(powerSlider.value, 10);
    powerValue.textContent = powerSlider.value;
  });

  fireBtn.addEventListener('click', () => {
    shoot();
  });

  weaponButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      if (!isHumanTurn(match)) return;
      const id = btn.dataset.weapon as WeaponId;
      if (match.tanks[match.current].ammo[id] <= 0) return;
      match.tanks[match.current].weapon = id;
      syncWeapons();
    });
  });

  const gameKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);
  const isTextEntry = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    (target.tagName === 'TEXTAREA' ||
      target.isContentEditable ||
      (target instanceof HTMLInputElement && target.type !== 'range'));

  const onKeydown = (e: KeyboardEvent) => {
    if (isTextEntry(e.target) || panel.asking || match.phase === 'idle' || match.phase === 'round-over') return;
    // All through the match, or an arrow in the CPU's turn moves the page.
    if (gameKeys.has(e.key)) e.preventDefault();
    if (!isHumanTurn(match)) return;
    const tank = match.tanks[match.current];
    const weaponIdx = ['1', '2', '3', '4'].indexOf(e.key);
    if (weaponIdx >= 0) {
      const id = WEAPON_IDS[weaponIdx];
      if (tank.ammo[id] > 0) {
        tank.weapon = id;
        syncWeapons();
      }
      return;
    }
    switch (e.key) {
      case 'ArrowLeft':
        tank.angle = Math.min(175, tank.angle + 1);
        break;
      case 'ArrowRight':
        tank.angle = Math.max(5, tank.angle - 1);
        break;
      case 'ArrowUp':
        tank.power = Math.min(100, tank.power + 1);
        break;
      case 'ArrowDown':
        tank.power = Math.max(10, tank.power - 1);
        break;
      case ' ':
        // Held down, it would fire for whoever comes next.
        if (!e.repeat) shoot();
        return;
      default:
        return;
    }
    syncControls();
  };
  listenUntilSwap(document, 'keydown', onKeydown);
  // A phone turned on its side mid-turn is a different size of canvas at once.
  listenUntilSwap(window, 'resize', fitText);

  const isDifficulty = (v: string | undefined): v is Difficulty =>
    v === 'rookie' || v === 'gunner' || v === 'veteran';
  difficultyButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const picked = btn.dataset.difficulty;
      if (isDifficulty(picked)) match.difficulty = picked;
      for (const other of difficultyButtons) {
        other.classList.toggle('active', other === btn);
        other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
      }
    });
  });

  const isArena = (v: string | undefined): v is ArenaType =>
    v === 'hills' || v === 'canyon' || v === 'mesa' || v === 'ridges' || v === 'bunker';
  arenaButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const picked = btn.dataset.arena;
      if (isArena(picked)) match.arena = picked;
      for (const other of arenaButtons) {
        other.classList.toggle('active', other === btn);
        other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
      }
      // Repaint the idle backdrop so the picked arena previews immediately.
      rollTerrain(match);
      scene.newGround();
    });
  });

  vsCpuBtn.addEventListener('click', () => startMatch('cpu'));
  twoPlayerBtn.addEventListener('click', () => startMatch('2p'));
  duelBtn.addEventListener('click', () => panel.invite(match.arena, match.difficulty));
  nextRoundBtn.addEventListener('click', () => {
    roundOverlay.style.display = 'none';
    startRound(match);
  });
  endMatchBtn.addEventListener('click', endMatch);
  // The key that fired the last shot, held or still being pressed, is not an answer to the card.
  roundOverlay.addEventListener('keydown', e => {
    if ((e.key === ' ' || e.key === 'Enter') && (e.repeat || performance.now() - cardAt < CARD_SETTLE_MS)) e.preventDefault();
  });
  // Only an open card has offered the score to the board, so a page left while
  // one is waiting opens it first: captured, ahead of the board's own last look.
  listenUntilSwap(window, 'pagehide', openCard, true);
  const onLeave = () => {
    openCard();
    window.removeEventListener('astro:before-swap', onLeave, true);
  };
  window.addEventListener('astro:before-swap', onLeave, true);
  playAgainBtn.addEventListener('click', () => {
    if (!duel) toStart();
    else if (duel.seat.record.theirs?.left) panel.leave();
    else {
      // Either may ask first: the next match follows from the room, not from who asked.
      duel.again();
      startDuel(duel);
    }
  });

  // Idle backdrop so the canvas isn't empty behind the start overlay
  idleScores();
  rollTerrain(match);
  scene.newGround();
  syncControls();
  const panel = createDuelPanel(words, startOverlay, {
    begin: startDuel,
    changed: syncDuel,
    closed: toStart,
    finished: () => match.phase === 'round-over' && decided(match),
    pending: () =>
      !!duel && (match.phase === 'fly' || !!incoming || duel.seat.record.played < theirMoves(duel.seat.record).length)
  });
  createGameLoop(update, render).start();
}
