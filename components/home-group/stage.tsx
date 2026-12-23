'use client';

import QRCode from 'qrcode';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Screen } from '@/lib/home-group/types';
import { Night, Star } from './night';
import styles from './stage.module.css';

export function useQr(url: string) {
  const [png, setPng] = useState('');
  useEffect(() => {
    QRCode.toDataURL(url, { width: 1200, margin: 4, errorCorrectionLevel: 'M' })
      .then(setPng).catch(() => setPng(''));
  }, [url]);
  return png;
}

export function Qr({ png }: { png: string }) {
  return <>
    <h2>Задай свой вопрос</h2>
    {/* Locally generated QR, including the scanner's white quiet zone. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img alt="QR-код для отправки вопроса" width={1200} height={1200} src={png || undefined} />
    <p>Отсканируй QR-код камерой телефона</p>
    <p>Без имени. Без регистрации.</p>
  </>;
}

function FittedText({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = box.current!;
    const content = node.firstElementChild as HTMLElement;
    function fit() {
      let low = 1;
      let high = Math.min(node.clientWidth * .115, node.clientHeight * .24);
      while (high - low > .5) {
        const size = (low + high) / 2;
        content.style.fontSize = size + 'px';
        if (content.scrollHeight <= node.clientHeight && content.scrollWidth <= node.clientWidth) low = size;
        else high = size;
      }
      content.style.fontSize = low + 'px';
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [text]);
  return <div ref={box} className={styles.fit}><p>{text}</p></div>;
}

export function Stage({ screen, png }: { screen: Screen; png: string }) {
  const { mode, text, category } = screen;
  return <div className={styles.stage}>
    <Night />
    <div key={mode + text} className={styles.slide}>
      {mode === 'welcome' ? <div className={styles.welcome}>
        <Star />
        <h1>Без имени.</h1>
        <p>О Боге. О вере. О жизни.</p>
      </div> : mode === 'qr' ? <div className={styles.qr}><Qr png={png} /></div> : <>
        <h2 className={styles.caption}>{mode === 'anonymous' ? 'АНОНИМНЫЙ ВОПРОС' : 'ВРЕМЯ ПОРАЗМЫШЛЯТЬ'}</h2>
        <FittedText text={text || ''} />
        {category && <p className={styles.category}>{category}</p>}
      </>}
    </div>
  </div>;
}
