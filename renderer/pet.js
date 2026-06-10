// ===== 伊蕾娜桌宠 =====

const canvas = document.getElementById('display-canvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = true;

const FRAME_W = 152;
const FRAME_H = 244;
const SCALE = 1.5;

canvas.width = Math.round(FRAME_W * SCALE);
canvas.height = Math.round(FRAME_H * SCALE);

const spriteSheet = new Image();
spriteSheet.src = 'assets/elaina_clean.png';

const container = document.getElementById('pet-container');
const bubble = document.getElementById('bubble');
const bubbleText = document.getElementById('bubble-text');
const chatBox = document.getElementById('chat-box');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');

// ===== 动画定义 =====
const ANIM = {
  idle:  { row: 0, count: 6, speed: 350, loop: true },
  walk:  { row: 1, count: 6, speed: 150, loop: true },
  sit:   { row: 2, count: 6, speed: 500, loop: true },
  jump:  { row: 3, count: 6, speed: 100, loop: false },
};

let state = 'idle', frameIdx = 0, frameTimer = 0, lastTime = performance.now();
let actionTimer = 0, nextAction = 5000 + Math.random() * 10000;

// ===== 窗口位置追踪 =====
let winX = 0, winY = 0;
let walkDir = 1, walkSteps = 0;
let jumpPhase = 0;
let sitTimer = 0;

async function getWinPos() {
  const pos = await window.electronAPI?.getWindowPosition();
  if (pos) { winX = pos[0]; winY = pos[1]; }
}
getWinPos();

function moveWin(dx, dy) {
  winX += dx; winY += dy;
  window.electronAPI?.setWindowPosition(winX, winY);
}

// ===== 预设台词 =====
const LINES = [
  '今天天气不错呢～',
  '我是灰之魔女伊蕾娜。',
  '要一起旅行吗？',
  '嗯…有点困了…',
  '魔女可是很忙的！',
  '这朵花很漂亮吧？',
  '你在看什么呢？',
  '喝茶的时间到了～',
  '旅行的故事想听吗？',
  '哼哼～',
  '不要一直盯着我看啦…',
  '魔法可不是万能的哦。',
  '今天的点心是什么？',
  '下一个目的地是哪里呢…',
  '好安静啊…',
  '你再摸我就要生气了！',
  '想听我讲旅途中的故事吗？',
  '扫帚飞起来的感觉最棒了～',
];

let bubbleTimer = null;
let lastLine = '';

function showBubble(text, duration = 3500) {
  bubbleText.textContent = text;
  if (text.length > 12) {
    bubble.style.whiteSpace = 'normal';
    bubble.style.maxWidth = '200px';
  } else {
    bubble.style.whiteSpace = 'nowrap';
    bubble.style.maxWidth = '220px';
  }
  bubble.classList.add('show');
  if (bubbleTimer) clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => {
    bubble.classList.remove('show');
    bubble.style.whiteSpace = 'nowrap';
  }, duration);
}

function showRandomLine() {
  let line;
  do {
    line = LINES[Math.floor(Math.random() * LINES.length)];
  } while (line === lastLine && LINES.length > 1);
  lastLine = line;
  showBubble(line);
}

// ===== 绘制 =====
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = ANIM[state];
  const col = frameIdx % s.count;
  ctx.drawImage(spriteSheet,
    col * FRAME_W, s.row * FRAME_H, FRAME_W, FRAME_H,
    0, 0, FRAME_W * SCALE, FRAME_H * SCALE);
}

function switchTo(newState) {
  state = newState;
  frameIdx = 0;
  frameTimer = 0;
}

// ===== 更新循环 =====
function update(dt) {
  if (dt > 500) return;
  const s = ANIM[state];
  frameTimer += dt;

  if (state === 'walk') {
    if (frameTimer >= s.speed) {
      frameTimer -= s.speed;
      frameIdx++;
      moveWin(8 * walkDir, 0);
      walkSteps++;
      if (frameIdx >= s.count) {
        if (walkSteps > 20 || Math.random() < 0.3) {
          switchTo('idle');
          walkSteps = 0;
        } else {
          frameIdx = 0;
          if (Math.random() < 0.5) walkDir *= -1;
        }
      }
    }
  } else if (state === 'jump') {
    if (frameTimer >= s.speed) {
      frameTimer -= s.speed;
      frameIdx++;
      jumpPhase++;
      const totalFrames = s.count;
      const t = jumpPhase / totalFrames;
      const prevT = (jumpPhase - 1) / totalFrames;
      const dy = Math.round(-60 * Math.sin(Math.PI * t) + 60 * Math.sin(Math.PI * prevT));
      moveWin(0, dy);
      if (frameIdx >= s.count) {
        switchTo('idle');
        jumpPhase = 0;
      }
    }
  } else if (state === 'sit') {
    sitTimer += dt;
    if (frameTimer >= s.speed) {
      frameTimer -= s.speed;
      frameIdx++;
      if (frameIdx >= s.count) frameIdx = 0;
    }
    if (sitTimer > 4000 + Math.random() * 3000) {
      switchTo('idle');
      sitTimer = 0;
    }
  } else {
    if (frameTimer >= s.speed) {
      frameTimer -= s.speed;
      frameIdx++;
      if (frameIdx >= s.count) frameIdx = 0;
    }
    actionTimer += dt;
    if (actionTimer >= nextAction) {
      actionTimer = 0; nextAction = 5000 + Math.random() * 12000;
      const r = Math.random();
      if (r < 0.30) { switchTo('walk'); walkDir = Math.random() > 0.5 ? 1 : -1; walkSteps = 0; }
      else if (r < 0.48) { switchTo('sit'); sitTimer = 0; }
      else if (r < 0.56) { switchTo('jump'); jumpPhase = 0; }
    }
  }

  draw();
}

function loop(ts) { update(ts - lastTime); lastTime = ts; requestAnimationFrame(loop); }

// ===== LLM 对话 =====
let isChatting = false;

function openChat() {
  isChatting = true;
  chatBox.classList.remove('chat-hidden');
  chatBox.classList.add('chat-show');
  chatInput.value = '';
  chatInput.focus();
}

function closeChat() {
  isChatting = false;
  chatBox.classList.remove('chat-show');
  chatInput.blur();
}

async function sendChat() {
  const msg = chatInput.value.trim();
  if (!msg) return;

  chatInput.value = '';
  chatInput.disabled = true;
  chatSend.disabled = true;

  // 显示用户消息
  showBubble('💬 ' + msg, 2000);

  // 调用 LLM
  const reply = await window.electronAPI?.chatWithElaina(msg);
  if (reply) {
    // 等用户消息气泡消失后再显示回复
    setTimeout(() => showBubble(reply, 5000), 2200);
  }

  chatInput.disabled = false;
  chatSend.disabled = false;
  chatInput.focus();
}

chatSend.addEventListener('click', sendChat);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') sendChat();
  if (e.key === 'Escape') closeChat();
});
// 点击其他地方关闭聊天
document.addEventListener('click', (e) => {
  if (isChatting && !chatBox.contains(e.target) && e.target !== container && !container.contains(e.target)) {
    closeChat();
  }
});

// ===== 拖拽 + 点击 + 双击 =====
let dragging = false;
let movedDistance = 0;
let sx = 0, sy = 0;
let lastClickTime = 0;

container.addEventListener('mousedown', async (e) => {
  dragging = true;
  movedDistance = 0;
  sx = e.screenX; sy = e.screenY;
  container.style.cursor = 'grabbing';
  const pos = await window.electronAPI?.getWindowPosition();
  if (pos) { winX = pos[0]; winY = pos[1]; }
});

document.addEventListener('mousemove', (e) => {
  if (!dragging) return;
  const dx = e.screenX - sx;
  const dy = e.screenY - sy;
  movedDistance += Math.abs(dx) + Math.abs(dy);
  window.electronAPI?.moveWindow(dx, dy);
  sx = e.screenX; sy = e.screenY;
});

document.addEventListener('mouseup', async () => {
  if (dragging && movedDistance < 5) {
    const now = Date.now();
    if (now - lastClickTime < 400) {
      // 双击 → 打开聊天
      openChat();
      lastClickTime = 0;
    } else {
      // 单击 → 随机台词
      showRandomLine();
      lastClickTime = now;
    }
  }
  dragging = false;
  container.style.cursor = 'grab';
  const pos = await window.electronAPI?.getWindowPosition();
  if (pos) { winX = pos[0]; winY = pos[1]; }
});

spriteSheet.onload = () => {
  getWinPos();
  requestAnimationFrame(loop);
};
