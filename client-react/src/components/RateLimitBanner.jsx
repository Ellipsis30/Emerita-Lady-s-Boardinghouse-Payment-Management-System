import { useEffect, useState } from 'react';
import '../styles/shared/ratelimit-banner.css';

// Global warning shown when an export/download endpoint returns 429.
// Mounted once per portal layout so every download page gets the same banner.
export default function RateLimitBanner() {
  const [retryIn, setRetryIn] = useState(0);
  const counting = retryIn > 0;

  useEffect(() => {
    const onLimited = (event) => {
      const seconds = Number(event.detail?.retryAfter);
      setRetryIn(Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60);
    };
    window.addEventListener('export:ratelimited', onLimited);
    return () => window.removeEventListener('export:ratelimited', onLimited);
  }, []);

  useEffect(() => {
    if (!counting) return undefined;
    const id = setInterval(() => {
      setRetryIn((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [counting]);

  if (!counting) return null;

  return (
    <div className="rate-limit-banner" role="alert" aria-live="assertive">
      <span className="rate-limit-banner-icon" aria-hidden="true">⚠️</span>
      <div className="rate-limit-banner-text">
        <strong>Download limit reached</strong>
        <span>
          Too many download requests were detected. Downloads are paused for {retryIn}s to prevent abuse.
        </span>
      </div>
      <span className="rate-limit-banner-countdown" aria-label={`${retryIn} seconds remaining`}>
        {retryIn}s
      </span>
    </div>
  );
}
