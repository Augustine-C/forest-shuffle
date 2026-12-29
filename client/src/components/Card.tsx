import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { EnhancedCard, SpeciesData, TreeSymbol } from '../../../shared/types';
import { half, type Slot } from '../../../shared/slots';
import { getCardArtwork } from './cardArtwork';
import { useI18n } from '../i18n';
import { translateCardTag, translateCardText, speciesLabel, translateTreeSymbol } from '../data/cardTranslations.zh-CN';
import CardDetails, { InspectionArt } from './CardDetails';
import GameIcon from './GameIcon';
import { iconForTag, iconForTreeSymbol } from './gameIconData';

const cardDescriptionDelayMs = 600;
const cardDescriptionLeaveDelayMs = 120;
const tooltipWidthPx = 260;
const tooltipViewportPaddingPx = 12;
const tooltipCardGapPx = 10;

interface CardProps {
    card: EnhancedCard;
    isSelected?: boolean;
    isCostSelected?: boolean;
    selectedSpeciesIndex?: number;
    onClick?: () => void;
    onLift?: (card: EnhancedCard, event: React.PointerEvent<HTMLDivElement>) => void;
    sortable?: boolean;
    preview?: boolean;
    slot?: Slot;
}

interface TooltipProps {
    slot?: Slot;
    artwork?: ReturnType<typeof getCardArtwork>;
    species: { name: string; speciesData: SpeciesData; treeSymbol?: TreeSymbol };
    cardId: number;
    deck: string;
    anchorRect: DOMRect | null;
    onMouseEnter: () => void;
    onMouseLeave: () => void;
}

interface TooltipPosition {
    placement: 'above' | 'below';
    top: number;
}

function TooltipPortal({ slot, species, cardId, deck, anchorRect, artwork, onMouseEnter, onMouseLeave }: TooltipProps) {
    const { language, t } = useI18n();
    const tooltipRef = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState<TooltipPosition | null>(null);
    const localize = (text: string, kind: 'effect' | 'bonus' | 'points') =>
        language === 'zh-CN' ? translateCardText(text, kind) : text;

    const idealLeft = anchorRect ? anchorRect.left + (anchorRect.width / 2) : 0;
    const width = Math.min(artwork ? 404 : tooltipWidthPx, window.innerWidth - 2 * tooltipViewportPaddingPx);
    const minimumLeft = (width / 2) + tooltipViewportPaddingPx;
    const maximumLeft = Math.max(
        minimumLeft,
        window.innerWidth - (width / 2) - tooltipViewportPaddingPx
    );
    const left = Math.min(Math.max(idealLeft, minimumLeft), maximumLeft);

    useLayoutEffect(() => {
        if (!anchorRect || !tooltipRef.current) return;

        const tooltipHeight = Math.min(
            tooltipRef.current.getBoundingClientRect().height,
            window.innerHeight - (tooltipViewportPaddingPx * 2)
        );
        const spaceAbove = anchorRect.top - tooltipCardGapPx - tooltipViewportPaddingPx;
        const spaceBelow = window.innerHeight - anchorRect.bottom - tooltipCardGapPx - tooltipViewportPaddingPx;
        const placeAbove = tooltipHeight <= spaceAbove || spaceAbove >= spaceBelow;
        const preferredTop = placeAbove
            ? anchorRect.top - tooltipCardGapPx - tooltipHeight
            : anchorRect.bottom + tooltipCardGapPx;
        const maximumTop = Math.max(
            tooltipViewportPaddingPx,
            window.innerHeight - tooltipViewportPaddingPx - tooltipHeight
        );

        setPosition({
            placement: placeAbove ? 'above' : 'below',
            top: Math.min(Math.max(preferredTop, tooltipViewportPaddingPx), maximumTop),
        });
    }, [anchorRect, cardId, deck, language, species]);

    if (!anchorRect) return null;

    const style: React.CSSProperties = {
        position: 'fixed',
        width,
        top: `${position?.top ?? tooltipViewportPaddingPx}px`,
        left: `${left}px`,
        transform: 'translateX(-50%)',
        zIndex: 9999,
    };

    return createPortal(
        <div
            ref={tooltipRef}
            className={`details-tooltip ${artwork ? 'dock-preview' : ''} ${position ? `placement-${position.placement} is-visible` : ''}`}
            style={style}
            role="tooltip"
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
        >
            {artwork && <InspectionArt className="preview-art" artwork={artwork} slot={slot} />}
            <div className="tooltip-copy">
                <div className="tooltip-header">
                    {speciesLabel(species.name, language === 'zh-CN')} <span className="tooltip-id">#{cardId}</span>
                </div>
                <div className="tooltip-meta">
                    <span className="tooltip-cost">{t('cost')}: {species.speciesData.cost}</span>
                    <span className="tooltip-deck">{t('deck')}: {deck === 'basic' ? t('baseGame') : deck === 'alpine' ? t('alpine') : t('edge')}</span>
                </div>
                <div className="tooltip-tags">
                    {species.speciesData.tags.map(tag => (
                        <span key={tag} className={`tag tag-${tag.toLowerCase().replace(/\|(?!\s)/g, '-').replace(/\s+/g, '-')}`}>
                            <GameIcon name={iconForTag(tag)} />
                            {language === 'zh-CN' ? translateCardTag(tag) : tag}
                        </span>
                    ))}
                </div>
                {species.treeSymbol && (
                    <div className="tooltip-symbol">
                        <GameIcon name={iconForTreeSymbol(species.treeSymbol)} />
                        {t('symbol')}: {language === 'zh-CN' ? translateTreeSymbol(species.treeSymbol) : species.treeSymbol}
                    </div>
                )}
                {species.speciesData.effect && (
                    <div className="tooltip-effect">
                        <strong>{t('effect')}:</strong> {localize(species.speciesData.effect, 'effect')}
                    </div>
                )}
                {species.speciesData.bonus && (
                    <div className="tooltip-bonus">
                        <strong>{t('bonus')}:</strong> {localize(species.speciesData.bonus, 'bonus')}
                    </div>
                )}
                {species.speciesData.points && (
                    <div className="tooltip-points">
                        <GameIcon name="points" />
                        <span><strong>{t('points')}:</strong> {localize(species.speciesData.points, 'points')}</span>
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
}

export default function Card({ card, isSelected, isCostSelected, selectedSpeciesIndex, onClick, onLift, slot, preview, sortable }: CardProps) {
    const { language, t } = useI18n();
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
    const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
    const cardRef = useRef<HTMLDivElement>(null);
    const [reading, setReading] = useState<number>();
    const inspect = (index: number) => {
        hideDescription();
        clearDescriptionTimer();
        // A long press can open the dialog before the browser gives the card focus.
        cardRef.current?.focus({ preventScroll: true });
        setReading(slot ? half(slot) : index);
    };
    // Remember a hand sort from pointer-down, even before the drag threshold.
    // A seat change must never turn that same press into a play.
    const press = useRef<{ x: number; y: number; id: number; sort?: CardProps['onLift'] } | null>(null);
    const suppressTap = useRef(false);
    const descriptionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const descriptionLeaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearDescriptionTimer = () => {
        if (descriptionTimerRef.current) {
            clearTimeout(descriptionTimerRef.current);
            descriptionTimerRef.current = null;
        }
    };

    const clearDescriptionLeaveTimer = () => {
        if (descriptionLeaveTimerRef.current) {
            clearTimeout(descriptionLeaveTimerRef.current);
            descriptionLeaveTimerRef.current = null;
        }
    };

    const hideDescription = () => {
        setHoveredIndex(null);
        setAnchorRect(null);
    };

    useEffect(() => () => {
        clearDescriptionTimer();
        clearDescriptionLeaveTimer();
    }, []);

    const describe = (index: number, target: HTMLElement, touch = false) => {
        clearDescriptionTimer();
        clearDescriptionLeaveTimer();
        setHoveredIndex(null);
        descriptionTimerRef.current = setTimeout(() => {
            if (touch) {
                suppressTap.current = true;
                inspect(index);
                return;
            }
            const bounds = target.getBoundingClientRect();
            // Keep both rows visible even when inspecting the lower row.
            const dock = preview && cardRef.current?.closest('.hud-dock');
            const top = dock ? dock.getBoundingClientRect().top : bounds.top;
            setAnchorRect(new DOMRect(bounds.left, top, bounds.width, bounds.bottom - top));
            setHoveredIndex(index);
            descriptionTimerRef.current = null;
        }, touch ? 420 : preview ? 330 : cardDescriptionDelayMs);
    };

    const endPress = () => {
        if (!press.current) return;
        press.current = null;
        clearDescriptionTimer();
        hideDescription();
    };

    const handleMouseLeave = () => {
        clearDescriptionTimer();
        clearDescriptionLeaveTimer();
        descriptionLeaveTimerRef.current = setTimeout(() => {
            hideDescription();
            descriptionLeaveTimerRef.current = null;
        }, cardDescriptionLeaveDelayMs);
    };

    const artworkStyle = getCardArtwork(card);
    const classNames = [
        'card',
        artworkStyle ? 'has-card-art' : '',
        isSelected ? 'selected' : '',
        isCostSelected ? 'cost-selected' : '',
        `orientation-${card.orientation}`,
        card.isWinterCard ? 'winter-card' : '',
        slot ? `in-slot slot-${slot}` : ''
    ].join(' ');

    const visibleSpecies = slot ? [card.species[half(slot)]] : card.species;
    const forceSelectedIdx = slot ? 0 : selectedSpeciesIndex;
    const label = visibleSpecies.map(species => speciesLabel(species.name, language === 'zh-CN')).join(' / ');
    const inspectHint = language === 'zh-CN' ? '按 I 或长按查看卡牌' : 'Press I or hold to inspect';

    return <>
        <div
            className={classNames}
            data-card-id={card.cardId}
            data-liftable={onLift ? true : undefined}
            aria-keyshortcuts={sortable ? 'i Shift+ArrowLeft Shift+ArrowRight' : preview ? 'i' : undefined}
            aria-description={sortable ? (language === 'zh-CN' ? '拖动或按 Shift 加左右方向键整理手牌' : 'Drag or press Shift and the left or right arrow to reorder')
                : preview && onClick ? inspectHint : undefined}
            aria-haspopup={preview && !onClick ? 'dialog' : undefined}
            onClick={(onClick || preview) ? event => {
                if (suppressTap.current && event.detail !== 0) return;
                clearDescriptionTimer();
                hideDescription();
                if (onClick) onClick();
                else {
                    const half = (event.target as HTMLElement).closest('.species-half');
                    inspect(half?.previousElementSibling ? 1 : 0);
                }
            } : undefined}
            onPointerDown={event => {
                suppressTap.current = false;
                if (event.pointerType === 'mouse') {
                    clearDescriptionTimer();
                    hideDescription();
                }
                if (onLift && event.button === 0 && event.isPrimary) {
                    press.current = { x: event.clientX, y: event.clientY, id: event.pointerId, sort: sortable ? onLift : undefined };
                    // A captured click targets its capture owner. Keep the pressed
                    // species half as owner so a short tap still reads that face.
                    const face = sortable && (event.target as Element).closest('.species-half');
                    (face || event.currentTarget).setPointerCapture(event.pointerId);
                }
            }}
            onPointerMove={event => {
                const start = press.current;
                if (start?.id === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) {
                    const canLift = !suppressTap.current && (event.buttons & 1);
                    suppressTap.current = true;
                    endPress();
                    if (canLift) (start.sort ?? onLift)?.(card, event);
                }
            }}
            onLostPointerCapture={event => {
                if (event.pointerId === press.current?.id) endPress();
            }}
            onPointerUp={() => {
                if (press.current?.sort && !sortable) suppressTap.current = true;
                endPress();
            }}
            onPointerCancel={endPress}
            onContextMenu={preview ? event => {
                event.preventDefault();
                if (!press.current && event.button === 2) {
                    const half = (event.target as HTMLElement).closest('.species-half');
                    inspect(half?.previousElementSibling ? 1 : 0);
                }
            } : undefined}
            ref={cardRef}
            style={slot ? undefined : artworkStyle}
            role={onClick || preview ? 'button' : undefined}
            aria-pressed={onClick && preview && (isSelected !== undefined || isCostSelected !== undefined) ? Boolean(isSelected || isCostSelected) : undefined}
            tabIndex={onClick || preview ? 0 : undefined}
            onKeyDown={onClick || preview ? (event) => {
                if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing) return;
                if (preview && event.key.toLowerCase() === 'i') {
                    event.preventDefault();
                    inspect(selectedSpeciesIndex ?? 0);
                    return;
                }
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    if (!event.repeat) { if (onClick) onClick(); else inspect(0); }
                }
            } : undefined}
            aria-label={(preview && !onClick ? (language === 'zh-CN' ? '查看 ' : 'Inspect ') : '') + (label || `${t('winterCard')} ${card.cardId}`)}
        >
            {slot && artworkStyle && <div className="slot-art" style={artworkStyle} aria-hidden="true" />}
            {!artworkStyle && !slot && <div className="card-id">#{card.cardId}</div>}
            <div className="card-inner">
                {visibleSpecies.map((s, idx) => (
                    <div
                        key={idx}
                        className={`species-half ${forceSelectedIdx === idx ? 'species-selected' : ''}`}
                        onPointerEnter={event => {
                            if (event.pointerType === 'mouse' && !event.buttons && matchMedia('(any-hover: hover)').matches) {
                                describe(idx, event.currentTarget);
                            }
                        }}
                        onPointerLeave={event => {
                            if (event.pointerType === 'mouse') handleMouseLeave();
                        }}
                        onPointerDown={event => {
                            if (!preview || event.pointerType === 'mouse' || !event.isPrimary) return;
                            press.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
                            describe(idx, event.currentTarget, true);
                        }}
                    >
                        {!artworkStyle && (
                            <div className="protrusion-info">
                                <div className="card-header">
                                    <span className="name">{speciesLabel(s.name, language === 'zh-CN')}</span>
                                    <span className="cost">{s.speciesData.cost}</span>
                                </div>
                                {s.treeSymbol && (
                                    <div className="tree-symbol">
                                        <GameIcon name={iconForTreeSymbol(s.treeSymbol)} />
                                        {language === 'zh-CN' ? translateTreeSymbol(s.treeSymbol) : s.treeSymbol}
                                    </div>
                                )}
                            </div>
                        )}

                        {hoveredIndex === idx && (
                            <TooltipPortal
                                slot={slot}
                                species={s}
                                artwork={preview ? artworkStyle : undefined}
                                cardId={card.cardId}
                                deck={card.deck}
                                anchorRect={anchorRect}
                                onMouseEnter={clearDescriptionLeaveTimer}
                                onMouseLeave={handleMouseLeave}
                            />
                        )}
                    </div>
                ))}
            </div>
        </div>
        {reading !== undefined && createPortal(
            <CardDetails slot={slot} card={card} side={reading} close={() => setReading(undefined)} />, document.body
        )}
    </>;
}
