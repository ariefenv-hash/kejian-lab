import { useMemo, useState } from 'react';
import type { LessonMeta } from '../App';
import { useTheme } from '../App';
import { M3Button } from './Controls';

export const HomePage: React.FC<{ lessons: LessonMeta[] }> = ({ lessons }) => {
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const tags = useMemo(() => [...new Set(lessons.flatMap((l) => l.tags))], [lessons]);
  const hit = lessons.filter((l) => {
    const s = (l.title + l.sub + l.chapter + l.tags.join('')).toLowerCase();
    return (!q || s.includes(q.toLowerCase())) && (!tag || l.tags.includes(tag));
  });

  return (
    <main className="home">
      <section className="hero">
        <p className="hero-kicker">高中物理交互课件库 · 2D 高精矢量实验台与 3D 虚拟实验</p>
        <h1>物理交互实验库</h1>
        <p className="hero-lead">
          每节课采用统一的六环节教学流与物理耦合仿真内核：左侧逐层推进讲授、例题与分层练习，右侧实时联动矢量坐标图、拟合验证曲线与 3D PBR 虚拟实验装置。
        </p>
        <div className="hero-meta-strip">
          <span>
            <b className="mono-num">{lessons.length}</b> 个精选课时
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <b className="mono-num">6</b> 步教学环节
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <b className="mono-num">2D SVG + 3D WebGL</b> 同步双视图
          </span>
        </div>
      </section>

      <section className="list-sec">
        <div className="sec-head">
          <h2>已收录课时</h2>
          <span className="mono-num" data-count={hit.length}>
            {hit.length} / {lessons.length}
          </span>
        </div>
        <div className="filter-row">
          <input
            id="hSearch"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索课时、章节、知识点…"
            aria-label="搜索课时"
          />
          <div className="chips" role="group" aria-label="知识点筛选">
            <button
              className={`chip${tag === '' ? ' on' : ''}`}
              data-chip="all"
              onClick={() => setTag('')}
            >
              全部
            </button>
            {tags.map((t) => (
              <button
                key={t}
                className={`chip${tag === t ? ' on' : ''}`}
                data-chip={t}
                onClick={() => setTag(tag === t ? '' : t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="cards">
          {hit.map((l) => (
            <article className="card" key={l.id} data-lesson={l.id}>
              <div className="card-meta-line">
                <span className="card-no mono-num">{l.no}</span>
                <span aria-hidden="true">·</span>
                <span>{l.book}</span>
                <span aria-hidden="true">·</span>
                <span>{l.minutes} 分钟</span>
              </div>
              <h3>{l.title}</h3>
              <p className="card-sub">{l.sub}</p>
              <p className="card-tags-line">{l.tags.slice(0, 5).join(' · ')}</p>
              <div className="card-foot">
                <span>{l.sections.join(' / ')}</span>
                <M3Button
                  act="open-lesson"
                  variant="filled"
                  theme={theme}
                  onClick={() => {
                    location.hash = `#/lesson/${l.id}`;
                  }}
                >
                  进入课件
                </M3Button>
              </div>
            </article>
          ))}
          {!hit.length && <p className="empty">没有匹配的课时，请换个关键词或清除筛选。</p>}
        </div>
      </section>
    </main>
  );
};
