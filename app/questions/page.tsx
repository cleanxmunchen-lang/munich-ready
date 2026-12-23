'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Night, Star } from '@/components/home-group/night';
import styles from '@/components/home-group/night.module.css';

export default function Questions() {
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState<'ready' | 'sending' | 'done'>('ready');
  const [error, setError] = useState('');
  const requestId = useRef('');
  const sending = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    if (!question.trim()) return setError('Сначала напиши свой вопрос.');
    sending.current = true;
    setStatus('sending');
    setError('');
    try {
      requestId.current ||= crypto.randomUUID();
      const response = await fetch('/api/questions', {
        method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, requestId: requestId.current }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        setError((await response.json()).error || 'Не удалось отправить вопрос.');
        setStatus('ready');
        return;
      }
      requestId.current = '';
      setQuestion('');
      setStatus('done');
    } catch {
      setError('Не удалось отправить вопрос. Проверь соединение и попробуй ещё раз.');
      setStatus('ready');
    } finally { sending.current = false; }
  }

  return <main className={styles.page}>
    <Night />
    <div className={styles.content}>
      <Star />
      <p className={styles.label}>ДОМАШНЯЯ ГРУППА</p>
      {status === 'done' ? <div className={styles.done} role="status">
        <h1 tabIndex={-1} ref={node => { node?.focus(); }}>Твой вопрос отправлен!</h1>
        <p className={styles.subtitle}>Спасибо за твою открытость.</p>
        <button onClick={() => setStatus('ready')}>Задать ещё один вопрос</button>
      </div> : <>
        <h1>Без имени<span>.</span></h1>
        <p className={styles.subtitle}>О Боге. О вере. О жизни.</p>
        <p className={styles.intro}>Здесь ты можешь задать вопрос, который никогда не решался задать вслух. Не существует глупых или неудобных вопросов.</p>
        <form onSubmit={submit} noValidate>
          <div className={styles.field}>
            <textarea required aria-label="Твой вопрос" aria-describedby="count privacy" placeholder="Напиши свой вопрос здесь…"
              maxLength={2000} value={question} disabled={status === 'sending'} autoComplete="off"
              onChange={event => { requestId.current = ''; setQuestion(event.target.value); setError(''); }} />
            <span id="count">{question.length} / 2000</span>
          </div>
          {error && <p role="alert" className={styles.error}>{error}</p>}
          <button type="submit" disabled={status === 'sending'}>
            {status === 'sending' ? 'Отправляем…' : 'Отправить анонимно'}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 3 3 10l8 3 3 8 7-18ZM11 13 21 3"/>
            </svg>
          </button>
          <p id="privacy" className={styles.privacy}>
            <svg width="14" height="16" viewBox="0 0 16 18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <rect x="2" y="7" width="12" height="9" rx="2"/><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M8 10v3"/>
            </svg>
            Без имени, регистрации и контактных данных.
          </p>
        </form>
      </>}
    </div>
  </main>;
}
