import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CardOrientation, DeckType, EnhancedCard } from '../../../shared/types';
import { cardCatalog } from '../data/cardCatalog';
import { getCardArtwork } from './cardArtwork';
import { useI18n } from '../i18n';
import { entryFor, entryName, groupLabel, groups } from '../guide/entries';
import type { RulesContext } from './RulesPage';
import CardNotes from '../guide/CardNotes';
import './CardGallery.css';

const Viewer = lazy(() => import('../guide/Viewer'));
const narrow = matchMedia('(max-width: 900px)');
function subscribe(listener: () => void) {
  narrow.addEventListener('change', listener);
  return () => narrow.removeEventListener('change', listener);
}

type Choice = { card: EnhancedCard; side: number };

function linkedCard(): Choice | undefined {
  const params = new URLSearchParams(location.search);
  const card = cardCatalog.find(item => item.cardId === Number(params.get('card')));
  if (card) return { card, side: card.isSplitCard && params.get('side') === '1' ? 1 : 0 };
}

function artworkKey(card: EnhancedCard) {
  return card.orientation === 'Tree' || card.isWinterCard
    ? card.deck + ':' + (card.species[0]?.name ?? 'winter') : card.cardId;
}

// Lead with a mix of tree, animal and plant cards before the numbered collection.
const featured = [72, 10, 122, 81, 157, 179, 220, 117];
const collection = [...cardCatalog].sort((a, b) =>
  (featured.indexOf(a.cardId) + 1 || 99) - (featured.indexOf(b.cardId) + 1 || 99));

interface GalleryProps {
  onBack: () => void;
  onOpenRules: (context: RulesContext) => void;
}

function Inspector({ selected: { card, side }, onPick, onClose, onOpenRules }: {
  onOpenRules: GalleryProps['onOpenRules'];
  selected: Choice; onPick: (choice: Choice) => void; onClose: () => void;
}) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const entries = card.species.map(part => entryFor(part.name));
  const current = entries[side];
  const deck = card.deck === 'basic' ? t('baseGame') : t(card.deck);
  const labels = card.orientation === 'hCard' ? (zh ? ['左', '右'] : ['Left', 'Right']) : (zh ? ['上', '下'] : ['Top', 'Bottom']);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => { container.current?.scrollTo(0, 0); }, [card]);
  return <div className="gallery-inspector" ref={container}>
    <header>
      <div>
        <small>{t('cardNumber', { number: card.cardId })} · {deck}</small>
        <h2>{current ? entryName(current, zh) : t('winterCard')}</h2>
      </div>
      <button aria-label={t('closeDetails')} onClick={onClose}>×</button>
    </header>
    {current ? <>
      {card.isSplitCard && <div className="gallery-sides" role="group" aria-label={zh ? '选择半张牌' : 'Choose a half'}>
        {entries.map((entry, index) => entry && <button key={index} aria-pressed={index === side}
          onClick={() => onPick({ card, side: index })}>{labels[index]} · {entryName(entry, zh)}</button>)}
      </div>}
      <Suspense fallback={<div className="gallery-loading" />}>
        <Viewer entry={current} compact />
      </Suspense>
      <a className="gallery-species" href={`/guide.html?card=${card.cardId}#${current.key}`}>
        {zh ? '打开物种图鉴' : 'Open field guide'} ↗
      </a>
      <CardNotes key={card.cardId + '-' + side} card={card} side={side} />
    </> : <>
      <div className="winter-plate" style={getCardArtwork(card)} />
      <p>{zh ? '冬季卡不会进入手牌。翻出第三张冬季卡时，对局立即结束，开始结算。'
        : 'Winter cards never enter your hand. When the third winter card appears, play ends immediately and scoring begins.'}</p>
    </>}
    <nav className="gallery-lessons" aria-label={t('rules')}>
      {!card.isWinterCard && <>
        <button onClick={() => onOpenRules('pay')}>{zh ? '支付图解' : 'Paying'}</button>
        <button onClick={() => onOpenRules('place')}>{zh ? '放置图解' : 'Placing'}</button>
      </>}
      <button onClick={() => onOpenRules('scoring')}>{zh ? '计分图解' : 'Scoring'}</button>
    </nav>
  </div>;
}

export default function CardGallery({ onBack, onOpenRules }: GalleryProps) {
  const { language, t } = useI18n();
  const zh = language === 'zh-CN';
  const mobile = useSyncExternalStore(subscribe, () => narrow.matches);
  const sheet = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState('');
  const [deck, setDeck] = useState('all');
  const [orientation, setOrientation] = useState('all');
  const [group, setGroup] = useState('all');
  const [selected, setSelected] = useState(linkedCard);
  const [hideDuplicates, setHideDuplicates] = useState(() => !linkedCard());
  const deckLabels: Record<DeckType, string> = { basic: t('baseGame'), alpine: t('alpine'), edge: t('edge') };
  const orientationLabels: Record<CardOrientation, string> = {
    Tree: t('trees'), hCard: t('leftRight'), vCard: t('topBottom'), wCard: t('winter')
  };

  const query = search.trim().toLowerCase().replace(/^#/, '');
  const seen = new Set<string | number>();
  const choices: Choice[] = [];
  for (const card of collection) {
    if (deck !== 'all' && deck !== card.deck) continue;
    if (orientation !== 'all' && orientation !== card.orientation) continue;
    const byNumber = String(card.cardId).includes(query);
    const side = card.species.findIndex(species => {
      const entry = entryFor(species.name);
      if (!entry || (group !== 'all' && entry.group !== group)) return false;
      return byNumber || [entry.name, entry.chinese, species.name].some(name => name.toLowerCase().includes(query));
    });
    if (side < 0 && !(card.isWinterCard && group === 'all' && (byNumber || 'winter 冬季卡'.includes(query)))) continue;
    const key = artworkKey(card);
    if (hideDuplicates && seen.has(key)) continue;
    seen.add(key);
    const featuredFox = card.cardId === featured[0] && group === 'all' && !query;
    choices.push({ card, side: featuredFox ? 1 : Math.max(side, 0) });
  }

  const active = selected ?? (!mobile ? choices[0] : undefined);
  const opened = !!selected && mobile;
  useEffect(() => {
    const dialog = sheet.current;
    if (!opened || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [opened]);

  const inspector = active && <Inspector onOpenRules={onOpenRules} selected={active} onPick={setSelected} onClose={() => setSelected(undefined)} />;
  return <main className="gallery-page">
    <header className="gallery-header">
      <button className="gallery-back" onClick={onBack}>← {t('backHome')}</button>
      <h1>{zh ? '卡牌图鉴' : 'Card gallery'}</h1>
    </header>
    <section className="gallery-controls" aria-label={t('cardFilters')} onChange={() => setSelected(undefined)}>
      <input aria-label={t('search')} type="search" placeholder={zh ? '物种或卡牌编号' : 'Name or #'}
        value={search} onChange={event => setSearch(event.target.value)} />
      <select aria-label={zh ? '物种类别' : 'Species group'} value={group} onChange={e => setGroup(e.target.value)}>
        <option value="all">{zh ? '全部物种' : mobile ? 'Group' : 'All species'}</option>
        {groups.map(item => <option value={item} key={item}>{groupLabel(item, zh)}</option>)}
      </select>
      <select aria-label={t('deck')} value={deck} onChange={e => setDeck(e.target.value)}>
        <option value="all">{mobile && !zh ? 'Deck' : t('allDecks')}</option>
        {Object.entries(deckLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <select aria-label={t('cardType')} value={orientation} onChange={e => setOrientation(e.target.value)}>
        <option value="all">{mobile && !zh ? 'Type' : t('allTypes')}</option>
        {Object.entries(orientationLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <label><input type="checkbox" checked={hideDuplicates} onChange={e => setHideDuplicates(e.target.checked)} />{mobile && !zh ? 'Hide repeats' : t('hideDuplicates')}</label>
    </section>
    <div className="gallery-layout">
      <section aria-label={t('cards')}>
        <div className="gallery-summary">
          <span aria-live="polite">{t('physicalCards', { shown: choices.length, total: cardCatalog.length })}</span>
          <button onClick={() => {
            setSearch(''); setDeck('all'); setOrientation('all'); setGroup('all'); setHideDuplicates(false); setSelected(undefined);
          }}>{zh ? '重置筛选' : 'Reset filters'}</button>
        </div>
        <div className="gallery-grid">
          {choices.map(choice => {
            const { card } = choice;
            const names = card.species.map(part => {
              const item = entryFor(part.name);
              return item ? entryName(item, zh) : part.name;
            }).join(' · ') || t('winterCard');
            return <button key={card.cardId} className="gallery-card" title={names} aria-pressed={active?.card === card}
              onClick={() => setSelected(choice)}>
              <span className="gallery-art" style={getCardArtwork(card)} />
              <span className="gallery-caption"><small>#{card.cardId}</small> {names}</span>
            </button>;
          })}
          {!choices.length && <p>{t('noCards')}</p>}
        </div>
      </section>
      {mobile ? <dialog ref={sheet} className="gallery-details" aria-label={t('cardReference')}
        onCancel={() => setSelected(undefined)} onClick={e => { if (e.target === sheet.current) setSelected(undefined); }}>{inspector}</dialog>
        : <aside className="gallery-details">{inspector}</aside>}
    </div>
  </main>;
}
