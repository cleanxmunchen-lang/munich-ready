import { memo } from 'react';
import styles from './night.module.css';

export function Star() {
  return <svg className={styles.star} viewBox="0 0 64 72" aria-hidden="true">
    <g fill="currentColor">
      <path d="M32 0 Q33 33 58 34 Q33 35 32 72 Q31 35 6 34 Q31 33 32 0"/>
      <path opacity=".6" d="M16 17 Q32 33 48 17 Q33 34 48 51 Q32 35 16 51 Q31 34 16 17"/>
      <circle cx="4" cy="15" r="1.5"/><circle cx="59" cy="48" r="1.2"/>
    </g>
  </svg>;
}

// A fixed pattern keeps the stars and the distant treeline stable on hydration.
export const Night = memo(function Night() {
  return <div aria-hidden="true" className={styles.night}>
    <svg className={styles.sky} width="100%" height="100%">
      {Array.from({ length: 92 }, (_, i) => <circle key={i}
        cx={((i * 73.37) % 100) + '%'} cy={((i * i * 19.13) % 100) + '%'}
        r={i % 7 === 0 ? 1.3 : .8} fill="#f3eacc" opacity={.12 + (i % 5) * .075}/>)}
    </svg>
    <svg className={styles.hills} viewBox="0 0 1440 240" preserveAspectRatio="none">
      <path fill="#253129" d="M0 26 133 72 209 61 332 122 396 117 600 185 847 169 1056 94 1092 100 1180 57 1310 80 1440 13V240H0Z"/>
      <path fill="#1d2821" d="M0 54 180 120 261 101 405 170 625 175 883 177 1055 140 1187 143 1440 58V240H0Z"/>
      <path fill="#101612" d="M0 108Q430 196 794 213Q1200 174 1440 96V240H0Z"/>
    </svg>
    {['left','right'].map(side => <svg key={side} className={styles[side]} viewBox="0 0 420 150" preserveAspectRatio="none">
      {Array.from({ length: 112 }, (_, i) => {
        const x = (i * 47) % 420;
        const height = (12 + (i * i * 13) % 70) * (1 - x / 465);
        return <path key={i} fill="#101612" transform={`translate(${x} ${57 + x * .22 - height * .6}) scale(${height / 100})`}
          d="M0 0 -12 39 -6 36 -20 65 -11 60 -27 94 -3 90 -3 100 3 100 3 90 27 94 11 60 20 65 6 36 12 39Z"/>;
      })}
      <path fill="#101612" d="M0 70L420 149V150H0Z"/>
    </svg>)}
  </div>;
});
