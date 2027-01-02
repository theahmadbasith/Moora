//! Mengunduh pemasang Windows dari rilis resmi, memeriksa sidik jarinya, lalu menjalankannya.
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use ureq::tls::TlsConfig;
use ureq::Agent;

const TRUSTED: &str = "https://github.com/theahmadbasith/Moora/releases/download/";
const MAX_BYTES: u64 = 300 * 1024 * 1024;

#[allow(deprecated)]
fn agent() -> Agent {
    let tls = TlsConfig::builder()
        .unversioned_rustls_crypto_provider(Arc::new(rustls::crypto::ring::default_provider()))
        .build();
    Agent::config_builder()
        .tls_config(tls)
        .timeout_connect(Some(Duration::from_secs(20)))
        // Unduhan di koneksi lambat boleh lama, tetapi tidak menggantung selamanya.
        .timeout_global(Some(Duration::from_secs(30 * 60)))
        .build()
        .into()
}

fn valid_hash(text: &str) -> bool {
    text.len() == 64 && text.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

fn check(url: &str, sha256: &str) -> Result<(), String> {
    if !url.starts_with(TRUSTED) || !url.ends_with(".exe") {
        return Err("Alamat pembaruan tidak dikenal.".into());
    }
    if !valid_hash(sha256) {
        return Err("Sidik jari pembaruan tidak ada.".into());
    }
    Ok(())
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn download(app: &AppHandle, url: &str, sha256: &str) -> Result<PathBuf, String> {
    let broken = |_| "Unduhan terputus. Periksa internet lalu coba lagi.".to_string();
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("updates");
    // Sisa unduhan lama tidak pernah dipakai lagi.
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).map_err(|e| format!("Folder unduhan tidak bisa dibuat: {e}"))?;
    let path = dir.join("moora-pos-setup.exe");

    let response = agent().get(url).call().map_err(|e| match e {
        ureq::Error::StatusCode(code) => format!("Server pembaruan menjawab {code}. Coba lagi nanti."),
        _ => "Tidak bisa terhubung ke server pembaruan. Periksa internet.".to_string(),
    })?;
    let total = response.body().content_length().unwrap_or(0);
    let mut reader = response.into_body().into_with_config().limit(MAX_BYTES).reader();
    let mut file = std::fs::File::create(&path).map_err(|e| format!("Berkas tidak bisa disimpan: {e}"))?;
    let mut digest = ring::digest::Context::new(&ring::digest::SHA256);
    let mut buffer = vec![0u8; 64 * 1024];
    let (mut received, mut shown) = (0u64, u64::MAX);
    loop {
        let count = reader.read(&mut buffer).map_err(broken)?;
        if count == 0 {
            break;
        }
        digest.update(&buffer[..count]);
        file.write_all(&buffer[..count]).map_err(|e| format!("Berkas tidak bisa disimpan: {e}"))?;
        received += count as u64;
        let percent = (received * 100).checked_div(total).unwrap_or(0);
        if percent != shown {
            shown = percent;
            let _ = app.emit("update-progress", percent);
        }
    }
    drop(file);
    if hex(digest.finish().as_ref()) != sha256 {
        let _ = std::fs::remove_file(&path);
        return Err("Berkas pembaruan tidak cocok dengan rilis resmi, jadi tidak dipasang.".into());
    }
    Ok(path)
}

/// Aplikasi ditutup setelah pemasang berjalan. Pemasang membukanya lagi begitu selesai.
#[tauri::command]
pub async fn install_update(app: AppHandle, url: String, sha256: String) -> Result<(), String> {
    check(&url, &sha256)?;
    if !cfg!(windows) {
        return Err("Pembaruan langsung hanya tersedia di Windows dan Android.".into());
    }
    let handle = app.clone();
    let path = tauri::async_runtime::spawn_blocking(move || download(&handle, &url, &sha256))
        .await
        .map_err(|e| e.to_string())??;
    std::process::Command::new(path)
        .args(["/P", "/R", "/UPDATE"])
        .spawn()
        .map_err(|e| format!("Pemasang tidak bisa dijalankan: {e}"))?;
    app.exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const HASH: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    #[test]
    fn menolak_alamat_dan_sidik_jari_asing() {
        let good = format!("{TRUSTED}v1.1.0/moora-pos-1.1.0-setup.exe");
        assert!(check(&good, HASH).is_ok());
        assert!(check("https://github.com/lain/Moora/releases/download/x.exe", HASH).is_err());
        assert!(check(&format!("{TRUSTED}v1/x.msi"), HASH).is_err());
        assert!(check(&good, "").is_err());
        assert!(check(&good, &HASH.to_uppercase()).is_err());
    }

    #[test]
    fn menghitung_sidik_jari_dengan_benar() {
        let digest = ring::digest::digest(&ring::digest::SHA256, b"abc");
        assert_eq!(hex(digest.as_ref()), HASH);
    }
}
