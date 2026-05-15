/* ============================================
   DevFlow Lite - Core Application Logic
   ============================================ */

(function () {
  'use strict';

  // ─── State ───────────────────────────────────
  const State = {
    theme: 'dark',
    apiConfigured: false,
    systemInfoInterval: null,
    currentCommand: null, // 当前 AI 生成的命令
  };

  // ─── DOM References ──────────────────────────
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);

  const DOM = {
    app: $('#app'),
    themeBtn: $('#themeBtn'),
    configBtn: $('#configBtn'),

    // Title controls
    winClose: $('[data-action="close"]'),
    winMinimize: $('[data-action="minimize"]'),
    winPin: $('[data-action="pin"]'),

    // System info
    cpuUsage: $('#cpu-usage'),
    cpuBar: $('#cpu-bar'),
    memUsage: $('#mem-usage'),
    memBar: $('#mem-bar'),
    memDetail: $('#mem-detail'),
    diskUsage: $('#disk-usage'),
    diskBar: $('#disk-bar'),
    diskDetail: $('#disk-detail'),
    osName: $('#os-name'),
    osKernel: $('#os-kernel'),
    load1: $('#load-1'),
    load5: $('#load-5'),
    load15: $('#load-15'),
    processCount: $('#process-count'),

    // Tabs
    tabs: $$('.tab'),
    tabContents: $$('.tab-content'),

    // AI Command
    aiInput: $('#ai-input'),
    aiGenerate: $('#ai-generate'),
    aiResult: $('#ai-result'),
    aiLoading: $('#ai-loading'),
    aiError: $('#ai-error'),
    generatedCmd: $('#generated-cmd'),
    cmdExplanation: $('#cmd-explanation'),
    cmdCopy: $('#cmd-copy'),
    cmdRun: $('#cmd-run'),
    cmdTerminal: $('#cmd-terminal'),

    // Text Processing
    textInput: $('#text-input'),
    textOutput: $('#text-output'),
    textResult: $('#text-result'),
    copyOutput: $('#copy-output'),
    toolBtns: $$('.tool-btn'),
    fileInput: $('#file-input'),
    fileUploadZone: $('#file-upload-zone'),
    fileSelectBtn: $('#file-select-btn'),
    imagePreview: $('#image-preview'),
    imageOutput: $('#image-output'),
    downloadImg: $('#download-img'),
    qrPreview: $('#qr-preview'),
    qrOutput: $('#qr-output'),
    downloadQr: $('#download-qr'),
    caseOptions: $('#case-options'),
    caseBtns: $$('.case-btn'),

    // Config Modal
    configModal: $('#config-modal'),
    modalClose: $('#modal-close'),
    configUrl: $('#config-url'),
    configKey: $('#config-key'),
    configModel: $('#config-model'),
    configSave: $('#config-save'),

    // Status Bar
    apiDot: $('#api-dot'),
    apiStatusText: $('#api-status-text'),
    uptimeDisplay: $('#uptime-display'),

    // Toast
    toastContainer: $('#toast-container'),

    // Fullscreen Modal
    fsModal: $('#fullscreen-modal'),
    fsClose: $('#fs-close'),
    fsBody: $('#fs-body'),
    fsCmd: $('#fs-cmd'),
    fsExplain: $('#fs-explain'),
    fsCopy: $('#fs-copy'),
    fsRun: $('#fs-run'),
    fsTerminal: $('#fs-terminal'),
    cmdExpand: $('#cmd-expand'),

    // Text Fullscreen Modal
    fsTextModal: $('#fs-text-modal'),
    fstClose: $('#fst-close'),
    fstContent: $('#fst-content'),
    fstCopy: $('#fst-copy'),
    textExpand: $('#text-expand'),

    // QR Fullscreen Modal
    fsQrModal: $('#fs-qr-modal'),
    fsqClose: $('#fsq-close'),
    fsqOutput: $('#fsq-output'),
    fsqDownload: $('#fsq-download'),
    qrExpand: $('#qr-expand'),

    // Image Fullscreen
    imgExpand: $('#img-expand'),
  };

  // ─── Tauri API ───────────────────────────────
  function getTauri() {
    return window.__TAURI__;
  }

  async function invoke(cmd, args = {}) {
    try {
      const tauri = getTauri();
      // Tauri 2 exposes invoke at different paths
      if (tauri?.core?.invoke) return await tauri.core.invoke(cmd, args);
      if (tauri?.invoke) return await tauri.invoke(cmd, args);
      throw new Error('Tauri API not available');
    } catch (e) {
      if (e.message?.includes('not available')) throw e;
      // Silently handle IPC errors in dev
      console.warn(`Invoke ${cmd} failed:`, e);
      throw e;
    }
  }

  // ─── Theme ───────────────────────────────────
  function initTheme() {
    State.theme = localStorage.getItem('df-theme') || 'dark';
    applyTheme(State.theme);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    DOM.themeBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
    State.theme = theme;
    localStorage.setItem('df-theme', theme);
  }

  function toggleTheme() {
    applyTheme(State.theme === 'dark' ? 'light' : 'dark');
  }

  // Listen for system theme changes (auto-detect)
  function listenSystemTheme() {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', (e) => {
      // Only auto-switch if user hasn't manually set
      const stored = localStorage.getItem('df-theme');
      if (!stored) {
        applyTheme(e.matches ? 'dark' : 'light');
      }
    });
  }

  // ─── Window Controls ─────────────────────────
  async function getWindow() {
    try {
      const tauri = getTauri();
      if (tauri?.window?.getCurrentWindow) {
        return await tauri.window.getCurrentWindow();
      }
    } catch {}
    return null;
  }

  async function setupWindowControls() {
    DOM.winClose.addEventListener('click', async () => {
      try {
        const win = await getWindow();
        if (win) { await win.hide(); }
      } catch { window.close(); }
    });

    DOM.winMinimize.addEventListener('click', async () => {
      try {
        const win = await getWindow();
        if (win) { await win.minimize(); }
      } catch {}
    });

    let pinned = false;
    DOM.winPin.addEventListener('click', async () => {
      pinned = !pinned;
      DOM.winPin.style.opacity = pinned ? '1' : '0.4';
      try {
        const win = await getWindow();
        if (win) { await win.setAlwaysOnTop(pinned); }
      } catch {}
    });
  }

  // ─── System Info ─────────────────────────────
  async function refreshSystemInfo() {
    try {
      const info = await invoke('get_system_info');

      // CPU
      DOM.cpuUsage.textContent = `${info.cpu_usage.toFixed(1)}%`;
      DOM.cpuBar.style.width = `${Math.min(info.cpu_usage, 100)}%`;

      // Memory
      DOM.memUsage.textContent = `${info.memory_usage.toFixed(0)}%`;
      DOM.memBar.style.width = `${Math.min(info.memory_usage, 100)}%`;
      DOM.memDetail.textContent = `${formatBytes(info.used_mem_mb)} / ${formatBytes(info.total_mem_mb)}`;

      // Disk
      DOM.diskUsage.textContent = `${info.disk_usage.toFixed(0)}%`;
      DOM.diskBar.style.width = `${Math.min(info.disk_usage, 100)}%`;
      DOM.diskDetail.textContent = `可用 ${info.avail_disk_gb} GB / 共 ${info.total_disk_gb} GB`;

      // OS
      DOM.osName.textContent = info.os_name || 'Linux';
      DOM.osKernel.textContent = info.kernel || '--';

      // Load
      DOM.load1.textContent = info.load_average[0].toFixed(2);
      DOM.load5.textContent = info.load_average[1].toFixed(2);
      DOM.load15.textContent = info.load_average[2].toFixed(2);

      // Process count
      DOM.processCount.textContent = `${info.process_count} 进程`;

      // Update status bar
      const load = info.load_average[0];
      const loadStatus = DOM.uptimeDisplay;
      if (load > 0.8) {
        loadStatus.textContent = '⚠ 负载偏高';
      } else {
        loadStatus.textContent = '● 系统正常';
      }
    } catch (e) {
      // Silently retry on next interval in dev mode
      if (e.message?.includes('Tauri API')) {
        // Running in browser, use mock data
        mockSystemInfo();
      }
    }
  }

  function mockSystemInfo() {
    const cpu = (Math.random() * 80 + 5).toFixed(1);
    const mem = (Math.random() * 60 + 20).toFixed(0);
    DOM.cpuUsage.textContent = `${cpu}%`;
    DOM.cpuBar.style.width = `${cpu}%`;
    DOM.memUsage.textContent = `${mem}%`;
    DOM.memBar.style.width = `${mem}%`;
    DOM.memDetail.textContent = `${(Math.random() * 8 + 2).toFixed(1)} GB / 16 GB`;
    DOM.diskUsage.textContent = '45%';
    DOM.diskBar.style.width = '45%';
    DOM.diskDetail.textContent = '可用 110 GB / 共 256 GB';
    DOM.osName.textContent = 'Ubuntu 24.04';
    DOM.osKernel.textContent = '6.17.0-23-generic';
    DOM.load1.textContent = (Math.random() * 2).toFixed(2);
    DOM.load5.textContent = (Math.random() * 1.5).toFixed(2);
    DOM.load15.textContent = (Math.random() * 1).toFixed(2);
    DOM.processCount.textContent = `${Math.floor(Math.random() * 200 + 100)} 进程`;
  }

  function formatBytes(mb) {
    if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
    return `${mb} MB`;
  }

  // ─── Toast Notifications ──────────────────────
  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    DOM.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('toast-out');
      toast.addEventListener('animationend', () => toast.remove());
    }, 2000);
  }

  function startSystemInfoPolling() {
    refreshSystemInfo();
    State.systemInfoInterval = setInterval(refreshSystemInfo, 3000);
  }

  // ─── Tabs ────────────────────────────────────
  function setupTabs() {
    DOM.tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        DOM.tabs.forEach(t => t.classList.remove('active'));
        DOM.tabContents.forEach(tc => tc.classList.remove('active'));

        tab.classList.add('active');
        const target = document.getElementById(`tab-${tab.dataset.tab}`);
        if (target) target.classList.add('active');
      });
    });
  }

  // ─── AI Command Generation ───────────────────
  function getAIConfig() {
    return {
      url: localStorage.getItem('df-api-url') || 'https://api.deepseek.com/v1/chat/completions',
      key: localStorage.getItem('df-api-key') || '',
      model: localStorage.getItem('df-api-model') || 'deepseek-chat',
    };
  }

  function updateApiStatus() {
    const config = getAIConfig();
    if (config.key) {
      State.apiConfigured = true;
      DOM.apiDot.className = 'status-dot online';
      DOM.apiStatusText.textContent = 'AI 接口就绪';
    } else {
      State.apiConfigured = false;
      DOM.apiDot.className = 'status-dot offline';
      DOM.apiStatusText.textContent = 'AI 接口未配置';
    }
  }

  async function generateCommand() {
    const input = DOM.aiInput.value.trim();
    if (!input) {
      showAIError('请输入你想执行的 Linux 操作描述');
      return;
    }

    const config = getAIConfig();
    if (!config.key) {
      showAIError('请先点击右上角 ⚙ 配置 AI 接口');
      return;
    }

    // Show loading, hide previous results
    DOM.aiResult.classList.add('hidden');
    DOM.aiError.classList.add('hidden');
    DOM.aiLoading.classList.remove('hidden');
    DOM.aiGenerate.disabled = true;

    try {
      const response = await fetch(config.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.key}`,
        },
        body: JSON.stringify({
          model: config.model,
          messages: [
            {
              role: 'system',
              content: '你是一个 Linux 命令专家。根据用户的中文需求，生成对应的 Linux 命令。'
                + '始终以 JSON 格式回复，不要包含 markdown 代码块标记。'
                + '格式: {"command": "完整的linux命令", "explanation": "命令的白话解释，说明命令的作用和关键参数含义"}。'
                + '注意：只生成安全的命令。拒绝生成 rm -rf /、格式化磁盘等危险命令。'
                + '如果请求危险操作，在 command 字段返回 "REJECTED"，explanation 说明原因。',
            },
            { role: 'user', content: input },
          ],
          temperature: 0.3,
          max_tokens: 500,
        }),
      });

      if (!response.ok) {
        const errData = await response.text().catch(() => '');
        throw new Error(`API 请求失败 (${response.status}): ${errData || response.statusText}`);
      }

      const data = await response.json();
      let content = data.choices?.[0]?.message?.content || '';

      // Clean possible markdown code blocks
      content = content.replace(/```(?:json)?\s*/g, '').trim();

      let result;
      try {
        result = JSON.parse(content);
      } catch {
        // Try to extract JSON from the response
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          result = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('AI 返回格式异常，请重试');
        }
      }

      if (result.command === 'REJECTED') {
        showAIError(result.explanation || '该操作已被 AI 安全策略拒绝');
        DOM.aiLoading.classList.add('hidden');
        DOM.aiGenerate.disabled = false;
        return;
      }

      State.currentCommand = result.command;
      DOM.generatedCmd.textContent = result.command || '--';
      DOM.cmdExplanation.textContent = result.explanation || '--';

      DOM.aiResult.classList.remove('hidden');
      DOM.aiLoading.classList.add('hidden');
    } catch (e) {
      showAIError(e.message || 'AI 请求失败，请检查网络和 API 配置');
      DOM.aiLoading.classList.add('hidden');
    } finally {
      DOM.aiGenerate.disabled = false;
    }
  }

  function showAIError(msg) {
    DOM.aiError.textContent = msg;
    DOM.aiError.classList.remove('hidden');
  }

  async function copyCommand() {
    if (!State.currentCommand) return;
    try {
      await navigator.clipboard.writeText(State.currentCommand);
      showToast('命令已复制到剪贴板');
    } catch {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = State.currentCommand;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('命令已复制到剪贴板');
    }
  }

  async function runCommand() {
    if (!State.currentCommand) return;
    try {
      const result = await invoke('execute_command', { cmd: State.currentCommand });
      const output = [
        result.stdout ? `> ${result.stdout}` : '',
        result.stderr ? `! ${result.stderr}` : '',
        `退出码: ${result.exit_code}`,
      ].filter(Boolean).join('\n');

      // Show result in a temporary output
      alert(`命令执行结果:\n\n${output || '(无输出)'}`);
    } catch (e) {
      alert(`执行失败: ${e.message || e}`);
    }
  }

  async function runInTerminal() {
    if (!State.currentCommand) return;
    try {
      await invoke('open_in_terminal', { cmd: State.currentCommand });
    } catch (e) {
      alert(`启动终端失败: ${e.message || e}`);
    }
  }

  // ─── Fullscreen Result View ──────────────
  function openFullscreen() {
    if (!State.currentCommand) return;
    DOM.fsCmd.textContent = State.currentCommand;
    DOM.fsExplain.textContent = DOM.cmdExplanation.textContent;
    DOM.fsModal.classList.remove('hidden');
  }

  function closeFullscreen() {
    DOM.fsModal.classList.add('hidden');
  }

  // ─── Text Fullscreen Result View ────────────
  function openTextFullscreen() {
    const text = DOM.textResult.textContent;
    if (!text) return;
    DOM.fstContent.textContent = text;
    DOM.fsTextModal.classList.remove('hidden');
  }

  function closeTextFullscreen() {
    DOM.fsTextModal.classList.add('hidden');
  }

  // ─── QR Fullscreen ─────────────────────
  function openQrFullscreen() {
    const canvas = DOM.qrOutput.querySelector('canvas');
    if (!canvas) return;
    // Re-render QR at larger size
    const text = DOM.textInput.value;
    if (!text) return;
    DOM.fsqOutput.innerHTML = '';
    const bigCanvas = document.createElement('canvas');
    Utils.drawQRCodeToCanvas(text, bigCanvas, 400).then(() => {
      DOM.fsqOutput.appendChild(bigCanvas);
      DOM.fsQrModal.classList.remove('hidden');
    }).catch(() => {});
  }

  function closeQrFullscreen() {
    DOM.fsQrModal.classList.add('hidden');
  }

  // ─── Image Fullscreen ──────────────────
  function openImgFullscreen() {
    const src = DOM.imagePreview.dataset.imgSrc;
    if (!src) return;
    DOM.fstContent.textContent = src;
    DOM.fsTextModal.classList.remove('hidden');
  }

  // ─── 便捷工具 ─────────────────────────
  async function processText(tool) {
    const input = DOM.textInput.value;

    // 隐藏所有特殊面板
    DOM.imagePreview.classList.add('hidden');
    DOM.qrPreview.classList.add('hidden');
    DOM.caseOptions.classList.add('hidden');
    DOM.textOutput.classList.add('hidden');

    try {
      let result;
      switch (tool) {
        // 原有文本工具
        case 'json-format': result = Utils.jsonFormat(input); break;
        case 'json-compress': result = Utils.jsonCompress(input); break;
        case 'base64-encode': result = Utils.base64Encode(input); break;
        case 'base64-decode': result = Utils.base64Decode(input); break;
        case 'timestamp': result = Utils.timestampToDate(input); break;
        case 'date-to-timestamp': result = Utils.dateToTimestamp(input); break;
        case 'trim-lines': result = Utils.trimLines(input); break;
        case 'trim-space': result = Utils.trimSpace(input); break;
        case 'url-encode': result = Utils.urlEncode(input); break;
        case 'url-decode': result = Utils.urlDecode(input); break;
        case 'uuid-gen':
          DOM.textResult.textContent = Utils.generateUUID();
          DOM.textOutput.classList.remove('hidden');
          return;
        case 'word-count':
          const wc = Utils.wordCount(input);
          result = [
            `字符数（含空格）: ${wc.chars}`,
            `字符数（不含空格）: ${wc.charsNoSpace}`,
            `单词数: ${wc.words}`,
            `行数: ${wc.lines}`,
            `中文字数: ${wc.cjk}`,
          ].join('\n');
          break;

        // 图片 ↔ Base64
        case 'image-base64':
          if (!input) {
            DOM.fileInput.click();
            return;
          }
          if (Utils.isImageBase64(input)) {
            // 解码显示图片
            const imgSrc = Utils.base64ToImage(input);
            DOM.imageOutput.innerHTML = `<img src="${imgSrc}" class="preview-img">`;
            DOM.imagePreview.dataset.imgSrc = imgSrc;
            DOM.imagePreview.classList.remove('hidden');
            // 同时输出缩略版 base64
            DOM.textResult.textContent = imgSrc.length > 200 ? imgSrc.substr(0, 200) + '...' : imgSrc;
            DOM.textOutput.classList.remove('hidden');
          } else if (/^[A-Za-z0-9+/=]+$/.test(input.trim())) {
            // 裸 base64 → 尝试显示为图片
            const imgSrc = `data:image/png;base64,${input.trim()}`;
            DOM.imageOutput.innerHTML = `<img src="${imgSrc}" class="preview-img">`;
            DOM.imagePreview.dataset.imgSrc = imgSrc;
            DOM.imagePreview.classList.remove('hidden');
          } else {
            // 不是 base64 → 提示选择文件
            DOM.fileInput.click();
          }
          return;

        // 二维码生成
        case 'qr-generate':
          if (!input) { alert('请输入要生成二维码的文本或 URL'); return; }
          const qrCanvas = document.createElement('canvas');
          try {
            await Utils.drawQRCodeToCanvas(input, qrCanvas, 280);
            DOM.qrOutput.innerHTML = '';
            DOM.qrOutput.appendChild(qrCanvas);
            DOM.qrPreview.classList.remove('hidden');
          } catch (e) {
            alert(e.message || '二维码生成失败');
          }
          return;

        // 文本格式转换
        case 'case-convert':
          if (!input) { alert('请先输入文本'); return; }
          DOM.caseOptions.classList.remove('hidden');
          return;

        default: return;
      }

      DOM.textResult.textContent = result;
      DOM.textOutput.classList.remove('hidden');
    } catch (e) {
      alert(e.message);
    }
  }

  // 文本格式转换子按钮
  function setupCaseButtons() {
    DOM.caseBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const input = DOM.textInput.value;
        if (!input) { alert('请先输入文本'); return; }
        try {
          let result;
          switch (btn.dataset.case) {
            case 'upper': result = Utils.toUpper(input); break;
            case 'lower': result = Utils.toLower(input); break;
            case 'title': result = Utils.toTitle(input); break;
            case 'camel': result = Utils.toCamel(input); break;
            case 'snake': result = Utils.toSnake(input); break;
            case 'kebab': result = Utils.toKebab(input); break;
          }
          DOM.textResult.textContent = result;
          DOM.textOutput.classList.remove('hidden');
        } catch (e) { alert(e.message); }
      });
    });
  }

  // 图片文件选择处理
  function setupFileInput() {
    DOM.fileInput.addEventListener('change', async () => {
      const file = DOM.fileInput.files[0];
      if (!file) return;
      await handleFile(file);
    });

    // 点击上传区域或按钮 → 触发文件选择
    DOM.fileUploadZone.addEventListener('click', () => DOM.fileInput.click());
    DOM.fileSelectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      DOM.fileInput.click();
    });

    // 拖拽上传
    DOM.fileUploadZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      DOM.fileUploadZone.classList.add('drag-over');
    });
    DOM.fileUploadZone.addEventListener('dragleave', () => {
      DOM.fileUploadZone.classList.remove('drag-over');
    });
    DOM.fileUploadZone.addEventListener('drop', async (e) => {
      e.preventDefault();
      DOM.fileUploadZone.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) {
        await handleFile(file);
      } else {
        alert('请拖拽图片文件');
      }
    });
  }

  async function handleFile(file) {
    try {
      const dataUrl = await Utils.fileToBase64(file);
      DOM.textInput.value = dataUrl;
      // 自动显示预览
      DOM.imageOutput.innerHTML = `<img src="${dataUrl}" class="preview-img">`;
      DOM.imagePreview.dataset.imgSrc = dataUrl;
      DOM.imagePreview.classList.remove('hidden');
      DOM.textOutput.classList.remove('hidden');
      DOM.textResult.textContent = dataUrl;
    } catch (e) { alert(e.message); }
  }

  // 下载图片
  function setupDownloadButtons() {
    DOM.downloadImg.addEventListener('click', () => {
      const src = DOM.imagePreview.dataset.imgSrc;
      if (!src) return;
      const a = document.createElement('a');
      a.href = src;
      a.download = `image.${src.includes('png') ? 'png' : 'jpg'}`;
      a.click();
    });

    DOM.downloadQr.addEventListener('click', () => {
      const canvas = DOM.qrOutput.querySelector('canvas');
      if (!canvas) return;
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'qrcode.png';
      a.click();
    });
  }

  function copyTextOutput() {
    const text = DOM.textResult.textContent;
    if (!text) return;
    try {
      navigator.clipboard.writeText(text);
      showToast('已复制到剪贴板');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('已复制到剪贴板');
    }
  }

  // ─── Config Modal ────────────────────────────
  function openConfigModal() {
    const config = getAIConfig();
    DOM.configUrl.value = config.url;
    DOM.configKey.value = config.key;
    DOM.configModel.value = config.model;
    DOM.configModal.classList.remove('hidden');
  }

  function closeConfigModal() {
    DOM.configModal.classList.add('hidden');
  }

  function saveConfig() {
    const url = DOM.configUrl.value.trim();
    const key = DOM.configKey.value.trim();
    const model = DOM.configModel.value.trim();

    if (url) localStorage.setItem('df-api-url', url);
    if (key) localStorage.setItem('df-api-key', key);
    if (model) localStorage.setItem('df-api-model', model);

    closeConfigModal();
    updateApiStatus();
  }

  // ─── Keyboard Shortcuts ──────────────────────
  function setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      // Ctrl+Enter to generate command from AI tab
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        const activeTab = document.querySelector('.tab.active');
        if (activeTab && activeTab.dataset.tab === 'ai') {
          e.preventDefault();
          generateCommand();
        }
      }

      // Escape to close modals
      if (e.key === 'Escape') {
        if (!DOM.configModal.classList.contains('hidden')) {
          closeConfigModal();
        } else if (!DOM.fsModal.classList.contains('hidden')) {
          closeFullscreen();
        } else if (!DOM.fsTextModal.classList.contains('hidden')) {
          closeTextFullscreen();
        } else if (!DOM.fsQrModal.classList.contains('hidden')) {
          closeQrFullscreen();
        }
      }
    });
  }

  // ─── Init ────────────────────────────────────
  async function init() {
    // Theme
    initTheme();
    listenSystemTheme();

    // Tabs
    setupTabs();

    // Window controls
    setupWindowControls();

    // System info
    startSystemInfoPolling();

    // API status
    updateApiStatus();

    // AI Command
    DOM.aiGenerate.addEventListener('click', generateCommand);
    DOM.cmdCopy.addEventListener('click', copyCommand);
    DOM.cmdRun.addEventListener('click', runCommand);
    DOM.cmdTerminal.addEventListener('click', runInTerminal);

    // Fullscreen
    DOM.cmdExpand.addEventListener('click', openFullscreen);
    DOM.fsClose.addEventListener('click', closeFullscreen);
    DOM.fsCopy.addEventListener('click', copyCommand);
    DOM.fsRun.addEventListener('click', runCommand);
    DOM.fsTerminal.addEventListener('click', runInTerminal);
    DOM.fsModal.addEventListener('click', (e) => {
      if (e.target === DOM.fsModal) closeFullscreen();
    });

    // 便捷工具
    DOM.toolBtns.forEach(btn => {
      btn.addEventListener('click', () => processText(btn.dataset.tool));
    });
    DOM.copyOutput.addEventListener('click', copyTextOutput);
    setupCaseButtons();
    setupFileInput();
    setupDownloadButtons();

    // Text Fullscreen
    DOM.textExpand.addEventListener('click', openTextFullscreen);
    DOM.fstClose.addEventListener('click', closeTextFullscreen);
    DOM.fstCopy.addEventListener('click', () => {
      const text = DOM.fstContent.textContent;
      if (!text) return;
      navigator.clipboard.writeText(text).then(() => showToast('已复制')).catch(() => {});
    });
    DOM.fsTextModal.addEventListener('click', (e) => {
      if (e.target === DOM.fsTextModal) closeTextFullscreen();
    });

    // QR Fullscreen
    DOM.qrExpand.addEventListener('click', openQrFullscreen);
    DOM.fsqClose.addEventListener('click', closeQrFullscreen);
    DOM.fsqDownload.addEventListener('click', () => {
      const canvas = DOM.fsqOutput.querySelector('canvas');
      if (!canvas) return;
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = 'qrcode.png';
      a.click();
    });
    DOM.fsQrModal.addEventListener('click', (e) => {
      if (e.target === DOM.fsQrModal) closeQrFullscreen();
    });

    // Image Fullscreen
    DOM.imgExpand.addEventListener('click', openImgFullscreen);

    // Config Modal
    DOM.configBtn.addEventListener('click', openConfigModal);
    DOM.modalClose.addEventListener('click', closeConfigModal);
    DOM.configSave.addEventListener('click', saveConfig);
    DOM.configModal.addEventListener('click', (e) => {
      if (e.target === DOM.configModal) closeConfigModal();
    });

    // Keyboard shortcuts
    setupKeyboardShortcuts();

    // Theme toggle
    DOM.themeBtn.addEventListener('click', toggleTheme);

    console.log('DevFlow Lite initialized');
  }

  // Wait for DOM and Tauri
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
