import { useCallback, useEffect, useRef, useState } from 'react';
import { LIMITS } from '@sela/contracts';

export type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'processing' | 'ready' | 'error';

export interface RecordedClip {
  blob: Blob;
  mimeType: string;
  durationSeconds: number;
}

/**
 * Perekam VN maks 60 detik dengan status jelas (standar QA v1.1):
 * meminta izin → merekam → memproses → siap / gagal.
 */
export function useVoiceRecorder(onClip: (clip: RecordedClip) => void) {
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const onClipRef = useRef(onClip);
  onClipRef.current = onClip;

  const cleanup = useCallback(() => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const stop = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      setStatus('processing');
      rec.stop();
    }
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof window.MediaRecorder === 'undefined'
    ) {
      setStatus('error');
      setError('Perekam suara tidak didukung di browser ini.');
      return;
    }
    setStatus('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const duration = Math.min(
          LIMITS.MAX_VN_SECONDS,
          Math.round((Date.now() - startedAtRef.current) / 1000)
        );
        cleanup();
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size === 0) {
          setStatus('error');
          setError('Rekaman kosong. Coba rekam ulang.');
          return;
        }
        setStatus('ready');
        onClipRef.current({ blob, mimeType, durationSeconds: Math.max(1, duration) });
      };
      recorder.onerror = () => {
        cleanup();
        setStatus('error');
        setError('Perekaman gagal. Coba lagi.');
      };
      startedAtRef.current = Date.now();
      setElapsed(0);
      recorder.start();
      setStatus('recording');
      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setElapsed(Math.min(secs, LIMITS.MAX_VN_SECONDS));
        if (secs >= LIMITS.MAX_VN_SECONDS) stop();
      }, 250);
    } catch (err) {
      cleanup();
      setStatus('error');
      const name = (err as { name?: string })?.name;
      setError(
        name === 'NotAllowedError'
          ? 'Izin mikrofon ditolak. Aktifkan di pengaturan browser.'
          : 'Mikrofon tidak bisa dibuka.'
      );
    }
  }, [cleanup, stop]);

  const reset = useCallback(() => {
    setStatus('idle');
    setError(null);
    setElapsed(0);
  }, []);

  return { status, elapsed, error, start, stop, reset };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

/** Dikte via Web Speech API (id-ID) bila tersedia. */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  const start = useCallback(() => {
    setError(null);
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setError('Dikte tidak didukung di browser ini.');
      return;
    }
    const rec = new Ctor();
    rec.lang = 'id-ID';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const first = event.results[0]?.[0]?.transcript;
      if (first) onText(first);
    };
    rec.onerror = () => setError('Dikte gagal. Coba lagi.');
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }, [onText]);

  const stop = useCallback(() => {
    recRef.current?.stop();
    setListening(false);
  }, []);

  return { listening, error, start, stop };
}
