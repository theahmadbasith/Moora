//! Printer thermal yang terpasang di Windows (USB, Bluetooth, atau berbagi jaringan).
//! Data ESC/POS dikirim mentah lewat spooler, jadi struk tercetak tanpa dialog.

const MAX_BYTES: usize = 4 * 1024 * 1024;

#[cfg(windows)]
mod spooler {
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Graphics::Printing::*;

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(Some(0)).collect()
    }

    pub fn list() -> Result<Vec<String>, String> {
        let flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
        let (mut needed, mut count) = (0u32, 0u32);
        unsafe {
            // Panggilan pertama hanya menanyakan ukuran; selalu gagal bila ada printer.
            let _ = EnumPrintersW(flags, PCWSTR::null(), 4, None, &mut needed, &mut count);
            if needed == 0 {
                return Ok(Vec::new());
            }
            // u64 menjaga perataan alamat struktur.
            let mut buffer = vec![0u64; (needed as usize).div_ceil(8)];
            let bytes = std::slice::from_raw_parts_mut(buffer.as_mut_ptr().cast::<u8>(), needed as usize);
            EnumPrintersW(flags, PCWSTR::null(), 4, Some(bytes), &mut needed, &mut count)
                .map_err(|e| format!("Daftar printer tidak bisa dibaca: {}", e.message()))?;
            let rows = std::slice::from_raw_parts(buffer.as_ptr().cast::<PRINTER_INFO_4W>(), count as usize);
            Ok(rows.iter().filter_map(|p| p.pPrinterName.to_string().ok()).collect())
        }
    }

    struct Printer(PRINTER_HANDLE);
    impl Drop for Printer {
        fn drop(&mut self) {
            unsafe { let _ = ClosePrinter(self.0); }
        }
    }

    pub fn send(name: &str, data: &[u8]) -> Result<(), String> {
        let failed = |e: windows::core::Error| format!("Printer {name} gagal mencetak: {}", e.message());
        let mut name_w = wide(name);
        let mut title = wide("Struk Moora POS");
        let mut raw = wide("RAW");
        unsafe {
            let mut handle = PRINTER_HANDLE::default();
            OpenPrinterW(PCWSTR(name_w.as_mut_ptr()), &mut handle, None)
                .map_err(|_| format!("Printer {name} tidak ditemukan. Periksa kabel dan pengaturan printer Windows."))?;
            let printer = Printer(handle);
            let document = DOC_INFO_1W {
                pDocName: PWSTR(title.as_mut_ptr()),
                pOutputFile: PWSTR::null(),
                pDatatype: PWSTR(raw.as_mut_ptr()),
            };
            if StartDocPrinterW(printer.0, 1, &document) == 0 {
                return Err(failed(windows::core::Error::from_thread()));
            }
            let mut sent = 0usize;
            let mut result = Ok(());
            while sent < data.len() {
                let rest = &data[sent..];
                let mut written = 0u32;
                let ok = WritePrinter(printer.0, rest.as_ptr().cast(), rest.len() as u32, &mut written);
                if !ok.as_bool() || written == 0 {
                    result = Err(failed(windows::core::Error::from_thread()));
                    break;
                }
                sent += written as usize;
            }
            let _ = EndDocPrinter(printer.0);
            result
        }
    }
}

#[cfg(not(windows))]
mod spooler {
    pub fn list() -> Result<Vec<String>, String> {
        Ok(Vec::new())
    }
    pub fn send(_name: &str, _data: &[u8]) -> Result<(), String> {
        Err("Printer USB langsung hanya tersedia di aplikasi Windows.".into())
    }
}

#[tauri::command]
pub async fn list_system_printers() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(spooler::list).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn print_system(name: String, data: Vec<u8>) -> Result<(), String> {
    if data.is_empty() || data.len() > MAX_BYTES {
        return Err("Data cetak kosong atau terlalu besar.".into());
    }
    tauri::async_runtime::spawn_blocking(move || spooler::send(&name, &data)).await.map_err(|e| e.to_string())?
}
