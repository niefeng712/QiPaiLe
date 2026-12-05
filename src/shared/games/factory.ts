import type { GameLogic } from '../types.ts';
import { BjLogic } from './blackjack/BjLogic.ts';
import { CheckersLogic } from './checkers/CheckersLogic.ts';
import { DoudizhuLogic } from './doudizhu/DoudizhuLogic.ts';
import { FreecellLogic } from './freecell/FreecellLogic.ts';
import { GomokuLogic } from './gomoku/GomokuLogic.ts';
import { HeartsLogic } from './hearts/HeartsLogic.ts';
import { JunqiLogic } from './junqi/JunqiLogic.ts';
import { LlkLogic } from './lianliankan/LlkLogic.ts';
import { LudoLogic } from './ludo/LudoLogic.ts';
import { MahjongLogic } from './mahjong/MahjongLogic.ts';
import { MinesweeperLogic } from './minesweeper/MinesweeperLogic.ts';
import { NiuniuLogic } from './niuniu/NiuniuLogic.ts';
import { PdkLogic } from './paodekuai/PdkLogic.ts';
import { SolitaireLogic } from './solitaire/SolitaireLogic.ts';
import { SpiderLogic } from './spider/SpiderLogic.ts';
import { TexasLogic } from './texas/TexasLogic.ts';
import { Jx27KingLogic } from './tuolaji/Jx27KingLogic.ts';
import { TuolajiLogic } from './tuolaji/TuolajiLogic.ts';
import { XiangqiLogic } from './xiangqi/XiangqiLogic.ts';
import { ZjhLogic } from './zhajinhua/ZjhLogic.ts';

export function createGameLogic(gameId: string): GameLogic | null {
  switch (gameId) {
    case 'doudizhu':
    case 'doudizhu4':
      return new DoudizhuLogic();
    case 'tuolaji':
    case 'wintractor':
      return new TuolajiLogic();
    case 'jx27king':
      return new Jx27KingLogic();
    case 'paodekuai':
      return new PdkLogic();
    case 'zhajinhua':
      return new ZjhLogic();
    case 'blackjack':
      return new BjLogic();
    case 'texas':
      return new TexasLogic();
    case 'niuniu':
      return new NiuniuLogic();
    case 'xuezhan':
    case 'tuidao':
    case 'dazhong':
    case 'jiangxi':
    case 'fuzhou':
    case 'ganzhou':
      return new MahjongLogic();
    case 'solitaire':
      return new SolitaireLogic();
    case 'spider':
      return new SpiderLogic();
    case 'freecell':
      return new FreecellLogic();
    case 'minesweeper':
      return new MinesweeperLogic();
    case 'hearts':
      return new HeartsLogic();
    case 'gomoku':
      return new GomokuLogic();
    case 'xiangqi':
      return new XiangqiLogic();
    case 'checkers':
      return new CheckersLogic();
    case 'junqi':
    case 'junqi2':
      return new JunqiLogic();
    case 'ludo':
      return new LudoLogic();
    case 'lianliankan':
      return new LlkLogic();
    default:
      return null;
  }
}
