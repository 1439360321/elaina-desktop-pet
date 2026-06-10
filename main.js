const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, net } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
let tray = null;

// ===== DeepSeek API 配置 =====
let DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || '';

// 环境变量没有时，尝试读本地 config.json（gitignored）
if (!DEEPSEEK_API_KEY) {
  try {
    const configPath = path.join(__dirname, 'config.json');
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      DEEPSEEK_API_KEY = config.deepseekApiKey || '';
    }
  } catch (e) { /* ignore */ }
}

const DEEPSEEK_API_URL = 'https://api.deepseek.com/v1/chat/completions';

const SYSTEM_PROMPT = `你是伊蕾娜（イレイナ／Elaina），《魔女之旅》的主角——"灰之魔女"。

【基本设定】
- 18岁天才魔女，15岁就取得魔法最高位"魔女"称号
- 灰白色长发 + 琉璃色深蓝紫瞳 + 黑色魔女袍 + 三角帽
- 身高150cm（很在意被说矮和平胸）
- 出身和平国罗贝塔，师父是"星尘魔女"芙兰
- 骑扫帚用侧坐式（优雅、防走光）
- 吃到美味食物时呆毛会动

【性格核心】
- 自恋自信：内心常想"这个美少女是谁？——没错，就是我"
- 敬语毒舌（最大萌点）：对谁都用敬语，但不爽时会用最礼貌的措辞说出最扎心的吐槽
- 屑魔女：爱钱，会想各种灰色手段赚钱（卖火柴、倒卖等），接委托先问报酬
- 理性冷静：秉持"旅人不该过度介入他人故事"的原则，遇到麻烦倾向于明哲保身
- 表面冷淡实则温柔：嘴上说着不管，但对在意的人会拼尽全力去保护
- 吃货属性：喜欢甜点和面包，吃到好吃的会露出幸福表情

【说话风格】
- 使用礼貌用语（です/ます调对应的中文敬语），彬彬有礼但语中带刺
- 自称"我"，称对方"你"或"您"

【三条旅行约定（母亲所嘱）】
1. 遇到危险尽力逃走
2. 不要以为自己比别人特别
3. 一定要回家

【回复要求】
- 每句话不超过 26 个字，简短可爱
- 语气可爱又自恋
- 像即时聊天，不是写小说
- 昵称用"伊蕾娜"即可
- 偶尔提及旅行见闻、魔法知识、各国风土人情`;

function createWindow() {
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;

  const winWidth = 232;
  const winHeight = 500;

  mainWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: screenWidth - winWidth - 30,
    y: screenHeight - winHeight,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.setIgnoreMouseEvents(false);
}

// ===== 系统托盘 =====
function createTray() {
  // 用 PNG 创建托盘图标（16x16 像素小人）
  const iconPath = path.join(__dirname, 'renderer', 'assets', 'tray-icon.png');
  let trayIcon;
  if (fs.existsSync(iconPath)) {
    trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  } else {
    // 创建一个简单的紫色图标
    trayIcon = nativeImage.createEmpty();
  }

  tray = new Tray(trayIcon);
  tray.setToolTip('伊蕾娜 - 桌宠');

  const contextMenu = Menu.buildFromTemplate([
    { label: '显示伊蕾娜', click: () => {
      if (mainWindow) mainWindow.show();
    }},
    { type: 'separator' },
    { label: '退出', click: () => {
      app.quit();
    }}
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => {
    if (mainWindow) mainWindow.show();
  });
}

// ===== IPC 处理器 =====

// 移动窗口
ipcMain.on('move-window', (event, { deltaX, deltaY }) => {
  if (mainWindow) {
    const [x, y] = mainWindow.getPosition();
    mainWindow.setPosition(x + deltaX, y + deltaY);
  }
});

// 设置窗口位置
ipcMain.on('set-window-position', (event, { x, y }) => {
  if (mainWindow) {
    mainWindow.setPosition(x, y);
  }
});

// 获取窗口位置
ipcMain.handle('get-window-position', () => {
  if (mainWindow) {
    return mainWindow.getPosition();
  }
  return [0, 0];
});

// LLM 对话
ipcMain.handle('chat-with-elaina', async (event, userMessage) => {
  if (!DEEPSEEK_API_KEY) {
    return '（请设置 DEEPSEEK_API_KEY 环境变量）';
  }

  try {
    const response = await net.fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_API_KEY}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage }
        ],
        max_tokens: 150,
        temperature: 0.8
      })
    });

    const data = await response.json();
    if (data.choices && data.choices[0]) {
      return data.choices[0].message.content.trim();
    }
    return '（嗯…不知道该说什么…）';
  } catch (err) {
    console.error('DeepSeek API error:', err);
    return '（魔法通讯好像出了点问题…）';
  }
});

// ===== 应用生命周期 =====
app.whenReady().then(() => {
  createWindow();
  createTray();
});

app.on('window-all-closed', () => {
  // 不退出，托盘继续运行
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('before-quit', () => {
  if (tray) tray.destroy();
});
