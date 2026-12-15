import { useEffect, useMemo, useRef, useState } from 'react';
import { GlassSheet } from '@sela/ui';
import { LIMITS, type Task } from '@sela/contracts';
import { useAppServices } from '../providers/AppServicesContext';
import { parseQuickInput } from '../lib/quickParse';
import { relativeDueLabel, toIsoDate } from '../lib/dates';
import { errorMessage } from '../lib/taskActions';
import { IconArrowRight, IconPlus, IconSearch } from './icons';

export type AppTab = 'focus' | 'inbox' | 'timeline' | 'settings';

export interface CommandPaletteProps {
  open: boolean;
  tasks: Task[];
  onClose: () => void;
  onSelectTab: (tab: AppTab) => void;
  onOpenTask: (task: Task) => void;
  onNotice: (message: string) => void;
}

interface PaletteItem {
  id: string;
  label: string;
  meta: string;
  kind: 'add' | 'tab' | 'task';
  run: () => void | Promise<void>;
}

const TAB_ITEMS: Array<{ id: AppTab; label: string; meta: string }> = [
  { id: 'focus', label: 'Buka Mode Sela (Fokus)', meta: 'Tab Fokus' },
  { id: 'inbox', label: 'Buka Inbox', meta: 'Tab Inbox' },
  { id: 'timeline', label: 'Buka Timeline & Radar 14 Hari', meta: 'Tab Timeline' },
  { id: 'settings', label: 'Buka Setelan & Akun', meta: 'Tab Setelan' }
];

/** Command Palette (Ctrl+K / Cmd+K) — tambah tugas 1 baris, cari tugas/matkul, lompat tab (Issue #14). */
export function CommandPalette({
  open,
  tasks,
  onClose,
  onSelectTab,
  onOpenTask,
  onNotice
}: CommandPaletteProps) {
  const { sync, now } = useAppServices();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setError(null);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const currentNow = now();
  const todayIso = toIsoDate(currentNow);
  const trimmed = query.trim();

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [];

    if (trimmed.length > 0) {
      const parsed = parseQuickInput(trimmed, currentNow);
      const targetMode = parsed.dueDate ? 'active' : 'inbox';
      list.push({
        id: 'quick-add',
        kind: 'add',
        label: `Tambah tugas: "${parsed.title || LIMITS.DEFAULT_INBOX_TITLE}"`,
        meta: [
          parsed.course ? `#${parsed.course}` : null,
          targetMode === 'active'
            ? relativeDueLabel(parsed.dueDate, parsed.dueTime, todayIso)
            : 'Masuk Inbox'
        ]
          .filter(Boolean)
          .join(' · '),
        run: async () => {
          const created = await sync.createTask({
            title: parsed.title,
            course: parsed.course,
            priority: parsed.priority,
            status: targetMode,
            dueDate: parsed.dueDate,
            dueTime: parsed.dueDate ? (parsed.dueTime ?? LIMITS.DEFAULT_DUE_TIME) : null,
            estimatedMinutes: parsed.estimatedMinutes
          });
          onNotice(
            created.status === 'inbox'
              ? `"${created.title}" masuk Inbox.`
              : `"${created.title}" ditambahkan.`
          );
          onClose();
        }
      });
    }

    const q = trimmed.toLowerCase();
    const matchingTasks = tasks
      .filter((t) =>
        q === ''
          ? true
          : t.title.toLowerCase().includes(q) || t.course.toLowerCase().includes(q)
      )
      .slice(0, 6);

    for (const task of matchingTasks) {
      list.push({
        id: `task-${task.id}`,
        kind: 'task',
        label: task.title,
        meta: [
          task.course || 'Umum',
          task.status === 'done'
            ? 'Selesai'
            : relativeDueLabel(task.dueDate, task.dueTime, todayIso)
        ].join(' · '),
        run: () => {
          onClose();
          onOpenTask(task);
        }
      });
    }

    const matchingTabs = TAB_ITEMS.filter(
      (tab) => q === '' || tab.label.toLowerCase().includes(q) || tab.meta.toLowerCase().includes(q)
    );
    for (const tab of matchingTabs) {
      list.push({
        id: `tab-${tab.id}`,
        kind: 'tab',
        label: tab.label,
        meta: tab.meta,
        run: () => {
          onSelectTab(tab.id);
          onClose();
        }
      });
    }

    return list;
  }, [trimmed, tasks, currentNow, todayIso, sync, onClose, onNotice, onOpenTask, onSelectTab]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed]);

  const execute = async (item: PaletteItem | undefined) => {
    if (!item) return;
    setError(null);
    try {
      await item.run();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <GlassSheet open={open} title="Command Palette" onClose={onClose}>
      <div className="palette" data-testid="command-palette">
        <div className="palette-input-wrap">
          <IconSearch size={18} />
          <input
            ref={inputRef}
            className="palette-input"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-listbox"
            aria-label="Cari tugas, mata kuliah, atau ketik tugas baru"
            placeholder="Ketik tugas baru (mis. Resume AI besok #AI) atau cari…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (items.length ? (i + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                void execute(items[activeIndex]);
              }
            }}
          />
          <kbd className="kbd">Esc</kbd>
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <ul id="palette-listbox" role="listbox" className="palette-list" aria-label="Hasil perintah">
          {items.map((item, idx) => (
            <li key={item.id} role="option" aria-selected={idx === activeIndex}>
              <button
                type="button"
                className={`palette-item${idx === activeIndex ? ' is-active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => void execute(item)}
              >
                <span className="palette-item-icon">
                  {item.kind === 'add' ? <IconPlus size={18} /> : <IconArrowRight size={18} />}
                </span>
                <span className="palette-item-text">
                  <span className="palette-item-label">{item.label}</span>
                  <span className="palette-item-meta sela-tabular">{item.meta}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </GlassSheet>
  );
}
