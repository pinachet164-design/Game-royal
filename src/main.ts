import './style.css';
import { BoardView } from './game/boardView';
import {
  applyObstacles,
  dropBonusBomb,
  findHint,
  hasMoves,
  makeBoard,
  resolveAfterSwap,
  resolveHammer,
  type SimState,
  type Step,
} from './game/engine';
import { CHAPTERS, LEVEL_COUNT, chapterOf, getLevel, mulberry32, type Level } from './game/levels';
import { dailyReward, dailyTrial, trialReward, trialStreakBonus, type DailyTrial } from './game/daily';
import { gemSvg } from './ui/gems';
import { Sfx } from './audio';
import { dailyStatus, dateKey, loadSave, persist, resetSave, trialStreak } from './save';
import { bonusForRun } from './game/scoring';
import { STORY, scenerySvg } from './story';
import { HALLS, hallById, hallRewardLine, type Hall } from './halls';
import type { Cell } from './game/types';

const app = document.querySelector<HTMLDivElement>('#app')!;
const save = loadSave();
const sfx = new Sfx(save.sound);

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const COST = { hint: 20, hammer: 40, shuffle: 60, moves: 80 };
const CHEST_WINS = 3;
const DAILY_REWARDS = [50, 70, 90, 120, 150, 200, 300];

/** Монет за победу с указанным числом звёзд. */
function coinsForStars(stars: number): number {
  return 30 + stars * 20;
}

/** Сколько звёзд даёт набранный счёт (0–3). */
function starLevel(level: Level, score: number): number {
  let stars = 0;
  for (const threshold of level.starScores) if (score >= threshold) stars += 1;
  return stars;
}

function formatScore(value: number): string {
  return Math.round(value).toLocaleString('ru-RU');
}

function formatDay(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

/** Склонение слова «день» по числу. */
function dayWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'день';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня';
  return 'дней';
}

function trialStreakLine(count: number): string {
  return `🔥 серия: ${count} ${dayWord(count)}`;
}

/** Карточка испытания дня на карте. */
function dailyTrialCard(): string {
  const today = dateKey();
  const done = save.trial.last === today;
  const stars = done ? save.trial.stars : 0;
  const streak = trialStreak(save);
  const days = done ? streak.current : streak.next;
  const bonus = trialStreakBonus(days);
  const top = trialReward(3, days);
  return `<button class="royal-card trial ${done ? 'done' : 'ready'}" id="daily-trial">
      <span class="royal-ico">⚔️</span>
      <span class="royal-body">
        <b>Испытание дня</b>
        <small>${done ? `${formatDay(today)} · награда получена` : `${formatDay(today)} · 🪙 до ${top}`}</small>
        <small class="trial-streak">${trialStreakLine(days)}${bonus > 0 ? ` · 🪙 +${bonus}` : ''}</small>
      </span>
      ${stars > 0 ? starsMarkup(stars) : '<span class="trial-go">играть</span>'}
    </button>`;
}

interface LevelSnapshot {
  cells: Cell[];
  jelly: number[];
  chains: number[];
  boxes: number[];
  collected: number[];
  displayJelly: number[];
  score: number;
  moves: number;
}

function totalStars(): number {
  return Object.values(save.stars).reduce((sum, value) => sum + value, 0);
}

/** Звёзды, которые ещё не потрачены на залы. */
function starsAvailable(): number {
  return Math.max(0, totalStars() - save.starsSpent);
}

function applyHallTheme() {
  for (const hall of HALLS) document.body.classList.remove(`hall-theme-${hall.id}`);
  const restored = HALLS.filter((hall) => save.halls.includes(hall.id));
  const current = restored[restored.length - 1];
  if (current) document.body.classList.add(`hall-theme-${current.id}`);
}

function starsMarkup(count: number, size: 'sm' | 'lg' = 'sm'): string {
  let out = '';
  for (let i = 1; i <= 3; i++) {
    out += `<span class="star ${i <= count ? 'on' : ''} ${size}">★</span>`;
  }
  return `<span class="stars">${out}</span>`;
}

function toast(message: string) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  app.appendChild(el);
  setTimeout(() => el.classList.add('out'), 1400);
  setTimeout(() => el.remove(), 1900);
}

function openModal(markup: string, mount?: (root: HTMLElement, close: () => void) => void) {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="modal">${markup}</div>`;
  app.appendChild(overlay);
  const close = () => overlay.remove();
  mount?.(overlay, close);
  return { overlay, close };
}

function playScene(chapter: number, onDone: () => void) {
  const scene = STORY[Math.max(0, Math.min(STORY.length - 1, chapter))];
  let frame = 0;

  const overlay = document.createElement('div');
  overlay.className = 'scene-overlay';
  app.appendChild(overlay);

  const draw = () => {
    const current = scene.frames[frame];
    const last = frame === scene.frames.length - 1;
    overlay.innerHTML = `
      <div class="scene-art">${scenerySvg(chapter)}</div>
      <div class="scene-body">
        <div class="scene-kicker">Глава ${chapter + 1} · ${scene.title}</div>
        <p class="scene-text"><b>${current.who}</b>${current.text}</p>
        <div class="scene-foot">
          <span class="scene-dots">${scene.frames
            .map((_, i) => `<i class="${i === frame ? 'on' : ''}"></i>`)
            .join('')}</span>
          <button class="btn primary" id="scene-next">${last ? 'В путь!' : 'Далее'}</button>
        </div>
        <button class="link-btn" id="scene-skip">пропустить</button>
      </div>`;

    overlay.querySelector<HTMLElement>('#scene-next')?.addEventListener('click', () => {
      sfx.click();
      if (!last) {
        frame += 1;
        draw();
      } else {
        overlay.remove();
        onDone();
      }
    });
    overlay.querySelector<HTMLElement>('#scene-skip')?.addEventListener('click', () => {
      sfx.click();
      overlay.remove();
      onDone();
    });
  };

  draw();
}

function showMap() {
  // Перерисовка карты на месте (звук, сундук, бонус) не должна сбрасывать
  // прокрутку и прыгать на текущий уровень — даём карте уже стоять на экране.
  const mapWasOpen = !!app.querySelector('.map');
  app.className = 'screen map-screen';
  const daily = dailyStatus(save);
  const chestReady = save.chests > 0;

  const chaptersHtml = CHAPTERS.map((chapter, index) => {
    const from = index * 20 + 1;
    const to = Math.min(LEVEL_COUNT, from + 19);
    const nodes: string[] = [];
    for (let id = from; id <= to; id++) nodes.push(levelNode(id));
    const storyUnlocked = save.unlocked > index * 20;
    return `<section class="chapter">
        <div class="chapter-head">
          <h2><span class="chapter-icon">${chapter.icon}</span>${chapter.title}</h2>
          ${
            storyUnlocked
              ? `<button class="story-btn" data-story="${index}" title="Сценка главы">📖</button>`
              : ''
          }
        </div>
        <div class="level-grid">${nodes.join('')}</div>
      </section>`;
  }).join('');

  app.innerHTML = `
    <div class="map">
      <header class="map-header">
        <div class="logo">Royal <span>Family</span><small>королевский матч</small></div>
        <div class="meta">
          <div class="chip"><span class="chip-icon">🪙</span><b id="coin-value">${save.coins}</b></div>
          <div class="chip"><span class="chip-icon gold">★</span><b title="Звёзды на восстановление залов">${starsAvailable()}</b></div>
          <button class="icon-btn" id="sound-toggle" aria-label="Звук">${save.sound ? '🔊' : '🔇'}</button>
        </div>
      </header>

      <div class="royal-bar">
        <button class="royal-card chest ${chestReady ? 'ready' : ''}" id="open-chest" ${chestReady ? '' : 'disabled'}>
          <span class="royal-ico">${chestReady ? '🎁' : '📦'}</span>
          <span class="royal-body">
            <b>${chestReady ? `Сундуков: ${save.chests}` : 'Сундук за серию'}</b>
            <span class="chest-track"><i style="width:${(save.chestProgress / CHEST_WINS) * 100}%"></i></span>
            <small>${chestReady ? 'нажми, чтобы открыть' : `${save.chestProgress} / ${CHEST_WINS} побед`}</small>
          </span>
        </button>
        <button class="royal-card daily ${daily.available ? 'ready' : ''}" id="daily-bonus">
          <span class="royal-ico">${daily.available ? '✨' : '📅'}</span>
          <span class="royal-body">
            <b>${daily.available ? 'Ежедневный бонус' : 'Бонус завтра'}</b>
            <small>${daily.available ? `день ${daily.day} · 🪙 +${DAILY_REWARDS[daily.day - 1]}` : 'заходи каждый день'}</small>
          </span>
        </button>
        ${dailyTrialCard()}
      </div>

      <div class="streak-bar">🔥 Серия побед: <b>${save.streak}</b> · рекорд <b>${save.bestStreak}</b></div>

      ${hallsMarkup()}

      <main class="map-body">${chaptersHtml}</main>

      <footer class="map-footer">
        <span>Королевство ждёт героя</span>
        <button class="link-btn" id="reset">сбросить прогресс</button>
      </footer>
    </div>`;

  const mapBody = app.querySelector<HTMLElement>('.map-body')!;
  const current = app.querySelector<HTMLElement>('.level-node.current');
  if (current && !mapWasOpen) {
    requestAnimationFrame(() => current.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
  }

  mapBody.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const storyButton = target.closest<HTMLElement>('[data-story]');
    if (storyButton) {
      sfx.click();
      playScene(Number(storyButton.dataset.story), () => {});
      return;
    }
    const button = target.closest<HTMLElement>('[data-level]');
    if (!button) return;
    sfx.click();
    showLevel(Number(button.dataset.level));
  });

  app.querySelector<HTMLElement>('#sound-toggle')?.addEventListener('click', () => {
    save.sound = !save.sound;
    sfx.enabled = save.sound;
    persist(save);
    showMap();
  });

  app.querySelector<HTMLElement>('#open-chest')?.addEventListener('click', openChest);
  app.querySelector<HTMLElement>('#daily-bonus')?.addEventListener('click', claimDaily);
  app.querySelector<HTMLElement>('#daily-trial')?.addEventListener('click', () => {
    sfx.click();
    showDailyIntro();
  });

  app.querySelector<HTMLElement>('.hall-grid')?.addEventListener('click', (event) => {
    const card = (event.target as HTMLElement).closest<HTMLElement>('[data-hall]');
    if (!card) return;
    sfx.click();
    openHall(Number(card.dataset.hall));
  });

  app.querySelector<HTMLElement>('#reset')?.addEventListener('click', () => {
    if (!window.confirm('Сбросить весь прогресс, серию и монеты?')) return;
    const fresh = resetSave();
    Object.assign(save, fresh);
    applyHallTheme();
    showMap();
  });

}

function hallCard(hall: Hall): string {
  const restored = save.halls.includes(hall.id);
  const affordable = starsAvailable() >= hall.cost;
  const state = restored ? 'restored' : affordable ? 'available' : 'locked';
  return `<button class="hall-card ${state}" data-hall="${hall.id}" aria-label="${hall.name}">
      <span class="hall-ico">${restored ? hall.icon : '🔒'}</span>
      <span class="hall-name">${hall.name}</span>
      <span class="hall-cost">${restored ? '✓ восстановлен' : `★ ${hall.cost}`}</span>
    </button>`;
}

function hallsMarkup(): string {
  const restored = HALLS.filter((hall) => save.halls.includes(hall.id)).length;
  const allDone = restored === HALLS.length;
  return `<section class="halls">
      <div class="halls-head">
        <h3><span class="chapter-icon">🏰</span>Залы королевства</h3>
        <span class="halls-count">${restored} / ${HALLS.length}</span>
      </div>
      <p class="halls-note">${
        allDone
          ? 'Королевство сияет в полном блеске — спасибо, Ваше Величество!'
          : 'Восстанавливай залы за звёзды: меняется фон королевства и приходят награды.'
      }</p>
      <div class="hall-grid">${HALLS.map(hallCard).join('')}</div>
    </section>`;
}

function openHall(hallId: number) {
  const hall = hallById(hallId);
  if (!hall) return;
  const restored = save.halls.includes(hall.id);
  const missing = Math.max(0, hall.cost - starsAvailable());

  openModal(
    `<div class="hall-preview" style="--hp-top:${hall.theme.top};--hp-deep:${hall.theme.deep};--hp-accent:${hall.theme.accent}">
       <span class="hall-preview-ico">${hall.icon}</span>
     </div>
     <h2>${hall.name}</h2>
     <p class="muted">${hall.blurb}</p>
     <div class="reward">${hallRewardLine(hall)}</div>
     ${
       restored
         ? `<p class="hall-status">Зал восстановлен · фон королевства уже сменился</p>
            <button class="btn primary" data-act="ok">К карте</button>`
         : `<p class="hall-status">${missing > 0 ? `Не хватает ${missing} ★` : `Стоимость · ★ ${hall.cost}`}</p>
            <button class="btn primary" data-act="build" ${missing > 0 ? 'disabled' : ''}>Восстановить · ★ ${hall.cost}</button>
            <button class="btn ghost" data-act="cancel">Позже</button>`
     }`,
    (root, close) => {
      root.querySelector('[data-act="ok"]')?.addEventListener('click', () => {
        close();
        showMap();
      });
      root.querySelector('[data-act="cancel"]')?.addEventListener('click', () => {
        close();
        showMap();
      });
      root.querySelector('[data-act="build"]')?.addEventListener('click', () => {
        if (save.halls.includes(hall.id)) return;
        if (starsAvailable() < hall.cost) {
          toast('Не хватает звёзд — проходи уровни');
          return;
        }
        save.starsSpent += hall.cost;
        save.halls = [...save.halls, hall.id];
        save.coins += hall.reward.coins;
        save.chests += hall.reward.chests;
        persist(save);
        sfx.win();
        close();
        applyHallTheme();
        showMap();
        toast(`${hall.name} восстановлен`);
      });
    },
  );
}

function levelNode(id: number): string {
  const unlocked = id <= save.unlocked;
  const stars = save.stars[id] ?? 0;
  const isCurrent = id === save.unlocked;
  return `<button
      class="level-node ${unlocked ? 'open' : 'locked'} ${stars > 0 ? 'done' : ''} ${isCurrent ? 'current' : ''}"
      data-level="${id}"
      ${unlocked ? '' : 'disabled'}>
      <span class="node-face">${unlocked ? `<span class="node-num">${id}</span>` : '<span class="node-lock">🔒</span>'}</span>
      ${unlocked ? starsMarkup(stars) : ''}
    </button>`;
}

function openChest() {
  if (save.chests <= 0) return;
  const reward = 110 + 20 * Math.min(save.bestStreak, 5);
  save.chests -= 1;
  save.coins += reward;
  persist(save);
  sfx.win();
  openModal(
    `<div class="chest-big">🎁</div>
     <h2>Сундук открыт!</h2>
     <p class="muted">Королевская казна пополнилась — серия побед ${save.bestStreak} 🔥</p>
     <div class="reward">🪙 +${reward}</div>
     <button class="btn primary" data-act="ok">Отлично</button>`,
    (root) => {
      root.querySelector<HTMLElement>('[data-act="ok"]')?.addEventListener('click', showMap);
    },
  );
}

function claimDaily() {
  const daily = dailyStatus(save);
  if (!daily.available) {
    toast('Бонус уже получен — приходи завтра');
    return;
  }
  const reward = DAILY_REWARDS[daily.day - 1];
  const chestBonus = daily.day === 7;
  save.coins += reward;
  if (chestBonus) save.chests += 1;
  save.daily = { last: dateKey(), day: daily.day };
  persist(save);
  sfx.win();
  for (let i = 0; i < 3; i++) setTimeout(() => sfx.star(i), 200 + i * 130);

  const strip = DAILY_REWARDS.map((value, i) => {
    const day = i + 1;
    const cls = day < daily.day ? 'past' : day === daily.day ? 'today' : '';
    return `<div class="day ${cls}"><b>${day}</b><span>🪙${value}</span></div>`;
  }).join('');

  openModal(
    `<h2>Ежедневный бонус</h2>
     <p class="muted">День ${daily.day} из 7 · серия визитов</p>
     <div class="day-strip">${strip}</div>
     <div class="reward">🪙 +${reward}${chestBonus ? ' · 🎁 +1 сундук' : ''}</div>
     <button class="btn primary" data-act="ok">Забрать</button>`,
    (root) => {
      root.querySelector<HTMLElement>('[data-act="ok"]')?.addEventListener('click', showMap);
    },
  );
}

function goalChip(kind: string, icon: string, left: number): string {
  return `<div class="goal ${left === 0 ? 'done' : ''}">
      <span class="goal-ico ${kind}">${icon}</span>
      <span class="goal-num">${left}</span>
    </div>`;
}

function goalMarkup(level: Level, state: SimState): string {
  return level.objectives
    .map((objective) => {
      if (objective.kind === 'jelly') {
        // Цель льда считается в слоях: клетка в два слоя — это два попадания.
        return goalChip('jelly', '✦', state.jelly.reduce((sum, value) => sum + value, 0));
      }
      if (objective.kind === 'box') {
        return goalChip('box', '📦', state.boxes.filter((value) => value > 0).length);
      }
      if (objective.kind === 'chain') {
        return goalChip('chain', '⛓', state.chains.filter((value) => value > 0).length);
      }
      const left = Math.max(0, objective.count - (state.collected[objective.color] ?? 0));
      return `<div class="goal ${left === 0 ? 'done' : ''}">
          <span class="goal-ico">${gemSvg(objective.color)}</span>
          <span class="goal-num">${left}</span>
        </div>`;
    })
    .join('');
}

function objectivesDone(level: Level, state: SimState): boolean {
  return level.objectives.every((objective) => {
    if (objective.kind === 'jelly') return state.jelly.every((value) => value === 0);
    if (objective.kind === 'box') return state.boxes.every((value) => value === 0);
    if (objective.kind === 'chain') return state.chains.every((value) => value === 0);
    return (state.collected[objective.color] ?? 0) >= objective.count;
  });
}

function adjacent(a: number, b: number, w: number): boolean {
  const ax = a % w;
  const ay = Math.floor(a / w);
  const bx = b % w;
  const by = Math.floor(b / w);
  return Math.abs(ax - bx) + Math.abs(ay - by) === 1;
}

function levelGoalChips(level: Level): string {
  return level.objectives
    .map((objective) => {
      if (objective.kind === 'jelly') {
        const layers = level.jelly.reduce((sum, value) => sum + value, 0);
        return `<span class="goal"><span class="goal-ico jelly">✦</span>лёд ×${layers}</span>`;
      }
      if (objective.kind === 'box') {
        const cells = level.boxes.filter((value) => value > 0).length;
        return `<span class="goal"><span class="goal-ico box">📦</span>ящики ×${cells}</span>`;
      }
      if (objective.kind === 'chain') {
        const cells = level.chains.filter((value) => value > 0).length;
        return `<span class="goal"><span class="goal-ico chain">⛓</span>цепи ×${cells}</span>`;
      }
      return `<span class="goal"><span class="goal-ico">${gemSvg(objective.color)}</span>собрать ${objective.count}</span>`;
    })
    .join('');
}

/** Карточка перед стартом: цели, ходы, пороги звёзд и награда за них. */
function levelIntro(id: number, onStart: () => void) {
  const level = getLevel(id);
  const starCards = level.starScores
    .map(
      (threshold, index) => `<div class="star-goal">
        <span class="star on sm">★</span>
        <b>${formatScore(threshold)}</b>
        <small>🪙 ${coinsForStars(index + 1)}</small>
      </div>`,
    )
    .join('');

  openModal(
    `<div class="intro-kicker">Глава ${level.chapter + 1} · ${CHAPTERS[level.chapter].title}</div>
     <h2>Уровень ${id}</h2>
     <div class="intro-goals">${levelGoalChips(level)}</div>
     <div class="star-goals">${starCards}</div>
     <p class="muted">Ходов: <b>${level.moves}</b> · звёзды даются за очки</p>
     <button class="btn primary" data-act="start">В бой</button>
     <button class="btn ghost" data-act="map">К карте</button>`,
    (root, close) => {
      root.querySelector('[data-act="start"]')?.addEventListener('click', () => {
        sfx.click();
        close();
        onStart();
      });
      root.querySelector('[data-act="map"]')?.addEventListener('click', () => {
        sfx.click();
        close();
        showMap();
      });
    },
  );
}

/** Карточка испытания дня: сегодняшние цели, пороги и награда. */
function showDailyIntro() {
  const today = dateKey();
  const trial = dailyTrial(today);
  const level = trial.level;
  const claimed = save.trial.last === today;
  const streak = trialStreak(save);
  const todayStreak = claimed ? streak.current : streak.next;
  const bonus = trialStreakBonus(todayStreak);
  const starCards = level.starScores
    .map(
      (threshold, index) => `<div class="star-goal">
        <span class="star on sm">★</span>
        <b>${formatScore(threshold)}</b>
        <small>🪙 ${dailyReward(index + 1) + bonus}</small>
      </div>`,
    )
    .join('');

  openModal(
    `<div class="intro-kicker">Испытание дня · ${formatDay(today)}</div>
     <h2>Один расклад на всех</h2>
     <p class="muted">Доска, цели и ходы заданы датой — сегодня они одинаковы у всех игроков.</p>
     <div class="intro-goals">${levelGoalChips(level)}</div>
     <div class="star-goals">${starCards}</div>
     <p class="streak-line">${trialStreakLine(todayStreak)}${
       bonus > 0 ? ` · прибавка 🪙 +${bonus}` : ''
     }</p>
     <p class="muted">Ходов: <b>${level.moves}</b> · ${
       claimed ? 'награда сегодня уже получена' : 'награда за звёзды — раз в день'
     } · играй каждый день, и награда растёт</p>
     <button class="btn primary" data-act="start">${claimed ? 'Сыграть ещё' : 'Начать'}</button>
     <button class="btn ghost" data-act="map">К карте</button>`,
    (root, close) => {
      root.querySelector('[data-act="start"]')?.addEventListener('click', () => {
        sfx.click();
        close();
        buildLevel(0, trial);
      });
      root.querySelector('[data-act="map"]')?.addEventListener('click', () => {
        sfx.click();
        close();
        showMap();
      });
    },
  );
}

function showLevel(id: number) {
  const chapter = chapterOf(id);
  if (!save.seenScenes.includes(chapter)) {
    save.seenScenes.push(chapter);
    persist(save);
    playScene(chapter, () => levelIntro(id, () => buildLevel(id)));
    return;
  }
  levelIntro(id, () => buildLevel(id));
}

function buildLevel(id: number, trial?: DailyTrial) {
  const level = trial ? trial.level : getLevel(id);
  const rng = trial ? mulberry32(trial.boardSeed) : Math.random;
  const size = 8;
  const state: SimState = {
    board: applyObstacles(makeBoard(size, size, level.colors, rng), level.boxes, level.colors, rng),
    jelly: level.jelly.slice(),
    chains: level.chains.slice(),
    boxes: level.boxes.slice(),
    collected: new Array<number>(6).fill(0),
    score: 0,
    colors: level.colors,
    rng,
  };
  const displayJelly = level.jelly.slice();

  let moves = level.moves;
  /** Сколько ходов выдано за партию: разница с `moves` — сколько сыграно. */
  let granted = level.moves;
  /** Единственный счёт партии: он же на табло, он же в звёздах и рекордах. */
  let score = 0;
  /** Идёт розыгрыш оставшихся ходов: салют не добавляет очков, только цена хода. */
  let salute = false;
  let busy = false;
  let finished = false;
  let alive = true;
  let hammerMode = false;
  let selected = -1;
  let undoSnapshot: LevelSnapshot | null = null;

  app.className = 'screen level-screen';
  app.innerHTML = `
    <div class="level-hud">
      <button class="icon-btn" id="back" aria-label="К карте">‹</button>
      <div class="hud-center">
        <div class="level-title">${trial ? 'Испытание дня' : `Уровень ${id}`}</div>
        <div class="goals" id="goals"></div>
        <div class="star-meter" id="star-meter" title="1★ ${formatScore(level.starScores[0])} · 2★ ${formatScore(level.starScores[1])} · 3★ ${formatScore(level.starScores[2])}">
          <span class="sm-stars" aria-hidden="true"><i class="sm-star">★</i><i class="sm-star">★</i><i class="sm-star">★</i></span>
          <span class="sm-track"><i id="sm-fill"></i></span>
          <span class="sm-label" id="sm-label"></span>
        </div>
      </div>
      <div class="moves-badge" id="moves-badge"><b id="moves">${moves}</b><span>ходов</span></div>
    </div>
    <div class="board-area"><div class="board" id="board"></div></div>
    <div class="level-foot">
      <div class="score-pill">Очки <b id="score">0</b></div>
      <div class="coin-pill">🪙 <b id="coins">${save.coins}</b></div>
      <div class="boosters">
        <button class="booster hint" data-booster="hint" title="Подсказка: подсветить возможный ход" aria-label="Подсказать ход"><span class="booster-icon">💡</span><span class="booster-cost">${COST.hint}</span></button>
        <button class="booster undo" id="undo" title="Отменить последний ход" aria-label="Отменить ход" disabled>↩</button>
        <button class="booster" data-booster="hammer" title="Молот: убрать плитку, ящик или цепь"><span class="booster-icon">🔨</span><span class="booster-cost">${COST.hammer}</span></button>
        <button class="booster" data-booster="shuffle" title="Перемешать доску"><span class="booster-icon">🔀</span><span class="booster-cost">${COST.shuffle}</span></button>
        <button class="booster" data-booster="moves" title="Добавить 5 ходов"><span class="booster-icon">+5</span><span class="booster-cost">${COST.moves}</span></button>
      </div>
    </div>`;

  const boardEl = app.querySelector<HTMLElement>('#board')!;
  const goalsEl = app.querySelector<HTMLElement>('#goals')!;
  const movesEl = app.querySelector<HTMLElement>('#moves')!;
  const movesBadge = app.querySelector<HTMLElement>('#moves-badge')!;
  const scoreEl = app.querySelector<HTMLElement>('#score')!;
  const coinsEl = app.querySelector<HTMLElement>('#coins')!;
  const undoBtn = app.querySelector<HTMLButtonElement>('#undo')!;
  const smStars = [...app.querySelectorAll<HTMLElement>('.sm-star')];
  const smFill = app.querySelector<HTMLElement>('#sm-fill')!;
  const smLabel = app.querySelector<HTMLElement>('#sm-label')!;
  const view = new BoardView(boardEl, size, size);
  view.setJelly(displayJelly);
  view.render(state.board);
  view.setObstacles(state.chains, state.boxes);

  function syncUndo() {
    undoBtn.disabled = !undoSnapshot || busy || finished;
  }

  function updateStarMeter() {
    const reached = starLevel(level, score);
    smStars.forEach((star, index) => star.classList.toggle('on', index < reached));
    const from = reached === 0 ? 0 : level.starScores[reached - 1];
    const to = reached >= 3 ? from : level.starScores[reached];
    const ratio =
      reached >= 3 ? 1 : Math.max(0, Math.min(1, (score - from) / Math.max(1, to - from)));
    smFill.style.width = `${Math.round(ratio * 100)}%`;
    smLabel.textContent = reached >= 3 ? 'максимум' : `ещё ${formatScore(to - score)}`;
  }

  function refreshHud() {
    movesEl.textContent = String(moves);
    scoreEl.textContent = String(score);
    coinsEl.textContent = String(save.coins);
    goalsEl.innerHTML = goalMarkup(level, state);
    movesBadge.classList.toggle('low', moves <= 3 && !finished);
    updateStarMeter();
    syncUndo();
  }
  refreshHud();

  // Расклад без ходов может выпасть уже на сборке: тогда перемешиваем сразу,
  // иначе игрок упирается в тупик ещё до первого свайпа.
  if (!hasMoves(state.board, state.chains, state.boxes)) void autoShuffle();

  /** Подсвечивает возможный ход; false — если показать нечего. */
  function showHint(): boolean {
    if (busy || finished || !alive || hammerMode) return false;
    const hint = findHint(state.board, state.chains, state.boxes, state.jelly, {
      goals: level.objectives,
      colors: level.colors,
      collected: state.collected,
    });
    if (!hint) {
      toast('Ходов не видно — перемешиваем доску');
      void autoShuffle();
      return false;
    }
    selected = -1;
    view.select(-1);
    view.hint([hint.a, hint.b], hint.score > 0 ? `≈ +${formatScore(hint.score)} очков` : '');
    sfx.click();
    return true;
  }

  function takeSnapshot(): LevelSnapshot {
    return {
      cells: state.board.cells.map((tile) => (tile ? { ...tile } : null)),
      jelly: state.jelly.slice(),
      chains: state.chains.slice(),
      boxes: state.boxes.slice(),
      collected: state.collected.slice(),
      displayJelly: displayJelly.slice(),
      score,
      moves,
    };
  }

  function applySnapshot(snapshot: LevelSnapshot) {
    state.board = {
      w: size,
      h: size,
      cells: snapshot.cells.map((tile) => (tile ? { ...tile } : null)),
    };
    state.jelly = snapshot.jelly.slice();
    state.chains = snapshot.chains.slice();
    state.boxes = snapshot.boxes.slice();
    state.collected = snapshot.collected.slice();
    displayJelly.splice(0, displayJelly.length, ...snapshot.displayJelly);
    score = snapshot.score;
    moves = snapshot.moves;
    selected = -1;
    view.render(state.board);
    view.setJelly(displayJelly);
    view.setObstacles(state.chains, state.boxes);
    view.select(-1);
    refreshHud();
  }

  undoBtn.addEventListener('click', () => {
    if (busy || finished || !alive || !undoSnapshot) return;
    const snapshot = undoSnapshot;
    undoSnapshot = null;
    view.clearHint();
    sfx.click();
    applySnapshot(snapshot);
    toast('Ход отменён');
  });

  function boardPop(text: string, variant = '') {
    const area = app.querySelector<HTMLElement>('.board-area');
    if (!area) return;
    const el = document.createElement('div');
    el.className = `combo-pop ${variant}`.trim();
    el.textContent = text;
    area.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  const SPECIAL_NAMES: Record<string, string> = {
    row: 'Полосатый камень',
    col: 'Полосатый камень',
    bomb: 'Бомба!',
    rainbow: 'Радуга!',
  };

  async function playSteps(steps: Step[], pace = 1) {
    // тот же темп уходит в CSS, поэтому анимации не обрываются таймером
    const tempo = view.setPace(pace);
    const wait = (base: number) => sleep(Math.max(80, base * tempo));
    for (const step of steps) {
      if (!alive) return;
      if (step.kind === 'clear') {
        for (const blast of step.blasts) view.blast(blast.index, blast.special);
        view.flashClear(step.cleared);
        sfx.match(step.combo);
        if (step.combo >= 2) boardPop(`Комбо ×${step.combo}`, step.combo >= 4 ? 'hot' : '');
        const made = step.spawned.find((spawn) => spawn.tile.special !== 'none');
        if (made) boardPop(SPECIAL_NAMES[made.tile.special] ?? '', 'spawn');
        if (step.jellyHits.length > 0) {
          for (const idx of step.jellyHits) {
            displayJelly[idx] = Math.max(0, displayJelly[idx] - 1);
          }
          sfx.crack();
        }
        if (step.boxesHit.length > 0 || step.chainsHit.length > 0) {
          view.hitObstacles(step.chainsHit, step.boxesHit);
          sfx.crack();
        }
        if (!salute) score += step.scoreGain;
        refreshHud();
        // дождаться, пока камни доиграют исчезновение, и только потом падать
        await wait(210);
        if (!alive) return;
        view.render(step.board);
        view.setJelly(displayJelly);
        view.setObstacles(step.chains, step.boxes);
        await wait(230);
      } else {
        view.render(step.board);
        await wait(230);
      }
    }
  }

  function finishCheck() {
    if (finished || !alive) return;
    if (objectivesDone(level, state)) {
      finished = true;
      void finishWithBonus();
      return;
    }
    if (moves <= 0) {
      finished = true;
      void runLose();
      return;
    }
    if (!hasMoves(state.board, state.chains, state.boxes)) void autoShuffle();
  }

  /**
   * Салют на финише: каждый неиспользованный ход становится бомбой. Очки даёт
   * не взрыв, а сам ход — непотраченные ходы стоят по среднему сыгранному ходу
   * этой партии, и прибавка сразу попадает в единственный счёт партии.
   */
  async function runBonus() {
    const total = moves;
    if (total <= 0) return;
    const pace = total > 12 ? 0.45 : total > 6 ? 0.6 : 0.8;
    // темп салюта задаём сразу: от него же считаем полёт бомбы до взрыва
    const tempo = view.setPace(pace);
    // каскады бомб — только зрелище: в счёт они не идут, иначе итог решает случай
    salute = true;
    const bonus = bonusForRun(score, Math.max(1, granted - total), total);
    score += bonus;
    refreshHud();
    toast(`Неиспользованных ходов: ${total} · +${formatScore(bonus)} очков`);

    for (let i = 0; i < total; i++) {
      if (!alive) return;
      const bomb = dropBonusBomb(state);
      if (!bomb) break;
      moves -= 1;
      refreshHud();
      view.render(bomb.board);
      view.setObstacles(state.chains, state.boxes);
      // даём бомбе долететь до места, прежде чем она взорвётся
      await sleep(Math.max(110, 240 * tempo));
      if (!alive) return;
      view.blast(bomb.index, 'bomb');
      await playSteps(bomb.steps, pace);
    }

    if (!alive) return;
    boardPop('Салют!', 'hot');
    await sleep(240);
  }

  async function finishWithBonus() {
    await runBonus();
    if (!alive) return;
    await runWin();
  }

  function freshBoard() {
    const board = makeBoard(size, size, level.colors, rng);
    return applyObstacles(board, state.boxes, level.colors, rng);
  }

  async function autoShuffle() {
    // busy держит доску до конца перемешивания: иначе свайп во время
    // перерисовки применяется к новой доске, а рендер затирает его.
    if (busy) return;
    busy = true;
    toast('Ходов нет — перемешиваем!');
    // Пересдаём с тем же генератором уровня, пока не выпадет доска с ходами:
    // у испытания дня генератор задан датой, поэтому расклад остаётся общим
    // для всех игроков, но мёртвым второй раз подряд уже не будет.
    for (let attempt = 0; attempt < 32; attempt++) {
      state.board = freshBoard();
      if (hasMoves(state.board, state.chains, state.boxes)) break;
    }
    view.render(state.board);
    view.setObstacles(state.chains, state.boxes);
    await sleep(320);
    busy = false;
  }

  async function doSwap(a: number, b: number) {
    busy = true;
    view.clearHint();
    const before = takeSnapshot();
    const result = resolveAfterSwap(state, a, b);
    if (!result) {
      view.render(state.board);
      view.shake([a, b]);
      sfx.bad();
      busy = false;
      return;
    }
    view.render(result.afterSwap);
    sfx.swap();
    await sleep(230);
    moves -= 1;
    refreshHud();
    await playSteps(result.steps);
    if (!alive) return;
    undoSnapshot = before;
    busy = false;
    refreshHud();
    finishCheck();
  }

  async function useHammer(index: number) {
    busy = true;
    view.clearHint();
    undoSnapshot = null;
    const steps = resolveHammer(state, index);
    await playSteps(steps);
    if (!alive) return;
    busy = false;
    finishCheck();
  }

  async function doShuffle() {
    busy = true;
    view.clearHint();
    undoSnapshot = null;
    state.board = freshBoard();
    view.render(state.board);
    view.setObstacles(state.chains, state.boxes);
    await sleep(320);
    if (!alive) return;
    busy = false;
    finishCheck();
  }

  async function runWin() {
    const stars = starLevel(level, score);
    // Награда, серия и сундук — только за первое прохождение уровня:
    // забег на повтор — это не печатный станок монет и сундуков.
    const firstClear = !save.cleared.includes(id);
    const reward = firstClear ? coinsForStars(stars) : 0;

    if (trial) {
      const firstToday = save.trial.last !== trial.date;
      const before = trialStreak(save);
      const streak = firstToday ? before.next : before.current;
      const bonus = trialStreakBonus(streak);
      const dailyCoins = dailyReward(stars);
      const totalCoins = dailyCoins + bonus;
      if (firstToday) {
        save.coins += totalCoins;
        save.trial.streak = streak;
      }
      save.trial.last = trial.date;
      save.trial.stars = firstToday ? stars : Math.max(save.trial.stars, stars);
      save.trial.best = Math.max(save.trial.best, stars);
      persist(save);
      const streakNote = `${trialStreakLine(streak)}${
        firstToday && bonus > 0 ? ` · 🪙 +${bonus} за серию` : ''
      }`;

      sfx.win();
      for (let i = 0; i < stars; i++) setTimeout(() => sfx.star(i), 380 + i * 160);
      await sleep(340);
      if (!alive) return;

      openModal(
        `<div class="modal-stars">${starsMarkup(stars, 'lg')}</div>
         <h2>Испытание пройдено!</h2>
         <p class="muted">Расклад дня · очки <b>${formatScore(score)}</b></p>
         <div class="reward">${firstToday ? `🪙 +${totalCoins}` : 'награда сегодня уже получена'}</div>
         <p class="streak-line">${streakNote}</p>
         <p class="muted small">Лучший результат: ${starsMarkup(Math.max(save.trial.stars, stars))}</p>
         <button class="btn primary" data-act="again">Ещё раз</button>
         <button class="btn ghost" data-act="map">К карте</button>`,
        (root) => {
          root.querySelector('[data-act="again"]')?.addEventListener('click', () => buildLevel(id, trial));
          root.querySelector('[data-act="map"]')?.addEventListener('click', showMap);
        },
      );
      return;
    }

    save.stars[id] = Math.max(save.stars[id] ?? 0, stars);
    let chestEarned = false;
    if (firstClear) {
      save.coins += reward;
      save.cleared.push(id);
      save.unlocked = Math.min(LEVEL_COUNT, Math.max(save.unlocked, id + 1));
      save.streak += 1;
      save.bestStreak = Math.max(save.bestStreak, save.streak);
      save.chestProgress += 1;
      if (save.chestProgress >= CHEST_WINS) {
        save.chestProgress = 0;
        save.chests += 1;
        chestEarned = true;
      }
    }
    persist(save);

    sfx.win();
    for (let i = 0; i < stars; i++) setTimeout(() => sfx.star(i), 380 + i * 160);
    await sleep(340);
    if (!alive) return;

    const streakLine =
      firstClear && save.streak > 1
        ? `<p class="streak-line">🔥 Серия побед: ${save.streak}</p>`
        : '';
    const rewardLine = firstClear
      ? `<div class="reward">🪙 +${reward}</div>`
      : `<p class="muted small">Повторное прохождение · награда только за первое</p>`;
    const chestLine = !firstClear
      ? ''
      : chestEarned
        ? `<p class="chest-line">🎁 Сундук за серию! Забери его на карте</p>`
        : `<p class="muted small">Сундук: ${save.chestProgress} / ${CHEST_WINS} побед</p>`;

    openModal(
      `<div class="modal-stars">${starsMarkup(stars, 'lg')}</div>
       <h2>Победа!</h2>
       <p class="muted">Уровень ${id} пройден · очки <b>${formatScore(score)}</b></p>
       ${streakLine}
       ${rewardLine}
       ${chestLine}
       <button class="btn primary" data-act="next">${id < LEVEL_COUNT ? 'Следующий уровень' : 'К карте'}</button>
       <button class="btn ghost" data-act="map">К карте</button>`,
      (root) => {
        root.querySelector('[data-act="next"]')?.addEventListener('click', () => {
          if (id < LEVEL_COUNT) showLevel(id + 1);
          else showMap();
        });
        root.querySelector('[data-act="map"]')?.addEventListener('click', () => showMap());
      },
    );
  }

  async function runLose() {
    if (trial) {
      sfx.lose();
      openModal(
        `<h2>Ходы закончились</h2>
         <p class="muted">Испытание дня не сдано — расклад тот же, попробуй ещё раз. Награда ждёт до полуночи.</p>
         <button class="btn gold" data-act="moves">+5 ходов · ${COST.moves} 🪙</button>
         <button class="btn primary" data-act="retry">Ещё раз</button>
         <button class="btn ghost" data-act="map">К карте</button>`,
        (root, close) => {
          root.querySelector('[data-act="moves"]')?.addEventListener('click', () => {
            if (save.coins < COST.moves) {
              toast('Не хватает монет');
              return;
            }
            save.coins -= COST.moves;
            persist(save);
            moves += 5;
            granted += 5;
            if (undoSnapshot) undoSnapshot.moves += 5;
            finished = false;
            refreshHud();
            close();
          });
          root.querySelector('[data-act="retry"]')?.addEventListener('click', () => buildLevel(id, trial));
          root.querySelector('[data-act="map"]')?.addEventListener('click', () => showMap());
        },
      );
      return;
    }

    save.streak = 0;
    persist(save);
    sfx.lose();
    openModal(
      `<h2>Ходы закончились</h2>
       <p class="muted">Цели почти достигнуты — попробуй ещё раз. Серия побед обнулилась.</p>
       <button class="btn gold" data-act="moves">+5 ходов · ${COST.moves} 🪙</button>
       <button class="btn primary" data-act="retry">Ещё раз</button>
       <button class="btn ghost" data-act="map">К карте</button>`,
      (root, close) => {
        root.querySelector('[data-act="moves"]')?.addEventListener('click', () => {
          if (save.coins < COST.moves) {
            toast('Не хватает монет');
            return;
          }
          save.coins -= COST.moves;
          persist(save);
          moves += 5;
          granted += 5;
          if (undoSnapshot) undoSnapshot.moves += 5;
          finished = false;
          refreshHud();
          close();
        });
        root.querySelector('[data-act="retry"]')?.addEventListener('click', () => buildLevel(id));

        root.querySelector('[data-act="map"]')?.addEventListener('click', () => showMap());
      },
    );
  }

  const SWIPE_DISTANCE = 14;

  function handleTap(index: number) {
    if (selected === index) {
      selected = -1;
      view.select(-1);
      return;
    }
    if (selected < 0) {
      selected = index;
      view.select(index);
      sfx.click();
      return;
    }
    if (adjacent(selected, index, size)) {
      if (state.chains[selected] > 0 || state.chains[index] > 0) {
        toast('Цепь держит камень — разбей её совпадением');
        sfx.bad();
        return;
      }
      const from = selected;
      selected = -1;
      view.select(-1);
      void doSwap(from, index);
    } else {
      selected = index;
      view.select(index);
      sfx.click();
    }
  }

  function handleSwipe(from: number, dx: number, dy: number) {
    const x = from % size;
    const y = Math.floor(from / size);
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const tx = x + (horizontal ? (dx > 0 ? 1 : -1) : 0);
    const ty = y + (horizontal ? 0 : dy > 0 ? 1 : -1);
    selected = -1;
    view.select(-1);
    if (tx < 0 || ty < 0 || tx >= size || ty >= size) return;
    const to = ty * size + tx;
    if (state.chains[from] > 0 || state.chains[to] > 0) {
      toast('Цепь держит камень — разбей её совпадением');
      sfx.bad();
      return;
    }
    void doSwap(from, to);
  }

  let gesture: { index: number; x: number; y: number } | null = null;

  boardEl.addEventListener('pointerdown', (event) => {
    if (busy || finished || !alive) return;
    const index = view.indexFromEvent(event);
    if (index < 0) return;

    if (hammerMode) {
      hammerMode = false;
      boardEl.classList.remove('hammer');
      if (save.coins < COST.hammer) {
        toast('Не хватает монет');
        return;
      }
      save.coins -= COST.hammer;
      persist(save);
      refreshHud();
      sfx.crack();
      void useHammer(index);
      return;
    }

    gesture = { index, x: event.clientX, y: event.clientY };
  });

  boardEl.addEventListener('pointerup', (event) => {
    if (!gesture) return;
    const start = gesture;
    gesture = null;
    if (busy || finished || !alive) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.hypot(dx, dy) >= SWIPE_DISTANCE) handleSwipe(start.index, dx, dy);
    else handleTap(start.index);
  });

  boardEl.addEventListener('pointercancel', () => {
    gesture = null;
  });

  app.querySelectorAll<HTMLElement>('.booster').forEach((button) => {
    button.addEventListener('click', () => {
      if (busy || finished || !alive) return;
      const kind = button.dataset.booster;
      if (!kind) return;
      if (kind === 'hint') {
        if (save.coins < COST.hint) {
          toast('Не хватает монет');
          return;
        }
        view.clearHint();
        if (!showHint()) return;
        save.coins -= COST.hint;
        persist(save);
        refreshHud();
        return;
      }
      if (kind === 'hammer') {
        if (save.coins < COST.hammer) {
          toast('Не хватает монет');
          return;
        }
        hammerMode = true;
        boardEl.classList.add('hammer');
        toast('Ударь по плитке, ящику или цепи');
      } else if (kind === 'shuffle') {
        if (save.coins < COST.shuffle) {
          toast('Не хватает монет');
          return;
        }
        save.coins -= COST.shuffle;
        persist(save);
        refreshHud();
        void doShuffle();
      } else {
        if (save.coins < COST.moves) {
          toast('Не хватает монет');
          return;
        }
        save.coins -= COST.moves;
        persist(save);
        moves += 5;
        granted += 5;
        if (undoSnapshot) undoSnapshot.moves += 5;
        refreshHud();
        sfx.star(0);
        toast('+5 ходов');
      }
    });
  });

  app.querySelector<HTMLElement>('#back')?.addEventListener('click', () => {
    alive = false;
    showMap();
  });
}

applyHallTheme();
showMap();
if (!save.seenScenes.includes(0)) {
  save.seenScenes.push(0);
  persist(save);
  playScene(0, () => {});
}
