use tauri::{Emitter, Manager};
use tauri_plugin_log::{Target, TargetKind};

fn normalize_deep_link_arg(arg: &str) -> Option<String> {
    let trimmed = arg.trim().trim_matches('"').trim_matches('\'');
    let marker = "mindstate://";
    let start = trimmed.find(marker)?;
    let candidate = &trimmed[start..];
    Some(candidate.trim().trim_matches('"').trim_matches('\'').to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            log::info!("single-instance event argv={:?}", argv);

            let deep_links: Vec<String> = argv
                .iter()
                .filter_map(|arg| normalize_deep_link_arg(arg))
                .collect();

            if !deep_links.is_empty() {
                log::info!("forwarding deep links to webview: {:?}", deep_links);
                let _ = app.emit("deep-link://new-url", deep_links);
            } else {
                log::warn!("single-instance event had no deep link payload");
            }

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
                log::info!("focused existing main window");
            } else {
                log::warn!("main window not found during single-instance callback");
            }
        }))
        .plugin(
            tauri_plugin_log::Builder::new()
                .targets([
                    Target::new(TargetKind::Stdout),
                    Target::new(TargetKind::Webview),
                    Target::new(TargetKind::LogDir {
                        file_name: Some("mindstate-desktop".into()),
                    }),
                ])
                .build(),
        )
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_deep_link::init())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
