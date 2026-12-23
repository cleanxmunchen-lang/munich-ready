'use client';

import { useState } from 'react';
import { byId, categories, questions } from '@/lib/home-group/questions';
import type { Controls } from './dashboard';
import styles from './dashboard.module.css';

export function Inbox({ data, fresh, act }: Controls & { fresh: string[] }) {
  const [filter, setFilter] = useState(0);
  const [oldest, setOldest] = useState(false);
  const [picked, setPicked] = useState('');
  const available = data.inbox.filter(q => !q.discussed);
  const visible = data.inbox.filter(q => !filter || q.discussed === (filter === 2));
  if (oldest) visible.reverse();
  const index = visible.findIndex(q => q.id === picked && !q.discussed);
  if (index > 0) visible.unshift(...visible.splice(index, 1));
  return <>
    <div className={styles.row}>
      {['Все', 'Новые', 'Обсуждённые'].map((name, i) => <button key={i}
        className="admin-hotel-action" aria-pressed={i === filter}
        onClick={() => { setFilter(i); setPicked(''); }}>{name}</button>)}
      <select aria-label="Сортировка" value={Number(oldest)} onChange={e => { setOldest(e.target.value === '1'); setPicked(''); }}>
        <option value="0">Сначала новые</option><option value="1">Сначала старые</option>
      </select>
      <button className="button-primary" disabled={!available.length} onClick={() => {
        setFilter(1);
        setPicked(available[Math.floor(Math.random() * available.length)].id);
      }}>Случайный вопрос</button>
      <button className="admin-hotel-action" onClick={() => act({ type: 'welcome' })}>Очистить экран</button>
    </div>
    {!visible.length && <p className="card p-6">{!data.inbox.length
      ? 'Здесь появятся вопросы участников. Покажите QR-код на экране.'
      : filter === 1 ? 'Все поступившие вопросы обсуждены.' : 'Обсуждённых вопросов пока нет.'}</p>}
    {visible.map(({ id, text, created, discussed }) =>
      <article key={id} className={'card grid gap-4 p-5 ' + (fresh.includes(id) || (picked === id && !discussed) ? styles.highlight : '')}>
        <div className={styles.row}>
          <span className="eyebrow">{discussed ? 'Обсуждён' : 'Новый'}</span>
          <time className={styles.muted} dateTime={created}>{new Date(created).toLocaleString('ru-RU')}</time>
          {id === data.publishedId && <strong>На экране</strong>}
          {id === picked && !discussed && <strong>Случайный выбор</strong>}
        </div>
        <p className={styles.question}>{text}</p>
        <div className={styles.row}>
          <button className="button-primary" onClick={() => act({ type: 'anonymous', id })}>Показать на экране</button>
          <button className="admin-hotel-action" onClick={() => act({ type: 'status', id, discussed: !discussed })}>
            {discussed ? 'Вернуть в новые' : 'Отметить обсуждённым'}
          </button>
          <button className={styles.danger} onClick={() => act({ type: 'delete', id }, 'Удалить вопрос без возможности восстановления?')}>Удалить</button>
        </div>
      </article>)}
  </>;
}

export function Deck({ data, act, auto, setAuto }: Controls & { auto: boolean; setAuto: (value: boolean) => void }) {
  const [category, setCategory] = useState('all');
  const { position, history } = data;
  const used = new Set(history);
  const selected = byId.get(history[position - 1]);
  const pool = questions.filter(q => category === 'all' || q.category === category);
  const left = pool.filter(q => !used.has(q.id)).length;
  const action = (type: string, id?: number, position?: number) => act({ type, id, position, category, publish: auto });
  return <div className={styles.columns}>
    <section className="card grid min-w-0 content-start gap-5 p-6">
      <h2>Время поразмышлять</h2>
      <div>
        <p className="flex flex-wrap justify-between gap-2 text-sm"><span>Использовано {used.size} / 50</span><span>Осталось {50 - used.size}</span></p>
        <progress aria-label="Использовано вопросов" className="mt-2 h-3 w-full" value={used.size} max={50} />
      </div>
      <select value={category} aria-label="Категория" onChange={e => setCategory(e.target.value)}>
        <option value="all">Все категории</option>
        {Object.entries(categories).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
      </select>
      {category !== 'all' && <p className={styles.muted}>Осталось в категории {left} / {pool.length}</p>}
      <div className={styles.selection}>
        <p className="eyebrow">{selected ? categories[selected.category] + ' · № ' + selected.id : 'Предпросмотр'}</p>
        <p>{selected?.text || 'Выберите вопрос из списка или начните со случайного.'}</p>
      </div>
      {!left && <strong role="status">Все вопросы пройдены!</strong>}
      <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
        <input type="checkbox" className="h-5 w-5 shrink-0" checked={auto} onChange={e => setAuto(e.target.checked)} />
        Автоматически показывать на экране
      </label>
      <div className={styles.row}>
        <button className="button-primary" disabled={!left} onClick={() => action('draw')}>Случайный вопрос</button>
        <button className="admin-hotel-action" disabled={!selected} onClick={() => act({ type: 'discussion', id: selected?.id })}>Показать на экране</button>
        <button className="admin-hotel-action" disabled={position <= 1} onClick={() => action('previous')}>Предыдущий вопрос</button>
        <button className="admin-hotel-action" disabled={!left && position === history.length} onClick={() => action('next')}>Следующий вопрос</button>
        <button className="admin-hotel-action" disabled={!left || !selected} onClick={() => action('skip')}>Пропустить</button>
      </div>
      <button className={styles.danger} disabled={!history.length} onClick={() =>
        act({ type: 'reset' }, 'Сбросить прогресс и историю вопросов на всех устройствах?')}>Сбросить прогресс</button>
    </section>
    <div className="grid min-w-0 content-start gap-4">
      <details className="card p-5">
        <summary>История вопросов ({history.length})</summary>
        {!history.length && <p className={styles.muted}>Здесь будут все выбранные вопросы.</p>}
        <div className={styles.list}>
          {history.map((id, i) => <button key={i} aria-pressed={position === i + 1} onClick={() => action('visit', id, i + 1)}>
            {i + 1}. {byId.get(id)?.text}
          </button>).reverse()}
        </div>
      </details>
      <section className="card p-5">
        <h2>Выбрать вручную</h2>
        <div className={styles.list}>
          {pool.map(q => <button key={q.id} aria-pressed={selected?.id === q.id} onClick={() => action('select', q.id)}>
            {q.id}. {q.text} {used.has(q.id) && <span aria-label="Использовано">✓</span>}
          </button>)}
        </div>
      </section>
    </div>
  </div>;
}
