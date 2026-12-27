import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import type { Language } from '../i18n';
import { HudIcon } from './forest/ForestHud';
import { IllustratedExample, IllustrationCard, TreeKey } from './RulesExamples';
import englishRules from '../../../help/game-rules/rules.md?raw';
import chineseRules from '../../../help/game-rules/rules.zh-CN.md?raw';
import { buildBook, exampleCards, lessons, type Chapter, type Lesson } from './rulesBook';
import './RulesPage.css';

const books = { en: buildBook('en', englishRules), 'zh-CN': buildBook('zh-CN', chineseRules) };
const examples = Object.keys(exampleCards) as Lesson[];
type RulesLanguage = Language;

export type RulesContext = 'overview' | 'setup' | 'turn' | Lesson | 'effects';

interface RulesPageProps {
  context?: RulesContext;
  returnLabel: string;
  onClose: () => void;
}

interface RulesTable {
  headers: string[];
  rows: string[][];
  nextIndex: number;
}

const inlineToken = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;

function renderInline(text: string, onSelectLanguage: (language: RulesLanguage) => void): ReactNode[] {
  return text.split(inlineToken).filter(Boolean).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const [, label, href] = link;
      if (href === 'rules.md' || href === 'rules.zh-CN.md') {
        const language = href === 'rules.md' ? 'en' : 'zh-CN';
        return (
          <button key={index} type="button" className="rules-inline-link" onClick={() => onSelectLanguage(language)}>
            {label}
          </button>
        );
      }
      return <span key={index} className="rules-reference-link">{label}</span>;
    }
    return part;
  });
}

function readTable(lines: string[], startIndex: number): RulesTable {
  const tableLines: string[][] = [];
  let index = startIndex;
  while (index < lines.length && /^\s*\|/.test(lines[index])) {
    tableLines.push(lines[index].trim().slice(1, -1).split('|').map(cell => cell.trim()));
    index += 1;
  }
  return {
    headers: tableLines[0] ?? [],
    rows: tableLines.slice(2),
    nextIndex: index
  };
}

function RulesDocument({ markdown, onSelectLanguage }: {
  markdown: string;
  onSelectLanguage: (language: RulesLanguage) => void;
}) {
  const lines = markdown.split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const blockKey = `heading-${index}`;
      const level = heading[1].length;
      const content = renderInline(heading[2], onSelectLanguage);
      if (level === 1) blocks.push(<h1 key={blockKey}>{content}</h1>);
      if (level === 2) blocks.push(<h2 key={blockKey}>{content}</h2>);
      if (level === 3) blocks.push(<h3 key={blockKey}>{content}</h3>);
      if (level === 4) blocks.push(<h4 key={blockKey}>{content}</h4>);
      index += 1;
      continue;
    }

    if (line.startsWith('>')) {
      const blockKey = `quote-${index}`;
      const quoteLines: string[] = [];
      while (index < lines.length && lines[index].startsWith('>')) {
        const quote = lines[index].replace(/^>\s?/, '').trim();
        if (quote) quoteLines.push(quote);
        index += 1;
      }
      blocks.push(
        <aside key={blockKey} className="rules-note">
          {quoteLines.map((quote, quoteIndex) => (
            <p key={quoteIndex}>{renderInline(quote, onSelectLanguage)}</p>
          ))}
        </aside>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const blockKey = `ordered-${index}`;
      const items: Array<{ text: string; table?: RulesTable }> = [];
      while (index < lines.length) {
        const item = lines[index].match(/^\d+\.\s+(.+)$/);
        if (!item) break;
        const entry: { text: string; table?: RulesTable } = { text: item[1] };
        index += 1;
        while (index < lines.length && !lines[index].trim()) index += 1;
        if (index < lines.length && /^\s*\|/.test(lines[index])) {
          entry.table = readTable(lines, index);
          index = entry.table.nextIndex;
          while (index < lines.length && !lines[index].trim()) index += 1;
        }
        items.push(entry);
      }
      blocks.push(
        <ol key={blockKey} className="rules-steps">
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>
              {renderInline(item.text, onSelectLanguage)}
              {item.table && <RulesTableView table={item.table} />}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    if (line.startsWith('- ')) {
      const blockKey = `unordered-${index}`;
      const items: string[] = [];
      while (index < lines.length && lines[index].startsWith('- ')) {
        items.push(lines[index].slice(2));
        index += 1;
      }
      blocks.push(
        <ul key={blockKey}>{items.map((item, itemIndex) => (
          <li key={itemIndex}>{renderInline(item, onSelectLanguage)}</li>
        ))}</ul>
      );
      continue;
    }

    if (/^\s*\|/.test(line)) {
      const blockKey = `table-${index}`;
      const table = readTable(lines, index);
      blocks.push(<RulesTableView key={blockKey} table={table} />);
      index = table.nextIndex;
      continue;
    }

    const blockKey = `paragraph-${index}`;
    const paragraph: string[] = [];
    while (index < lines.length && lines[index].trim() &&
      !/^(#{1,4})\s+/.test(lines[index]) &&
      !lines[index].startsWith('>') &&
      !lines[index].startsWith('- ') &&
      !/^\d+\.\s+/.test(lines[index]) &&
      !/^\s*\|/.test(lines[index])) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push(<p key={blockKey}>{renderInline(paragraph.join(' '), onSelectLanguage)}</p>);
  }

  return <article className="rules-document">{blocks}</article>;
}

function RulesTableView({ table }: { table: RulesTable }) {
  return (
    <div className="rules-table-scroll">
      <table>
        <thead><tr>{table.headers.map(header => <th key={header}>{header}</th>)}</tr></thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function RulesPage({ returnLabel, onClose, context }: RulesPageProps) {
  const { language, setLanguage, t } = useI18n();
  const zh = language === 'zh-CN';
  const dialog = useRef<HTMLDialogElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const [chapter, setChapter] = useState<Chapter>(context === 'turn' ? 'draw' : context ?? 'overview');
  const [search, setSearch] = useState('');
  const [selectedTerm, setSelectedTerm] = useState('');
  const { pages, notes } = books[language];
  const current = pages.findIndex(page => page.id === chapter);
  const page = pages[current];
  const query = search.trim().toLowerCase();
  const matches = query ? pages.filter(item => item.text.toLowerCase().includes(query)) : [];
  const find = zh ? '搜索规则' : 'Search rules';
  const contents = zh ? '章节目录' : 'Contents';

  useLayoutEffect(() => {
    const node = dialog.current!;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    node.showModal();
    return () => {
      node.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useLayoutEffect(() => {
    const panel = reader.current!;
    panel.scrollTop = 0;
    if (!selectedTerm) return;
    const hit = Array.from(panel.querySelectorAll('p,li,figcaption,h2,h3,h4,td,th'))
      .find(element => element.textContent.toLowerCase().includes(selectedTerm));
    if (!hit) return;
    const notes = hit.closest('details');
    if (notes) notes.open = true;
    hit.classList.add('rules-match');
    hit.scrollIntoView({ block: 'nearest' });
    return () => hit.classList.remove('rules-match');
  }, [chapter, selectedTerm, language, query]);

  const open = (id: Chapter, term = '') => {
    setChapter(id);
    setSelectedTerm(term);
    setSearch('');
    reader.current?.focus({ preventScroll: true });
    if (reader.current) reader.current.scrollTop = 0;
  };
  const changeLanguage = (next: Language) => {
    setLanguage(next);
    setSearch('');
    setSelectedTerm('');
  };
  const number = (i: number) => String(i + 1).padStart(2, '0');

  return (
    <dialog ref={dialog} className="rules-overlay" aria-label={t('rulesDialog')} onCancel={onClose}
      onKeyDown={event => event.stopPropagation()}>
      <main className="rules-page" lang={language}>
        <header className="rules-toolbar">
          <button type="button" className="rules-back" onClick={onClose}><HudIcon name="back" />{returnLabel}</button>
          <label className="rules-search">
            <HudIcon name="search" />
            <input type="search" placeholder={find} aria-label={find} value={search}
              onChange={event => { setSearch(event.target.value); setSelectedTerm(''); }}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing && matches.length) open(matches[0].id, query);
              }} />
          </label>
          <div className="rules-language" role="group" aria-label={t('rulesLanguage')}>
            <button type="button" aria-pressed={!zh} onClick={() => changeLanguage('en')}>English</button>
            <button type="button" aria-pressed={zh} onClick={() => changeLanguage('zh-CN')}>中文</button>
          </div>
          <label className="rules-jump">
            <HudIcon name="menu" />{zh ? '目录' : 'Index'}
            <select aria-label={contents} value={query ? '' : chapter}
              onChange={event => open(event.target.value as Chapter)}>
              <option disabled value="">{contents}</option>
              {pages.map((item, index) => <option key={item.id} value={item.id}>{number(index)} · {item.title}</option>)}
            </select>
          </label>
        </header>

        <nav className="rules-index" aria-label={contents}>
          <h2><HudIcon name="forest" />{contents}</h2>
          {pages.map((item, index) => <button key={item.id} aria-current={!query && item.id === chapter ? 'page' : undefined}
            onClick={() => open(item.id)}>
            <span>{number(index)}</span>{item.title}
          </button>)}
        </nav>

        <div ref={reader} className="rules-reader" tabIndex={-1} role="region"
          aria-label={query ? find : page.title}>
          <div className="rules-cover">
            <span>{query ? find : 'Forest Shuffle'} · {query ? matches.length : number(current)}</span>
            <h1>{query ? (zh ? '搜索结果' : 'Search results') : chapter === 'overview' ? (zh ? '游戏规则' : 'Rulebook') : page.title}</h1>
          </div>
          {query ? <section className="rules-results">
            <p role="status">{zh ? `找到 ${matches.length} 个相关章节` : `${matches.length} matching chapters`}</p>
            {matches.map(item => {
              const at = item.text.toLowerCase().indexOf(query);
              const end = at + query.length;
              return <button key={item.id} onClick={() => open(item.id, query)}>
                <strong>{item.title}</strong>
                <span>{at > 36 && '…'}{item.text.slice(Math.max(0, at - 36), at)}
                  <mark>{item.text.slice(at, end)}</mark>{item.text.slice(end, end + 58)}{item.text.length > end + 58 && '…'}
                </span>
              </button>;
            })}
            <button className="rules-clear" onClick={() => open(chapter)}>{zh ? '清除搜索' : 'Clear search'}</button>
          </section> : <div className="rules-paper">
            {page.lesson && <IllustratedExample lesson={page.lesson} zh={zh} />}
            {chapter === 'symbols' && <TreeKey zh={zh} />}
            <RulesDocument markdown={page.markdown} onSelectLanguage={changeLanguage} />
            {chapter === 'overview' && <>
              <h2>{zh ? '图解速查' : 'Illustrated examples'}</h2>
              <div className="rules-shortcuts">
                {examples.map(lesson => <button key={lesson} onClick={() => open(lesson)}>
                  <IllustrationCard id={exampleCards[lesson].card} />
                  {lessons[lesson][language][0]}
                </button>)}
              </div>
              <details className="rules-notes">
                <summary>{zh ? '版本与参考资料' : 'Edition and references'}</summary>
                <RulesDocument markdown={notes} onSelectLanguage={changeLanguage} />
              </details>
            </>}
            <footer className="rules-pager">
              {current > 0 && <button onClick={() => open(pages[current - 1].id)}>
                <HudIcon name="back" />{zh ? '上一章' : 'Previous'}
              </button>}
              {current < pages.length - 1 && <button className="rules-next" onClick={() => open(pages[current + 1].id)}>
                {pages[current + 1].title}<HudIcon name="back" />
              </button>}
            </footer>
          </div>}
        </div>
      </main>
    </dialog>
  );
}
