import { TYPES } from '../../lib/stats.js';

const ALL = [...TYPES, { id: 'vibe', name: 'Vibemaxxer', rule: 'No single habit stood out. You just vibed.' }];

export default function Types() {
  return (
    <section className="wrap section types" id="types">
      <div className="section-head">
        <p className="eyebrow">13 types</p>
        <h2>Which maxxer are you?</h2>
        <p className="lede">Your type comes from your own habits, not a quiz. Most people are surprised.</p>
      </div>
      <ul className="type-grid">
        {ALL.map((t, i) => (
          <li key={t.id} className={'type c' + (i % 4)}>
            <span className="type-n">{String(i + 1).padStart(2, '0')}</span>
            <b>{t.name}</b>
            <span>{t.rule}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
