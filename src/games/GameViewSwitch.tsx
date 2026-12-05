import React from 'react';
import type { RoomData } from '../shared/types';
import { BjView, bjStatusText } from './BjView';
import { CheckersView, checkersStatusText } from './CheckersView';
import { DoudizhuView, doudizhuStatusText } from './DoudizhuView';
import { FreecellView, freecellStatusText } from './FreecellView';
import { GomokuView, gomokuStatusText } from './GomokuView';
import { HeartsView, heartsStatusText } from './HeartsView';
import { JunqiView, junqiStatusText } from './JunqiView';
import { Jx27KingView, jx27kingStatusText } from './Jx27KingView';
import { LlkView, llkStatusText } from './LlkView';
import { LudoView, ludoStatusText } from './LudoView';
import { MahjongView, mahjongStatusText } from './MahjongView';
import { MinesweeperView, minesweeperStatusText } from './MinesweeperView';
import { NiuniuView, niuniuStatusText } from './NiuniuView';
import { PdkView, pdkStatusText } from './PdkView';
import { SolitaireView, solitaireStatusText } from './SolitaireView';
import { SpiderView, spiderStatusText } from './SpiderView';
import { TexasView, texasStatusText } from './TexasView';
import { TuolajiView, tuolajiStatusText } from './TuolajiView';
import { WinTractorView } from './WinTractorView';
import { XiangqiView, xiangqiStatusText } from './XiangqiView';
import { ZjhView, zjhStatusText } from './ZjhView';

export function getStatusText(
  gameId: string,
  state: Record<string, unknown>,
  seat: number,
  names: string[],
): string {
  switch (gameId) {
    case 'gomoku':
      return gomokuStatusText(state, seat, names);
    case 'ludo':
      return ludoStatusText(state, seat, names);
    case 'doudizhu':
    case 'doudizhu4':
      return doudizhuStatusText(state, seat, names);
    case 'tuolaji':
    case 'wintractor':
      return tuolajiStatusText(state, seat, names);
    case 'jx27king':
      return jx27kingStatusText(state, seat, names);
    case 'paodekuai':
      return pdkStatusText(state, seat, names);
    case 'zhajinhua':
      return zjhStatusText(state, seat, names);
    case 'blackjack':
      return bjStatusText(state, seat, names);
    case 'texas':
      return texasStatusText(state, seat, names);
    case 'niuniu':
      return niuniuStatusText(state, seat, names);
    case 'xuezhan':
    case 'tuidao':
    case 'dazhong':
    case 'jiangxi':
    case 'fuzhou':
    case 'ganzhou':
      return mahjongStatusText(state, seat, names);
    case 'solitaire':
      return solitaireStatusText(state);
    case 'spider':
      return spiderStatusText(state);
    case 'freecell':
      return freecellStatusText(state);
    case 'minesweeper':
      return minesweeperStatusText(state);
    case 'hearts':
      return heartsStatusText(state, seat, names);
    case 'checkers':
      return checkersStatusText(state, seat, names);
    case 'xiangqi':
      return xiangqiStatusText(state, seat, names);
    case 'junqi':
    case 'junqi2':
      return junqiStatusText(state, seat, names);
    case 'lianliankan':
      return llkStatusText(state, seat, names);
    default:
      return String(state.event ?? '');
  }
}

export const GameViewSwitch: React.FC<{
  gameId: string;
  state: Record<string, unknown>;
  room: RoomData;
  mySeat: number;
  names: string[];
}> = ({ gameId, state, room, mySeat, names }) => {
  switch (gameId) {
    case 'gomoku':
      return <GomokuView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'ludo':
      return <LudoView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'doudizhu':
    case 'doudizhu4':
      return <DoudizhuView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'tuolaji':
      return <TuolajiView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'wintractor':
      return <WinTractorView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'jx27king':
      return <Jx27KingView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'paodekuai':
      return <PdkView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'zhajinhua':
      return <ZjhView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'blackjack':
      return <BjView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'texas':
      return <TexasView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'niuniu':
      return <NiuniuView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'xuezhan':
    case 'tuidao':
    case 'dazhong':
    case 'jiangxi':
    case 'fuzhou':
    case 'ganzhou':
      return <MahjongView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'solitaire':
      return <SolitaireView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'spider':
      return <SpiderView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'freecell':
      return <FreecellView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'minesweeper':
      return <MinesweeperView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'hearts':
      return <HeartsView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'checkers':
      return <CheckersView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'xiangqi':
      return <XiangqiView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'junqi':
    case 'junqi2':
      return <JunqiView state={state} room={room} mySeat={mySeat} names={names} />;
    case 'lianliankan':
      return <LlkView state={state} room={room} mySeat={mySeat} names={names} />;
    default:
      return null;
  }
};
