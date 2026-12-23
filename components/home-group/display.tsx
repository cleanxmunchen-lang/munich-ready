'use client';

import { useEffect, useState } from 'react';
import type { Screen } from '@/lib/home-group/types';
import { Stage, useQr } from './stage';
import styles from './stage.module.css';

export function Display({ url, tv }: { url: string; tv: boolean }) {
  const png = useQr(url);
  const [screen, setScreen] = useState<Screen>();
  const [message, setMessage] = useState('Подключаемся…');
  const [idle, setIdle] = useState(false);
  const [full, setFull] = useState(false);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const token = window.location.hash.slice(1);
        if (tv && !/^[\w-]{43}$/.test(token)) {
          setScreen(undefined);
          setMessage('Ссылка недействительна.');
          return;
        }
        const response = await fetch('/api/questions/display', {
          cache: 'no-store', credentials: tv ? 'omit' : 'same-origin',
          headers: tv ? { Authorization: 'Bearer ' + token } : {},
          signal: AbortSignal.timeout(6000),
        });
        if (closed) return;
        if (response.status === 401 && !tv) {
          // A fresh login in another tab can restore the same-origin cookie.
          // Clear the previous slide immediately and reauthorize on every poll.
          setScreen(undefined);
          setMessage('Сеанс завершён. Войдите в панель управления в другой вкладке.');
          timer = setTimeout(read, 5000);
          return;
        }
        if (response.status === 401 || response.status === 404) {
          setScreen(undefined);
          setMessage('Доступ к экрану закрыт.');
          return;
        }
        if (!response.ok) throw new Error();
        const value = await response.json();
        if (!closed) setScreen(value);
      } catch {
        if (closed) return;
        setScreen(undefined);
        setMessage('Восстанавливаем соединение…');
      }
      if (!closed) timer = setTimeout(read, 2500);
    }
    read();
    const reload = () => window.location.reload();
    window.addEventListener('hashchange', reload);
    return () => { closed = true; clearTimeout(timer); window.removeEventListener('hashchange', reload); };
  }, [tv]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function wake() {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), 2800);
    }
    const change = () => { setFull(!!document.fullscreenElement); wake(); };
    setSupported(document.fullscreenEnabled);
    change();
    const events = ['pointermove', 'pointerdown', 'keydown'];
    events.forEach(name => window.addEventListener(name, wake));
    document.addEventListener('fullscreenchange', change);
    return () => {
      clearTimeout(timer);
      events.forEach(name => window.removeEventListener(name, wake));
      document.removeEventListener('fullscreenchange', change);
    };
  }, []);

  return <main className={styles.screen + (idle ? ' ' + styles.idle : '')} aria-live="polite">
    {screen ? <Stage screen={screen} png={png} /> : <p>{message}</p>}
    {supported && screen && <button className={styles.control} onClick={() => {
      const change = full ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      change.catch(() => setSupported(false));
    }}>{full ? 'Выйти из полноэкранного режима' : 'На весь экран'}</button>}
  </main>;
}
