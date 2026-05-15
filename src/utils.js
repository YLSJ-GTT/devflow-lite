/* ============================================
   DevFlow Lite - Utility Functions
   ============================================ */

const Utils = {
  // ─── JSON ───────────────────────────────────
  jsonFormat(str) {
    try { return JSON.stringify(JSON.parse(str), null, 2); }
    catch (e) { throw new Error(`JSON 格式错误: ${e.message}`); }
  },

  jsonCompress(str) {
    try { return JSON.stringify(JSON.parse(str)); }
    catch (e) { throw new Error(`JSON 格式错误: ${e.message}`); }
  },

  // ─── Base64 ─────────────────────────────────
  base64Encode(str) {
    try { return btoa(unescape(encodeURIComponent(str))); }
    catch (e) { throw new Error(`Base64 编码失败: ${e.message}`); }
  },

  base64Decode(str) {
    try { return decodeURIComponent(escape(atob(str))); }
    catch (e) { throw new Error(`Base64 解码失败: 请检查输入`); }
  },

  /** 检测是否为 Base64 图片数据 */
  isImageBase64(str) {
    return /^data:image\//.test(str.trim());
  },

  /** 图片文件 → Base64 data URL */
  fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.readAsDataURL(file);
    });
  },

  /** Base64 → 图片 data URL（验证并返回） */
  base64ToImage(str) {
    const s = str.trim();
    if (s.startsWith('data:image/')) return s;
    // 裸 base64 → 补全为 data URL
    if (/^[A-Za-z0-9+/=]+$/.test(s)) {
      return `data:image/png;base64,${s}`;
    }
    throw new Error('无法识别为图片数据');
  },

  // ─── UUID ──────────────────────────────────
  generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    });
  },

  // ─── URL Encode / Decode ────────────────────
  urlEncode(str) {
    try { return encodeURIComponent(str); }
    catch (e) { throw new Error(`URL 编码失败: ${e.message}`); }
  },

  urlDecode(str) {
    try { return decodeURIComponent(str); }
    catch (e) { throw new Error(`URL 解码失败: 请检查输入`); }
  },

  // ─── Text Case Conversion ───────────────────
  toUpper(str) { return str.toUpperCase(); },
  toLower(str) { return str.toLowerCase(); },
  toTitle(str) { return str.replace(/\b\w/g, c => c.toUpperCase()); },
  toCamel(str) {
    return str.replace(/[-_\s]+(.)?/g, (_, c) => c ? c.toUpperCase() : '')
              .replace(/^[A-Z]/, c => c.toLowerCase());
  },
  toSnake(str) {
    return str.replace(/([A-Z])/g, '_$1').replace(/[-_\s]+/g, '_')
              .replace(/^_/, '').toLowerCase();
  },
  toKebab(str) {
    return str.replace(/([A-Z])/g, '-$1').replace(/[_\s]+/g, '-')
              .replace(/^-/, '').toLowerCase();
  },

  // ─── Word Count ─────────────────────────────
  wordCount(str) {
    const chars = str.length;
    const charsNoSpace = str.replace(/\s/g, '').length;
    const words = str.trim() ? str.trim().split(/\s+/).length : 0;
    const lines = str.split('\n').length;
    const cjk = (str.match(/[一-鿿㐀-䶿豈-﫿]/g) || []).length;
    return { chars, charsNoSpace, words, lines, cjk };
  },

  // ─── Timestamp ──────────────────────────────
  timestampToDate(ts) {
    const num = parseInt(ts.trim());
    if (isNaN(num)) throw new Error('无效的时间戳');
    const d = new Date(num * 1000);
    if (d.toString() === 'Invalid Date') throw new Error('无效的时间戳');
    return d.toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    });
  },

  dateToTimestamp(str) {
    const d = new Date(str);
    if (d.toString() === 'Invalid Date') throw new Error('无效日期。使用 YYYY-MM-DD HH:mm:ss 格式');
    return Math.floor(d.getTime() / 1000).toString();
  },

  // ─── Text Cleaning ──────────────────────────
  trimLines(str) { return str.split('\n').filter(l => l.trim() !== '').join('\n'); },
  trimSpace(str) { return str.split('\n').map(l => l.trim()).join('\n'); },

  // ─── QR Code Generator (via Tauri backend) ────
  /** 在 Canvas 上绘制二维码（调用 Rust qrcode 库） */
  async drawQRCodeToCanvas(text, canvas, size) {
    if (!text) throw new Error('请输入文本');
    const tauri = window.__TAURI__;
    if (!tauri?.core?.invoke) throw new Error('Tauri runtime required');
    const result = await tauri.core.invoke('generate_qrcode', { text });
    const cellSize = Math.floor(size / result.size);
    const offset = Math.floor((size - cellSize * result.size) / 2);
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.height = size;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#1a1a1a';

    for (let y = 0; y < result.size; y++) {
      for (let x = 0; x < result.size; x++) {
        if (result.modules[y * result.size + x]) {
          ctx.fillRect(offset + x * cellSize, offset + y * cellSize, cellSize, cellSize);
        }
      }
    }
  },
};

window.Utils = Utils;
