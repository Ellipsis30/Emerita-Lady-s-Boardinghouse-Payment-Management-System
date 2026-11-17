import { useCallback, useEffect, useRef, useState } from 'react';

// Shared auto-hiding notice for the admin pages. Each page styles `.alert`
// in its own scoped stylesheet, so this only owns the state and the timer.
export default function useAlert(duration = 5000) {
  const [alert, setAlert] = useState(null);
  const timer = useRef(null);

  const showAlert = useCallback(
    (message, success = false) => {
      setAlert({ message, success });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setAlert(null), duration);
    },
    [duration]
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  return [alert, showAlert];
}
