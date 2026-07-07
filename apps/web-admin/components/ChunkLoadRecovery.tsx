'use client';

import { useEffect } from 'react';

function isChunkLoadError(message: string) {
  return (
    message.includes('ChunkLoadError') ||
    message.includes('Loading chunk') ||
    message.includes('Failed to fetch dynamically imported module')
  );
}

export default function ChunkLoadRecovery() {
  useEffect(() => {
    function onError(event: ErrorEvent) {
      const message = event.message || '';
      if (!isChunkLoadError(message)) return;

      const key = 'clini_voice_chunk_reload';
      const lastReload = Number(sessionStorage.getItem(key) || '0');
      if (Date.now() - lastReload < 10_000) return;

      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }

    window.addEventListener('error', onError);
    return () => window.removeEventListener('error', onError);
  }, []);

  return null;
}
