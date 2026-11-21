import { useCallback, useEffect, useState } from 'react';
import { apiDownload, saveBlob } from '../api/client.js';

// One export action at a time per component: tracks which button is busy,
// the last error, and the 429 Retry-After countdown that re-enables buttons.
export default function useExportDownload() {
  const [state, setState] = useState({ busyKey: null, error: '', retryIn: 0 });
  const counting = state.retryIn > 0;

  useEffect(() => {
    if (!counting) return undefined;
    const id = setInterval(() => {
      setState((prev) => (prev.retryIn <= 1 ? { ...prev, retryIn: 0 } : { ...prev, retryIn: prev.retryIn - 1 }));
    }, 1000);
    return () => clearInterval(id);
  }, [counting]);

  const run = useCallback(async (path, key = 'export') => {
    setState({ busyKey: key, error: '', retryIn: 0 });
    try {
      const { blob, filename } = await apiDownload(path);
      saveBlob(blob, filename);
      setState({ busyKey: null, error: '', retryIn: 0 });
    } catch (err) {
      const rateLimited = err.status === 429;
      const retryIn = rateLimited ? err.retryAfter || 60 : 0;
      if (rateLimited) {
        window.dispatchEvent(
          new CustomEvent('export:ratelimited', { detail: { retryAfter: retryIn } })
        );
      }
      setState({
        busyKey: null,
        error: rateLimited ? '' : err.message || 'Download failed.',
        retryIn,
      });
    }
  }, []);

  return { ...state, blocked: counting, run };
}
