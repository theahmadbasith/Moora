import { Camera, ChefHat, Smartphone } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Field, SwitchRow } from '@/components/ui/field';
import { SelectBox } from '@/components/ui/select-box';
import { Switch } from '@/components/ui/switch';
import { DEFAULT_RADIUS, RADII } from '@/domain/attendance';
import {
  CHANNELS,
  channelSetting,
  type ChannelId,
  type ChannelSettings,
} from '@/domain/channels';
import {
  canSelfOrder,
  SERVICE_MODES,
  serviceMode,
  type ServiceMode,
} from '@/domain/service-mode';
import type { Outlet } from '@/hooks/db-hooks';
import { digits } from '@/lib/money';
import { cn } from '@/lib/utils';

export interface OutletFeatures {
  serviceMode: ServiceMode;
  kitchenEnabled: boolean;
  selfOrderEnabled: boolean;
  channels: ChannelSettings;
  attendanceRadius: number;
  attendancePhoto: boolean;
}

export const outletFeatures = (o?: Outlet | null): OutletFeatures => ({
  serviceMode: o ? serviceMode(o) : 'kasir',
  kitchenEnabled: o?.kitchenEnabled === true,
  selfOrderEnabled: o?.selfOrderEnabled === true,
  channels: o?.channels ?? {},
  attendanceRadius: o?.attendanceRadius ?? DEFAULT_RADIUS,
  attendancePhoto: o?.attendancePhoto !== false,
});

/** Cara melayani, dapur, self order, dan aplikasi ojek online untuk satu outlet. */
export default function FeatureToggles({
  id,
  value: v,
  onChange,
  disabled,
}: {
  id: string;
  value: OutletFeatures;
  onChange: (patch: Partial<OutletFeatures>) => void;
  disabled?: boolean;
}) {
  const selfOrder = canSelfOrder(v.serviceMode);
  const setChannel = (
    channel: ChannelId,
    patch: Partial<ReturnType<typeof channelSetting>>,
  ) =>
    onChange({
      channels: {
        ...v.channels,
        [channel]: { ...channelSetting(v.channels, channel), ...patch },
      },
    });
  return (
    <div className="space-y-5">
      <fieldset
        disabled={disabled}
        role="radiogroup"
        aria-label={`Cara melayani ${id}`}
        className="space-y-2"
      >
        <legend className="mb-2 text-sm font-semibold">Cara melayani</legend>
        {SERVICE_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={v.serviceMode === m.id}
            disabled={disabled}
            onClick={() =>
              onChange({
                serviceMode: m.id,
                ...(canSelfOrder(m.id) ? {} : { selfOrderEnabled: false }),
              })
            }
            className={cn(
              'flex w-full items-start text-left transition-colors gap-3 rounded-xl border p-3.5 text-sm',
              v.serviceMode === m.id && 'border-primary bg-primary/5',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2',
                v.serviceMode === m.id ? 'border-primary' : 'border-input',
              )}
            >
              {v.serviceMode === m.id && (
                <span className="size-2.5 rounded-full bg-primary" />
              )}
            </span>
            <span>
              <b className="block">{m.name}</b>
              <span className="text-muted-foreground">{m.note}</span>
            </span>
          </button>
        ))}
      </fieldset>
      <fieldset disabled={disabled} className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">Fitur</legend>
        <SwitchRow
          icon={<ChefHat />}
          label="Dapur"
          note="Papan dapur, tiket dapur, dan peran akun Dapur."
          checked={v.kitchenEnabled}
          disabled={disabled}
          onChange={(kitchenEnabled) => onChange({ kitchenEnabled })}
        />
        <SwitchRow
          icon={<Smartphone />}
          label="Self order"
          note={
            !selfOrder
              ? 'Tidak dipakai di outlet kasir saja.'
              : v.serviceMode === 'meja'
                ? 'Pelanggan memesan dari HP lewat QR di meja.'
                : 'Pelanggan memesan dari HP lewat satu QR outlet.'
          }
          checked={v.selfOrderEnabled}
          disabled={disabled || !selfOrder}
          onChange={(selfOrderEnabled) => onChange({ selfOrderEnabled })}
        />
      </fieldset>
      <fieldset disabled={disabled} className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">Absensi karyawan</legend>
        <SwitchRow
          icon={<Camera />}
          label="Foto wajah saat absen"
          note="Diambil langsung dari kamera dan hanya bisa dilihat owner dan admin."
          checked={v.attendancePhoto}
          disabled={disabled}
          onChange={(attendancePhoto) => onChange({ attendancePhoto })}
        />
        <div className="rounded-xl border p-3.5">
          <Field
            label="Jarak terjauh dari outlet"
            note="Diperiksa bila titik peta outlet sudah diisi di tab Data."
          >
            <SelectBox
              label="Jarak terjauh dari outlet"
              disabled={disabled}
              value={String(v.attendanceRadius)}
              onChange={(meters) =>
                onChange({ attendanceRadius: Number(meters) })
              }
              options={[
                ...RADII.map((meters) => ({
                  value: String(meters),
                  label: `${meters} meter`,
                })),
                { value: '0', label: 'Tidak diperiksa' },
              ]}
            />
          </Field>
        </div>
      </fieldset>
      <fieldset disabled={disabled} className="space-y-2">
        <legend className="text-sm font-semibold">Ojek online</legend>
        <p className="text-sm text-muted-foreground">
          Kasir mencatat pesanan dari aplikasi di sini. Harga dinaikkan otomatis
          dan potongan aplikasi mengurangi laba. Harga tiap menu bisa diatur
          sendiri di menu Harga Ojek Online.
        </p>
        {(Object.keys(CHANNELS) as ChannelId[]).map((channel) => {
          const s = channelSetting(v.channels, channel);
          return (
            <div key={channel} className="rounded-xl border p-3.5 text-sm">
              <label className="flex items-center justify-between gap-3">
                <b>{CHANNELS[channel].name}</b>
                <Switch
                  aria-label={CHANNELS[channel].name}
                  checked={s.enabled}
                  disabled={disabled}
                  onCheckedChange={(enabled) =>
                    setChannel(channel, { enabled })
                  }
                />
              </label>
              {s.enabled && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  {(
                    [
                      ['markup', 'Kenaikan harga'],
                      ['commission', 'Potongan aplikasi'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="space-y-1.5">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="relative block">
                        <Input
                          aria-label={`${label} ${CHANNELS[channel].name}`}
                          inputMode="numeric"
                          className="h-11 pr-9 text-base"
                          value={s[key] || ''}
                          placeholder="0"
                          onChange={(e) =>
                            setChannel(channel, {
                              [key]: Math.min(
                                key === 'markup' ? 300 : 100,
                                digits(e.target.value),
                              ),
                            })
                          }
                        />
                        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                          %
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </fieldset>
    </div>
  );
}
