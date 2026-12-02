import { useEffect, useState } from 'react';

export default function useCountdown(expiresAt) {
  const [secondsLeft, setSecondsLeft] = useState(() => (
    Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / 1000))
  ));

  useEffect(() => {
    const update = () => setSecondsLeft(
      Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / 1000)),
    );
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  return secondsLeft;
}
