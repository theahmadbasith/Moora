import React, { useState } from 'react';
import { Section, SettingCard, SettingRow } from '@/features/settings/Settings';
import { cn } from '@/lib/utils';

// --- Icons ---
import {
Store, CreditCard,
Ticket,
Package,
Printer, Layers, ChevronDown,
User,
MessageCircle, ArrowRight
} from 'lucide-react';

/* ============================================================================
   SUB-COMPONENTS INTERAKTIF
============================================================================ */

/**
 * Item Fitur Interaktif (Ikon membesar, border muncul saat di-hover)
 */
function FeatureItem({ icon: Icon, title, description }: { icon: any, title: string, description: string }) {
  return (
    <div className="group flex items-start gap-3 p-3 rounded-xl hover:bg-card transition-all duration-300 border border-transparent hover:border-border/60 hover:shadow-sm cursor-default">
      <div className="p-2 rounded-lg bg-primary/10 text-primary shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground">
        <Icon className="w-4 h-4" />
      </div>
      <div>
        <h4 className="text-[13px] font-bold text-foreground transition-colors group-hover:text-primary">{title}</h4>
        <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">{description}</p>
      </div>
    </div>
  );
}

/**
 * Komponen SISTEM COLLAPSE (Buka-Tutup) yang halus dan profesional
 */
function CollapsibleModule({ 
  title, 
  subtitle, 
  icon: Icon, 
  defaultOpen = false, 
  children 
}: { 
  title: string, 
  subtitle: string, 
  icon: any, 
  defaultOpen?: boolean, 
  children: React.ReactNode 
}) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <SettingCard className="border-slate-200 dark:border-zinc-800 shadow-sm overflow-hidden transition-shadow duration-300 hover:shadow-md group/card">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-4 sm:p-5 bg-card hover:bg-secondary/40 transition-colors outline-none group/btn"
      >
        <div className="flex items-center gap-4 text-left">
          <div className={cn(
            "w-11 h-11 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center shrink-0 border transition-all duration-300",
            isOpen 
              ? "bg-primary text-primary-foreground border-primary/20 shadow-sm" 
              : "bg-primary/10 text-primary border-primary/20 group-hover/btn:bg-primary/20 group-hover/btn:scale-105"
          )}>
            <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <h3 className="text-[14px] sm:text-[15px] font-bold text-foreground group-hover/btn:text-primary transition-colors">{title}</h3>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">{subtitle}</p>
          </div>
        </div>
        <div className={cn(
          "w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm border",
          isOpen 
            ? "rotate-180 bg-primary/10 text-primary border-primary/20" 
            : "bg-background text-muted-foreground border-border/50 group-hover/btn:bg-primary/10 group-hover/btn:text-primary group-hover:border-primary/20"
        )}>
          <ChevronDown className="w-4 h-4" />
        </div>
      </button>
      
      <div className={cn(
        "grid transition-all duration-300 ease-in-out",
        isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      )}>
        <div className="overflow-hidden">
          <div className="border-t border-border/50 bg-background/50">
            {children}
          </div>
        </div>
      </div>
    </SettingCard>
  );
}

/* ============================================================================
   MAIN COMPONENT: AboutTab
============================================================================ */

export default function AboutTab() {
  return (
    <div className="space-y-6 pb-8 animate-in fade-in duration-500">
      
      {/* ────────────────────────────────────────────────────────────────────────
          BAGIAN 1: HEADER APLIKASI & DEVELOPER
      ───────────────────────────────────────────────────────────────────────── */}
      <Section hideHeader title="Informasi Sistem">
        <SettingCard className="border-slate-200 dark:border-zinc-800 shadow-sm hover:shadow-md transition-shadow duration-300">
          <div className="flex items-center gap-4 p-5 border-b border-border/50 bg-gradient-to-br from-card to-primary/5">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden bg-white dark:bg-zinc-900 border border-border/50 shadow-sm flex items-center justify-center shrink-0 hover:scale-105 transition-transform duration-300">
              <img 
                src="/icon-192.png" 
                alt="Moora Logo" 
                className="w-full h-full object-contain p-2" 
                onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} 
              />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black tracking-tight text-foreground flex items-center gap-1.5">
                Moora
              </h3>
              <p className="text-[12px] sm:text-[13px] font-medium text-muted-foreground mt-0.5">
                Aplikasi kasir untuk banyak outlet
              </p>
              <div className="mt-2.5">
                <span className="text-[10px] font-bold bg-primary/10 text-primary px-2.5 py-1 rounded-md uppercase tracking-wider border border-primary/20 shadow-sm">
                  Versi 1.0.0
                </span>
              </div>
            </div>
          </div>
          
          <SettingRow last label="Pengembang">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-secondary/50 hover:bg-primary/5 rounded-lg border border-border/50 transition-colors cursor-default">
              <User className="w-4 h-4 text-primary" />
              <span className="text-[12px] sm:text-[13px] font-bold text-foreground">
                Ahmad Abdul Basith, S.Tr.I.P.
              </span>
            </div>
          </SettingRow>
        </SettingCard>
      </Section>

      {/* ────────────────────────────────────────────────────────────────────────
          BAGIAN 2: MODUL EKOSISTEM (COLLAPSIBLE)
      ───────────────────────────────────────────────────────────────────────── */}
      <Section title="Fitur aplikasi" description="Ketuk panel untuk membuka daftar fitur.">
        
        {/* === MODULE 1: CLOUD POS === */}
        <CollapsibleModule 
          title="Moora POS" 
          subtitle="Sentralisasi Kasir & Manajemen Bisnis F&B" 
          icon={Store}
          defaultOpen={true}
        >
          {/* Ringkasan Efektif */}
          <div className="p-5 border-b border-border/50 bg-card">
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              <strong className="text-foreground">Solusi kasir cerdas</strong> yang menyatukan pesanan, pembayaran, dan laporan semua outlet dalam satu aplikasi. Memangkas waktu tunggu pelanggan dan menyederhanakan manajemen operasional outlet Anda secara real-time.
            </p>
          </div>

          <div className="bg-secondary/20 p-5">
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-4 flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" /> Kapabilitas Inti
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
              <FeatureItem icon={Store} title="Point Of Sale Terpadu" description="Satu layar untuk semua transaksi kasir." />
              <FeatureItem icon={Layers} title="Multi-Outlet" description="Menu, harga, dan stok berbeda di tiap outlet." />
              <FeatureItem icon={CreditCard} title="Pembayaran Digital" description="Terima semua pembayaran digital instan & aman." />
              <FeatureItem icon={Ticket} title="Manajemen Diskon" description="Atur promo & voucher dengan mudah." />
              <FeatureItem icon={Package} title="Katalog Cerdas" description="Kelola stok, varian, & kategori menu." />
              <FeatureItem icon={Printer} title="Cetak Otomatis" description="Cetak struk thermal & resi digital." />
            </div>
          </div>
        </CollapsibleModule>

      </Section>

      {/* ────────────────────────────────────────────────────────────────────────
          BAGIAN 3: HUBUNGI DEVELOPER (WHATSAPP)
      ───────────────────────────────────────────────────────────────────────── */}
      <Section title="Pusat Bantuan">
        <SettingCard className="border-emerald-200 dark:border-emerald-900/40 shadow-sm overflow-hidden bg-emerald-50/40 dark:bg-emerald-950/20 group hover:shadow-md transition-shadow duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between p-5 gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-emerald-500/15 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 group-hover:bg-emerald-500 group-hover:text-white transition-all duration-300">
                <MessageCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-[14px] sm:text-[15px] font-bold text-foreground">Hubungi Developer</h3>
                <p className="text-[11px] sm:text-xs text-muted-foreground mt-0.5">
                  Dukungan teknis, laporan bug, atau masukan fitur.
                </p>
              </div>
            </div>
            
            <a
              href="https://wa.me/6285159686554"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white text-[13px] font-bold rounded-xl shadow-sm transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 outline-none focus-visible:ring-2 ring-emerald-500 ring-offset-2 w-full sm:w-auto active:scale-95"
            >
              Chat WhatsApp <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </SettingCard>
      </Section>

    </div>
  );
}
