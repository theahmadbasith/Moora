//! Membuat token pembayaran Midtrans langsung dari aplikasi, tanpa server perantara.
//!
//! Kunci server tidak ditanam di aplikasi. Kunci dibaca dari Firestore memakai token kasir yang login,
//! jadi hak aksesnya diperiksa oleh `firestore.rules`, lalu dipakai di sini tanpa disimpan.
use serde_json::Value;
use std::sync::Arc;
use std::time::Duration;
use ureq::http::Response;
use ureq::tls::TlsConfig;
use ureq::{Agent, Body};

const FIRESTORE: &str = "https://firestore.googleapis.com";

// `ring` ditandai usang hanya karena belum mendukung pertukaran kunci pascakuantum.
#[allow(deprecated)]
fn agent() -> Agent {
    let tls = TlsConfig::builder()
        .unversioned_rustls_crypto_provider(Arc::new(rustls::crypto::ring::default_provider()))
        .build();
    Agent::config_builder()
        .tls_config(tls)
        .timeout_global(Some(Duration::from_secs(20)))
        .http_status_as_error(false)
        .build()
        .into()
}

fn json(response: &mut Response<Body>) -> Value {
    response.body_mut().read_json().unwrap_or(Value::Null)
}

fn base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let n = (u32::from(chunk[0]) << 16)
            | (u32::from(*chunk.get(1).unwrap_or(&0)) << 8)
            | u32::from(*chunk.get(2).unwrap_or(&0));
        for i in 0..4 {
            let used = i <= chunk.len();
            out.push(if used { TABLE[(n >> (18 - 6 * i)) as usize & 63] as char } else { '=' });
        }
    }
    out
}

fn server_key(agent: &Agent, firestore: &str, project: &str, id_token: &str) -> Result<String, String> {
    let url = format!("{firestore}/v1/projects/{project}/databases/(default)/documents/private/midtrans");
    let mut response = agent
        .get(&url)
        .header("Authorization", format!("Bearer {id_token}"))
        .call()
        .map_err(|_| "Tidak bisa terhubung ke Firebase. Periksa koneksi internet.".to_string())?;
    match response.status().as_u16() {
        401 => return Err("Sesi berakhir. Silakan login ulang.".into()),
        403 => return Err("Akun ini tidak boleh memproses pembayaran.".into()),
        _ => {}
    }
    match json(&mut response).pointer("/fields/server_key/stringValue").and_then(Value::as_str) {
        Some(key) if !key.is_empty() => Ok(key.to_string()),
        _ => Err("Midtrans belum diatur. Admin mengisinya di Pengaturan > Metode Pembayaran.".into()),
    }
}

fn create(firestore: &str, midtrans: &str, project: &str, id_token: &str, order: &Value) -> Result<String, String> {
    if project.is_empty() || !project.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
        return Err("Project Firebase tidak valid.".into());
    }
    let agent = agent();
    let key = server_key(&agent, firestore, project, id_token)?;
    let mut response = agent
        .post(format!("{midtrans}/snap/v1/transactions"))
        .header("Accept", "application/json")
        .header("Authorization", format!("Basic {}", base64(format!("{key}:").as_bytes())))
        .send_json(order)
        .map_err(|_| "Midtrans tidak bisa dihubungi. Periksa koneksi internet.".to_string())?;
    let data = json(&mut response);
    if let Some(token) = data["token"].as_str() {
        return Ok(token.to_string());
    }
    Err(data["error_messages"][0].as_str().unwrap_or("Midtrans menolak pembayaran.").to_string())
}

#[tauri::command]
pub async fn create_snap_token(project_id: String, id_token: String, production: bool, order: Value) -> Result<String, String> {
    let midtrans = if production { "https://app.midtrans.com" } else { "https://app.sandbox.midtrans.com" };
    tauri::async_runtime::spawn_blocking(move || create(FIRESTORE, midtrans, &project_id, &id_token, &order))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::thread::JoinHandle;

    /// Server HTTP sekali pakai: membalas satu permintaan dan mengembalikan isi permintaan itu.
    fn reply(status: &'static str, body: &'static str) -> (String, JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let seen = std::thread::spawn(move || {
            let mut stream = listener.accept().unwrap().0;
            stream.set_read_timeout(Some(Duration::from_millis(300))).unwrap();
            let mut request = Vec::new();
            let _ = stream.read_to_end(&mut request);
            write!(stream, "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len()).unwrap();
            String::from_utf8(request).unwrap()
        });
        (url, seen)
    }

    const KEY: &str = r#"{"fields":{"server_key":{"stringValue":"kunci"}}}"#;

    #[test]
    fn encodes_like_the_standard() {
        for (raw, encoded) in [("", ""), ("f", "Zg=="), ("fo", "Zm8="), ("foo", "Zm9v"), ("foobar", "Zm9vYmFy")] {
            assert_eq!(base64(raw.as_bytes()), encoded);
        }
    }

    #[test]
    fn reads_the_key_as_the_cashier_then_asks_midtrans() {
        let (firestore, key_request) = reply("200 OK", KEY);
        let (midtrans, order_request) = reply("201 Created", r#"{"token":"tok-1"}"#);
        let order = serde_json::json!({ "transaction_details": { "order_id": "A1", "gross_amount": 5000 } });
        assert_eq!(create(&firestore, &midtrans, "demo-moora", "jwt", &order).unwrap(), "tok-1");
        let key_request = key_request.join().unwrap();
        assert!(key_request.starts_with("GET /v1/projects/demo-moora/databases/(default)/documents/private/midtrans "));
        assert!(key_request.contains("Bearer jwt"));
        let order_request = order_request.join().unwrap();
        assert!(order_request.starts_with("POST /snap/v1/transactions "));
        assert!(order_request.contains("Basic a3VuY2k6"), "{order_request}");
        assert!(order_request.contains(r#""gross_amount": 5000"#), "{order_request}");
    }

    #[test]
    fn explains_refusals() {
        let order = Value::Null;
        let (denied, _a) = reply("403 Forbidden", "{}");
        assert!(create(&denied, "", "demo", "jwt", &order).unwrap_err().contains("tidak boleh"));
        let (empty, _b) = reply("404 Not Found", "{}");
        assert!(create(&empty, "", "demo", "jwt", &order).unwrap_err().contains("belum diatur"));
        let (firestore, _c) = reply("200 OK", KEY);
        let (midtrans, _d) = reply("400 Bad Request", r#"{"error_messages":["order_id sudah dipakai"]}"#);
        assert_eq!(create(&firestore, &midtrans, "demo", "jwt", &order).unwrap_err(), "order_id sudah dipakai");
        assert!(create("", "", "a/../b", "jwt", &order).unwrap_err().contains("tidak valid"));
    }

    /// Memakai internet: `cargo test -- --ignored`. Membuktikan HTTPS berjalan.
    #[test]
    #[ignore]
    fn reaches_firestore_over_https() {
        assert!(create(FIRESTORE, "", "demo-moora", "bukan-token", &Value::Null).unwrap_err().contains("Sesi berakhir"));
    }
}
