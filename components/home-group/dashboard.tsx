'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { byId } from '@/lib/home-group/questions';
import type { Dashboard as Snapshot } from '@/lib/home-group/types';
import { Qr, Stage, useQr } from './stage';
import { Deck, Inbox } from './questions';
import styles from './dashboard.module.css';

const tabs = ['Обзор', 'Анонимные вопросы', '50 вопросов', 'Управление экраном'];
const modes = { welcome: 'Приветственный экран', qr: 'QR-код', anonymous: 'Анонимный вопрос', discussion: 'Вопрос для обсуждения' };
const api = '/api/admin/home-group';
type Command = { type: string; [key: string]: unknown };
export type Controls = { data: Snapshot; act: (action: Command, confirm?: string) => void };

function useDashboard() {
  const [data, setData] = useState<Snapshot>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fresh, setFresh] = useState<string[]>([]);
  const [link, setLink] = useState('');
  const [blocked, setBlocked] = useState(false);
  const last = useRef<Snapshot | undefined>(undefined);
  const pending = useRef<AbortController | undefined>(undefined);
  const saving = useRef(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const freshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const notify = useCallback((text: string) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 3500);
  }, []);

  const copy = useCallback(async (value: string) => {
    try { await navigator.clipboard.writeText(value); notify('Ссылка скопирована'); }
    catch { notify('Выделите ссылку и скопируйте вручную.'); }
  }, [notify]);

  const sync = useCallback(async (action?: Command) => {
    if (saving.current || (pending.current && !action)) return;
    if (action) {
      setNotice('');
      pending.current?.abort();
      saving.current = true;
      setBusy(true);
    }
    const controller = new AbortController();
    pending.current = controller;
    const timeout = setTimeout(() => controller.abort('timeout'), 12000);
    try {
      const response = await fetch(api, {
        method: action ? 'POST' : 'GET', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: action && JSON.stringify(action),
      });
      if ([401, 404].includes(response.status)) {
        last.current = undefined;
        setData(undefined);
        setLink('');
        setBlocked(true);
        setError(response.status === 401 ? 'Сеанс завершён. Войдите снова.' : 'Раздел недоступен.');
        return;
      }
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        if (response.status === 409 || response.status === 400) return notify(result.error);
        throw new Error();
      }
      const { link, ...snapshot } = result as Snapshot & { link?: string };
      const previous = last.current;
      if (previous) {
        const ids = new Set(previous.inbox.map(q => q.id));
        const arrived = snapshot.inbox.filter(q => !ids.has(q.id)).map(q => q.id);
        if (arrived.length) {
          setFresh(old => [...old, ...arrived]);
          clearTimeout(freshTimer.current);
          freshTimer.current = setTimeout(() => setFresh([]), 12000);
          notify('Получен новый вопрос');
        }
      }
      if (link) { setLink(link); void copy(link); }
      else if (snapshot.expires !== previous?.expires) setLink('');
      if (action?.type === 'revoke') notify('Ссылка отключена');
      if (action?.type === 'discussion' || action?.type === 'anonymous') notify('Вопрос на экране');
      last.current = snapshot;
      setData(snapshot);
      setError('');
    } catch {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') {
        setError(action ? 'Не удалось подтвердить действие. Проверьте состояние экрана.' : 'Нет связи с сервером. Повторяем подключение…');
      }
    } finally {
      clearTimeout(timeout);
      if (pending.current === controller) pending.current = undefined;
      if (action) { saving.current = false; setBusy(false); }
    }
  }, [copy, notify]);

  useEffect(() => {
    if (blocked) return;
    void sync();
    const timer = setInterval(() => sync(), 2500);
    return () => {
      clearInterval(timer);
      clearTimeout(noticeTimer.current);
      clearTimeout(freshTimer.current);
      pending.current?.abort();
      pending.current = undefined;
    };
  }, [sync, blocked]);

  const act: Controls['act'] = (action, confirmation) => {
    if (!confirmation || window.confirm(confirmation)) void sync(action);
  };
  return { data, busy, error, fresh, notice, link, copy, act, blocked };
}

export function Dashboard({ url }: { url: string }) {
  const { data, busy, error, fresh, notice, link, copy, act, blocked } = useDashboard();
  const [tab, setTab] = useState(0);
  const [auto, setAuto] = useState(false);
  const [chosen, setChosen] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const png = useQr(url);
  const selected = data && byId.get(data.history[data.position - 1]);
  const current = data?.inbox.find(q => q.id === chosen);
  const total = data?.inbox.length || 0;
  const unread = data?.inbox.filter(q => !q.discussed).length || 0;

  return <section className={styles.board} lang="ru">
    <p className="eyebrow">Встреча</p>
    <h1 className="mt-2 text-3xl font-bold">Домашняя группа</h1>
    <div role="group" aria-label="Разделы" className={styles.tabs}>
      {tabs.map((name, i) => <button key={name} aria-pressed={tab === i} onClick={() => setTab(i)}>
        {name}{i === 1 && unread > 0 && <span>{unread}</span>}
      </button>)}
    </div>
    {notice && <p className={styles.toast} role="status">{notice}</p>}
    {error && <p role="alert" className="mb-4 text-red-700">{error} {blocked && <a className="underline" href="/admin/login">Войти</a>}</p>}
    {!data && !error && <p role="status">Загружаем вопросы…</p>}
    {data && <fieldset disabled={busy} aria-busy={busy} className="grid min-w-0 gap-5">
      {tab === 0 && <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[['Всего анонимных', total], ['Новые', unread], ['Обсуждённые', total - unread],
            ['Осталось из 50', 50 - new Set(data.history).size]].map(([title, count]) =>
            <div className="card p-5" key={title}><p className={styles.muted}>{title}</p><strong className="text-3xl">{count}</strong></div>)}
        </div>
        <div className={styles.row}>
          <a className="admin-hotel-action" href="/questions" target="_blank" rel="noopener">Открыть форму</a>
          <a className="admin-hotel-action" href="/questions/display" target="_blank" rel="noopener">Открыть экран</a>
          <button className="button-primary" onClick={() => { setTab(2); act({ type: 'draw', category: 'all', publish: auto }); }}>Случайный вопрос</button>
          <button className="admin-hotel-action" onClick={() => dialog.current?.showModal()}>Показать QR-код</button>
        </div>
        <dialog ref={dialog} className={styles.dialog} aria-label="QR-код">
          <Qr png={png} />
          {notice && <p role="status" className="mt-2 text-sm">{notice}</p>}
          <a href={url}>{url}</a>
          <div className={styles.row}>
            <a className="admin-hotel-action" href={png} download="voprosy.png">Скачать PNG</a>
            <button className="admin-hotel-action" onClick={() => copy(url)}>Скопировать ссылку</button>
            <button className="button-primary" onClick={() => { act({ type: 'qr' }); dialog.current?.close(); }}>Показать на экране</button>
            <button className="admin-hotel-action" onClick={() => dialog.current?.close()}>Закрыть</button>
          </div>
        </dialog>
      </>}
      {tab === 1 && <Inbox data={data} act={act} fresh={fresh} />}
      {tab === 2 && <Deck data={data} act={act} auto={auto} setAuto={setAuto} />}
      {(tab === 0 || tab === 3) && <div className={styles.columns}>
        <section className="card grid min-w-0 content-start gap-4 p-5">
          <p className="eyebrow">Сейчас на экране</p>
          <div className={styles.preview}><Stage screen={data.screen} png={png} /></div>
          <h2>{modes[data.screen.mode]}</h2>
          {data.screen.text && <p className={styles.question}>{data.screen.text}</p>}
          <div className={styles.row}>
            <button className="admin-hotel-action" onClick={() => act({ type: 'welcome' })}>Очистить экран</button>
            {tab === 0 && <button className="admin-hotel-action" onClick={() => setTab(3)}>Управление экраном</button>}
            {tab === 3 && <a className="admin-hotel-action" href="/questions/display" target="_blank" rel="noopener">Открыть экран в новой вкладке</a>}
          </div>
        </section>
        {tab === 0 ? <section className="card grid content-start gap-3 p-5">
          <h2>Последние вопросы</h2>
          {!total && <p className={styles.muted}>Пока нет вопросов. Покажите участникам QR-код.</p>}
          {data.inbox.slice(0, 3).map(q => <p key={q.id} className="line-clamp-3 break-words border-b pb-3">{q.text}</p>)}
          <button className="admin-hotel-action" onClick={() => setTab(1)}>Все анонимные вопросы</button>
        </section> : <div className="grid min-w-0 content-start gap-5">
          <section className="card grid min-w-0 gap-3 p-5">
            <h2>Управление экраном</h2>
            <div className={styles.row}>
              <button className="admin-hotel-action" onClick={() => act({ type: 'welcome' })}>Приветственный экран</button>
              <button className="admin-hotel-action" onClick={() => act({ type: 'qr' })}>Показать QR-код</button>
            </div>
            <select aria-label="Анонимный вопрос" value={current?.id || ''} onChange={e => setChosen(e.target.value)}>
              <option value="">Выберите анонимный вопрос</option>
              {data.inbox.map(q => <option key={q.id} value={q.id}>{q.text.slice(0, 80)}</option>)}
            </select>
            {current && <p className={styles.question}>{current.text}</p>}
            <button className="admin-hotel-action" disabled={!current} onClick={() => act({ type: 'anonymous', id: chosen })}>Показать анонимный вопрос</button>
            <p className="mt-2">{selected?.text || 'Выберите вопрос на вкладке «50 вопросов».'}</p>
            <button className="admin-hotel-action" disabled={!selected} onClick={() => act({ type: 'discussion', id: selected?.id })}>Показать вопрос для обсуждения</button>
          </section>
          <section className="card grid min-w-0 gap-3 p-5">
            <h2>Ссылка для телевизора</h2>
            <p className={styles.muted}>{data.expires
              ? 'Действует до ' + new Date(data.expires).toLocaleString('ru-RU') + '.'
              : 'Доступ на 8 часов только для просмотра экрана.'}</p>
            {link && <input readOnly aria-label="Ссылка для телевизора" value={link} onFocus={e => e.currentTarget.select()} />}
            <button className="button-primary" onClick={() => link ? copy(link) : act({ type: 'issue' }, data.expires ? 'Заменить действующую ссылку? Старый экран отключится.' : undefined)}>Скопировать ссылку для телевизора</button>
            <button className="admin-hotel-action" disabled={!data.expires} onClick={() => act({ type: 'revoke' }, 'Отключить текущую ссылку для телевизора?')}>Отключить ссылку для телевизора</button>
          </section>
        </div>}
      </div>}
    </fieldset>}
  </section>;
}
