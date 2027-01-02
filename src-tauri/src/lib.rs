mod midtrans;
mod network_printer;
mod system_printer;
mod updater;

#[cfg(desktop)]
use tauri::Manager;

#[tauri::command]
fn app_info() -> serde_json::Value {
    serde_json::json!({
        "name": "Moora POS",
        "version": env!("CARGO_PKG_VERSION"),
        "platform": std::env::consts::OS,
    })
}

/// Menampilkan jendela desktop dengan latar yang sama dengan isinya, supaya tidak ada kedipan putih saat dibuka.
#[tauri::command]
#[allow(unused_variables)]
fn paint_window(window: tauri::WebviewWindow, color: String) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let part = |at: usize| {
            color
                .get(at..at + 2)
                .and_then(|hex| u8::from_str_radix(hex, 16).ok())
        };
        if let (Some(r), Some(g), Some(b)) = (part(1), part(3), part(5)) {
            window
                .set_background_color(Some(tauri::window::Color(r, g, b, 255)))
                .map_err(|e| e.to_string())?;
        }
        window.show().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init());

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    }

    #[cfg(desktop)]
    {
        builder = builder.setup(|app| {
            // Jendela tetap muncul walau halamannya gagal dimuat.
            if let Some(window) = app.get_webview_window("main") {
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(5));
                    let _ = window.show();
                });
            }
            Ok(())
        });
    }

    builder
        .invoke_handler(tauri::generate_handler![
            app_info,
            paint_window,
            midtrans::create_snap_token,
            network_printer::print_network,
            system_printer::list_system_printers,
            system_printer::print_system,
            updater::install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running Moora POS");
}
