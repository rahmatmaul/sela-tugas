import type { ReactNode } from 'react';

export interface FloatingDockItem {
  id: string;
  label: string;
  icon: ReactNode;
  badgeCount?: number;
}

export interface FloatingDockProps {
  items: FloatingDockItem[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
}

export function FloatingDock({
  items,
  activeId,
  onSelect,
  ariaLabel = 'Navigasi utama'
}: FloatingDockProps) {
  return (
    <nav aria-label={ariaLabel} className="sela-glass sela-glass--elevated sela-dock">
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            className="sela-dock-item"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(item.id)}
          >
            <span aria-hidden="true">{item.icon}</span>
            <span>
              {item.label}
              {item.badgeCount && item.badgeCount > 0 ? ` (${item.badgeCount})` : ''}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
