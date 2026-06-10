use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};
use tauri::{
    image::Image,
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, Runtime, WebviewWindow,
};

const CONFIG_DIR_NAME: &str = "ChomikBox";
const CONFIG_FILE_NAME: &str = "config.json";
const SYSTEM_EVENT_NAME: &str = "hamster://system-event";
const WINDOW_DRAG_RELEASED_EVENT_NAME: &str = "hamster://window-drag-released";

// Logical pixels; must match MIN/MAX_WINDOW_SIZE in src/hamster/ResizeGrip.tsx
// and the window constraints in tauri.conf.json.
const MIN_WINDOW_SIZE: f64 = 96.0;
const MAX_WINDOW_SIZE: f64 = 512.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub window_position: Option<WindowPosition>,
    #[serde(default)]
    pub window_size: Option<WindowSize>,
    pub autostart: bool,
    pub target_folder: PathBuf,
    pub sound_enabled: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowPosition {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowSize {
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveResult {
    pub moved: Vec<MovedFile>,
    pub target_folder: PathBuf,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MovedFile {
    pub from: PathBuf,
    pub to: PathBuf,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemEvent {
    pub kind: SystemEventKind,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowDragReleasedEvent {
    pub drag_id: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum SystemEventKind {
    Idle,
    Typing,
    Screenshot,
    Fullscreen,
    Music,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            window_position: None,
            window_size: None,
            autostart: true,
            target_folder: default_target_folder(),
            sound_enabled: true,
        }
    }
}

#[tauri::command]
fn load_config() -> Result<AppConfig, String> {
    read_config().map_err(|error| error.to_string())
}

#[tauri::command]
fn save_window_position(x: i32, y: i32) -> Result<(), String> {
    let mut config = read_config().map_err(|error| error.to_string())?;
    config.window_position = Some(WindowPosition { x, y });
    write_config(&config).map_err(|error| error.to_string())
}

#[tauri::command]
fn save_window_size(width: f64, height: f64) -> Result<(), String> {
    let mut config = read_config().map_err(|error| error.to_string())?;
    config.window_size = Some(WindowSize {
        width: clamp_window_dimension(width),
        height: clamp_window_dimension(height),
    });
    write_config(&config).map_err(|error| error.to_string())
}

#[tauri::command]
fn move_dropped_files(paths: Vec<String>) -> Result<MoveResult, String> {
    if paths.is_empty() {
        return Err("Nie otrzymano zadnych plikow do przeniesienia.".into());
    }

    let config = read_config().map_err(|error| error.to_string())?;
    fs::create_dir_all(&config.target_folder).map_err(|error| error.to_string())?;
    let planned_moves = plan_dropped_file_moves(paths, &config.target_folder)?;

    let mut moved = Vec::with_capacity(planned_moves.len());

    for planned_move in planned_moves {
        move_path(&planned_move.from, &planned_move.to).map_err(|error| {
            format!(
                "Nie udalo sie przeniesc {} do {}: {}",
                planned_move.from.display(),
                planned_move.to.display(),
                error
            )
        })?;

        moved.push(planned_move);
    }

    Ok(MoveResult {
        moved,
        target_folder: config.target_folder,
    })
}

#[tauri::command]
fn show_main_window<R: Runtime>(window: WebviewWindow<R>) -> Result<(), String> {
    window.show().map_err(|error| error.to_string())?;
    window.set_focus().map_err(|error| error.to_string())
}

#[tauri::command]
fn watch_window_drag_release(app: AppHandle, drag_id: u32) {
    thread::spawn(move || {
        if wait_for_left_mouse_release() {
            let _ = app.emit(WINDOW_DRAG_RELEASED_EVENT_NAME, WindowDragReleasedEvent { drag_id });
        }
    });
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .invoke_handler(tauri::generate_handler![
            load_config,
            move_dropped_files,
            save_window_position,
            save_window_size,
            show_main_window,
            watch_window_drag_release
        ])
        .setup(|app| {
            ensure_config()?;
            setup_tray(app.handle())?;
            restore_window_geometry(app.handle());
            spawn_system_event_watcher(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run ChomikBox MVP");
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let settings = MenuItem::with_id(app, "settings", "Ustawienia", false, None::<&str>)?;
    let about = MenuItem::with_id(app, "about", "O programie", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Zamknij", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&settings, &about, &quit])?;

    TrayIconBuilder::with_id("main-tray")
        .tooltip("ChomikBox")
        .icon(tray_icon())
        .menu(&menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "about" => {
                let _ = app.emit("hamster://about", ());
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .build(app)?;

    Ok(())
}

fn tray_icon() -> Image<'static> {
    let mut rgba = Vec::with_capacity(16 * 16 * 4);

    for y in 0..16 {
        for x in 0..16 {
            let dx = x as f32 - 8.0;
            let dy = y as f32 - 8.5;
            let inside = (dx * dx) / 42.0 + (dy * dy) / 36.0 <= 1.0;

            if inside {
                rgba.extend_from_slice(&[156, 93, 42, 255]);
            } else {
                rgba.extend_from_slice(&[0, 0, 0, 0]);
            }
        }
    }

    Image::new_owned(rgba, 16, 16)
}

fn restore_window_geometry(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let Ok(config) = read_config() else {
        return;
    };

    if let Some(size) = config.window_size {
        let _ = window.set_size(LogicalSize::new(
            clamp_window_dimension(size.width),
            clamp_window_dimension(size.height),
        ));
    }

    if let Some(position) = config.window_position {
        let _ = window.set_position(PhysicalPosition::new(position.x, position.y));
    }
}

fn clamp_window_dimension(value: f64) -> f64 {
    value.clamp(MIN_WINDOW_SIZE, MAX_WINDOW_SIZE)
}

fn plan_dropped_file_moves(paths: Vec<String>, target_folder: &Path) -> Result<Vec<MovedFile>, String> {
    let mut reserved_destinations = HashSet::with_capacity(paths.len());
    let mut planned_moves = Vec::with_capacity(paths.len());

    for raw_path in paths {
        let from = PathBuf::from(raw_path);
        if !from.exists() {
            return Err(format!("Plik nie istnieje: {}", from.display()));
        }

        let file_name = from
            .file_name()
            .ok_or_else(|| format!("Nieprawidlowa sciezka: {}", from.display()))?;

        // Reserve destinations during preflight so simultaneous drops with the same file name do not collide.
        let destination = next_available_path(&target_folder.join(file_name), &reserved_destinations);

        reserved_destinations.insert(destination.clone());
        planned_moves.push(MovedFile {
            from,
            to: destination,
        });
    }

    Ok(planned_moves)
}

fn ensure_config() -> std::io::Result<()> {
    let path = config_file_path();
    if path.exists() {
        return Ok(());
    }

    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }

    write_config(&AppConfig::default())
}

fn read_config() -> std::io::Result<AppConfig> {
    let path = config_file_path();
    if !path.exists() {
        return Ok(AppConfig::default());
    }

    let raw = fs::read_to_string(path)?;
    let config = serde_json::from_str(&raw).unwrap_or_default();
    Ok(config)
}

fn write_config(config: &AppConfig) -> std::io::Result<()> {
    let path = config_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }

    let serialized = serde_json::to_string_pretty(config)?;
    fs::write(path, serialized)
}

fn config_file_path() -> PathBuf {
    std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join(CONFIG_DIR_NAME)
        .join(CONFIG_FILE_NAME)
}

fn default_target_folder() -> PathBuf {
    std::env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("Desktop")
        .join("ChomikBox")
}

fn next_available_path(path: &Path, reserved: &HashSet<PathBuf>) -> PathBuf {
    if !path.exists() && !reserved.contains(path) {
        return path.to_path_buf();
    }

    let parent = path.parent().unwrap_or_else(|| Path::new("."));
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("plik");
    let extension = path.extension().and_then(|value| value.to_str());

    for index in 1..10_000 {
        let file_name = match extension {
            Some(extension) => format!("{stem} ({index}).{extension}"),
            None => format!("{stem} ({index})"),
        };
        let candidate = parent.join(file_name);
        if !candidate.exists() && !reserved.contains(&candidate) {
            return candidate;
        }
    }

    parent.join(format!("{stem} (copy)"))
}

fn move_path(from: &Path, to: &Path) -> std::io::Result<()> {
    match fs::rename(from, to) {
        Ok(()) => Ok(()),
        Err(rename_error) => {
            if from.is_dir() {
                return Err(rename_error);
            }

            fs::copy(from, to)?;
            fs::remove_file(from)
        }
    }
}

fn spawn_system_event_watcher(app: AppHandle) {
    let (sender, receiver) = mpsc::channel::<SystemEvent>();

    thread::spawn(move || {
        for event in receiver {
            let _ = app.emit(SYSTEM_EVENT_NAME, event);
        }
    });

    thread::spawn(move || watch_windows_events(sender));
}

#[cfg(windows)]
fn watch_windows_events(sender: mpsc::Sender<SystemEvent>) {
    use windows::Win32::{
        Foundation::RECT,
        Graphics::Gdi::{
            GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
        },
        System::SystemInformation::GetTickCount64,
        UI::{
            Input::KeyboardAndMouse::{
                GetAsyncKeyState, GetLastInputInfo, LASTINPUTINFO, VK_SNAPSHOT,
            },
            WindowsAndMessaging::{GetForegroundWindow, GetWindowRect},
        },
    };

    let mut was_idle = false;
    let mut was_fullscreen = false;
    let mut last_typing = Instant::now() - Duration::from_secs(10);
    let mut typing_active = false;

    loop {
        let idle = unsafe {
            let mut info = LASTINPUTINFO {
                cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
                dwTime: 0,
            };

            if GetLastInputInfo(&mut info).as_bool() {
                GetTickCount64().saturating_sub(info.dwTime as u64) > 60_000
            } else {
                false
            }
        };

        if idle != was_idle {
            was_idle = idle;
            let _ = sender.send(SystemEvent {
                kind: SystemEventKind::Idle,
                active: idle,
            });
        }

        if keyboard_activity_detected() {
            last_typing = Instant::now();
            if !typing_active {
                typing_active = true;
                let _ = sender.send(SystemEvent {
                    kind: SystemEventKind::Typing,
                    active: true,
                });
            }
        } else if typing_active && last_typing.elapsed() > Duration::from_millis(1800) {
            typing_active = false;
            let _ = sender.send(SystemEvent {
                kind: SystemEventKind::Typing,
                active: false,
            });
        }

        let screenshot_pressed =
            unsafe { (GetAsyncKeyState(VK_SNAPSHOT.0 as i32) as u16 & 1) != 0 };
        if screenshot_pressed {
            let _ = sender.send(SystemEvent {
                kind: SystemEventKind::Screenshot,
                active: true,
            });
        }

        let fullscreen = unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.0 == std::ptr::null_mut() {
                false
            } else {
                let mut rect = RECT::default();
                if GetWindowRect(hwnd, &mut rect).is_err() {
                    false
                } else {
                    let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                    let mut monitor_info = MONITORINFO {
                        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                        rcMonitor: RECT::default(),
                        rcWork: RECT::default(),
                        dwFlags: 0,
                    };

                    GetMonitorInfoW(monitor, &mut monitor_info).as_bool()
                        && rect.left <= monitor_info.rcMonitor.left
                        && rect.top <= monitor_info.rcMonitor.top
                        && rect.right >= monitor_info.rcMonitor.right
                        && rect.bottom >= monitor_info.rcMonitor.bottom
                }
            }
        };

        if fullscreen != was_fullscreen {
            was_fullscreen = fullscreen;
            let _ = sender.send(SystemEvent {
                kind: SystemEventKind::Fullscreen,
                active: fullscreen,
            });
        }

        thread::sleep(Duration::from_millis(120));
    }
}

#[cfg(windows)]
fn keyboard_activity_detected() -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;

    const TYPING_KEYS: &[i32] = &[
        0x08, 0x09, 0x0D, 0x20, 0xBA, 0xBB, 0xBC, 0xBD, 0xBE, 0xBF, 0xC0, 0xDB, 0xDC, 0xDD, 0xDE,
    ];

    for key in 0x30..=0x5A {
        if unsafe { (GetAsyncKeyState(key) as u16 & 1) != 0 } {
            return true;
        }
    }

    TYPING_KEYS
        .iter()
        .any(|key| unsafe { (GetAsyncKeyState(*key) as u16 & 1) != 0 })
}

#[cfg(windows)]
fn wait_for_left_mouse_release() -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};

    let started_at = Instant::now();
    let mut saw_pressed = false;

    loop {
        let is_pressed = unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };

        if is_pressed {
            saw_pressed = true;
        } else if saw_pressed || started_at.elapsed() > Duration::from_millis(250) {
            // Never seeing the button pressed means it was released before the
            // watcher started; the release event must still reach the frontend
            // or the hamster stays carried forever.
            return true;
        }

        thread::sleep(Duration::from_millis(16));
    }
}

#[cfg(not(windows))]
fn wait_for_left_mouse_release() -> bool {
    thread::sleep(Duration::from_millis(250));
    true
}

#[cfg(not(windows))]
fn watch_windows_events(_sender: mpsc::Sender<SystemEvent>) {
    loop {
        thread::sleep(Duration::from_secs(60));
    }
}
