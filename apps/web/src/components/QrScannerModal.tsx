import { useEffect, useRef, useState } from 'react';
import { TouchButton } from '@sela/ui';

export interface QrScannerModalProps {
  open: boolean;
  onDetected: (rawValue: string) => void;
  onClose: () => void;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

async function decodeImageDataWithFallback(
  imageData: ImageData,
  canvas: HTMLCanvasElement
): Promise<string | null> {
  const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  if (Detector) {
    try {
      const detector = new Detector({ formats: ['qr_code'] });
      const hits = await detector.detect(canvas);
      const val = hits.find((h) => h.rawValue)?.rawValue;
      if (val) return val;
    } catch {
      /* lanjut ke fallback pure-JS jsQR */
    }
  }

  const mod = await import('jsqr');
  const jsQR = mod.default;
  const hit = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: 'dontInvert'
  });
  return hit?.data ?? null;
}

/**
 * Pemindai QR ringan (kamera langsung + fallback pilih foto QR) untuk Android APK & Mobile Web.
 * Menggunakan BarcodeDetector native dan lazy-import jsQR hanya saat modal dibuka (0 KB saat idle).
 */
export function QrScannerModal({ open, onDetected, onClose }: QrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [scanningPhoto, setScanningPhoto] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let busy = false;

    setCameraError(null);
    setCameraReady(false);

    const stopStream = () => {
      if (timer !== undefined) window.clearInterval(timer);
      if (stream) {
        for (const track of stream.getTracks()) track.stop();
        stream = null;
      }
    };

    const startCamera = async () => {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setCameraError('Kamera langsung belum tersedia di browser ini. Gunakan tombol Foto QR atau ketik Kode 6 Huruf.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false
        });
        if (cancelled) {
          stopStream();
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        if (!cancelled) setCameraReady(true);

        timer = window.setInterval(() => {
          if (cancelled || busy) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (!v || !c || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return;
          busy = true;
          const maxSide = 640;
          const scale = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
          c.width = Math.max(1, Math.round(v.videoWidth * scale));
          c.height = Math.max(1, Math.round(v.videoHeight * scale));
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            busy = false;
            return;
          }
          ctx.drawImage(v, 0, 0, c.width, c.height);
          const frame = ctx.getImageData(0, 0, c.width, c.height);
          void decodeImageDataWithFallback(frame, c)
            .then((value) => {
              if (!cancelled && value) {
                stopStream();
                onDetected(value);
              }
            })
            .catch(() => {
              /* abaikan frame buram */
            })
            .finally(() => {
              busy = false;
            });
        }, 220);
      } catch {
        if (!cancelled) {
          setCameraError(
            'Izin kamera belum aktif. Izinkan kamera, atau pakai tombol "Foto / Pilih Gambar QR", atau ketik Kode 6 Huruf.'
          );
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, onDetected]);

  if (!open) return null;

  const handlePhotoPick = async (file: File) => {
    setScanningPhoto(true);
    setCameraError(null);
    try {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Gambar tidak dapat dibaca.'));
          img.src = url;
        });
        const c = canvasRef.current ?? document.createElement('canvas');
        const maxSide = 1024;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        c.width = Math.max(1, Math.round(img.naturalWidth * scale));
        c.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Canvas tidak tersedia.');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const frame = ctx.getImageData(0, 0, c.width, c.height);
        const decoded = await decodeImageDataWithFallback(frame, c);
        if (!decoded) {
          setCameraError('QR Code belum terbaca pada foto ini. Pastikan QR tampak jelas atau ketik Kode 6 Huruf.');
          return;
        }
        onDetected(decoded);
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      setCameraError('Gagal memindai foto QR. Coba ambil foto lebih jelas atau ketik Kode 6 Huruf.');
    } finally {
      setScanningPhoto(false);
    }
  };

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="qr-scan-title">
      <div className="sheet sela-glass sela-glass--elevated qr-scanner-sheet">
        <div className="sheet-head">
          <h2 id="qr-scan-title" className="section-title">
            Scan QR Layar Laptop
          </h2>
          <TouchButton variant="ghost" onClick={onClose}>
            Tutup
          </TouchButton>
        </div>

        <div className="qr-video-frame">
          <video ref={videoRef} playsInline muted className="qr-video" />
          <div className="qr-reticle" aria-hidden="true" />
          {!cameraReady && !cameraError && <p className="qr-video-hint">Membuka kamera belakang...</p>}
        </div>

        <canvas ref={canvasRef} style={{ display: 'none' }} aria-hidden="true" />

        {cameraError && (
          <p className="error" role="alert">
            {cameraError}
          </p>
        )}

        <p className="hint">
          Arahkan kotak bidik ke QR Code di Sela Notch Laptop. Cukup <strong>1x scan</strong> untuk terhubung permanen.
        </p>

        <div className="footer-actions footer-actions--wrap">
          <TouchButton
            variant="glass"
            disabled={scanningPhoto}
            onClick={() => fileRef.current?.click()}
          >
            {scanningPhoto ? 'Membaca QR...' : 'Foto / Pilih Gambar QR'}
          </TouchButton>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            aria-label="Pilih foto QR Code"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handlePhotoPick(f);
            }}
          />
          <TouchButton variant="ghost" onClick={onClose}>
            Ketik Kode 6 Huruf
          </TouchButton>
        </div>
      </div>
    </div>
  );
}
