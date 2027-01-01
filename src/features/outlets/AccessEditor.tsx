import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  ALL,
  FEATURES,
  featureAction,
  presetAccess,
  withFeature,
  type Access,
  type AccessMap,
  type Action,
  type Feature,
} from '@/domain/roles';
import type { Outlet } from '@/hooks/db-hooks';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface Props {
  role: 'owner' | 'kasir';
  outlets: Outlet[];
  value: AccessMap;
  onChange: (next: AccessMap) => void;
}

/** Centang fitur per outlet. Owner memakai satu daftar karena halamannya menggabungkan semua outlet. */
export default function AccessEditor({
  role,
  outlets,
  value,
  onChange,
}: Props) {
  const scopes =
    role === 'owner'
      ? [{ id: ALL, name: 'Semua outlet' }]
      : outlets.map((o) => ({ id: String(o.id), name: o.name }));
  const [chosen, setChosen] = useState(scopes[0]?.id);
  const scope = scopes.find((s) => s.id === chosen) ?? scopes[0];
  if (!scope)
    return (
      <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        Pilih outlet dulu untuk mengatur fiturnya.
      </p>
    );

  const access: Access = value[scope.id] ?? presetAccess(role);
  const set = (next: Access) => onChange({ ...value, [scope.id]: next });
  /** Dapur dan Self Order hanya bisa diberikan di outlet yang menyalakannya. Owner melihat semua outlet sekaligus. */
  const inUse =
    role === 'owner'
      ? outlets
      : outlets.filter((o) => String(o.id) === scope.id);
  const offered = FEATURES[role].filter((f: Feature) =>
    f.id === 'kitchen'
      ? inUse.some((o) => o.kitchenEnabled)
      : f.id === 'selfOrder'
        ? inUse.some((o) => o.selfOrderEnabled)
        : true,
  );

  return (
    <div className="space-y-3">
      {scopes.length > 1 && (
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Outlet"
        >
          {scopes.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={s.id === scope.id}
              onClick={() => setChosen(s.id)}
              className={cn(
                'h-10 max-w-full truncate rounded-lg border px-3 text-sm font-medium',
                s.id === scope.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted',
              )}
            >
              {s.name}
            </button>
          ))}
          <Button
            type="button"
            variant="ghost"
            className="h-10 gap-2"
            onClick={() =>
              onChange(
                Object.fromEntries(scopes.map((s) => [s.id, { ...access }])),
              )
            }
          >
            <Copy className="size-4" />
            Samakan semua outlet
          </Button>
        </div>
      )}
      <ul className="divide-y rounded-xl border">
        {offered.map((f) => {
          const action = featureAction(access, f);
          return (
            <li
              key={f.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3"
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={!!action}
                aria-label={f.label}
                className="flex min-h-10 min-w-52 flex-1 items-center gap-3 text-left"
                onClick={() =>
                  set(
                    withFeature(
                      access,
                      f,
                      action ? null : (f.preset ?? f.actions[0]),
                    ),
                  )
                }
              >
                <span
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded border',
                    action
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-input',
                  )}
                >
                  {action && <Check className="size-3.5" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{f.label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {f.note}
                  </span>
                </span>
              </button>
              {action && f.actions.length > 1 && (
                <span
                  className="flex rounded-lg border p-0.5"
                  role="group"
                  aria-label={`Izin ${f.label}`}
                >
                  {f.actions.map((a: Action) => (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={action === a}
                      onClick={() => set(withFeature(access, f, a))}
                      className={cn(
                        'h-8 rounded-md px-3 text-xs font-medium',
                        action === a
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground',
                      )}
                    >
                      {a === 'edit' ? 'Ubah' : 'Lihat'}
                    </button>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
