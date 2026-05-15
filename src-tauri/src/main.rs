#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::sync::Mutex;
use tauri::Manager;
use crate::tray_icon::TRAY_ICON_DATA;

// ─── Data Structures ──────────────────────────

#[derive(Serialize, Clone)]
pub struct SystemInfo {
    pub cpu_usage: f32,
    pub memory_usage: f32,
    pub total_mem_mb: u64,
    pub used_mem_mb: u64,
    pub total_disk_gb: u64,
    pub avail_disk_gb: u64,
    pub disk_usage: f32,
    pub os_name: String,
    pub os_version: String,
    pub kernel: String,
    pub hostname: String,
    pub load_average: [f64; 3],
    pub process_count: usize,
}

#[derive(Serialize, Clone)]
pub struct CommandResult {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
}

// ─── CPU Monitoring ───────────────────────────

struct CpuSample {
    total: u64,
    idle: u64,
}

static LAST_CPU: Mutex<Option<CpuSample>> = Mutex::new(None);

fn parse_cpu_stat() -> (u64, u64) {
    let content = std::fs::read_to_string("/proc/stat").unwrap_or_default();
    if let Some(line) = content.lines().next() {
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() >= 5 {
            let values: Vec<u64> = parts[1..]
                .iter()
                .filter_map(|s| s.parse().ok())
                .collect();
            if values.len() >= 4 {
                let idle = values[3];
                let total: u64 = values.iter().sum();
                return (idle, total);
            }
        }
    }
    (0, 0)
}

fn read_cpu_usage() -> f32 {
    let (idle, total) = parse_cpu_stat();
    let mut last = LAST_CPU.lock().unwrap();

    if let Some(prev) = last.as_ref() {
        let total_delta = total.saturating_sub(prev.total);
        let idle_delta = idle.saturating_sub(prev.idle);
        *last = Some(CpuSample { total, idle });
        if total_delta > 0 {
            ((1.0 - idle_delta as f64 / total_delta as f64) * 100.0) as f32
        } else {
            0.0
        }
    } else {
        *last = Some(CpuSample { total, idle });
        0.0
    }
}

// ─── Memory ───────────────────────────────────

fn read_memory_info() -> (u64, u64) {
    let content = std::fs::read_to_string("/proc/meminfo").unwrap_or_default();
    let mut total_kb = 0u64;
    let mut avail_kb = 0u64;

    for line in content.lines() {
        if line.starts_with("MemTotal:") {
            if let Some(val) = line.split_whitespace().nth(1) {
                total_kb = val.parse().unwrap_or(0);
            }
        } else if line.starts_with("MemAvailable:") {
            if let Some(val) = line.split_whitespace().nth(1) {
                avail_kb = val.parse().unwrap_or(0);
            }
        }
    }

    let used_kb = total_kb.saturating_sub(avail_kb);
    (total_kb / 1024, used_kb / 1024)
}

// ─── Disk ─────────────────────────────────────

fn read_disk_info() -> (u64, u64) {
    let mounts = ["/", "/home"];
    let mut total = 0u64;
    let mut avail = 0u64;

    for mount in &mounts {
        if let Ok((t, a)) = statvfs_disk(mount) {
            total += t;
            avail += a;
        }
    }

    // Fallback: try df if statvfs returns 0
    if total == 0 {
        return read_disk_df();
    }
    (total, avail)
}

fn statvfs_disk(path: &str) -> std::io::Result<(u64, u64)> {
    let cpath = std::ffi::CString::new(path)?;
    let mut stat: libc::statvfs = unsafe { std::mem::zeroed() };
    let ret = unsafe { libc::statvfs(cpath.as_ptr(), &mut stat) };
    if ret == 0 {
        let total = stat.f_blocks as u64 * stat.f_frsize as u64;
        let avail = stat.f_bavail as u64 * stat.f_frsize as u64;
        Ok((total, avail))
    } else {
        Err(std::io::Error::last_os_error())
    }
}

fn read_disk_df() -> (u64, u64) {
    let output = std::process::Command::new("df")
        .arg("-B1")
        .arg("--output=size,avail")
        .arg("-l")
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
        .unwrap_or_default();

    let mut total = 0u64;
    let mut avail = 0u64;

    for line in output.lines().skip(1) {
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() >= 2 {
            total += parts[0].parse::<u64>().unwrap_or(0);
            avail += parts[1].parse::<u64>().unwrap_or(0);
        }
    }

    (total, avail)
}

// ─── OS Info ──────────────────────────────────

fn read_os_release() -> (String, String) {
    let content = std::fs::read_to_string("/etc/os-release").unwrap_or_default();
    let mut name = String::new();
    let mut version = String::new();

    for line in content.lines() {
        if let Some(val) = line.strip_prefix("NAME=") {
            name = val.trim_matches('"').to_string();
        } else if let Some(val) = line.strip_prefix("VERSION_ID=") {
            version = val.trim_matches('"').to_string();
        }
    }

    if name.is_empty() {
        name = "Linux".to_string();
    }
    (name, version)
}

fn read_os_info() -> (String, String, String) {
    let (name, version) = read_os_release();
    let kernel = std::fs::read_to_string("/proc/sys/kernel/osrelease")
        .unwrap_or_default()
        .trim()
        .to_string();
    (name, version, kernel)
}

fn read_load_average() -> [f64; 3] {
    let content = std::fs::read_to_string("/proc/loadavg").unwrap_or_default();
    let parts: Vec<&str> = content.split_whitespace().collect();
    if parts.len() >= 3 {
        [
            parts[0].parse().unwrap_or(0.0),
            parts[1].parse().unwrap_or(0.0),
            parts[2].parse().unwrap_or(0.0),
        ]
    } else {
        [0.0, 0.0, 0.0]
    }
}

fn read_hostname() -> String {
    std::fs::read_to_string("/proc/sys/kernel/hostname")
        .unwrap_or_default()
        .trim()
        .to_string()
}

fn count_processes() -> usize {
    let mut count = 0;
    if let Ok(entries) = std::fs::read_dir("/proc") {
        for entry in entries.flatten() {
            if let Ok(name) = entry.file_name().into_string() {
                if name.as_bytes().iter().all(|c| c.is_ascii_digit()) {
                    count += 1;
                }
            }
        }
    }
    count
}

// ─── Tauri Commands ───────────────────────────

#[tauri::command]
fn get_system_info() -> SystemInfo {
    let cpu_usage = read_cpu_usage();
    let (total_mem_mb, used_mem_mb) = read_memory_info();
    let memory_usage = if total_mem_mb > 0 {
        (used_mem_mb as f64 / total_mem_mb as f64 * 100.0) as f32
    } else {
        0.0
    };
    let (total_disk_bytes, avail_disk_bytes) = read_disk_info();
    let total_disk_gb = total_disk_bytes / 1024 / 1024 / 1024;
    let avail_disk_gb = avail_disk_bytes / 1024 / 1024 / 1024;
    let disk_usage = if total_disk_bytes > 0 {
        ((total_disk_bytes - avail_disk_bytes) as f64 / total_disk_bytes as f64 * 100.0) as f32
    } else {
        0.0
    };
    let (os_name, os_version, kernel) = read_os_info();
    let load_average = read_load_average();
    let hostname = read_hostname();
    let process_count = count_processes();

    SystemInfo {
        cpu_usage,
        memory_usage,
        total_mem_mb,
        used_mem_mb,
        total_disk_gb,
        avail_disk_gb,
        disk_usage,
        os_name,
        os_version,
        kernel,
        hostname,
        load_average,
        process_count,
    }
}

// ─── Dangerous command patterns ───────────────

const DANGEROUS_PATTERNS: &[&str] = &[
    "rm -rf /",
    "rm -rf /*",
    "rm -rf --no-preserve-root",
    ":(){ :|:& };:",
    "dd if=/dev/zero of=/dev/sda",
    "mkfs.",
    "chmod -R 000 /",
    "chown -R 0:0 /",
    "mv /* /dev/null",
];

fn is_dangerous(cmd: &str) -> Option<&'static str> {
    let cmd_lower = cmd.to_lowercase();
    for &pattern in DANGEROUS_PATTERNS {
        if cmd_lower.contains(pattern) {
            return Some(pattern);
        }
    }
    None
}

#[tauri::command]
fn execute_command(cmd: String) -> Result<CommandResult, String> {
    if cmd.trim().is_empty() {
        return Err("命令不能为空".to_string());
    }
    if let Some(pattern) = is_dangerous(&cmd) {
        return Err(format!("🚫 高危命令已被拦截！\n检测到危险模式: `{}`", pattern));
    }
    let output = std::process::Command::new("sh")
        .arg("-c")
        .arg(&cmd)
        .output()
        .map_err(|e| format!("执行失败: {}", e))?;
    Ok(CommandResult {
        stdout: String::from_utf8_lossy(&output.stdout).to_string(),
        stderr: String::from_utf8_lossy(&output.stderr).to_string(),
        exit_code: output.status.code().unwrap_or(-1),
    })
}

#[tauri::command]
fn open_in_terminal(cmd: String) -> Result<(), String> {
    let terminals = [
        "x-terminal-emulator",
        "gnome-terminal",
        "konsole",
        "xfce4-terminal",
        "lxterminal",
        "xterm",
    ];

    let found = terminals.iter().find(|&&term| {
        std::process::Command::new("which")
            .arg(term)
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
    }).copied();

    match found {
        Some(term) => {
            let shell_cmd = format!("{}; exec bash", cmd);
            let args: &[&str] = match term {
                "gnome-terminal" => &["--", "bash", "-c", &shell_cmd],
                _ => &["-e", "bash", "-c", &shell_cmd],
            };
            std::process::Command::new(term)
                .args(args)
                .spawn()
                .map_err(|e| format!("启动终端失败: {}", e))?;
            Ok(())
        }
        None => Err("未找到可用的终端模拟器".to_string()),
    }
}

#[derive(Serialize)]
struct QrCodeResult {
    modules: Vec<bool>,
    size: usize,
}

#[tauri::command]
fn generate_qrcode(text: String) -> Result<QrCodeResult, String> {
    let code = qrcode::QrCode::new(text.as_bytes())
        .map_err(|e| format!("二维码生成失败: {}", e))?;
    let size = code.width() as usize;
    use qrcode::types::Color;
    let modules: Vec<bool> = code.to_colors().iter()
        .map(|c| *c == Color::Dark)
        .collect();
    Ok(QrCodeResult { modules, size })
}

// ─── Tray Icon ────────────────────────────────

mod tray_icon;

fn make_tray_icon() -> tauri::image::Image<'static> {
    tauri::image::Image::new_owned(TRAY_ICON_DATA.to_vec(), 32, 32)
}

// ─── Application Entry ────────────────────────

fn main() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, _event| {
                    let s = shortcut.to_string();
                    if s == "Ctrl+Shift+Space" || s == "Control+Shift+Space" {
                        if let Some(window) = app.get_webview_window("main") {
                            if window.is_visible().unwrap_or(false) {
                                let _ = window.hide();
                            } else {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                    }
                })
                .build(),
        )
        .setup(|app| {
            // Register global shortcut
            use tauri_plugin_global_shortcut::GlobalShortcutExt;
            let _ = app.global_shortcut().register("Ctrl+Shift+Space");

            // Create tray menu
            let show_item =
                tauri::menu::MenuItem::with_id(app, "show", "显示窗口", true, None::<&str>)?;
            let quit_item =
                tauri::menu::MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
            let menu = tauri::menu::Menu::with_items(app, &[&show_item, &quit_item])?;

            // Build tray
            let icon = make_tray_icon();
            let _tray = tauri::tray::TrayIconBuilder::new()
                .icon(icon)
                .tooltip("DevFlow Lite")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_system_info,
            execute_command,
            open_in_terminal,
            generate_qrcode,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
