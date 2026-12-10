// 소개 페이지 움직임. 장면마다 '진행도'(0 = 장면 시작, 1 = 장면 끝)를 스크롤에서 읽어 그린다.
// 움직임 줄이기 설정이면 아무것도 움직이지 않고 내용을 차례로 그대로 보여 준다.
// 확인용: 주소 끝에 ?p=0.4 (첫 화면) / ?t=0.4 (01) / ?m=0.4 (02) / ?r=0.4 (03) / ?a=0.4 (04) / ?l=0.4 (05) / ?e=0.4 (06) / ?f=0.4 (07) / ?c=0.4 (마지막) 를 붙이면 그 순간에 멈춘 화면을 보여 준다.
// 1보다 큰 값(예: ?t=1.2)은 장면이 끝나고 위로 빠져나가는 중인 모습이다.

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const seg = (p, a, b) => clamp01((p - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;

const SMOOTH = 0.14;          // 스크롤을 따라가는 부드러움 (작을수록 더 미끄러짐)
const PLAY_RATE = 0.28;       // 움직임이 1초에 나아갈 수 있는 최대 진행도 (장면 하나를 아무리 빨리 넘겨도 약 3.5초에 걸쳐 재생)
const motion = document.documentElement.classList.contains('motion');
const params = new URLSearchParams(location.search);

// 장면 하나를 스크롤에 붙인다. paint(진행도, 빠져나감)를 부드럽게 따라가며 부르고, 크기가 바뀌면 measure()를 다시 부른다.
// 빠져나감: 장면이 끝난 뒤 화면 위로 밀려 올라가는 정도 (0 = 아직 그대로, 1 = 화면 한 장만큼 다 올라감)
function scrub(section, key, paint, measure) {
  let frozen = params.get(key);
  // 멈춤 주소는 사진 찍기용: 사람이 직접 스크롤하면 바로 풀려서 움직임이 스크롤을 따라간다
  const release = () => { frozen = null; };
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((type) => window.addEventListener(type, release, { once: true, passive: true }));
  let shown = -1;
  let running = false;
  const run = () => section.offsetHeight - window.innerHeight;
  const progress = () => {
    const r = run();
    const end = r > 0 ? 1 + window.innerHeight / r : 0;
    const real = r > 0 ? Math.min(end, Math.max(0, -section.getBoundingClientRect().top / r)) : 0;
    // 멈춤 주소라도 앞 장면이 아직 빠져나가는 중이거나 이 장면이 지나갔으면 실제 스크롤을 따라 숨어서 다른 장면과 겹치지 않는다
    const scrolled = -section.getBoundingClientRect().top;
    const prevGone = section.offsetTop === 0 || scrolled >= LEAVE_FADE * window.innerHeight;
    const onScreen = prevGone && real < end;
    return frozen !== null && onScreen ? Math.min(2, Math.max(0, Number(frozen) || 0)) : real;
  };
  const leaveOf = (v) => (run() > 0 ? clamp01(((v - 1) * run()) / window.innerHeight) : 0);
  // 빠져나감은 실제 스크롤을 따른다: 움직임이 늦게 따라와도 지나간 장면이 다음 장면 위에 겹쳐 남지 않게
  const draw = (v, real = v) => {
    // 아직 아래에서 올라오는 중인 장면은(내용이 안 보여도) 앞 장면 위를 덮고 있으므로 클릭을 앞 장면에 넘긴다
    section.style.pointerEvents = section.getBoundingClientRect().top > 1 ? 'none' : '';
    paint(clamp01(v), leaveOf(real));
  };
  let last = 0;
  function tick(now) {
    const target = progress();
    const dt = Math.min(0.1, Math.max(0, now - last) / 1000);
    last = now;
    // 트랙패드로 휙 넘겨도 움직임이 건너뛰지 않고 제 속도로 재생되도록, 한 번에 나아가는 폭을 PLAY_RATE 로 묶는다
    const next = shown < 0 ? target : shown + Math.sign(target - shown) * Math.min(Math.abs(target - shown) * SMOOTH, PLAY_RATE * dt);
    const settled = Math.abs(target - next) < 0.0005;
    shown = settled ? target : next;
    draw(shown, target);
    if (settled) running = false;
    else requestAnimationFrame(tick);
  }
  const wake = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } };
  const remeasure = () => { measure(); shown = -1; wake(); };
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', remeasure);
  document.fonts?.ready.then(remeasure);
  measure();
  wake();
  return { repaint: () => draw(shown < 0 ? progress() : shown) };
}

// ===================== 1장면(hero) =====================
// 처음엔 흑연 화면에 큰 이름과 0→100% 숫자. 스크롤하면 세로 기둥 6개가 왼쪽부터 올라가 계단 모양이 되고,
// 이름은 작아지며 왼쪽 위로 간 뒤, 프로그램을 설명하는 한 문장이 낱말마다 차례로 진해지고 숫자 세 개가 떠오른다.
const COLS = [0.04, 0.56];    // 이 구간에 기둥 6개가 모두 올라간다
const COL_LEN = 0.28;         // 기둥 한 개가 올라가는 데 걸리는 폭
const NAME = [0.48, 0.72];    // 이 구간에 이름이 왼쪽 위로 간다 (마지막 기둥과 겹쳐 시작)
const STAGE_IN = [0.6, 0.8];  // 이름이 비킨 뒤 글이 나타나는 구간
const WORDS = [0.64, 0.88];   // 이 구간에 문장의 낱말이 처음부터 끝까지 진해진다
const WORD_DIM = 0.16;        // 아직 안 읽은 낱말의 진하기
const WORD_LEN = 0.05;        // 낱말 하나가 진해지는 데 걸리는 폭
const FACTS_FROM = 0.84;      // 숫자 세 개가 떠오르기 시작하는 때
const FACT_GAP = 0.04;        // 숫자끼리 출발 간격
const FACT_LEN = 0.1;         // 하나가 떠오르는 데 걸리는 폭
const FACT_RISE = 24;         // 숫자가 떠오르는 거리(px)
const NAME_W = 150;           // 왼쪽 위에 도착한 이름의 너비(px) — 작을수록 작게
const NAME_MARGIN = 28;       // 왼쪽 위 여백(px)
const INTRO_MS = 2500;        // 처음 인트로(마크 → 이름 → 기둥 선) 전체 길이(ms) — site.css 인트로 시간과 같게

const hero = document.getElementById('hero');
if (motion && hero) {
  const pin = hero.querySelector('.pin');
  const panels = [...hero.querySelectorAll('.panels li')];
  const lead = hero.querySelector('.lead');
  // 문장을 낱말 단위로 나눈다 (글은 HTML에 그대로 있어 스크립트가 없어도 읽힌다)
  const words = lead.textContent.trim().split(/\s+/).map((t) => Object.assign(document.createElement('span'), { className: 'w', textContent: t }));
  lead.replaceChildren(...words.flatMap((w, i) => (i ? [' ', w] : [w])));
  const facts = [...hero.querySelectorAll('.facts div')];
  const name = hero.querySelector('.name');
  const stage = hero.querySelector('.stage');
  const hint = hero.querySelector('.hint');
  const mark = hero.querySelector('.hero-mark');
  const brand = document.querySelector('.brandmark');
  const spread = COLS[1] - COLS[0] - COL_LEN;
  const startOf = panels.map((_, i) => COLS[0] + (i / (panels.length - 1)) * spread);
  let box = {};
  let loaded = ['p', 't', 'm', 'r'].some((k) => params.has(k));

  function measure() {
    name.style.transform = 'none';
    const r = name.getBoundingClientRect();
    name.style.transform = '';
    const k = NAME_W / r.width;
    const railH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rail-h'));
    box = { left: r.left, top: r.top, width: r.width, landTop: Math.max(8, (railH - r.height * k) / 2) };
    // 이어받는 이름: 도착한 이름과 같은 글자 크기·자리
    brand.style.fontSize = `${parseFloat(getComputedStyle(name).fontSize) * k}px`;
    brand.style.left = `${NAME_MARGIN}px`;
    brand.style.top = `${box.landTop}px`;
  }

  function paint(p) {
    panels.forEach((el, i) => {
      el.style.transform = `translate3d(0, ${-easeIO(seg(p, startOf[i], startOf[i] + COL_LEN)) * 112}%, 0)`;
    });
    stage.style.opacity = seg(p, STAGE_IN[0], STAGE_IN[1]);
    const wordStep = (WORDS[1] - WORDS[0] - WORD_LEN) / Math.max(1, words.length - 1);
    words.forEach((el, i) => {
      const from = WORDS[0] + i * wordStep;
      el.style.setProperty('--lit', WORD_DIM + (1 - WORD_DIM) * seg(p, from, from + WORD_LEN));
    });
    facts.forEach((el, i) => {
      const from = FACTS_FROM + i * FACT_GAP;
      const u = easeOut(seg(p, from, from + FACT_LEN));
      el.style.opacity = u;
      el.style.transform = `translate3d(0, ${(1 - u) * FACT_RISE}px, 0)`;
    });
    const m = easeIO(seg(p, NAME[0], NAME[1]));
    const scale = 1 + (NAME_W / box.width - 1) * m;
    name.style.transform = `translate(${(NAME_MARGIN - box.left) * m}px, ${(box.landTop - box.top) * m}px) scale(${scale})`;
    // 도착하면 고정 이름으로 바꾼다 (둘 다 보이면 섞기 효과가 서로 지워진다)
    const landed = p >= NAME[1];
    name.style.opacity = landed ? 0 : 1;
    brand.style.opacity = landed ? 1 : 0;
    hint.style.opacity = loaded ? 1 - seg(p, 0, 0.04) : 0;
    mark.style.opacity = 1 - seg(p, 0, 0.04);
  }

  const heroScene = scrub(hero, 'p', paint, measure);

  // 처음 인트로(마크 → 이름 → 기둥 선)가 끝날 때까지 스크롤을 막고, 끝나면 단계 이름이 나타나며 내려갈 수 있다.
  // 특정 장면으로 바로 온 주소면 인트로 없이 시작
  const html = document.documentElement;
  if (loaded) html.classList.add('no-intro');
  else html.style.overflow = 'hidden';
  setTimeout(() => {
    loaded = true;
    html.style.overflow = '';
    pin.classList.add('loaded');
    heroScene.repaint();
  }, loaded ? 0 : INTRO_MS);
}

// 바탕의 큰 장면 번호: 장면이 시작될 때 떠오르고, 진행하는 동안 천천히 위로 흘러간다
function paintNum(el, p) {
  el.style.opacity = 0.05 * easeOut(seg(p, 0, 0.12));
  el.style.transform = `translate3d(0, ${(0.5 - p) * NUM_DRIFT}px, 0)`;
}

// 설명 패널: 바탕이 먼저 들어오고, 안의 줄들이 하나씩 흐릿함에서 또렷해진다
function paintPanel(panel, p, from) {
  panel.style.opacity = easeOut(seg(p, from - 0.04, from + 0.06));
  [...panel.children].forEach((el, i) => {
    const start = from + i * EXPLAIN_GAP;
    const u = easeOut(seg(p, start, start + EXPLAIN_LEN));
    el.style.opacity = u;
    el.style.transform = `translate3d(0, ${(1 - u) * 28}px, 0)`;
    el.style.filter = `blur(${(1 - u) * 10}px)`;
  });
}

// 장면이 끝나고 위로 빠져나가는 동안 장면 전체를 흐리게 한다 (그 사이 다음 장면의 판이 같은 자리에서 떠오른다)
const LEAVE_FADE = 0.2;    // 화면 한 장 중 이만큼 올라가면 다 사라진다
function paintLeave(pin, out) {
  pin.style.opacity = 1 - easeIO(seg(out, 0, LEAVE_FADE));
}

// 판 안 요소의 왼쪽 위 (판 왼쪽 위 기준, 그린 크기 px)
function localBox(el, root) {
  let x = 0;
  let y = 0;
  for (let n = el; n && n !== root; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

// 움직임 줄이기: 판을 칸 너비에 맞게 줄여서 그대로 보여 준다
function fitStatic(box, el, size) {
  const room = box.clientWidth;
  const fit = Math.min(1, room / size.w);
  el.style.transform = `translateX(${(room - size.w * fit) / 2}px) scale(${fit})`;
  box.style.height = `${size.h * fit}px`;
}

// 판(02·03 장면)의 자리: 아래에서 떠올라 가운데 놓였다가(rise), 확대되며(z)
// 판의 가로 범위 [end.from, end.from + end.width]를
// 컴퓨터에선 오른쪽 설명 패널 왼쪽의 빈자리(view.room)에 꽉 차게(최대 END_MAX배) 가운데 놓고,
// 휴대폰에선 화면 너비의 end.span 만큼 키워 end.x 자리에 놓는다.
// 세로는 focus 상자를 컴퓨터에선 가운데, 휴대폰에선 위쪽(아래 설명 패널에 가리지 않게)에 맞춘다.
const END_MAX = 1.1;     // 확대 끝 배율 상한 (넓은 화면에서 지나치게 커지지 않게)
const ROOM_PAD = 32;     // 빈자리 양옆 여백(px)
function placeBoard(el, size, view, rise, z, end, focus) {
  const { fit, vw, vh, narrow, room } = view;
  const startScale = fit * (0.82 + 0.18 * rise);
  const endScale = narrow ? (vw * end.span) / end.width : Math.min(END_MAX, (room - 2 * ROOM_PAD) / end.width);
  const endX = narrow ? vw * end.x : (room - end.width * endScale) / 2;
  // 배율은 곱으로 키우고 위치는 배율에 맞춰 옮긴다: 판 위의 한 점을 향해 카메라가 다가가듯 옆으로 미끄러지지 않는다
  const scale = startScale * (endScale / startScale) ** z;
  const k = Math.abs(endScale - startScale) > 1e-3 ? (scale - startScale) / (endScale - startScale) : z;
  const startX = (vw - size.w * startScale) / 2;
  const startY = (vh - size.h * startScale) / 2 + (1 - rise) * vh * 0.35;
  const endY = narrow ? vh * 0.04 - focus.y * endScale : (vh - focus.h * endScale) / 2 - focus.y * endScale;
  const x = lerp(startX, endX - end.from * endScale, k);
  const y = lerp(startY, endY, k);
  el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
  el.style.opacity = rise;
}

// 확인용 ?t= / ?m= / ?r= 로 열면 그 장면으로 바로 내려간다 (앞 장면이 다 빠져나간 자리)
// (브라우저가 예전 스크롤 자리를 되살리지 않게 하고, 다 불러온 뒤에 내려간다)
function jumpTo(section) {
  history.scrollRestoration = 'manual';
  const go = () => window.scrollTo({ top: section.offsetTop + window.innerHeight, behavior: 'instant' });
  window.addEventListener('load', go);
  document.fonts?.ready.then(go);   // 글꼴이 늦게 와서 장면 높이가 바뀌어도 제자리로
  window.addEventListener('resize', go);   // 창 높이가 바뀌면 장면 길이(svh)도 바뀌어 자리가 어긋나므로 다시 맞춘다
}

// 장면 공통 틀: 위 단계 줄(지금 단계·처리 상태·6단계 진행 막대).
// 6단계 이름은 첫 화면 기둥에서 가져온다. 돌려주는 함수에 진행도를 주면 상태 글자·막대가 그 순간 값으로 바뀐다.
const STEP_NAMES = [...document.querySelectorAll('#hero .panels span')].map((el) => el.textContent);
const FRAME_IN = 0.05;   // 장면이 시작될 때 틀이 또렷해지는 폭 (앞 장면 틀과 같은 자리에서 바뀐다)
function setupFrame(pin) {
  const rail = pin.querySelector('.rail');
  const now = Number(rail.dataset.step);
  const track = rail.querySelector('.rl-track');
  track.innerHTML = STEP_NAMES.map((name, i) => {
    const kind = i + 1 < now ? 'done' : i + 1 === now ? 'now' : '';
    return `<li class="${kind}"><i><s></s></i><b>${String(i + 1).padStart(2, '0')}</b><span>${name}</span></li>`;
  }).join('');
  const fill = track.querySelector('.now s');
  const state = rail.querySelector('.rl-state');
  const steps = state.dataset.steps.split('|').map((part) => {
    const [at, ...words] = part.split(' ');
    return { at: Number(at), text: words.join(' ') };
  });
  return (p) => {
    const show = easeOut(seg(p, 0, FRAME_IN));
    rail.style.opacity = show;
    fill.style.transform = `scaleX(${p})`;
    const i = steps.findLastIndex((step) => p >= step.at);
    const phase = i <= 0 ? 'wait' : i === steps.length - 1 ? 'done' : 'run';
    if (state.textContent !== steps[Math.max(0, i)].text) state.textContent = steps[Math.max(0, i)].text;
    state.dataset.phase = phase;
  };
}

// ===================== 2장면: 프로그램 둘러보기 01 · 엑셀 넣기 =====================
// ① 프로그램 화면이 아래에서 떠오르고, 둘레에 파일 조각들이 멀리서(흐릿하게) 다가온다
// ② 파일들이 '여기에 파일을 끌어다 놓으세요' 칸으로 날아 들어가면 '올린 파일' 줄이 하나씩 생기고, 알림이 잠깐 뜬다
// ③ 화면이 확대되며 왼쪽으로 가고, 오른쪽 어두운 패널에 기능 설명이 차례로 또렷해진다
const WIN = { w: 1100, h: 690 };   // 프로그램 화면을 그린 크기(px). CSS .win 과 같아야 한다
const WIN_IN = [0, 0.16];          // ① 화면이 떠오르는 구간
const FRAG_FROM = 0.04;            // ① 첫 파일 조각이 다가오기 시작하는 때
const FRAG_GAP = 0.04;             //    조각끼리 출발 간격
const FRAG_LEN = 0.14;             //    조각 하나가 다가오는 폭
const FLY_FROM = 0.3;              // ② 첫 파일이 화면 안으로 날아가기 시작하는 때
const FLY_GAP = 0.035;             //    파일끼리 출발 간격
const FLY_LEN = 0.11;              //    파일 하나가 날아가는 폭
const TOAST = [0.5, 0.55, 0.6, 0.64];   // ② 알림: 나타나기 시작·다 나타남·사라지기 시작·다 사라짐
const ZOOM = [0.6, 0.8];           // ③ 화면이 확대되며 왼쪽으로 가는 구간
const EXPLAIN_FROM = 0.68;         // ③ 설명 첫 줄이 또렷해지기 시작하는 때
const EXPLAIN_GAP = 0.035;         //    설명 줄끼리 간격
const EXPLAIN_LEN = 0.1;           //    한 줄이 또렷해지는 폭
const BLUR = 14;                   // 멀리 있을 때 흐림 정도(px)
const LAND_SCALE = 0.3;            // 칸 한가운데에 닿을 때 조각 크기(처음의 몇 배)
const LAND_FADE = [0.55, 1];       // 날아가는 동안 흐려지기 시작·다 사라지는 때
const KEY_AT = 0.93;               // 설명이 다 나온 뒤 '회사 자료' 줄을 강조하며 한 번 흔드는 때
const NUM_DRIFT = 90;              // 바탕의 큰 장면 번호가 장면 동안 올라가는 거리(px)
// 확대가 끝났을 때: 프로그램 본문 왼쪽 위(ANCHOR)를 화면의 이 자리(가로·세로 비율)에 놓고 zoom배로 키운다
const ANCHOR = { x: 200, y: 52 };
const END = {
  wide: { zoom: 1.5, x: 0.02, y: 0.1 },     // 컴퓨터: 오른쪽에 설명 패널
  narrow: { zoom: 2.4, x: 0.03, y: 0.06 },  // 휴대폰: 아래에 설명 패널
};

const tour = document.getElementById('tour');
if (tour) {
  const pin = tour.querySelector('.tpin');
  const frame = setupFrame(pin);
  const winbox = tour.querySelector('.winbox');
  const win = tour.querySelector('.win');
  const drop = tour.querySelector('.w-drop');
  const rows = [...tour.querySelectorAll('.w-fl')];
  const frags = [...tour.querySelectorAll('.frags li')];
  const toast = tour.querySelector('.toast');
  const explain = tour.querySelector('.explain');
  const key = explain.querySelector('.x-key');
  const num = tour.querySelector('.t-num');
  const narrow = window.matchMedia('(max-width: 760px)');
  let fit = 1;
  let vw = 0;
  let vh = 0;
  let homes = [];   // 파일 조각마다: 제자리 중심(x, y), 날아갈 곳 = 화면 안 '끌어다 놓는 칸' 중심(tx, ty)

  // 화면 안 요소의 중심 (프로그램 화면 왼쪽 위 기준, 그린 크기 px)
  const localCenter = (el) => {
    let x = el.offsetWidth / 2;
    let y = el.offsetHeight / 2;
    for (let n = el; n && n !== win; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { x, y };
  };

  // 움직임 줄이기: 화면을 칸 너비에 맞게 줄여서 그대로 보여 준다
  function fitStatic() {
    const room = winbox.clientWidth;
    fit = Math.min(1, room / WIN.w);
    win.style.transform = `translateX(${(room - WIN.w * fit) / 2}px) scale(${fit})`;
    winbox.style.height = `${WIN.h * fit}px`;
  }

  function measure() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    fit = Math.min(1, (vw * 0.86) / WIN.w, (vh * 0.74) / WIN.h);
    const left = (vw - WIN.w * fit) / 2;
    const top = (vh - WIN.h * fit) / 2;
    const to = localCenter(drop);   // 모든 조각이 '끌어다 놓는 칸' 한가운데로 모인다
    const base = pin.getBoundingClientRect();   // 장면 기준으로 잰다 (스크롤 위치와 상관없이)
    homes = frags.map((el) => {
      el.style.transform = 'none';
      const r = el.getBoundingClientRect();
      el.style.transform = '';
      return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2, tx: left + to.x * fit, ty: top + to.y * fit };
    });
  }

  function paintWindow(p) {
    const rise = easeOut(seg(p, WIN_IN[0], WIN_IN[1]));
    const z = easeIO(seg(p, ZOOM[0], ZOOM[1]));
    const end = narrow.matches ? END.narrow : END.wide;
    const startScale = fit * (0.82 + 0.18 * rise);
    const scale = lerp(startScale, fit * end.zoom, z);
    const startX = (vw - WIN.w * startScale) / 2;
    const startY = (vh - WIN.h * startScale) / 2 + (1 - rise) * vh * 0.35;
    const x = lerp(startX, vw * end.x - ANCHOR.x * scale, z);
    const y = lerp(startY, vh * end.y - ANCHOR.y * scale, z);
    win.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    win.style.opacity = rise;
  }

  function paintFiles(p) {
    frags.forEach((el, i) => {
      const nearFrom = FRAG_FROM + i * FRAG_GAP;
      const near = easeOut(seg(p, nearFrom, nearFrom + FRAG_LEN));
      const flyFrom = FLY_FROM + i * FLY_GAP;
      const fly = easeIO(seg(p, flyFrom, flyFrom + FLY_LEN));
      const h = homes[i];
      const scale = (1.7 - 0.7 * near) * lerp(1, LAND_SCALE, fly);
      el.style.transform = `translate3d(${(h.tx - h.x) * fly}px, ${(h.ty - h.y) * fly}px, 0) scale(${scale})`;
      el.style.opacity = near * (1 - seg(fly, LAND_FADE[0], LAND_FADE[1]));
      el.style.filter = `blur(${(1 - near) * BLUR}px)`;
      rows[i].style.opacity = seg(p, flyFrom + FLY_LEN * 0.75, flyFrom + FLY_LEN);
    });
    const lastLanding = FLY_FROM + (frags.length - 1) * FLY_GAP + FLY_LEN;
    drop.classList.toggle('over', p > FLY_FROM && p < lastLanding);
    const t = seg(p, TOAST[0], TOAST[1]) * (1 - seg(p, TOAST[2], TOAST[3]));
    toast.style.opacity = t;
    toast.style.transform = `translate3d(0, ${(1 - t) * 24}px, 0)`;
    toast.style.filter = `blur(${(1 - t) * 6}px)`;
  }

  function paintExplain(p) {
    paintPanel(explain, p, EXPLAIN_FROM);
    key.classList.toggle('hit', p >= KEY_AT);
  }

  if (motion) {
    scrub(tour, 't', (p, out) => { paintWindow(p); paintFiles(p); paintExplain(p); paintNum(num, p); frame(p); paintLeave(pin, out); }, measure);
    if (params.has('t')) jumpTo(tour);
  } else {
    window.addEventListener('resize', fitStatic);
    fitStatic();
  }
}

// ===================== 3장면: 프로그램 둘러보기 02 · 열 이름 자동 인식 =====================
// ① 왼쪽 엑셀 표와 오른쪽 '프로그램이 읽는 이름' 칸이 떠오른다
// ② 엑셀 머리글이 하나씩 떼어져 같은 뜻의 표준 이름 칸으로 날아가 '맞춤'이 붙는다 (순서가 달라도 맞춘다)
// ③ 판이 확대되며 맞춘 결과 쪽으로 다가가고, 설명 패널이 차례로 또렷해진다
const BOARD = { w: 1100, h: 560 };   // 판을 그린 크기(px). CSS .board 와 같아야 한다
const BOARD_IN = [0.08, 0.22];        // ① 판이 떠오르는 구간
const MAP_FROM = 0.16;               // ② 첫 머리글이 날아가기 시작하는 때
const MAP_GAP = 0.06;                //    머리글끼리 출발 간격
const MAP_LEN = 0.13;                //    머리글 하나가 날아가는 폭
const MAP_ZOOM = [0.6, 0.8];         // ③ 판이 확대되는 구간
const MAP_EXPLAIN_FROM = 0.68;       // ③ 설명 첫 줄이 또렷해지기 시작하는 때
const CHIP_LIFT = 46;                // 머리글이 날아갈 때 위로 솟는 높이(그린 크기 px)
// 확대가 끝났을 때 화면에 보일 판의 가로 범위(그린 크기 px)와, 그 범위가 차지할 화면 비율
const BOARD_END = {
  wide: { from: 470, width: 630 },                       // 컴퓨터: 엑셀 오른쪽 일부 + 맞춘 칸
  narrow: { from: 760, width: 340, span: 0.78, x: 0.11 },  // 휴대폰: 맞춘 칸만 (아래 설명 패널에 가리지 않게)
};

const mapScene = document.getElementById('map');
if (mapScene) {
  const pin = mapScene.querySelector('.tpin');
  const frame = setupFrame(pin);
  const winbox = mapScene.querySelector('.winbox');
  const board = mapScene.querySelector('.board');
  const heads = [...board.querySelectorAll('.sh-t th')];
  const slots = [...board.querySelectorAll('.sl')];
  const slotsCard = board.querySelector('.slots');
  const panel = mapScene.querySelector('.explain');
  const num = mapScene.querySelector('.t-num');
  const narrow = window.matchMedia('(max-width: 760px)');
  let fit = 1;
  let vw = 0;
  let vh = 0;
  let flights = [];   // 표준 이름 칸마다: 날아가는 조각, 출발 머리글, 출발·도착 자리(판 기준 px)


  function measure() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    fit = Math.min(1, (vw * 0.9) / BOARD.w, (vh * 0.78) / BOARD.h);
    if (!flights.length) {
      flights = slots.map((sl) => {
        const th = heads[Number(sl.dataset.from)];
        const chip = document.createElement('span');
        chip.className = 'm-chip';
        chip.textContent = th.textContent;
        board.append(chip);
        return { chip, th, sl, mark: [...sl.children].slice(1) };
      });
    }
    flights.forEach((f) => {
      const from = localBox(f.th, board);
      const to = localBox(f.sl.querySelector('span'), board);
      f.chip.style.left = `${from.x + 4}px`;
      f.chip.style.top = `${from.y + 2}px`;
      f.dx = to.x - from.x - 4 - 12;   // 조각 안쪽 여백만큼 당겨 글자끼리 겹치게
      f.dy = to.y - from.y - 2 - 6;
    });
  }

  function paintBoard(p) {
    const n = narrow.matches;
    placeBoard(board, BOARD, { fit, vw, vh, narrow: n, room: panel.offsetLeft },
      easeOut(seg(p, BOARD_IN[0], BOARD_IN[1])), easeIO(seg(p, MAP_ZOOM[0], MAP_ZOOM[1])),
      n ? BOARD_END.narrow : BOARD_END.wide,
      n ? localBox(slotsCard, board) : { y: 0, h: BOARD.h });
  }

  function paintChips(p) {
    flights.forEach((f, i) => {
      const from = MAP_FROM + i * MAP_GAP;
      const t = seg(p, from, from + MAP_LEN);
      const u = easeIO(t);
      const arc = Math.sin(Math.PI * u) * CHIP_LIFT;   // 곧장 가지 않고 살짝 떠올랐다 내려앉는다
      f.chip.style.transform = `translate3d(${f.dx * u}px, ${f.dy * u - arc}px, 0) scale(${1 + 0.12 * Math.sin(Math.PI * u)})`;
      f.chip.style.opacity = seg(t, 0, 0.08) * (1 - seg(t, 0.85, 1));
      const landed = seg(t, 0.85, 1);
      f.mark.forEach((el) => { el.style.opacity = landed; });
      f.sl.style.borderColor = landed > 0.5 ? 'var(--teal-ring)' : '';
      f.th.classList.toggle('got', t > 0);
    });
  }

  if (motion) {
    scrub(mapScene, 'm', (p, out) => { paintBoard(p); paintChips(p); paintPanel(panel, p, MAP_EXPLAIN_FROM); paintNum(num, p); frame(p); paintLeave(pin, out); }, measure);
    if (params.has('m')) jumpTo(mapScene);
  } else {
    const fitNow = () => fitStatic(winbox, board, BOARD);
    window.addEventListener('resize', fitNow);
    fitNow();
    heads.forEach((th) => th.classList.add('got'));
  }
}

// ===================== 4장면: 프로그램 둘러보기 03 · 규칙 검사 =====================
// ① 전표 표와 오른쪽 '검사 규칙 30개' 카드가 떠오른다
// ② 청록 줄이 전표를 위에서 아래로 훑고, 규칙에 걸린 줄에 닿으면 그 줄에 색이 들고 위험도 배지가 찍힌다
//    (오른쪽 숫자가 0→4로 늘고, 전표 검증이 끝나면 원장·시산표·결산 규칙이 차례로 '완료')
// ③ 판이 확대되며 검사 결과 칸으로 다가가고, 설명 패널이 차례로 또렷해진다
const RBOARD = { w: 1100, h: 560 };    // 판을 그린 크기(px). CSS .board 와 같아야 한다
const SCAN = [0.16, 0.52];             // ② 훑는 줄이 표 맨 위에서 맨 아래까지 가는 구간
const STAMP_LEN = 0.035;               // ② 배지가 찍히는 데 걸리는 폭
const GROUP_FROM = 0.53;               // ② 원장·시산표·결산 규칙이 '검사 중'이 되기 시작하는 때
const GROUP_GAP = 0.03;                //    묶음끼리 간격
const GROUP_LEN = 0.04;                //    '검사 중'으로 머무는 폭
const RULES_ZOOM = [0.62, 0.8];        // ③ 판이 확대되는 구간
const RULES_EXPLAIN_FROM = 0.7;        // ③ 설명 첫 줄이 또렷해지기 시작하는 때
// 확대가 끝났을 때 화면에 보일 판의 가로 범위(그린 크기 px)와, 그 범위가 차지할 화면 비율
const RULES_END = {
  wide: { from: 121, width: 640 },                         // 컴퓨터: 계정과목부터 검사 결과까지
  narrow: { from: 330, width: 440, span: 0.92, x: 0.04 },  // 휴대폰: 걸린 줄이 아래 설명판에 가리지 않게
};

const rulesScene = document.getElementById('rules');
if (rulesScene) {
  const pin = rulesScene.querySelector('.tpin');
  const frame = setupFrame(pin);
  const winbox = rulesScene.querySelector('.winbox');
  const board = rulesScene.querySelector('.board');
  const sheet = board.querySelector('.r-sheet');
  const rows = [...sheet.querySelectorAll('tbody tr')];
  const scanBar = sheet.querySelector('.r-scan');
  const groups = [...board.querySelectorAll('.rg')].map((el) => ({ el, em: el.querySelector('em'), done: el.querySelector('em').textContent }));
  const count = board.querySelector('.r-sum b');
  const panel = rulesScene.querySelector('.explain');
  const num = rulesScene.querySelector('.t-num');
  const narrow = window.matchMedia('(max-width: 760px)');
  const hits = rows.filter((tr) => tr.classList.contains('r-hit'));
  let view = {};
  let lanes = { top: 0, height: 1 };   // 표 본문의 위·높이 (표 카드 기준 px)
  let reachAt = [];                    // 걸린 줄마다 훑는 줄이 닿는 진행도

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  function measure() {
    view = { vw: window.innerWidth, vh: window.innerHeight, narrow: narrow.matches, room: panel.offsetLeft };
    view.fit = Math.min(1, (view.vw * 0.9) / RBOARD.w, (view.vh * 0.78) / RBOARD.h);
    const first = localBox(rows[0], sheet);
    const last = localBox(rows[rows.length - 1], sheet);
    lanes = { top: first.y, height: last.y + last.h - first.y };
    reachAt = hits.map((tr) => {
      const box = localBox(tr, sheet);
      return SCAN[0] + ((box.y + box.h / 2 - lanes.top) / lanes.height) * (SCAN[1] - SCAN[0]);
    });
  }

  function paintScan(p) {
    const s = seg(p, SCAN[0], SCAN[1]);
    scanBar.style.transform = `translate3d(0, ${lanes.top + s * lanes.height}px, 0)`;
    scanBar.style.opacity = seg(p, SCAN[0] - 0.02, SCAN[0]) * (1 - seg(p, SCAN[1], SCAN[1] + 0.03));
    let found = 0;
    hits.forEach((tr, i) => {
      const u = easeOut(seg(p, reachAt[i], reachAt[i] + STAMP_LEN));
      const flag = tr.querySelector('.r-flag');
      tr.classList.toggle('off', u === 0);
      flag.style.opacity = u;
      flag.style.transform = `scale(${1.6 - 0.6 * u})`;   // 도장처럼 크게 나타났다가 제자리에 앉는다
      if (u > 0) found += 1;
    });
    setText(count, String(found));
  }

  function paintGroups(p) {
    groups.forEach((g, i) => {
      const from = i === 0 ? SCAN[0] : GROUP_FROM + (i - 1) * GROUP_GAP;
      const to = i === 0 ? SCAN[1] : from + GROUP_LEN;
      const state = p < from ? '대기' : p < to ? '검사 중' : g.done;
      setText(g.em, state);
      g.el.classList.toggle('run', state === '검사 중');
      g.em.classList.toggle('found', i === 0 && state === g.done);
    });
  }

  if (motion) {
    scrub(rulesScene, 'r', (p, out) => {
      placeBoard(board, RBOARD, view, easeOut(seg(p, BOARD_IN[0], BOARD_IN[1])), easeIO(seg(p, RULES_ZOOM[0], RULES_ZOOM[1])),
        view.narrow ? RULES_END.narrow : RULES_END.wide, localBox(sheet, board));
      paintScan(p);
      paintGroups(p);
      paintPanel(panel, p, RULES_EXPLAIN_FROM);
      paintNum(num, p); frame(p);
      paintLeave(pin, out);
    }, measure);
    if (params.has('r')) jumpTo(rulesScene);
  } else {
    const fitNow = () => fitStatic(winbox, board, RBOARD);
    window.addEventListener('resize', fitNow);
    fitNow();
    groups[0].em.classList.add('found');
  }
}

// ===================== 5장면: 프로그램 둘러보기 04 · AI 탐지 =====================
// ① '평소 모습' 지도와 오른쪽 '참고로 더 볼 전표' 카드가 떠오른다
// ② 흩어져 있던 전표 점들이 자기 이상 점수 자리로 가서 쌓인다 (AI가 전표마다 '평소와 다른 정도'를 매기는 것)
// ③ 기준선(90%)이 나타나고, 그 너머의 회색 점 3개가 차례로 잡혀 청록으로 바뀐다. 같은 번호의 전표와 이유가 오른쪽에 들어온다
// ④ 판이 확대되며 오른쪽 목록으로 다가가고, 설명 패널이 차례로 또렷해진다
const ABOARD = { w: 1100, h: 560 };    // 판을 그린 크기(px). CSS .board 와 같아야 한다
const DOT_COUNT = 150;                 // 쌓이는 점 수
const SCORE_AXIS = { x0: 36, x1: 540, base: 291 };   // 점수 0%·100% 의 가로 자리와 맨 아래 점 높이(그림 좌표, index.html 축과 같아야 한다)
const DOT_STEP = 8.4;                  // 점 지름 + 틈: 이 폭으로 칸을 나눠 같은 칸의 점은 위로 쌓는다
const GATHER = [0.14, 0.42];           // ② 점이 모이는 구간
const GATHER_STAGGER = 0.1;            //    점마다 출발이 늦어지는 최대 폭
const HALO = [0.4, 0.48];              // ③ 기준선이 나타나는 구간
const PICK_FROM = 0.48;                // ③ 첫 점에 테두리가 쳐지는 때
const PICK_GAP = 0.05;                 //    점끼리 간격
const PICK_LEN = 0.04;                 //    테두리·목록 한 줄이 나타나는 폭
const AI_ZOOM = [0.64, 0.8];           // ④ 판이 확대되는 구간
const AI_EXPLAIN_FROM = 0.7;           // ④ 설명 첫 줄이 또렷해지기 시작하는 때
const AI_END = {
  wide: { from: 610, width: 510 },                         // 컴퓨터: 오른쪽 목록 (지도는 왼쪽으로 빠진다)
  narrow: { from: 600, width: 500, span: 0.94, x: 0.03 },  // 휴대폰: 목록만, 아래 설명판에 가리지 않게
};

// 늘 같은 점이 나오도록 씨앗이 고정된 난수
function seededRandom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeDots(group) {
  const rand = seededRandom(4);
  const ns = 'http://www.w3.org/2000/svg';
  const stacks = new Map();   // 칸마다 이미 쌓인 점 수
  const unit = (SCORE_AXIS.x1 - SCORE_AXIS.x0) / 100;
  return Array.from({ length: DOT_COUNT }, (_, i) => {
    // 실제 점수 분포처럼 매끈하게: 고르게 나눈 순위를 오른쪽 꼬리가 긴 분포(로그정규)의 점수로 바꾼다. 10~78% 사이라 기준선 90%에는 닿지 않는다
    const q = (i + 0.5) / DOT_COUNT;
    const z = 4.91 * (q ** 0.14 - (1 - q) ** 0.14);   // 표준정규 분위수 근사
    const score = 28 * Math.exp(0.38 * z);
    const col = Math.round((SCORE_AXIS.x0 + score * unit) / DOT_STEP);
    const level = stacks.get(col) || 0;
    stacks.set(col, level + 1);
    const dot = {
      el: document.createElementNS(ns, 'circle'),
      x0: 20 + rand() * 500, y0: 50 + rand() * 230,
      x1: col * DOT_STEP, y1: SCORE_AXIS.base - level * DOT_STEP,
      delay: rand() * GATHER_STAGGER,
    };
    dot.el.setAttribute('r', '3.8');
    group.append(dot.el);
    return dot;
  });
}

const aiScene = document.getElementById('ai');
if (aiScene) {
  const pin = aiScene.querySelector('.tpin');
  const frame = setupFrame(pin);
  const winbox = aiScene.querySelector('.winbox');
  const board = aiScene.querySelector('.board');
  const list = board.querySelector('.a-list');
  const dots = makeDots(board.querySelector('.a-dots'));
  const zone = board.querySelector('.a-zone');
  const outs = [...board.querySelectorAll('.a-out')];
  const items = [...board.querySelectorAll('.a-item')];
  const count = board.querySelector('.a-count');
  const panel = aiScene.querySelector('.explain');
  const num = aiScene.querySelector('.t-num');
  const narrow = window.matchMedia('(max-width: 760px)');
  let view = {};

  function measure() {
    view = { vw: window.innerWidth, vh: window.innerHeight, narrow: narrow.matches, room: panel.offsetLeft };
    view.fit = Math.min(1, (view.vw * 0.9) / ABOARD.w, (view.vh * 0.78) / ABOARD.h);
  }

  function paintDots(p) {
    dots.forEach((d) => {
      const u = easeIO(seg(p, GATHER[0] + d.delay, GATHER[1] - GATHER_STAGGER + d.delay));
      d.el.setAttribute('cx', lerp(d.x0, d.x1, u).toFixed(1));
      d.el.setAttribute('cy', lerp(d.y0, d.y1, u).toFixed(1));
      d.el.style.opacity = 0.35 + 0.5 * u;
    });
    const h = seg(p, HALO[0], HALO[1]);
    zone.style.opacity = h;
  }

  function paintPicks(p) {
    let shown = 0;
    outs.forEach((g, i) => {
      const u = easeOut(seg(p, PICK_FROM + i * PICK_GAP, PICK_FROM + i * PICK_GAP + PICK_LEN));
      const ring = g.querySelector('.a-ring');
      // 잡히기 전에는 다른 점과 같은 회색 점으로 있다가, 잡히는 순간 청록으로 바뀐다
      g.querySelector('.a-core').style.opacity = 0.35 + 0.5 * seg(p, GATHER[0], GATHER[1]);
      g.querySelector('.a-hit').style.opacity = u;
      ring.style.opacity = u;
      ring.style.transform = `scale(${1.8 - 0.8 * u})`;   // 넓게 그려졌다가 점에 맞춰 조여든다
      g.querySelector('text').style.opacity = u;
      g.querySelector('.a-lead').style.opacity = u;
      // 목록 줄은 처음부터 흐리게 자리를 지키다가, 같은 번호의 점이 잡히는 순간 또렷해진다
      items[i].style.opacity = 0.38 + 0.62 * u;
      items[i].classList.toggle('wait', u < 0.5);
      if (u > 0.5) shown += 1;
    });
    const text = String(shown);
    if (count.textContent !== text) count.textContent = text;
  }

  if (motion) {
    scrub(aiScene, 'a', (p, out) => {
      placeBoard(board, ABOARD, view, easeOut(seg(p, BOARD_IN[0], BOARD_IN[1])), easeIO(seg(p, AI_ZOOM[0], AI_ZOOM[1])),
        view.narrow ? AI_END.narrow : AI_END.wide, localBox(list, board));
      paintDots(p);
      paintPicks(p);
      paintPanel(panel, p, AI_EXPLAIN_FROM);
      paintNum(num, p); frame(p);
      paintLeave(pin, out);
    }, measure);
    if (params.has('a')) jumpTo(aiScene);
  } else {
    paintDots(1);
    const fitNow = () => fitStatic(winbox, board, ABOARD);
    window.addEventListener('resize', fitNow);
    fitNow();
  }
}

// ---------- 05 확인 필요 목록 ----------
// ① 판이 떠오른다. 목록은 날짜순으로 섞여 있고 흐리다
// ② 줄들이 상 → 중 → 하 순서로 자리를 바꿔 선다
// ③ 청록 테두리가 첫 건에 앉고 상세가 나온다 → 확인함 표시 → 테두리가 둘째 건으로 내려가고 상세가 바뀐다
// ④ 판이 확대되며 상세로 다가가고, 설명 패널이 차례로 또렷해진다
const LBOARD = { w: 1100, h: 560 };
const SORT = [0.2, 0.34];              // ② 줄이 위험도 순으로 서는 구간
const SEL_IN = [0.36, 0.4];            // ③ 첫 건이 골라지고 상세가 나오는 구간
const CHECK_AT = 0.47;                 //    첫 건에 '확인함'이 찍히는 때
const SEL_MOVE = [0.52, 0.58];         //    테두리가 둘째 건으로 내려가고 상세가 바뀌는 구간
const L_ZOOM = [0.64, 0.8];
const L_EXPLAIN_FROM = 0.7;
const L_END = {
  wide: { from: 460, width: 640 },                         // 컴퓨터: 가운데 상세 (목록은 왼쪽으로 빠진다)
  narrow: { from: 460, width: 640, span: 0.94, x: 0.03 },
};

const listScene = document.getElementById('list');
if (listScene) {
  const pin = listScene.querySelector('.tpin');
  const frame = setupFrame(pin);
  const winbox = listScene.querySelector('.winbox');
  const board = listScene.querySelector('.board');
  const detail = board.querySelector('.l-detail');
  const rows = [...board.querySelectorAll('.l-row')];
  const sel = board.querySelector('.l-sel');
  const [d1, d2] = [...board.querySelectorAll('.l-d')];
  const status1 = d1.querySelector('.l-st');
  const left = board.querySelector('.l-left');
  const panel = listScene.querySelector('.explain');
  const num = listScene.querySelector('.t-num');
  const narrow = window.matchMedia('(max-width: 760px)');
  let view = {};
  let tops = [];

  function measure() {
    view = { vw: window.innerWidth, vh: window.innerHeight, narrow: narrow.matches, room: panel.offsetLeft };
    view.fit = Math.min(1, (view.vw * 0.9) / LBOARD.w, (view.vh * 0.78) / LBOARD.h);
    tops = rows.map((r) => r.offsetTop);
    sel.style.height = `${rows[0].offsetHeight}px`;
  }

  function setText(el, text) { if (el.textContent !== text) el.textContent = text; }

  function paintList(p) {
    // 줄 서기: HTML은 이미 위험도 순. 처음엔 data-from(날짜순) 자리에 있다가 제자리로 온다
    const s = easeIO(seg(p, SORT[0], SORT[1]));
    const lit = 0.45 + 0.55 * s;
    rows.forEach((r, i) => {
      r.style.transform = `translate3d(0, ${(tops[Number(r.dataset.from)] - tops[i]) * (1 - s)}px, 0)`;
      r.style.opacity = lit;
    });
    // 고르기: 테두리가 첫 건에 앉았다가 둘째 건으로 내려간다
    const pick = easeOut(seg(p, SEL_IN[0], SEL_IN[1]));
    const move = easeIO(seg(p, SEL_MOVE[0], SEL_MOVE[1]));
    sel.style.opacity = pick;
    sel.style.transform = `translate3d(0, ${lerp(tops[0], tops[1], move)}px, 0)`;
    rows[0].classList.toggle('on', pick > 0.5 && move < 0.5);
    rows[1].classList.toggle('on', move >= 0.5);
    // 확인함 표시
    const checked = p >= CHECK_AT;
    rows[0].classList.toggle('done', checked);
    setText(rows[0].querySelector('em'), checked ? '확인함' : '확인 전');
    status1.classList.toggle('ok', checked);
    setText(status1, checked ? '확인함' : '확인 전');
    setText(left, checked ? '5' : '6');
    // 상세: 첫 건이 떠오르고, 다음 건으로 넘어갈 때 엇갈려 바뀐다
    d1.style.opacity = pick * (1 - move);
    d1.style.transform = `translate3d(0, ${(1 - pick) * 16 - move * 16}px, 0)`;
    d2.style.opacity = move;
    d2.style.transform = `translate3d(0, ${(1 - move) * 16}px, 0)`;
  }

  if (motion) {
    scrub(listScene, 'l', (p, out) => {
      placeBoard(board, LBOARD, view, easeOut(seg(p, BOARD_IN[0], BOARD_IN[1])), easeIO(seg(p, L_ZOOM[0], L_ZOOM[1])),
        view.narrow ? L_END.narrow : L_END.wide, localBox(detail, board));
      paintList(p);
      paintPanel(panel, p, L_EXPLAIN_FROM);
      paintNum(num, p); frame(p);
      paintLeave(pin, out);
    }, measure);
    if (params.has('l')) jumpTo(listScene);
  } else {
    const fitNow = () => fitStatic(winbox, board, LBOARD);
    window.addEventListener('resize', fitNow);
    fitNow();
  }
}

// ===================== 7장면: 프로그램 둘러보기 06 · 엑셀 보고서 =====================
// ① 왼쪽 '보고서 만들기' 칸과 오른쪽 엑셀 파일이 떠오른다
// ② 버튼이 눌리면 막대가 차오르며 시트 탭이 하나씩 생기고, 요약 시트 줄이 위에서부터 채워진 뒤 '저장됨'이 뜬다
// ③ 판이 엑셀 쪽으로 다가가고, 설명 패널이 차례로 또렷해진다
const EBOARD = { w: 1100, h: 560 };
const E_PRESS = 0.2;                   // ② 버튼이 눌리는 때
const E_BAR = [0.22, 0.48];            //    막대가 차오르는 구간 (시트 탭도 이 동안 하나씩 생긴다)
const E_ROWS = [0.26, 0.025, 0.06];    //    요약 시트 줄: 첫 줄 시작·줄끼리 간격·한 줄이 나타나는 폭
const E_SAVED = [0.5, 0.54];           //    '저장됨'이 나타나는 구간
const E_SWITCH = [0.56, 0.6];          // ③ 요약 시트에서 오류목록 시트로 넘어가는 구간
const E_LIST = [0.58, 0.02, 0.04];     //    오류목록 줄: 첫 줄 시작·간격·나타나는 폭
const E_ZOOM = [0.74, 0.88];
const E_EXPLAIN_FROM = 0.8;
const E_END = {
  wide: { from: 440, width: 660 },                         // 컴퓨터: 엑셀 파일을 가운데로
  narrow: { from: 440, width: 660, span: 0.94, x: 0.03 },
};

const reportScene = document.getElementById('report');
if (reportScene) {
  const pin = reportScene.querySelector('.tpin');
  const frame = setupFrame(pin);
  const winbox = reportScene.querySelector('.winbox');
  const board = reportScene.querySelector('.board');
  const book = board.querySelector('.e-book');
  const btn = board.querySelector('.e-btn');
  const bar = board.querySelector('.e-bar i');
  const file = board.querySelector('.e-file');
  const rows = [...board.querySelectorAll('.e-r')];
  const tabs = [...board.querySelectorAll('.e-tabs li')];
  const sheets = [...board.querySelectorAll('.e-sheet')];
  const listRows = [...board.querySelectorAll('.e-s2 .e-lr')];
  const hint = board.querySelector('.e-hint');
  let picked = null;   // 사용자가 누른 시트 탭 번호 (안 눌렀으면 null)
  const panel = reportScene.querySelector('.explain');
  const num = reportScene.querySelector('.t-num');
  const narrow = window.matchMedia('(max-width: 760px)');
  let view = {};

  function measure() {
    view = { vw: window.innerWidth, vh: window.innerHeight, narrow: narrow.matches, room: panel.offsetLeft };
    view.fit = Math.min(1, (view.vw * 0.9) / EBOARD.w, (view.vh * 0.78) / EBOARD.h);
  }

  // 0→1 사이 값 v로 요소를 아래에서 살짝 올라오며 또렷하게
  function reveal(el, v, rise = 8) {
    el.style.opacity = v;
    el.style.transform = `translate3d(0, ${(1 - v) * rise}px, 0)`;
  }

  // k번 시트만 보이고 그 탭에 불을 켠다 (o: 0번·1번 시트를 섞어 보일 때 1번의 비율)
  function showSheet(k, o = 1) {
    sheets.forEach((s, i) => {
      const v = i === k ? o : (i === 0 && k === 1 ? 1 - o : 0);
      s.style.opacity = v;
      s.style.visibility = v > 0 ? 'visible' : 'hidden';
    });
    const on = k === 1 && o < 0.5 ? 0 : k;
    tabs.forEach((t, i) => {
      t.classList.toggle('on', i === on);
      t.firstElementChild.setAttribute('aria-pressed', String(i === on));
    });
  }

  function paintReport(p) {
    btn.classList.toggle('on', p >= E_PRESS && p < E_BAR[1]);
    const fill = seg(p, E_BAR[0], E_BAR[1]);
    bar.style.transform = `scaleX(${fill})`;
    tabs.forEach((t, i) => reveal(t, seg(fill, i / tabs.length, (i + 0.6) / tabs.length), 0));
    const [from, gap, len] = E_ROWS;
    rows.forEach((r, i) => reveal(r, easeOut(seg(p, from + i * gap, from + i * gap + len))));
    reveal(file, easeOut(seg(p, E_SAVED[0], E_SAVED[1])));
    reveal(hint, easeOut(seg(p, E_SAVED[0], E_SAVED[1])), 0);
    if (p < E_SAVED[0]) picked = null;   // 파일이 다 만들어지기 전으로 돌아가면 처음 흐름대로
    if (picked === null) showSheet(1, seg(p, E_SWITCH[0], E_SWITCH[1]));
    else showSheet(picked);
    const [lf, lg, ll] = E_LIST;
    listRows.forEach((r, i) => reveal(r, easeOut(seg(p, lf + i * lg, lf + i * lg + ll))));
  }

  let ctl = null;
  tabs.forEach((t, i) => t.firstElementChild.addEventListener('click', () => {
    picked = i;
    if (ctl) ctl.repaint(); else showSheet(i);
  }));

  if (motion) {
    ctl = scrub(reportScene, 'e', (p, out) => {
      placeBoard(board, EBOARD, view, easeOut(seg(p, BOARD_IN[0], BOARD_IN[1])), easeIO(seg(p, E_ZOOM[0], E_ZOOM[1])),
        view.narrow ? E_END.narrow : E_END.wide, localBox(book, board));
      paintReport(p);
      paintPanel(panel, p, E_EXPLAIN_FROM);
      paintNum(num, p); frame(p);
      paintLeave(pin, out);
    }, measure);
    if (params.has('e')) jumpTo(reportScene);
  } else {
    const fitNow = () => fitStatic(winbox, board, EBOARD);
    window.addEventListener('resize', fitNow);
    fitNow();
  }
}

// ===================== 07: 가상 데이터로 시험했습니다 =====================
// 제목이 또렷해지고, 숫자 카드 3장이 차례로 떠오르며 0부터 세어 올라간 뒤, 아래에 한계 상자가 나타난다.
// 내용이 화면보다 길면(휴대폰) 한계 상자가 나올 때 내용을 위로 밀어 올려 끝까지 보이게 한다.
const PF_HEAD = 0.04;              // 제목이 또렷해지기 시작하는 때
const PF_CARDS = [0.16, 0.07, 0.14];   // 첫 카드 출발, 카드끼리 간격, 한 장이 떠오르는 폭
const PF_COUNT = 0.18;             // 카드가 뜬 뒤 숫자가 다 세어지는 데 걸리는 폭
const PF_LIMITS = 0.56;            // 한계 상자가 나타나기 시작하는 때
const PF_SLIDE = [0.5, 0.8];       // 내용이 화면보다 길 때 위로 밀어 올리는 구간

const proof = document.getElementById('proof');
if (motion && proof) {
  const pin = proof.querySelector('.tpin');
  const inner = proof.querySelector('.pf-in');
  const head = proof.querySelector('.pf-head');
  const cards = [...proof.querySelectorAll('.pf-nums li')];
  const values = cards.map((li) => li.querySelector('data'));
  const limits = proof.querySelector('.pf-limits');
  const num = proof.querySelector('.t-num');
  let overflow = 0;
  const measure = () => { overflow = Math.max(0, inner.offsetHeight - window.innerHeight); };
  scrub(proof, 'f', (p, out) => {
    paintPanel(head, p, PF_HEAD);
    const [from, gap, len] = PF_CARDS;
    cards.forEach((li, i) => {
      const start = from + i * gap;
      const u = easeOut(seg(p, start, start + len));
      li.style.opacity = u;
      li.style.transform = `translate3d(0, ${(1 - u) * 48}px, 0)`;
      const v = values[i];
      const shown = String(Math.round(Number(v.value) * easeOut(seg(p, start + 0.04, start + PF_COUNT))));
      if (v.textContent !== shown) v.textContent = shown;
    });
    paintPanel(limits, p, PF_LIMITS);
    inner.style.transform = `translate3d(0, ${-overflow * easeIO(seg(p, PF_SLIDE[0], PF_SLIDE[1]))}px, 0)`;
    paintNum(num, p);
    paintLeave(pin, out);
  }, measure);
  if (params.has('f')) jumpTo(proof);
}

// ===================== 마지막 화면: 첫 화면을 거꾸로 =====================
// 기둥 6개가 오른쪽부터 위에서 내려와 화면을 덮고, 왼쪽 위 작은 이름이 커지며 가운데로 내려온 뒤,
// 아래에 한 줄 소개와 '감사합니다', 저장소 링크가 나타난다.
const CL_COLS = [0, 0.4];          // 이 구간에 기둥 6개가 모두 내려온다
const CL_COL_LEN = 0.22;           // 기둥 한 개가 내려오는 폭
const CL_NAME = [0.42, 0.68];      // 이름이 커지며 가운데로 내려오는 구간 (기둥이 다 덮은 뒤)
const CL_MID = 0.7;                // 소개·인사가 또렷해지기 시작하는 때
const CL_MERGE = [0.36, 0.46];     // 다 내려온 기둥 사이 선이 옅어져 한 장으로 합쳐지는 구간

const closing = document.getElementById('closing');
if (motion && closing) {
  const colList = closing.querySelector('.cl-cols');
  const cols = [...colList.children];
  const name = closing.querySelector('.cl-name');
  const mid = closing.querySelector('.cl-mid');
  const clMark = closing.querySelector('.cl-mark');
  const spread = CL_COLS[1] - CL_COLS[0] - CL_COL_LEN;
  const startOf = cols.map((_, i) => CL_COLS[0] + ((cols.length - 1 - i) / (cols.length - 1)) * spread);
  const root = document.documentElement;
  let box = {};
  function measure() {
    name.style.transform = 'none';
    const r = name.getBoundingClientRect();
    const pinBox = closing.querySelector('.cpin').getBoundingClientRect();
    name.style.transform = '';
    // 출발점 = 왼쪽 위 고정 이름(brandmark)의 자리와 크기. 이름 자리는 판이 화면 맨 위에 붙었을 때 기준으로 잰다
    const brand = document.querySelector('.brandmark').getBoundingClientRect();
    box = { dx: brand.left - (r.left - pinBox.left), dy: brand.top - (r.top - pinBox.top), k: brand.width / r.width };
  }
  scrub(closing, 'c', (p) => {
    cols.forEach((el, i) => {
      el.style.transform = `translate3d(0, ${-(1 - easeIO(seg(p, startOf[i], startOf[i] + CL_COL_LEN))) * 112}%, 0)`;
    });
    colList.style.setProperty('--seam-on', 1 - easeIO(seg(p, CL_MERGE[0], CL_MERGE[1])));
    const m = 1 - easeIO(seg(p, CL_NAME[0], CL_NAME[1]));   // 1 = 아직 왼쪽 위, 0 = 가운데 도착
    name.style.transform = `translate(${box.dx * m}px, ${box.dy * m}px) scale(${1 + (box.k - 1) * m})`;
    // 이름이 움직이기 시작하면 고정 이름을 숨기고 이 이름이 이어받는다
    const moving = p > CL_NAME[0];
    name.style.opacity = moving ? 1 : 0;
    root.classList.toggle('at-end', moving);
    clMark.classList.toggle('drawn', p >= CL_NAME[1]);   // 이름이 가운데 도착하면 마크를 그린다 (위로 돌아가면 지워져 다시 그림)
    paintPanel(mid, p, CL_MID);
  }, measure);
  if (params.has('c')) jumpTo(closing);
}

/* ---------- 맨 밑 링크 독: 마우스와 가까운 아이콘일수록 크게 (44px → 66px) ---------- */
const dock = document.querySelector('.dock');
if (dock && motion) {
  const DOCK_BASE = 44, DOCK_MAX = 66, DOCK_REACH = 140;   // 기본 크기 · 가장 클 때 · 영향이 닿는 거리 (px)
  const icons = [...dock.querySelectorAll('.dock-i')];
  dock.addEventListener('mousemove', (e) => {
    for (const icon of icons) {
      const r = icon.getBoundingClientRect();
      const near = Math.max(0, 1 - Math.abs(e.clientX - (r.left + r.width / 2)) / DOCK_REACH);
      icon.style.setProperty('--s', DOCK_BASE + (DOCK_MAX - DOCK_BASE) * near + 'px');
    }
  });
  dock.addEventListener('mouseleave', () => icons.forEach((icon) => icon.style.removeProperty('--s')));
}
