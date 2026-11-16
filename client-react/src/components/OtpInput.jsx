import { useEffect, useRef } from 'react';

// Controlled 6-digit code input: auto-advance, backspace, paste, auto-submit.
export default function OtpInput({ value, onChange, onComplete, error, autoFocus = true }) {
  const refs = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  const setAt = (index, char) => {
    const arr = digits.slice();
    arr[index] = char;
    return arr.join('');
  };

  const distribute = (chars, start) => {
    const arr = digits.slice();
    let cursor = start;
    for (const ch of chars) {
      if (cursor >= 6) break;
      arr[cursor++] = ch;
    }
    const next = arr.join('');
    onChange(next);
    if (cursor < 6) {
      refs.current[cursor]?.focus();
    } else {
      refs.current[5]?.focus();
      if (next.length === 6) onComplete?.(next);
    }
  };

  const handleInput = (index, event) => {
    const raw = event.target.value.replace(/\D/g, '');
    if (!raw) {
      onChange(setAt(index, ''));
      return;
    }
    if (raw.length > 1) {
      distribute(raw, index);
      return;
    }
    const next = setAt(index, raw[0]);
    onChange(next);
    if (index < 5) {
      refs.current[index + 1]?.focus();
      refs.current[index + 1]?.select();
    } else if (next.length === 6) {
      onComplete?.(next);
    }
  };

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        event.preventDefault();
        onChange(setAt(index - 1, ''));
        refs.current[index - 1]?.focus();
      }
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      refs.current[index - 1]?.focus();
      refs.current[index - 1]?.select();
    } else if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault();
      refs.current[index + 1]?.focus();
      refs.current[index + 1]?.select();
    }
  };

  const handlePaste = (index, event) => {
    event.preventDefault();
    const pasted = (event.clipboardData || window.clipboardData).getData('text');
    const onlyDigits = pasted.replace(/\D/g, '');
    if (onlyDigits) distribute(onlyDigits, index);
  };

  return (
    <div className="otp-row" role="group" aria-label="Six digit verification code">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => { refs.current[index] = el; }}
          className={`otp-digit${digit ? ' is-filled' : ''}${error ? ' is-invalid is-error' : ''}`}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${index + 1}`}
          value={digit}
          onChange={(e) => handleInput(index, e)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={(e) => handlePaste(index, e)}
          onFocus={(e) => e.target.select()}
        />
      ))}
    </div>
  );
}
