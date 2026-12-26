import { useMemo, useState } from 'react';
import type { LessonMeta } from '../App';
import { useTheme } from '../App';
import { M3Button } from './Controls';

export const HomePage: React.FC<{ lessons: LessonMeta[] }> = ({ lessons }) => {
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const tags = useMemo(() => [...new Set(lessons.flatMap(l => l.tags))], [lessons]);
  const hit = lessons.filter(l => {
    const s = (l.title + l.sub + l.chapter + l.tags.join('')).toLowerCase();
    return (!q || s.includes(q.toLowerCase())) && (!tag || l.tags.includes(tag));
  });

  return (
    <main className="home">
      <section className="hero">
        <span className="hero-kicker">框架统一 · 课时可插拔 · 纯静态 Pages</span>
        <h1>{'交互课件库'}</h1>
        <p className="hero-lead">每节课一个目录：教学内容、演示参数与练习各自独立，框架层只管主题、控件与教学流程。想加一节课，加个目录、登记一条目录数据即可。</p>
        <div className="hero-stats">
          <span><b>{lessons.length}</b> 课时</span>
          <span><b>6</b> 教学环节</span>
          <span><b>2D + 3D</b> 双视图</span>
        </div>
        <div className="hero-note">课堂里做不了实物实验？切到 <b>3D 虚拟实验</b>，同一组参数、同一套物理模型，把动手观察补回来。</div>
      </section>

      <section className="list-sec">
        <div className="sec-head"><h2>已收录课时</h2><span data-count={hit.length}>{hit.length} / {lessons.length}</span></div>
        <div className="filter-row">
          <input id="hSearch" type="search" value={q} onChange={e => setQ(e.target.value)}
            placeholder="搜索课时、章节、知识点…" aria-label="搜索课时" />
          <div className="chips">
            <button className={`chip${tag === '' ? ' on' : ''}`} data-chip="all" onClick={() => setTag('')}>全部</button>
            {tags.map(t => (
              <button key={t} className={`chip${tag === t ? ' on' : ''}`} data-chip={t}
                onClick={() => setTag(tag === t ? '' : t)}>{t}</button>
            ))}
          </div>
        </div>
        <div className="cards">
          {hit.map(l => (
            <article className="card" key={l.id} data-lesson={l.id}>
              <div className="card-head"><span className="card-no">{l.no}</span><h3>{l.title}</h3></div>
              <p className="card-sub">{l.sub}</p>
              <div className="card-flow">{l.flow.map((f, i) => <span key={i}>{f}</span>)}</div>
              <div className="card-tags">{l.tags.slice(0, 4).map(t => <span key={t} className="tag">{t}</span>)}</div>
              <div className="card-foot">
                <span>{l.minutes} 分钟 · {l.sections.length} 个演示环节</span>
                <M3Button act="open-lesson" variant="filled" theme={theme}
                  onClick={() => { location.hash = `#/lesson/${l.id}`; }}>进入课件</M3Button>
              </div>
            </article>
          ))}
          {!hit.length && <p className="empty">没有匹配的课时，换个词或清除筛选。</p>}
        </div>
      </section>
    </main>
  );
};
