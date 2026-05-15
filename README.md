# DevFlow Lite

**Linux 开发者专属 AI 自然语言效率工具箱** — 基于 Tauri 2.x 的桌面应用。

AI 命令生成 + 文本处理工具集 + 系统资源监控，三效合一。输入中文需求，秒得 Linux 命令。

## 功能

- **⌨ AI 命令生成** — 中文描述需求，AI 自动生成 Linux 命令 + 白话解释（支持 OpenAI 格式 API）
- **📝 文本处理工具** — JSON 格式化/压缩、Base64 编解码、时间戳互转、文本清洗、URL 编解码、UUID 生成、字数统计
- **🖼 媒体工具** — 图片 ↔ Base64、二维码生成、图片预览/下载
- **📊 系统信息监控** — CPU、内存、磁盘、系统负载实时监控
- **🎨 双主题** — 浅色/深色模式手动切换，支持跟随系统
- **🔑 全局快捷键** — `Ctrl+Shift+Space` 一键呼出/隐藏
- **🖥 任务栏托盘** — 关闭窗口不退出，驻留系统托盘

## 安装

### 从 .deb 安装

```bash
sudo dpkg -i devflow-lite_0.1.0_amd64.deb
```

### 启动

```bash
devflow-lite
```

或从应用菜单启动。

### 卸载

```bash
sudo dpkg -r devflow-lite
```

## 使用

1. **AI 命令生成**: 输入中文描述 → 点击「生成命令」(Ctrl+Enter) → 复制/执行/在终端打开
2. **文本处理**: 粘贴文本 → 点击对应工具按钮 → 复制结果
3. **AI 配置**: 点击右上角 ⚙ → 填入 API 地址、Key、模型名（兼容 OpenAI 格式的 API：DeepSeek、OpenAI、Anthropic 等）

### 快捷键

| 快捷键 | 功能 |
|--------|------|
| `Ctrl+Shift+Space` | 全局：显示/隐藏窗口 |
| `Ctrl+Enter` | AI 标签页：生成命令 |
| `Escape` | 关闭 AI 配置弹窗 |

### 数据存储

- **API 配置**: 存储在 Tauri WebView 的 localStorage 中（`df-api-url`、`df-api-key`、`df-api-model`）
- **主题选择**: 存储在 localStorage 中（`df-theme`）
- 所有数据仅存本地，不会上传到第三方服务

## 从源码构建

### 环境要求

- **Node.js** >= 18
- **Rust** >= 1.77
- **系统依赖**: `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev` 等 Tauri 2.x 编译依赖

### 构建步骤

```bash
# 1. 安装依赖
npm install

# 2. 开发模式
npm run tauri dev

# 3. 构建发布包
npm run tauri build
```

构建产物位于 `src-tauri/target/release/bundle/deb/`。

## 技术栈

- **桌面壳**: [Tauri 2.x](https://v2.tauri.app/)
- **前端**: 纯 HTML5 + 原生 JavaScript (ES6) + 手写 CSS (Custom Properties)
- **后端**: Rust（系统信息采集、命令执行、二维码生成）
- **打包格式**: .deb（Debian/Ubuntu 系）
- **适配**: Ubuntu 20.04/22.04/24.04

## 项目结构

```
devflow-lite/
├── src/                  # 前端源码
│   ├── index.html        # 主页面
│   ├── styles.css        # 设计系统 & 样式
│   ├── app.js            # 核心应用逻辑
│   └── utils.js          # 工具函数
├── src-tauri/            # 后端 Rust 源码
│   ├── src/
│   │   ├── main.rs       # Tauri 命令 & 系统监控
│   │   └── tray_icon.rs  # 托盘图标数据
│   ├── Cargo.toml        # Rust 依赖
│   └── tauri.conf.json   # Tauri 配置
├── package.json          # Node.js 配置
└── .gitignore
```

## 常见问题

**Q: 提示「AI 接口未配置」？**
A: 点击右上角 ⚙ 图标，填入你的 API 地址、Key 和模型名。支持任何兼容 OpenAI 格式的 API。

**Q: 生成的命令是安全的吗？**
A: 后端内置危险命令过滤（`rm -rf /`、格式化磁盘等会被拦截），但请始终理解每条命令的作用后再执行。

**Q: 如何完全退出应用？**
A: 关闭窗口会隐藏到系统托盘。在托盘图标右键选择「退出」即可完全退出。

## License

MIT
