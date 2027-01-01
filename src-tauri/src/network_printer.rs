//! Printer thermal lewat Wi-Fi atau LAN (protokol RAW, port 9100).
use std::io::Write;
use std::net::{IpAddr, SocketAddr, TcpStream};
use std::sync::Mutex;
use std::time::Duration;

const TIMEOUT: Duration = Duration::from_secs(6);
const MAX_BYTES: usize = 4 * 1024 * 1024;

/// Struk dikirim satu per satu supaya dua cetakan tidak tercampur.
static QUEUE: Mutex<()> = Mutex::new(());

/// Hanya alamat jaringan lokal, agar perintah ini tidak bisa dipakai mengirim data ke internet.
fn is_local(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_private() || v4.is_link_local() || v4.is_loopback(),
        IpAddr::V6(v6) => v6.is_loopback() || (v6.segments()[0] & 0xfe00) == 0xfc00,
    }
}

pub fn send(host: &str, port: u16, data: &[u8]) -> Result<(), String> {
    let ip: IpAddr = host.trim().parse().map_err(|_| "Alamat IP printer tidak valid.".to_string())?;
    if !is_local(ip) {
        return Err("Alamat printer harus berada di jaringan lokal.".into());
    }
    if data.is_empty() || data.len() > MAX_BYTES {
        return Err("Data cetak kosong atau terlalu besar.".into());
    }
    let _turn = QUEUE.lock().unwrap_or_else(|e| e.into_inner());
    let mut stream = TcpStream::connect_timeout(&SocketAddr::new(ip, port), TIMEOUT)
        .map_err(|_| format!("Printer {ip}:{port} tidak merespons. Pastikan satu jaringan Wi-Fi dan printer menyala."))?;
    stream.set_write_timeout(Some(TIMEOUT)).map_err(|e| e.to_string())?;
    stream
        .write_all(data)
        .and_then(|_| stream.flush())
        .map_err(|_| "Koneksi printer terputus saat mencetak. Periksa kertas printer.".to_string())
}

#[tauri::command]
pub async fn print_network(host: String, port: u16, data: Vec<u8>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || send(&host, port, &data))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;
    use std::net::TcpListener;

    #[test]
    fn delivers_every_byte() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let reader = std::thread::spawn(move || {
            let mut received = Vec::new();
            listener.accept().unwrap().0.read_to_end(&mut received).unwrap();
            received
        });
        let data: Vec<u8> = (0..200_000).map(|i| i as u8).collect();
        send("127.0.0.1", port, &data).unwrap();
        assert_eq!(reader.join().unwrap(), data);
    }

    #[test]
    fn refuses_internet_addresses_and_names() {
        assert!(send("8.8.8.8", 9100, &[1]).unwrap_err().contains("jaringan lokal"));
        assert!(send("printer.example.com", 9100, &[1]).unwrap_err().contains("tidak valid"));
    }

    #[test]
    fn reports_a_printer_that_is_off() {
        let port = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap().port();
        assert!(send("127.0.0.1", port, &[1]).unwrap_err().contains("tidak merespons"));
    }
}
