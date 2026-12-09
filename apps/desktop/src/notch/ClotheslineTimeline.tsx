import { useRef } from 'react';
import type { Task } from '@sela/contracts';
import { HangingTaskCard } from './HangingTaskCard';
import type { TimelineItem } from './timelineUtils';

export interface ClotheslineTimelineProps {
  items: TimelineItem[];
  onStartSela: (task: Task) => void;
  onComplete: (task: Task) => void;
  onFocusQuickAdd: () => void;
}

export function ClotheslineTimeline({
  items,
  onStartSela,
  onComplete,
  onFocusQuickAdd
}: ClotheslineTimelineProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scrollByCards = (direction: -1 | 1) => {
    scrollerRef.current?.scrollBy({ left: direction * 210, behavior: 'smooth' });
  };

  if (items.length === 0) {
    return (
      <div className="notch-empty" role="status">
        <p className="notch-empty-title">Sela lu lapang minggu ini.</p>
        <p className="notch-empty-sub">Belum ada tugas jatuh tempo dalam 7 hari ke depan.</p>
        <button type="button" className="notch-btn notch-btn--sela" onClick={onFocusQuickAdd}>
          Catat tugas baru
        </button>
      </div>
    );
  }

  return (
    <section className="notch-timeline-wrap" aria-label="Jemuran tugas 7 hari ke depan">
      <div className="notch-clothesline-rail" aria-hidden="true" />

      {items.length > 3 && (
        <button
          type="button"
          className="notch-scroll-arrow notch-scroll-arrow--left"
          aria-label="Geser timeline ke kiri"
          onClick={() => scrollByCards(-1)}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 3.5 5.5 8 10 12.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}

      <div
        ref={scrollerRef}
        className="notch-timeline-scroller"
        onWheel={(event) => {
          if (Math.abs(event.deltaY) > Math.abs(event.deltaX) && scrollerRef.current) {
            scrollerRef.current.scrollLeft += event.deltaY;
          }
        }}
      >
        {items.map((item) => (
          <HangingTaskCard
            key={item.task.id}
            item={item}
            onStartSela={onStartSela}
            onComplete={onComplete}
          />
        ))}
      </div>

      {items.length > 3 && (
        <button
          type="button"
          className="notch-scroll-arrow notch-scroll-arrow--right"
          aria-label="Geser timeline ke kanan"
          onClick={() => scrollByCards(1)}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </section>
  );
}
