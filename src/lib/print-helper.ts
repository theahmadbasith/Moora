import { toast } from 'sonner';
import { toPng } from 'html-to-image';
import { isNative, isAndroid, getPlatform, shareOrSaveFile, printViaIframe } from './native';

// Simple print queue to prevent overlapping print jobs (Android WebView/BT can collide)
let _printQueue: Promise<any> = Promise.resolve();
function enqueuePrintJob<T>(name: string, job: () => Promise<T>): Promise<T> {
  const run = _printQueue.then(async () => {
    console.log('[PrintQueue] start:', name);
    return await job();
  });
  // keep chain alive even on error
  _printQueue = run.catch((e) => {
    console.warn('[PrintQueue] job failed:', name, e);
  });
  return run;
}

/**
 * printHtmlContent - Kirim data ke printer native / bridge.
 * Returns true if handled.
 */
export async function printHtmlContent(htmlContent: string, documentName: string = 'Document'): Promise<boolean> {
  const native = isNative();
  if (!native) return false;

  try {
    const trimmed = htmlContent.trim();
    let isBase64Image = false;
    let rawBase64 = '';
    
    if (trimmed.startsWith('data:image/') && trimmed.includes('base64,')) {
      isBase64Image = true;
      rawBase64 = trimmed.split('base64,')[1];
    } else if (trimmed.includes('base64,')) {
      const match = trimmed.match(/src=["']data:image\/[^;]+;base64,([^"']+)["']/);
      if (match && match[1]) {
        isBase64Image = true;
        rawBase64 = match[1];
      }
    } else if (trimmed.startsWith('base64://')) {
      isBase64Image = true;
      rawBase64 = trimmed.substring(9);
    }

    let printableHtml = htmlContent;
    if (isBase64Image && rawBase64) {
      printableHtml = `
        <html>
          <head>
            <title>${documentName}</title>
            <style>
              @page { margin: 0; size: auto; }
              html, body { margin: 0; padding: 0; background: #fff; width: 100%; height: 100%; display: flex; justify-content: center; align-items: center; }
              .img-wrap { padding: 0; display: flex; justify-content: center; align-items: center; width: 100%; height: 100%; }
              img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; margin: 0 auto; }
            </style>
          </head>
          <body>
            <div class="img-wrap"><img src="data:image/png;base64,${rawBase64}" alt="${documentName}" /></div>
          </body>
        </html>
      `;
    }

    // Android: use native bridge (PrintManager / share)
    const w = window as any;
    if (isAndroid() && w.MooraNative?.printHtml) {
      toast.info('Membuka dialog cetak...');
      w.MooraNative.printHtml(printableHtml, documentName);
      toast.success(`Cetak "${documentName}" dikirim.`);
      return true;
    }

    // Desktop Tauri / others: iframe print
    toast.info('Membuka dialog cetak...');
    const ok = await printViaIframe(printableHtml, documentName);
    if (ok) {
      toast.success(`Cetak "${documentName}" berhasil!`);
      return true;
    }

    // Fallback: save/share as file
    if (isBase64Image && rawBase64) {
      const saved = await shareOrSaveFile({
        fileName: `${documentName.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.png`,
        dataUrl: `data:image/png;base64,${rawBase64}`,
        title: documentName,
        text: `Dokumen: ${documentName}`,
      });
      return saved;
    }
    return false;
  } catch (err: any) {
    console.warn('[Print] Error:', err);
    toast.error(`Gagal mencetak: ${err?.message || err}`);
    return false;
  }
}

/**
 * universalPrint - Fallback cetak universal yang bekerja di Tauri native maupun browser.
 */
export async function universalPrint(htmlContent: string, documentName: string = 'Document'): Promise<boolean> {
  const native = isNative();
  
  let printableHtml = htmlContent;
  const isDataUrl = htmlContent.startsWith('data:image/') && htmlContent.includes('base64,');
  const isBase64Prefix = htmlContent.startsWith('base64://');
  
  if (isDataUrl || isBase64Prefix) {
    let imgSrc = htmlContent;
    if (isBase64Prefix) {
      imgSrc = `data:image/png;base64,${htmlContent.substring(9)}`;
    }
    printableHtml = `
      <html>
        <head>
          <title>${documentName}</title>
          <style>
            @page { margin: 0; size: auto; }
            body { margin: 0; padding: 0; background: #fff; display: flex; justify-content: center; align-items: flex-start; }
            .img-wrap { padding: 0; display: flex; justify-content: center; width: 100%; }
            img { width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; box-shadow: none; }
          </style>
        </head>
        <body>
          <div class="img-wrap"><img src="${imgSrc}" alt="${documentName}" /></div>
        </body>
      </html>
    `;
  }

  if (native) {
    toast.info('Membuka dialog cetak...');
    const w = window as any;

    // Android bridge print
    if (isAndroid() && w.MooraNative?.printHtml) {
      try {
        w.MooraNative.printHtml(printableHtml, documentName);
        toast.success(`Cetak "${documentName}" berhasil!`);
        return true;
      } catch (err) {
        console.warn('[universalPrint] Android printHtml failed:', err);
      }
    }

    // Try iframe print (works on Tauri desktop WebView2 / WKWebView)
    try {
      const ok = await printViaIframe(printableHtml, documentName);
      if (ok) return true;
    } catch (err) {
      console.warn('[universalPrint] iframe print failed:', err);
    }

    // Fallback: save/share
    try {
      let dataUrl = '';
      if (htmlContent.startsWith('data:image/') && htmlContent.includes('base64,')) {
        dataUrl = htmlContent;
      } else if (htmlContent.includes('base64,')) {
        const match = htmlContent.match(/src=["'](data:image\/[^;]+;base64,[^"']+)["']/);
        if (match && match[1]) dataUrl = match[1];
      }
      if (dataUrl) {
        const saved = await shareOrSaveFile({
          fileName: `${documentName.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.png`,
          dataUrl,
          title: documentName,
          text: `Dokumen: ${documentName}`,
        });
        if (saved) return true;
      } else {
        const saved = await shareOrSaveFile({
          fileName: `${documentName.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.html`,
          html: htmlContent,
          title: documentName,
          text: `Dokumen: ${documentName}`,
        });
        if (saved) return true;
      }
    } catch (shareErr) {
      console.error('[universalPrint] Save/share fallback failed:', shareErr);
    }

    toast.error('Gagal membuka dialog cetak dokumen.');
    return false;
  }

  // Web Browser Fallback (Iframe Print)
  toast.info('Membuka dialog cetak sistem...');
  
  return new Promise<boolean>((resolve) => {
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.top = '-9999px';
      iframe.style.left = '-9999px';
      iframe.style.width = '1px';
      iframe.style.height = '1px';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);

      const cleanup = () => {
        try { if (document.body.contains(iframe)) document.body.removeChild(iframe); } catch (_) {}
      };

      const cleanupTimer = setTimeout(cleanup, 30000);

      iframe.onload = () => {
        try {
          const win = iframe.contentWindow;
          if (!win) {
            clearTimeout(cleanupTimer);
            cleanup();
            resolve(fallbackWindowPrint(printableHtml, documentName));
            return;
          }

          const doc = win.document;
          doc.open();
          doc.write(printableHtml);
          doc.close();

          const images = doc.getElementsByTagName('img');
          const imagePromises = Array.from(images).map(img => {
            if (img.complete) return Promise.resolve();
            return new Promise(resolveImg => {
              img.onload = resolveImg;
              img.onerror = resolveImg;
            });
          });

          const printTrigger = () => {
            setTimeout(() => {
              try {
                win.focus();
                win.print();
                clearTimeout(cleanupTimer);
                setTimeout(cleanup, 2000);
                resolve(true);
              } catch (printErr) {
                clearTimeout(cleanupTimer);
                cleanup();
                resolve(fallbackWindowPrint(printableHtml, documentName));
              }
            }, 600);
          };

          Promise.all(imagePromises).then(printTrigger).catch(() => printTrigger());
        } catch (loadErr) {
          clearTimeout(cleanupTimer);
          cleanup();
          resolve(fallbackWindowPrint(printableHtml, documentName));
        }
      };

      iframe.onerror = () => {
        clearTimeout(cleanupTimer);
        cleanup();
        resolve(fallbackWindowPrint(printableHtml, documentName));
      };

      try { iframe.srcdoc = printableHtml; } 
      catch (_) { iframe.src = 'about:blank'; }

    } catch (err) {
      resolve(fallbackWindowPrint(printableHtml, documentName));
    }
  });
}

function fallbackWindowPrint(htmlContent: string, documentName: string): boolean {
  try {
    const printWin = window.open('', '_blank', 'width=800,height=600');
    if (!printWin) {
      toast.error('Gagal membuka jendela cetak. Coba izinkan popup di browser.');
      return false;
    }
    printWin.document.open();
    printWin.document.write(htmlContent);
    printWin.document.close();
    printWin.document.title = documentName;
    setTimeout(() => {
      printWin.focus();
      printWin.print();
      setTimeout(() => { try { printWin.close(); } catch (_) {} }, 1500);
    }, 500);
    return true;
  } catch (err) {
    toast.error('Gagal membuka dialog cetak sistem.');
    return false;
  }
}

/**
 * printReportA4 - Khusus untuk mencetak dokumen panjang (Invoice, Laporan Keuangan, Laporan Stok)
 * Untuk Tauri native Android: Kirim HTML langsung
 * Untuk desktop/web: render PNG/HTML sesuai kebutuhan
 */
export async function printReportA4(elementId: string, documentName: string = 'Laporan'): Promise<boolean> {
  return enqueuePrintJob(documentName, () => _printReportA4Inner(elementId, documentName));
}

async function _printReportA4Inner(elementId: string, documentName: string = 'Laporan'): Promise<boolean> {
  const el = document.getElementById(elementId);
  if (!el) {
    toast.error(`Elemen dengan ID "${elementId}" tidak ditemukan.`);
    return false;
  }

  const native = isNative();
  const platform = getPlatform();

  // Jika di Android, cetak HTML langsung agar vector dan tajam serta support multi-halaman tanpa OOM
  if (platform === 'android') {
    toast.info(`Menyiapkan dokumen "${documentName}"...`);
    const rawHtml = el.outerHTML;
    const fullHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${documentName}</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <meta charset="UTF-8">
          <style>
            @page { 
              size: A4 portrait; 
              margin: 15mm 10mm; 
            }
            body { 
              font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; 
              padding: 0; 
              margin: 0; 
              background: white; 
              color: black; 
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            * { box-sizing: border-box; }
            table { 
              width: 100%; 
              border-collapse: collapse; 
              margin-top: 10px; 
              margin-bottom: 15px; 
              page-break-inside: auto;
            }
            tr { page-break-inside: avoid; page-break-after: auto; }
            thead { display: table-header-group; }
            tfoot { display: table-footer-group; }
            th, td { 
              border: 1px solid #cbd5e1; 
              padding: 6px 8px; 
              text-align: left; 
              font-size: 10px; 
              word-wrap: break-word;
            }
            th { 
              background-color: #f8fafc; 
              font-weight: bold; 
              color: #334155; 
            }
            h1 { font-size: 18px; margin: 0 0 8px 0; color: #0f172a; page-break-after: avoid; }
            h2 { font-size: 16px; margin: 0 0 6px 0; color: #0f172a; page-break-after: avoid; }
            h3 { font-size: 14px; margin: 0 0 5px 0; color: #0f172a; page-break-after: avoid; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .no-print, button, .lucide { display: none !important; }
            canvas { max-width: 100% !important; height: auto !important; }
            svg { max-width: 100%; height: auto; }
            .report-header { margin-bottom: 15px; padding-bottom: 10px; border-bottom: 2px solid #334155; }
            .summary-box { padding: 10px; margin: 10px 0; background-color: #f8fafc; border: 1px solid #e2e8f0; }
          </style>
        </head>
        <body>
          ${rawHtml}
        </body>
      </html>
    `;

    try {
      const printed = await printHtmlContent(fullHtml, documentName);
      if (!printed) {
        return await universalPrint(fullHtml, documentName);
      }
      return true;
    } catch (err: any) {
      console.error('[PrintReport] Android Error:', err);
      toast.error(`Gagal mencetak: ${err.message || err}`);
      return false;
    }
  }

  if (native) {
    // NATIVE (desktop / iOS): Convert HTML ke PNG dengan ukuran A4 penuh
    toast.info(`Menyiapkan dokumen "${documentName}"...`);
    
    // Simpan style asli
    const originalStyle = el.getAttribute('style') || '';
    
    // CRITICAL FIX: Inject <style> tag untuk override @media screen { display:none!important }
    const forceVisibleStyle = document.createElement('style');
    forceVisibleStyle.id = '__moora_force_print_visible__';
    forceVisibleStyle.textContent = `
      #${elementId},
      #${elementId} * {
        display: revert !important;
        visibility: visible !important;
        opacity: 1 !important;
      }
      #${elementId} {
        display: block !important;
        position: absolute !important;
        left: -9999px !important;
        top: 0 !important;
        z-index: 99999 !important;
        width: 794px !important;
        min-width: 794px !important;
        max-width: 794px !important;
        box-sizing: border-box !important;
        background-color: #ffffff !important;
        overflow: visible !important;
      }
    `;
    document.head.appendChild(forceVisibleStyle);
    
    try {
      // Juga set inline style sebagai backup
      el.style.setProperty('display', 'block', 'important');
      el.style.setProperty('position', 'absolute', 'important');
      el.style.setProperty('left', '-9999px', 'important');
      el.style.setProperty('top', '0', 'important');
      el.style.setProperty('opacity', '1', 'important');
      el.style.setProperty('visibility', 'visible', 'important');
      el.style.setProperty('z-index', '99999', 'important');
      el.style.setProperty('width', '794px', 'important');
      el.style.setProperty('min-width', '794px', 'important');
      el.style.setProperty('max-width', '794px', 'important');
      el.style.setProperty('box-sizing', 'border-box', 'important');
      el.style.setProperty('background-color', '#ffffff', 'important');
      el.style.setProperty('overflow', 'visible', 'important');
      
      // Tunggu render DOM
      await new Promise(resolve => setTimeout(resolve, 600));
      
      // Convert ke PNG dengan ukuran exact A4
      const dataUrl = await toPng(el, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        width: 794,
        style: {
          margin: '0',
          padding: '15mm',
          transform: 'scale(1)',
        }
      });
      
      // Hapus force-visible style dan restore style asli
      forceVisibleStyle.remove();
      if (originalStyle) {
        el.setAttribute('style', originalStyle);
      } else {
        el.removeAttribute('style');
      }

      const fullHtml = `
        <html>
          <head>
            <title>${documentName}</title>
            <meta charset="UTF-8">
            <style>
              @page { margin: 0; size: A4 portrait; }
              html, body { margin: 0; padding: 0; background: #fff; width: 100%; }
              img { width: 100%; height: auto; display: block; }
            </style>
          </head>
          <body><img src="${dataUrl}" alt="${documentName}" /></body>
        </html>
      `;
      return await universalPrint(fullHtml, documentName);
    } catch (err: any) {
      try { forceVisibleStyle.remove(); } catch {}
      if (originalStyle) el.setAttribute('style', originalStyle); else el.removeAttribute('style');
      console.error('[PrintReport] Native Error:', err);
      toast.error(`Gagal mencetak: ${err.message || err}`);
      return false;
    }
  }

  // Web: cetak HTML langsung
  const rawHtml = el.outerHTML;
  const fullHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <title>${documentName}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta charset="UTF-8">
        <style>
          @page { size: A4 portrait; margin: 15mm 10mm; }
          body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 0; margin: 0; background: white; color: black; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          * { box-sizing: border-box; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; margin-bottom: 15px; page-break-inside: auto; }
          tr { page-break-inside: avoid; page-break-after: auto; }
          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-size: 10px; word-wrap: break-word; }
          th { background-color: #f8fafc; font-weight: bold; color: #334155; }
          h1 { font-size: 18px; margin: 0 0 8px 0; color: #0f172a; page-break-after: avoid; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .no-print, button, .lucide { display: none !important; }
        </style>
      </head>
      <body>${rawHtml}</body>
    </html>
  `;
  return universalPrint(fullHtml, documentName);
}
