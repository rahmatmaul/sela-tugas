import { useCallback, useEffect, useRef, useState } from 'react';

/** Focus Timer Mode Sela: Start / Pause / Reset, hitung mundur per detik. */
export function useFocusTimer(durationSeconds: number) {
  const [remaining, setRemaining] = useState(durationSeconds);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const intervalRef = useRef<number | null>(null);

  const clear = () => {
    if (intervalRef.current !== null) window.clearInterval(intervalRef.current);
    intervalRef.current = null;
  };

  useEffect(() => {
    if (!running) return;
    intervalRef.current = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return clear;
  }, [running]);

  useEffect(() => {
    if (!running) {
      setRemaining(durationSeconds);
      setFinished(false);
    }
    // Ganti durasi hanya saat timer tidak berjalan.
  }, [durationSeconds]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = useCallback(() => {
    setFinished(false);
    setRemaining((prev) => (prev <= 0 ? durationSeconds : prev));
    setRunning(true);
  }, [durationSeconds]);

  const pause = useCallback(() => setRunning(false), []);

  const reset = useCallback(() => {
    setRunning(false);
    setFinished(false);
    setRemaining(durationSeconds);
  }, [durationSeconds]);

  return { remaining, running, finished, start, pause, reset };
}
