import { half, type Slot } from '../../../shared/slots';
import { createEnhancedCard } from './cards';
import { GameState } from './gameState';
import { learner, type TurnEvent, type TurnPayload } from './lessons';

export interface TutorialChoice {
    event: TurnEvent;
    data: TurnPayload;
}

export interface TutorialStep {
    act: number;
    key: string;
    zh: string;
    en: string;
    choices: TutorialChoice[];
}

export function startTutorial(): GameState {
    const game = new GameState(2);
    game.addPlayer(learner, '', 'You', true);
    game.addPlayer('rival', '', 'Rowan');
    game.startingPlayerId = learner;
    const card = (id: number) => createEnhancedCard(id)!;
    game.players.get(learner)!.hand = [90, 124, 24, 89, 103, 131].map(card);
    game.players.get('rival')!.hand = [23, 70, 110, 33, 34, 87].map(card);
    // Short teaching deck. Each row before winter has eleven cards. No cards
    // are injected between acts, even on the two different scoring paths.
    game.deck = [
        72, 144, 139, 86, 114, 128, 129, 135, 101, 102, 73,
        134, 25, 79, 130, 71, 84, 112, 132, 106, 140, 109,
        67, 138, 68, 94, 43, 69, 91, 92, 93, 95, 96, 97, 98, 99
    ].map(card);
    return game;
}

function play(cardId: number, targetTreeIndex?: number, targetSlot?: Slot, costCardIds: number[] = []): TutorialChoice {
    return {
        event: 'play_card',
        data: { cardId, targetTreeIndex, targetSlot, speciesIndex: targetSlot ? half(targetSlot) : 0, costCardIds }
    };
}

function sapling(cardId: number): TutorialChoice {
    return { event: 'play_card', data: { cardId, asSapling: true } };
}

function draw(cardId?: number): TutorialChoice {
    return { event: 'draw_card', data: cardId ? { source: 'clearing', cardId } : { source: 'deck' } };
}

function resolve(data: TurnPayload): TutorialChoice {
    return { event: 'resolve_pending_action', data };
}

// Each act advances on real turns. For decisions inside a turn, the live
// pending action identifies the exact substep after undo or snapshot restore.
export function tutorialStep(game: GameState): TutorialStep {
    const turn = game.turnNumber;
    const act = turn < 6 ? 1 : turn < 10 ? 2 : turn < 24 ? 3 : turn < 27 ? 4 : 5;
    const step = (key: string, zh: string, en: string, ...choices: TutorialChoice[]): TutorialStep =>
        ({ act, key, zh, en, choices });
    if (game.gameEnded) return step('done', '第三场冬雪，查看双方得分。', 'Third winter! Compare both scores.');

    const pending = game.pendingAction;
    const has = (id: number) => game.players.get(learner)!.hand.some(c => c.cardId === id);
    const effect = resolve({ useEffect: true });
    if (pending?.kind === 'triggeredDraws') {
        const key = turn === 16 ? 'foxTrigger' : turn === 22 ? 'bearTrigger' : 'hareTrigger';
        return step(key, '爪印触发毒蝇伞。选它多抽一张。', 'A paw triggered Fly Agaric. Choose it to draw one.',
            resolve({ choiceId: pending.triggers[0].id }));
    }
    if (pending?.kind === 'chooseCardEffectAndBonus') {
        switch (turn) {
            case 0: return step('birchEffect', '种树翻开一张空地牌。再用白桦的效果抽一张。', 'Planting revealed a card. Use Birch to draw one more.', effect);
            case 1: return step('rivalBirchEffect', '对手也用白桦抽一张。', 'Rowan draws with Birch too.', effect);
            case 7: return step('rivalFoxEffect', '对手有一只野兔，赤狐让对手抽一张。', 'One hare lets Rowan draw one with Red Fox.', effect);
            case 8: return step('deerBonus', '两张符号都匹配。启用奖励，免费打出一只鹿。', 'Both symbols match. Use the bonus for a free deer.', resolve({ useBonus: true }));
            case 16: return step('foxEffect', '赤狐因野兔得 2 分。再用赤狐抽一张。', 'The hare earns your fox 2 points. Use the fox to draw one.', effect);
            case 18: return step('growEffect', '用白桦的效果补充手牌。', 'Draw a card with your new Birch.', effect);
            case 22: return step('bearEffect', '用棕熊将空地所有牌收入洞穴，每张得 1 分。', 'Use Brown Bear to move the entire clearing into your cave for 1 point each.', effect);
        }
    }
    if (pending?.kind === 'playFreeCard') {
        return step('freeDeer', '将欧洲狍放在树苗右侧，这次不用支付。', 'Place Roe Deer right of the sapling for free.',
            { ...play(89, 1, 'right'), event: 'play_pending_card' });
    }

    const pair = (key: string, zh: string, en: string, clearingId?: number): TutorialStep => {
        if (!pending) return step(key, zh, en, draw(clearingId));
        return game.activePlayerIndex === 1
            ? step(key + 'Second', '对手再从牌库抽一张。', 'Rowan draws again from the deck.', resolve({ choiceId: 'deck' }))
            : step(key + 'Second', '第二张从牌库抽取。', 'Draw the second card from the deck.', resolve({ choiceId: 'deck' }));
    };
    switch (turn) {
        case 0: return step('birch', '选白桦，种下第一棵树。费用为 0。', 'Plant your first Birch. It costs no cards.', play(24));
        case 1: return step('rivalBirch', '对手种下白桦，空地又多了一张牌。', 'Rowan plants a Birch, revealing another card.', play(23));
        case 2:
            if (!pending) return step('draw', '空地拿赤狐，牌库抽一张。先选哪边都可以。', 'Take the fox from the clearing and draw from the deck in either order.', draw(72), draw());
            return has(72)
                ? pair('draw', '', '')
                : step('drawSecond', '第二张选空地里的赤狐。', 'Take the fox from the clearing next.', resolve({ choiceId: 'clearing', cardIds: [72] }));
        case 3: return pair('rivalDraw', '对手拿走了空地的另一张牌。', 'Rowan takes the other revealed card.', 139);
        case 4: return step('hare', '将欧洲野兔放在白桦左侧。只有露出的半边生效。', 'Place the hare left of the Birch. Only the exposed half counts.', play(103, 0, 'left'));
        case 5: return step('rivalHare', '对手也放了一只欧洲野兔。', 'Rowan plays a hare too.', play(70, 0, 'left'));
        case 6: return step('sapling', '选苍鹰与苔藓这张牌，背面朝上种成树苗，增加四个位置。', 'Choose Goshawk / Moss and plant it face down as a sapling for four slots.', sapling(114));
        case 7: return step('rivalFox', '对手打出赤狐，两张支付牌进入空地。', 'Rowan pays two cards into the clearing for a fox.', play(110, 0, 'right', [33, 34]));
        case 8: return step('deer', '马鹿放树苗左侧。用两张带欧洲银冷杉符号的牌支付。', 'Place Red Deer left of the sapling. Pay with two Silver Fir symbols.', play(90, 1, 'left', [124, 131]));
        case 9: return pair('rivalPayment', '对手拿走了你刚支付的苍鹰。', 'Rowan takes the Goshawk you paid.', 124);
        case 10: return pair('refill', '手牌只剩两张，从牌库补充两张。', 'Two cards left. Refill with two deck draws.');
        case 11: return step('rivalSapling', '对手也种下了树苗。', 'Rowan plants a sapling too.', sapling(87));
        case 12: return step('mushroom', '将毒蝇伞放在白桦下方，保留赤狐。', 'Place Fly Agaric below Birch. Keep the fox.', play(144, 0, 'bottom', [101, 102]));
        case 13: return step('rivalCollect' + (pending ? 'Second' : ''), '对手从空地收集你的支付牌。', 'Rowan collects your payment cards.',
            pending ? resolve({ choiceId: 'clearing', cardIds: [102] }) : draw(101));
        case 14: return pair('hunt', '为赤狐准备费用，从牌库抽两张。', 'Draw twice to afford the fox.');
        case 15: return step('rivalPlant', '对手在树下种了黑莓。', 'Rowan plants Blackberries below the tree.', play(128, 0, 'bottom'));
        case 16: return step('fox', '将赤狐放在第一棵白桦右侧，与野兔配对。', 'Place Red Fox opposite the hare on your first Birch.', play(72, 0, 'right', [73, 134]));
        case 17: return step('rivalButterfly', '对手在树顶放置蝴蝶。', 'Rowan plays a butterfly at the top.', play(139, 0, 'top'));
        case 18: return step('grow', '左右位置都满了，再种一棵白桦。', 'Both trees have full sides. Plant another Birch.', play(25));
        case 19: return step('rivalBird', '对手打出了你支付的苍鹰。', 'Rowan plays the Goshawk you paid earlier.', play(124, 1, 'top', [135, 129]));
        case 20: return pair('stock', '从牌库补充手牌，为棕熊准备费用。', 'Draw from the deck to afford Brown Bear.');
        case 21: return step('rivalClear', '对手支付后空地满十张，回合结束时全部清空。', 'Rowan’s payment fills the clearing to ten. It empties at turn end.', play(101, 1, 'left', [102, 86]));
        case 22: return step('bear', '将棕熊放在第三棵树左侧，支付三张。', 'Place Brown Bear left of tree three. Pay three cards.', play(79, 2, 'left', [71, 84, 112]));
        case 23: return pair('rivalStock', '对手从牌库抽牌。', 'Rowan draws from the deck.');
        case 24: return pair('resources', '从牌库抽两张，留意冬季进度。', 'Draw two from the deck. Watch the winter count.');
        case 25: return step('rivalPig', '第一次冬季已补抽。对手放置野猪幼崽。', 'First winter replaced. Rowan plays a Squeaker.', play(106, 1, 'right'));
        case 26: return step('payment', '红腹灰雀放在第三棵树顶。支付蝴蝶可留野兔，支付野兔可留蝴蝶。', 'Place Bullfinch atop tree three. Pay the butterfly to keep the hare, or vice versa.',
            play(132, 2, 'top', [138]), play(132, 2, 'top', [109]));
        case 27: return pair('rivalContest', '对手拿走了你选的支付牌。', 'Rowan takes your chosen payment.', has(109) ? 138 : 109);
        case 28: return has(109)
            ? step('moreHares', '两场冬雪！野兔可共用左侧位置，还能给赤狐加分。', 'Two winters! Stack hares on the left to boost your fox.', play(109, 0, 'left'))
            : step('butterfly', '两场冬雪！蝴蝶放在第一棵树顶，红腹灰雀按昆虫得分。', 'Two winters! Play the butterfly atop tree one. Bullfinch scores for insects.', play(138, 0, 'top'));
        case 29: return step('rivalFireflies', '对手在树下放置萤火虫。', 'Rowan plays Fireflies below the sapling.', play(140, 1, 'bottom'));
        case 30: return pair('winter', '从牌库抽牌。第三张冬季牌会立即结束对局。', 'Draw from the deck. The third winter ends play immediately.');
        default: throw new Error('Unexpected tutorial turn');
    }
}

function sameCards(a: number[] = [], b: number[] = []): boolean {
    return a.length === b.length && a.every(id => b.includes(id));
}

export function tutorialChoiceIndex(game: GameState, event: TurnEvent, data: TurnPayload): number {
    return tutorialStep(game).choices.findIndex(choice => {
        const expected = choice.data;
        if (event !== choice.event) return false;
        if (event === 'draw_card') return expected.source === data.source && expected.cardId === data.cardId;
        if (event === 'resolve_pending_action') {
            return !data.decline && expected.choiceId === data.choiceId && sameCards(expected.cardIds, data.cardIds)
                && !!expected.useEffect === !!data.useEffect && !!expected.useBonus === !!data.useBonus;
        }
        return expected.cardId === data.cardId && !!expected.asSapling === !!data.asSapling
            && (expected.asSapling || (expected.speciesIndex ?? 0) === (data.speciesIndex ?? 0))
            && expected.targetTreeIndex === data.targetTreeIndex && expected.targetSlot === data.targetSlot
            && sameCards(expected.costCardIds, data.costCardIds);
    });
}

// Apply the canonical command so replaying a saved choice index preserves the
// same clearing order even if the player selected payment cards in reverse.
export function takeTutorialAction(game: GameState, event: TurnEvent, data: TurnPayload): boolean {
    const index = tutorialChoiceIndex(game, event, data);
    if (index < 0) return false;
    const command = tutorialStep(game).choices[index].data;
    const player = Array.from(game.players.keys())[game.activePlayerIndex];
    if (event === 'draw_card') {
        game.playerDrawsTwo(player, command.source, command.cardId);
    } else if (event === 'resolve_pending_action') {
        game.resolvePendingAction(player, command.cardIds, command.decline, command.choiceId, command.useEffect, command.useBonus);
    } else if (event === 'play_pending_card') {
        game.playPendingFreeCard(player, command.cardId!, command.speciesIndex, command.targetTreeIndex, command.targetSlot);
    } else {
        game.playCard(player, command.cardId!, command.costCardIds ?? [], command.speciesIndex,
            command.targetTreeIndex, command.targetSlot, command.asSapling);
    }
    game.revision++;
    return true;
}
