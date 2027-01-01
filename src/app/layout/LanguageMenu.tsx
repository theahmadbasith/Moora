import { Check, ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { updateConfig, useAppConfig, type Language } from '@/lib/app-config';
import { useT } from '@/lib/i18n';

export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'id', label: 'Indonesia' },
  { value: 'en', label: 'English' },
];

export const Flag = ({ language }: { language: Language }) =>
  language === 'id' ? (
    <svg
      viewBox="0 0 24 16"
      className="!h-4 !w-6 rounded-sm border border-slate-300 dark:border-slate-500"
      aria-hidden="true"
    >
      <path fill="#fff" d="M0 0h24v16H0z" />
      <path fill="#e11d2e" d="M0 0h24v8H0z" />
    </svg>
  ) : (
    <svg
      viewBox="0 0 60 40"
      className="!h-4 !w-6 rounded-sm"
      aria-hidden="true"
    >
      <path fill="#012169" d="M0 0h60v40H0z" />
      <path stroke="#fff" strokeWidth="8" d="m0 0 60 40M60 0 0 40" />
      <path stroke="#C8102E" strokeWidth="4" d="m0 0 60 40M60 0 0 40" />
      <path stroke="#fff" strokeWidth="13" d="M30 0v40M0 20h60" />
      <path stroke="#C8102E" strokeWidth="8" d="M30 0v40M0 20h60" />
    </svg>
  );

export default function LanguageMenu() {
  const t = useT();
  const { language } = useAppConfig();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('Pilih bahasa')}
        className="flex h-10 shrink-0 items-center gap-1 rounded-lg px-2 hover:bg-slate-500/10"
      >
        <Flag language={language} />
        <ChevronDown className="hidden size-4 text-slate-500 sm:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {LANGUAGES.map((l) => (
          <DropdownMenuItem
            key={l.value}
            className="gap-3 py-2.5"
            onSelect={() => updateConfig({ language: l.value })}
          >
            <Flag language={l.value} />
            {l.label}
            {l.value === language && <Check className="ml-auto size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
