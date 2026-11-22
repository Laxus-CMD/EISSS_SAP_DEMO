import { CircleCheck, CircleX, Info, X } from 'lucide-react';
import { useSyncExternalStore } from 'react';

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = (next: ToastItem[]) => {
  items = next;
  for (const listener of listeners) listener();
};
const dismiss = (id: number) => emit(items.filter((item) => item.id !== id));

export function toast(message: string, tone: ToastTone = 'success') {
  const id = nextId++;
  emit([...items, { id, tone, message }].slice(-4));
  setTimeout(() => dismiss(id), tone === 'error' ? 8000 : 5000);
}

const ICON = { success: CircleCheck, error: CircleX, info: Info };
const ICON_TONE = { success: 'text-emerald-500', error: 'text-rose-500', info: 'text-sky-500' };

export function Toaster() {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => items,
  );
  return (
    <div role="status" aria-live="polite" className="fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {current.map((item) => {
        const Icon = ICON[item.tone];
        return (
          <div
            key={item.id}
            className="flex items-start gap-2.5 rounded-xl border border-line bg-surface p-3 text-xs text-ink shadow-lg dark:border-slate-700 dark:bg-slate-800"
          >
            <Icon className={`mt-px size-4 shrink-0 ${ICON_TONE[item.tone]}`} aria-hidden />
            <p className="flex-1">{item.message}</p>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(item.id)} className="text-faint hover:text-ink">
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
