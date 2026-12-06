import type { GameDefinition } from './types.ts';

export const GAMES: GameDefinition[] = [
  {
    id: 'gomoku',
    name: '五子棋',
    ready: true,
    seats: 2,
    min_players: 2,
    desc: '经典 QQ 五子棋规则！15×15 棋盘，黑白轮流落子，先在横、竖、斜任意方向连成五子者胜。默认开启 QQ 标准黑棋禁手（三三、四四、长连禁手，白棋无禁手），也可切换自由无禁手模式；支持悔棋、求和、认输与落子倒计时。',
    match_desc: '默认5盘一局（可自定义1~99盘，打满按胜场决胜，也可切换过半提前胜）',
    rules: [
      {
        key: 'forbid',
        label: '禁手规则',
        default: 'on',
        options: [
          ['on', '有禁手（QQ标准 · 黑棋三三/四四/长连禁手）'],
          ['off', '无禁手（自由五子棋）'],
        ],
      },
      {
        key: 'match_mode',
        label: '胜负赛制',
        default: 'total',
        options: [
          ['total', '打满设定盘数（按总胜场决胜）'],
          ['bo', '抢胜制（先赢过半提前结束）'],
        ],
      },
      {
        key: 'first',
        label: '执黑先手',
        default: 'alternate',
        options: [
          ['alternate', '每局轮换'],
          ['seat0', '座位1执黑'],
          ['random', '随机'],
        ],
      },
      {
        key: 'timer',
        label: '落子倒计时',
        default: 'off',
        options: [
          ['off', '不限时'],
          ['30', '30秒'],
          ['60', '60秒'],
        ],
      },
    ],
  },
  {
    id: 'ludo',
    name: '飞行棋',
    ready: true,
    seats: 4,
    min_players: 2,
    desc: '经典 QQ 飞行棋玩法与棋盘！红黄蓝绿四角机场与停机坪，掷出6（或自定点数）起飞并可连掷一次，同色格自动跳跃+4格，落到虚线超级航线横跨对角并击落中途对手飞机！支持叠机防御（敌方双机叠格撞回自己基地）、连续3个6退回起点及精准/自由到达终点规则。四架飞机全部入港即胜。',
    match_desc: '默认5局一轮（可自定义1~99局，每局四架飞机全部入港即胜，累计总分决胜）',
    rules: [
      {
        key: 'takeoff',
        label: '起飞点数',
        default: '6',
        options: [
          ['6', '只有6能起飞（经典QQ）'],
          ['56', '5或6都能起飞'],
          ['246', '2、4、6都能起飞（快速）'],
        ],
      },
      {
        key: 'jump',
        label: '同色跳跃',
        default: 'on',
        options: [
          ['on', '开启（同色格前进4格）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'shortcut',
        label: '飞行航线',
        default: 'on',
        options: [
          ['on', '开启（虚线飞跃12格并击落途中敌机）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'triple6',
        label: '连续三个6',
        default: 'back',
        options: [
          ['back', '退回上一步飞机（经典QQ惩罚）'],
          ['pass', '仅取消奖励掷骰'],
        ],
      },
      {
        key: 'stack_rule',
        label: '叠机碰撞',
        default: 'block',
        options: [
          ['block', '双机叠防（踩敌方多机会被撞回基地）'],
          ['knock_all', '全部撞回（踩到一律击落）'],
        ],
      },
      {
        key: 'over',
        label: '终点规则',
        default: 'bounce',
        options: [
          ['bounce', '超出终点要回弹'],
          ['free', '超出也算到达'],
        ],
      },
    ],
  },
  {
    id: 'doudizhu',
    name: '斗地主',
    ready: true,
    seats: 3,
    min_players: 3,
    desc: '3人，一副牌。叫地主/抢地主或叫分，支持高代价反抢地主（赔付前地主补偿分+公共倍数×4），地主多拿3张底牌，一打二。可选明牌、加倍、记牌器、出牌倒计时；经典洗牌、不洗牌（炸弹多）、癞子玩法；人不够自动补电脑。',
    match_desc: '默认8盘一完整局（可自定义1~99盘，打满按累计净分决出胜者）',
    fixed: { players: '3' },
    rules: [
      {
        key: 'deal',
        label: '发牌方式',
        default: 'shuffle',
        options: [
          ['shuffle', '经典（洗牌）'],
          ['noshuffle', '不洗牌（炸弹多）'],
        ],
      },
      {
        key: 'laizi',
        label: '癞子',
        default: 'off',
        options: [
          ['off', '不用癞子'],
          ['on', '癞子玩法（随机一个点数当万能牌）'],
        ],
      },
      {
        key: 'bidmode',
        label: '叫地主方式',
        default: 'rob',
        options: [
          ['rob', '叫地主 / 抢地主（每抢×2）'],
          ['score', '叫分（1~3分）'],
        ],
      },
      {
        key: 'counter_rob',
        label: '反抢地主',
        default: 'on',
        options: [
          ['on', '开启（先赔付前地主高额补偿分+公共倍数×4反抢地主 · 默认）'],
          ['off', '关闭（仅常规叫抢）'],
        ],
      },
      {
        key: 'double',
        label: '加倍',
        default: 'on',
        options: [
          ['on', '开启（农民×2，地主可超级加倍×4）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'mingpai',
        label: '明牌',
        default: 'on',
        options: [
          ['on', '开启（明牌开始×5，地主明牌×2）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'counter',
        label: '记牌器',
        default: 'on',
        options: [
          ['on', '开启'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['15', '15秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
      {
        key: 'cap',
        label: '封顶倍数',
        default: 'none',
        options: [
          ['none', '不封顶'],
          ['16', '16倍'],
          ['32', '32倍'],
          ['64', '64倍'],
        ],
      },
    ],
  },
  {
    id: 'doudizhu4',
    name: '四人斗地主',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '经典 QQ 四人斗地主！4人两副牌（108张），每人25张，地主多拿8张底牌一打三，支持高代价反抢地主（赔付前地主高额补偿+倍数×4）。按 QQ 规则不带单张翅膀，四王天王炸最大。人不够自动补电脑。',
    match_desc: '默认8盘一完整局（可自定义1~99盘，打满按累计净分决出胜者）',
    fixed: { players: '4', laizi: 'off' },
    rules: [
      {
        key: 'deal',
        label: '发牌方式',
        default: 'shuffle',
        options: [
          ['shuffle', '经典（洗牌）'],
          ['noshuffle', '不洗牌（炸弹多）'],
        ],
      },
      {
        key: 'bidmode',
        label: '叫地主方式',
        default: 'rob',
        options: [
          ['rob', '叫地主 / 抢地主（每抢×2）'],
          ['score', '叫分（1~3分）'],
        ],
      },
      {
        key: 'counter_rob',
        label: '反抢地主',
        default: 'on',
        options: [
          ['on', '开启（赔付前地主高额补偿分+公共倍数×4反抢地主 · 默认）'],
          ['off', '关闭（仅常规叫抢）'],
        ],
      },
      {
        key: 'double',
        label: '加倍',
        default: 'on',
        options: [
          ['on', '开启（农民×2，地主可超级加倍×4）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'mingpai',
        label: '明牌',
        default: 'on',
        options: [
          ['on', '开启（明牌开始×5，地主明牌×2）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'counter',
        label: '记牌器',
        default: 'on',
        options: [
          ['on', '开启'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['15', '15秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
      {
        key: 'cap',
        label: '封顶倍数',
        default: '64',
        options: [
          ['none', '不封顶'],
          ['16', '16倍'],
          ['32', '32倍'],
          ['64', '64倍'],
        ],
      },
    ],
  },
  {
    id: 'tuolaji',
    name: '升级拖拉机',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '4人两副牌，对家一伙（座位1、3 对 座位2、4）。亮级牌定主（一对可以反主，一对王是无主），庄家拿8张底牌再扣底；跟牌要跟花色、跟对子、跟拖拉机；可以甩牌。闲家抓够80分上台，抠底翻倍；从2打起，赢了继续打3直到先打过A才算打完一局。',
    match_desc: '每局从 2 打到过 A，默认3局一轮（可自定义1~99局，累计每局胜负分决胜）',
    rules: [
      {
        key: 'match_end',
        label: '升级终点',
        default: 'A',
        options: [
          ['A', '从2打过A（标准完整局）'],
          ['10', '从2打过10（半局快速）'],
          ['6', '从2打过6（短局体验）'],
        ],
      },
      {
        key: 'throw',
        label: '甩牌',
        default: 'on',
        options: [
          ['on', '允许甩牌（甩不成要退回最小的一手）'],
          ['off', '不允许甩牌'],
        ],
      },
      {
        key: 'bottom',
        label: '抠底翻倍',
        default: 'size',
        options: [
          ['size', '按最后一手牌型（单×2、对×4、拖拉机更多）'],
          ['2', '固定×2'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '30',
        options: [
          ['30', '30秒'],
          ['20', '20秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'jx27king',
    name: '江西27王升级',
    ready: true,
    seats: 4,
    min_players: 3,
    counts: [3, 4],
    offline_seats: 3,
    desc: '江西特色2、7、王固定基本主升级（支持3人一打二叫分抢庄，或4人对家配合）。大王、小王、所有7、所有2均为固定常主（大王>小王>主7>副7>主2>副2>主花色A..3）；4人局只能用7或王对亮主/反主，2仅作基本主不能报主；两副牌（3人去掉3和4共92张，4人全108张）；从3打起（2和7不打），按胜负升战绩级数，先打过A才算打完一完整局！',
    match_desc: '每局从 3 打到过 A（2、7不打），默认3局一轮（可自定义1~99局，支持3人/4人）',
    rules: [
      {
        key: 'player_count',
        label: '游戏人数',
        default: '3',
        options: [
          ['3', '3人局（去3、4，叫分一打二）'],
          ['4', '4人局（两副全牌，对家2v2）'],
        ],
      },
      {
        key: 'match_end',
        label: '升级终点',
        default: 'A',
        options: [
          ['A', '从3打过A（2·7不打 · 标准完整局）'],
          ['10', '从3打过10（2·7不打 · 半局快速）'],
          ['6', '从3打过6（2·7不打 · 短局体验）'],
        ],
      },
      {
        key: 'throw',
        label: '甩牌',
        default: 'on',
        options: [
          ['on', '允许甩牌'],
          ['off', '不允许甩牌'],
        ],
      },
      {
        key: 'bottom',
        label: '抠底翻倍',
        default: 'size',
        options: [
          ['size', '按最后一手牌型（单×2、对×4、拖拉机更多）'],
          ['2', '固定×2'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '30',
        options: [
          ['30', '30秒'],
          ['20', '20秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'xuezhan',
    name: '血战到底',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '四川麻将。108张（只有万条筒），不能吃，可以碰杠。开局换三张、定缺（缺的那门要先打完才能胡）。一家胡了不结束，其他人接着打，直到三家胡牌或牌摸完；摸完时查花猪、查大叫。番型：对对胡、清一色、七对、龙七对、金钩钓、根、杠上花、杠上炮、抢杠胡、海底、自摸。杠分立即结算（刮风下雨）。',
    match_desc: '默认两圈8盘为一完整局（可自定义1~99盘，累计净分决出胜者）',
    fixed: { mode: 'xuezhan' },
    rules: [
      {
        key: 'huan',
        label: '换三张',
        default: 'on',
        options: [
          ['on', '开启'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'cap',
        label: '封顶',
        default: '4',
        options: [
          ['3', '3番（8倍）'],
          ['4', '4番（16倍）'],
          ['5', '5番（32倍）'],
          ['none', '不封顶'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['15', '15秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'tuidao',
    name: '广东推倒胡',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '广东麻将。136张，不能吃，可以碰杠。可选只能自摸或可以点炮（抢杠胡都可以），可选买马（摸到1、5、9、东、中算中马，每中一匹多赢一份）。有人胡就结束。番型：鸡胡、对对胡、混一色、清一色、字一色、七对、十三幺、杠上开花、抢杠胡、海底。',
    match_desc: '默认两圈8盘为一完整局（可自定义1~99盘，累计净分决出胜者）',
    fixed: { mode: 'tuidao' },
    rules: [
      {
        key: 'pao',
        label: '胡牌方式',
        default: 'zimo',
        options: [
          ['zimo', '只能自摸（抢杠胡除外）'],
          ['pao', '可以点炮'],
        ],
      },
      {
        key: 'ma',
        label: '买马',
        default: '4',
        options: [
          ['0', '不买马'],
          ['2', '买2匹'],
          ['4', '买4匹'],
          ['6', '买6匹'],
        ],
      },
      {
        key: 'cap',
        label: '封顶',
        default: '5',
        options: [
          ['3', '3番（8倍）'],
          ['4', '4番（16倍）'],
          ['5', '5番（32倍）'],
          ['none', '不封顶'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['15', '15秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'dazhong',
    name: '大众麻将',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '最常见的打法。136张，能吃（只能吃上家）、碰、杠，可以点炮，有人胡就结束。番型：平胡、门清、对对胡、混一色、清一色、字一色、七对、十三幺、杠上开花、杠上炮、抢杠胡、海底、自摸。',
    match_desc: '默认两圈8盘为一完整局（可自定义1~99盘，累计净分决出胜者）',
    fixed: { mode: 'dazhong' },
    rules: [
      {
        key: 'cap',
        label: '封顶',
        default: '4',
        options: [
          ['3', '3番（8倍）'],
          ['4', '4番（16倍）'],
          ['5', '5番（32倍）'],
          ['none', '不封顶'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['15', '15秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'jiangxi',
    name: '江西麻将（南昌）',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '江西南昌打法。136张，翻牌定正精（万能牌，可作任意牌使用）；没有精牌硬胡算「德国」+2番，有精每张+1番。可吃（上家）、碰、杠、点炮和抢杠胡；支持十三烂、七星十三烂、七对、碰碰胡、清一色、门清、杠上开花。',
    match_desc: '默认两圈8盘为一完整局（可自定义1~99盘，累计净分决出胜者）',
    fixed: { mode: 'jiangxi' },
    rules: [
      {
        key: 'jing',
        label: '正精万能牌',
        default: 'on',
        options: [
          ['on', '开启（翻牌顺位定正精）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'cap',
        label: '封顶',
        default: '5',
        options: [
          ['4', '4番（16倍）'],
          ['5', '5番（32倍）'],
          ['none', '不封顶'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['15', '15秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'fuzhou',
    name: '抚州麻将',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '参考抚州同城游正宗玩法！136张牌，默认「风箭分顺」：东南西北任意三张不同风牌可成顺，中发白必须集齐「中发白」才成顺（不跨组混顺、不能中发发）！支持「清一色真胡 / 清一色假胡」：只要手牌与副露全为同一花色（万/条/筒），即使不成常规牌型也能直接假胡，若同时构成标准胡牌牌型则按高番「清一色真胡」结算！另支持宝牌/飞宝（+1番）、德国（无宝硬胡+2番）、精吊、绑一炮、十三烂/七星十三烂、一炮多响、连庄、买码及全套自定义房间要求。',
    match_desc: '默认两圈8盘为一完整局（含连庄，可自定义1~99盘累计结算）',
    fixed: { mode: 'fuzhou' },
    rules: [
      {
        key: 'honor_seq',
        label: '字牌顺子',
        default: 'grouped',
        options: [
          ['grouped', '同城游标准（东南西北任3张 / 必须中发白）'],
          ['all7', '七字混顺（东南西北中发白任意3张不同）'],
          ['off', '关闭字牌顺子（仅刻子）'],
        ],
      },
      {
        key: 'qingyise_fake',
        label: '清一色真假胡',
        default: 'on',
        options: [
          ['on', '开启（全一色任意组合可假胡，成牌型为真胡）'],
          ['off', '关闭（清一色需按常规牌型胡牌）'],
        ],
      },
      {
        key: 'chi',
        label: '吃牌设置',
        default: 'off',
        options: [
          ['off', '不能吃牌（仅碰、杠，同城游经典）'],
          ['on', '允许吃上家（含字牌顺子）'],
        ],
      },
      {
        key: 'pao',
        label: '胡牌方式',
        default: 'pao',
        options: [
          ['pao', '可点炮可自摸（含一炮多响）'],
          ['zimo', '只能自摸（抢杠胡除外）'],
        ],
      },
      {
        key: 'min_fan',
        label: '起胡要求',
        default: '0',
        options: [
          ['0', '平胡即可胡（无番数限制）'],
          ['1', '至少1番起胡（不含绑一炮）'],
          ['zimo_pinghu', '平胡必须自摸，有番可点炮'],
        ],
      },
      {
        key: 'bao',
        label: '宝牌（万能牌）',
        default: 'on',
        options: [
          ['on', '开启（翻牌顺位定宝）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'feibao',
        label: '飞宝规则',
        default: 'on',
        options: [
          ['on', '开启（打出宝牌记飞宝+1番）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'bangyipao',
        label: '绑一炮',
        default: 'on',
        options: [
          ['on', '开启（胡牌额外+1番）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'lan13',
        label: '十三烂牌型',
        default: 'on',
        options: [
          ['on', '开启（十三烂 / 七星十三烂）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'ma',
        label: '买码',
        default: '2',
        options: [
          ['2', '买2码'],
          ['0', '不买码'],
          ['4', '买4码'],
          ['6', '买6码'],
        ],
      },
      {
        key: 'cap',
        label: '封顶',
        default: '5',
        options: [
          ['5', '5番（32倍）'],
          ['4', '4番（16倍）'],
          ['6', '6番（64倍）'],
          ['none', '不封顶'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['15', '15秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'ganzhou',
    name: '赣州冲关麻将',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '江西赣州流行打法。136张，翻牌定精（万能牌），不可吃牌只能碰和杠。支持十三烂、七星十三烂、七对、碰碰胡、德国硬胡（+2番）、有精加番、杠上开花与抢杠胡。',
    match_desc: '默认两圈8盘为一完整局（可自定义1~99盘，累计净分决出胜者）',
    fixed: { mode: 'ganzhou' },
    rules: [
      {
        key: 'jing',
        label: '正精万能牌',
        default: 'on',
        options: [
          ['on', '开启（翻牌顺位定正精）'],
          ['off', '关闭'],
        ],
      },
      {
        key: 'cap',
        label: '封顶',
        default: '5',
        options: [
          ['4', '4番（16倍）'],
          ['5', '5番（32倍）'],
          ['none', '不封顶'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['15', '15秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'checkers',
    name: '中国跳棋',
    ready: true,
    seats: 6,
    min_players: 2,
    counts: [2, 3, 4, 6],
    offline_seats: 2,
    desc: '经典 QQ 中国跳棋规则！支持 2、3、4、6 人对战。默认开启 QQ 最经典的「飞棋玩法（隔空对称飞跳 + 连续飞跳）」——只要直线上两子间空位数与对侧落点空位数相等就能远距连续飞跳；也可一键切换「传统玩法（相邻格单跨连跳）」。支持10颗/6颗棋子、认输与胜场赛制。',
    match_desc: '默认5盘一局（可自定义1~99盘，打满按胜场决胜，也可切换过半提前胜）',
    rules: [
      {
        key: 'jump',
        label: '玩法模式',
        default: 'fly',
        options: [
          ['fly', '飞棋玩法（隔空对称飞跳 + 连续飞跳 · QQ经典）'],
          ['adjacent', '传统玩法（仅相邻格单跨连跳）'],
        ],
      },
      {
        key: 'match_mode',
        label: '胜负赛制',
        default: 'total',
        options: [
          ['total', '打满设定盘数（按胜场决胜）'],
          ['bo', '抢胜制（先赢过半提前结束）'],
        ],
      },
      {
        key: 'pieces',
        label: '棋子数',
        default: '10',
        options: [
          ['10', '每人10颗（标准）'],
          ['6', '每人6颗（快速）'],
        ],
      },
      {
        key: 'end',
        label: '结束方式',
        default: 'first',
        options: [
          ['first', '有人全部到达就结束'],
          ['all', '排出全部名次'],
        ],
      },
      {
        key: 'timer',
        label: '走棋倒计时',
        default: 'off',
        options: [
          ['off', '不限时'],
          ['30', '30秒'],
          ['60', '60秒'],
        ],
      },
    ],
  },
  {
    id: 'xiangqi',
    name: '中国象棋',
    ready: true,
    seats: 2,
    min_players: 2,
    desc: '经典 QQ 中国象棋！红先黑后，按标准象棋规则行棋（马蹩腿、象塞眼、兵卒过河、将帅不照面、绝杀与困毙判负）。局内支持悔棋、求和、认输；走满150回合判和。',
    match_desc: '默认5盘一局（可自定义1~99盘，每盘轮换红黑，按总胜场决胜）',
    rules: [
      {
        key: 'match_mode',
        label: '胜负赛制',
        default: 'total',
        options: [
          ['total', '打满设定盘数（按总胜场决胜）'],
          ['bo', '抢胜制（先赢过半提前结束）'],
        ],
      },
      {
        key: 'first',
        label: '执红先走',
        default: 'alternate',
        options: [
          ['alternate', '每局轮换'],
          ['seat0', '座位1执红'],
          ['random', '随机'],
        ],
      },
      {
        key: 'level',
        label: '电脑难度',
        default: 'normal',
        options: [
          ['easy', '简单'],
          ['normal', '普通'],
          ['hard', '困难（想得久）'],
        ],
      },
      {
        key: 'timer',
        label: '走棋倒计时',
        default: 'off',
        options: [
          ['off', '不限时'],
          ['60', '60秒'],
          ['120', '120秒'],
        ],
      },
    ],
  },
  {
    id: 'junqi',
    name: '四国军棋',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '经典 QQ 四国军棋！4人对家配合，支持暗棋/看队友/全明棋。布阵阶段可点选交换或一键随机重排；司令阵亡亮军旗，工兵铁路拐弯与挖雷，支持局内求和与认输。',
    match_desc: '默认5局一轮（可自定义1~99局，每局扛走军旗或全军出局胜，累计积分决胜）',
    fixed: { board: '4' },
    rules: [
      {
        key: 'view',
        label: '棋子显示',
        default: 'dark',
        options: [
          ['dark', '暗棋（只看得到自己的）'],
          ['team', '暗棋（看得到队友的）'],
          ['open', '明棋（全部翻开）'],
        ],
      },
      {
        key: 'timer',
        label: '走棋倒计时',
        default: '30',
        options: [
          ['30', '30秒'],
          ['60', '60秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'junqi2',
    name: '两国军棋',
    ready: true,
    seats: 2,
    min_players: 2,
    desc: '经典 QQ 两国陆战棋！2人隔山界对战，暗棋/明棋可选，布阵阶段支持点击对调与一键随机重排，局内支持求和与认输。',
    match_desc: '默认5局一轮（可自定义1~99局，累计积分决胜）',
    fixed: { board: '2' },
    rules: [
      {
        key: 'view',
        label: '棋子显示',
        default: 'dark',
        options: [
          ['dark', '暗棋'],
          ['open', '明棋（全部翻开）'],
        ],
      },
      {
        key: 'timer',
        label: '走棋倒计时',
        default: 'off',
        options: [
          ['off', '不限时'],
          ['30', '30秒'],
          ['60', '60秒'],
        ],
      },
    ],
  },
  {
    id: 'paodekuai',
    name: '跑得快',
    ready: true,
    seats: 3,
    min_players: 3,
    desc: '3人，一副牌去掉大小王（16张玩法每人16张，15张玩法每人15张），谁先出完谁赢。牌型：单张、对子、连对、三带二、顺子、飞机、炸弹；最后一手可以少带。第一局拿♠3的人先出；有大必压；下家报单时出单张必须出最大的。没出完的人每剩一张输1分（剩1张不输），一张没出过的输双倍；炸弹另外每家给10分。人不够自动补电脑。',
    match_desc: '默认8盘一完整局（可自定义1~99盘，打满按累计净分决出胜者）',
    rules: [
      {
        key: 'deck',
        label: '牌数',
        default: '16',
        options: [
          ['16', '每人16张'],
          ['15', '每人15张'],
        ],
      },
      {
        key: 'must',
        label: '有大必压',
        default: 'on',
        options: [
          ['on', '能管上就必须管'],
          ['off', '可以不出'],
        ],
      },
      {
        key: 'spade3',
        label: '♠3先出',
        default: 'on',
        options: [
          ['on', '第一局拿♠3的先出，第一手要带♠3'],
          ['off', '轮流先出'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['15', '15秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'zhajinhua',
    name: '炸金花',
    ready: true,
    seats: 6,
    min_players: 2,
    offline_seats: 4,
    desc: '2~6人，每人3张牌。支持抢庄与高代价反抢庄体系（赔付暂庄高额补偿+抬高起始底注），先下底注，可闷牌或随时看牌。轮流跟注、加注、比牌或孤注一掷；有玩家筹码输光即刻结束。',
    match_desc: '默认12手一完整局，有玩家筹码输光即刻结束（可自定义1~99手）',
    rules: [
      {
        key: 'rob_dealer',
        label: '抢庄玩法',
        default: 'on',
        options: [
          ['on', '开启（先抢庄抬高起始底注 · 默认）'],
          ['off', '关闭（轮流坐庄直接开局）'],
        ],
      },
      {
        key: 'counter_rob',
        label: '反抢庄体系',
        default: 'on',
        options: [
          ['on', '开启（赔付暂庄双倍底注+升倍反抢庄 · 默认）'],
          ['off', '关闭（仅一轮抢庄）'],
        ],
      },
      {
        key: 'base',
        label: '底注',
        default: '10',
        options: [
          ['10', '10（封顶100）'],
          ['20', '20（封顶200）'],
          ['50', '50（封顶500）'],
        ],
      },
      {
        key: 'stack',
        label: '起始筹码',
        default: '1000',
        options: [
          ['1000', '1000'],
          ['2000', '2000'],
          ['5000', '5000'],
        ],
      },
      {
        key: 'rounds',
        label: '最多轮数',
        default: '10',
        options: [
          ['10', '10轮后开牌'],
          ['15', '15轮后开牌'],
          ['20', '20轮后开牌'],
        ],
      },
      {
        key: 'first',
        label: '首轮比牌',
        default: 'on',
        options: [
          ['on', '第一轮不能比牌'],
          ['off', '随时可以比牌'],
        ],
      },
      {
        key: 's235',
        label: '235吃豹子',
        default: 'on',
        options: [
          ['on', '杂色235能赢豹子'],
          ['off', '不算'],
        ],
      },
      {
        key: 'timer',
        label: '操作倒计时',
        default: '20',
        options: [
          ['20', '20秒（超时弃牌）'],
          ['30', '30秒（超时弃牌）'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'blackjack',
    name: '21点',
    ready: true,
    seats: 5,
    min_players: 1,
    offline_seats: 3,
    desc: '1~5个玩家一起对电脑庄家，比谁的点数更接近21点又不超过。A算1点或11点，J、Q、K算10点。先下注，再轮流要牌、停牌、加倍、分牌（最多分4手）或头两张投降退半注。庄家补牌到17点以上。赢了1赔1，黑杰克1赔1.5，平局退回。',
    match_desc: '默认12手一完整局，有玩家筹码输光即刻结束（可自定义1~99手）',
    rules: [
      {
        key: 'stack',
        label: '起始筹码',
        default: '1000',
        options: [
          ['1000', '1000'],
          ['2000', '2000'],
          ['500', '500'],
        ],
      },
      {
        key: 'dealer',
        label: '庄家规则',
        default: 's17',
        options: [
          ['s17', '软17点停牌'],
          ['h17', '软17点继续要牌'],
        ],
      },
      {
        key: 'split_rule',
        label: '分牌规则',
        default: 'value',
        options: [
          ['value', '同点数分牌（含10/J/Q/K · 最多4手）'],
          ['rank', '严格同牌面分牌（如8+8/Q+Q）'],
        ],
      },
      {
        key: 'surrender',
        label: '投降规则',
        default: 'on',
        options: [
          ['on', '允许头两张投降（退一半下注）'],
          ['off', '关闭投降'],
        ],
      },
      {
        key: 'timer',
        label: '操作倒计时',
        default: '30',
        options: [
          ['30', '30秒'],
          ['20', '20秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'texas',
    name: '德州扑克',
    ready: true,
    seats: 6,
    min_players: 2,
    offline_seats: 4,
    desc: '2~6人，每人两张底牌加五张公共牌。支持抢庄与高代价反抢庄体系（赔付暂庄高额筹码+盲注加倍）及「闷牌看牌」。翻牌前、翻牌、转牌、河牌四轮下注，有玩家筹码清零即刻结束。',
    match_desc: '默认12手一完整局，有玩家筹码清零即刻结束（可自定义1~99手）',
    rules: [
      {
        key: 'rob_dealer',
        label: '抢庄玩法',
        default: 'on',
        options: [
          ['on', '开启（发底牌后抢庄 · 盲注随抢庄加倍 · 默认）'],
          ['off', '关闭（轮流坐庄直接下盲注）'],
        ],
      },
      {
        key: 'counter_rob',
        label: '反抢庄体系',
        default: 'on',
        options: [
          ['on', '开启（高代价赔付暂庄+盲注再升级反抢 · 默认）'],
          ['off', '关闭（仅一轮抢庄）'],
        ],
      },
      {
        key: 'stack',
        label: '起始筹码',
        default: '1000',
        options: [
          ['1000', '1000'],
          ['2000', '2000'],
          ['500', '500'],
        ],
      },
      {
        key: 'blinds',
        label: '盲注',
        default: '10',
        options: [
          ['10', '10/20'],
          ['25', '25/50'],
          ['50', '50/100'],
        ],
      },
      {
        key: 'blind',
        label: '闷牌看牌',
        default: 'on',
        options: [
          ['on', '闷牌玩法（开局暗牌，点「看牌」翻开）'],
          ['off', '明牌直看（发牌直接看底牌）'],
        ],
      },
      {
        key: 'timer',
        label: '操作倒计时',
        default: '30',
        options: [
          ['30', '30秒'],
          ['20', '20秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'niuniu',
    name: '牛牛',
    ready: true,
    seats: 6,
    min_players: 2,
    offline_seats: 4,
    desc: '经典2~6人牛牛扑克，支持「五张牌」和「三张牌」两种玩法！三张牌和五张牌均先发全手牌看清牌型，再抢庄（含高代价反抢庄体系）/下注，最后摊牌比大小。五张为任意3张凑10的倍数、余2张定牛几；三张为任意2张凑10的倍数、余1张定牛几（J/Q/K算10点）。含特殊大牌与多种赔率，人不够自动补电脑。',
    match_desc: '默认12手一完整局，有玩家筹码输光即刻结束（可自定义1~99手）',
    rules: [
      {
        key: 'card_count',
        label: '牌数玩法',
        default: '5',
        options: [
          ['5', '五张牌（全看5张再下注 · 经典5张牛牛）'],
          ['3', '三张牌（全看3张再下注 · 快速3张牛牛）'],
        ],
      },
      {
        key: 'mode',
        label: '坐庄模式',
        default: 'rob',
        options: [
          ['rob', '看牌抢庄（看全手牌抢庄·可高价反抢庄 · 默认）'],
          ['turn', '轮庄牛牛（轮流坐庄，看全手牌再下注）'],
          ['tongbi', '通比牛牛（无庄家，看全手牌下注比大小）'],
        ],
      },
      {
        key: 'counter_rob',
        label: '反抢庄体系',
        default: 'on',
        options: [
          ['on', '开启（先抢被压后可赔付高额补偿+加倍反抢庄 · 默认）'],
          ['off', '关闭（仅一轮抢庄定庄）'],
        ],
      },
      {
        key: 'mult_rule',
        label: '赔率规则',
        default: 'classic',
        options: [
          ['classic', '经典倍数（牛七~牛九×2，牛牛×3，特殊×4~8）'],
          ['normal', '温柔平倍（有牛×1，牛牛×2，特殊×3）'],
          ['crazy', '疯狂加倍（牛七~牛九×2~4，牛牛×5，特殊×5~10）'],
        ],
      },
      {
        key: 'special',
        label: '特殊牌型',
        default: 'on',
        options: [
          ['on', '开启（五小/炸弹/五花/四花 · 三张为三小/豹子/三花）'],
          ['off', '关闭（仅比牛牛~没牛）'],
        ],
      },
      {
        key: 'base',
        label: '底注',
        default: '10',
        options: [
          ['10', '10'],
          ['20', '20'],
          ['50', '50'],
        ],
      },
      {
        key: 'stack',
        label: '起始筹码',
        default: '1000',
        options: [
          ['1000', '1000'],
          ['2000', '2000'],
          ['5000', '5000'],
        ],
      },
      {
        key: 'timer',
        label: '操作倒计时',
        default: '20',
        options: [
          ['20', '20秒'],
          ['30', '30秒'],
          ['off', '不限时'],
        ],
      },
    ],
  },
  {
    id: 'lianliankan',
    name: '连连看',
    ready: true,
    seats: 4,
    min_players: 1,
    offline_seats: 1,
    desc: '大盘面高难度七槽三消连连看！内置 48 种手绘矢量图案与 42 种经典麻将牌面（共 90 种图案），默认「每局随机」自动随机切换麻将/全图大乱斗/美食/萌宠/宝物图案，也可自选喜欢图案主题；点击顶层未被压住图案放入下方7个槽位，凑齐3个相同图案自动消除。',
    match_desc: '默认5局一轮（可自定义1~99局，累计每局消牌胜负得分）',
    rules: [
      {
        key: 'mode',
        label: '玩法模式',
        default: 'triple_chaos',
        options: [
          ['triple_chaos', '七槽三消 · 乱序迷阵（大盘面无序堆叠·默认）'],
          ['triple_tower', '七槽三消 · 立体圣殿（双侧盲牌叠）'],
          ['triple_pyramid', '七槽三消 · 叠层金字塔'],
          ['turtle', '立体龟背双消阵'],
          ['classic_link', '经典平面连连看（连线）'],
        ],
      },
      {
        key: 'difficulty',
        label: '挑战难度',
        default: 'hard',
        options: [
          ['easy', '轻松入门（90张 · 12种图案）'],
          ['normal', '标准挑战（150张 · 18种图案）'],
          ['hard', '进阶高难（216张 · 24种图案·高叠盲堆）'],
          ['hell', '地狱极限（276张 · 30种图案·超深叠）'],
        ],
      },
      {
        key: 'theme',
        label: '图案主题',
        default: 'random',
        options: [
          ['random', '每局随机（随机抽选麻将/全图/萌宠/美食）'],
          ['mix_all', '全图库+麻将大乱斗（90种图案随机抽）'],
          ['mahjong', '经典麻将牌面（万/条/筒/风箭/花牌）'],
          ['fruit_sweet', '鲜果美食派对（水果/甜品/寿司/咖啡）'],
          ['animal_nature', '萌宠自然精灵（猫咪/熊猫/鲸鱼/蝴蝶）'],
          ['treasure_life', '节庆宝藏器物（灯笼/皇冠/钻石/奖杯）'],
        ],
      },
      {
        key: 'shift',
        label: '平面重力（连线模式）',
        default: 'none',
        options: [
          ['none', '经典不移动'],
          ['down', '消除后整体下落'],
          ['inward', '消除后向中心靠拢'],
        ],
      },
      {
        key: 'time',
        label: '挑战时间',
        default: '420',
        options: [
          ['240', '4分钟'],
          ['420', '7分钟'],
          ['600', '10分钟'],
          ['900', '15分钟'],
        ],
      },
      {
        key: 'level',
        label: '电脑速度',
        default: 'normal',
        options: [
          ['easy', '慢'],
          ['normal', '中等'],
          ['hard', '快'],
        ],
      },
    ],
  },
  {
    id: 'solitaire',
    name: '纸牌接龙',
    ready: true,
    seats: 1,
    min_players: 1,
    offline_seats: 1,
    desc: '经典 Windows 单机纸牌（Klondike）。7列红黑交替从K往下接龙，4种花色按 A→K 收到右上角回收区即可通关。支持翻1张/翻3张、双击自动收牌、撤销、提示与一键全收。',
    match_desc: '默认5局一轮（可自定义1~99局，收齐4花色A→K通关得分）',
    rules: [
      {
        key: 'draw',
        label: '翻牌张数',
        default: '1',
        options: [
          ['1', '每次翻1张（简单）'],
          ['3', '每次翻3张（经典）'],
        ],
      },
    ],
  },
  {
    id: 'spider',
    name: '蜘蛛纸牌',
    ready: true,
    seats: 1,
    min_players: 1,
    offline_seats: 1,
    desc: '经典 Windows 单机蜘蛛纸牌。两副牌（104张）分成10列，同花色连续递减的牌可一起拖动，凑齐一组同花色 K→A 自动收起；填满所有列后点击发牌，收齐全部8组获胜。可选单花色、双花色或四花色。',
    match_desc: '默认5局一轮（可自定义1~99局，收齐8组K→A通关得分）',
    rules: [
      {
        key: 'suits',
        label: '难度花色',
        default: '1',
        options: [
          ['1', '单花色（入门）'],
          ['2', '双花色（中等）'],
          ['4', '四花色（经典）'],
        ],
      },
    ],
  },
  {
    id: 'freecell',
    name: '空当接龙',
    ready: true,
    seats: 1,
    min_players: 1,
    offline_seats: 1,
    desc: '经典 Windows 单机空当接龙。52张牌全部明牌分成8列，左上角有4个临时空当可暂存单张牌，右上角按同花色 A→K 收齐全部牌即可获胜；支持按空当/空列数自动计算批量移动。',
    match_desc: '默认5局一轮（可自定义1~99局，4种花色收齐通关得分）',
    rules: [],
  },
  {
    id: 'minesweeper',
    name: '扫雷',
    ready: true,
    seats: 1,
    min_players: 1,
    offline_seats: 1,
    desc: '原汁原味 Windows 98/XP 经典扫雷。三维立体灰框、红字七段数码管计时与雷数、中间经典笑脸按钮（点击重开）。左键翻开（首击必不踩雷）、右键插旗/问号、点击数字自动扫开周围安全格；支持初级(9×9)、中级(16×16)、高级(30×16)。',
    match_desc: '默认5局一轮（可自定义1~99局，累计通关得分）',
    rules: [
      {
        key: 'diff',
        label: '难度等级',
        default: 'easy',
        options: [
          ['easy', '初级（9×9 · 10颗雷）'],
          ['medium', '中级（16×16 · 40颗雷）'],
          ['hard', '高级（30×16 · 99颗雷）'],
        ],
      },
      {
        key: 'qmark',
        label: '问号标记',
        default: 'on',
        options: [
          ['on', '开启（旗子 → ? → 空）'],
          ['off', '关闭（只插旗）'],
        ],
      },
    ],
  },
  {
    id: 'hearts',
    name: '红心大战',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '经典 Windows XP/7 红心大战（Hearts）。每轮按“左传→右传→对传→不传”循环传3张牌；持♣2者首出，红心每张1分、♠Q记13分，分数越低越好；支持红心破心与猪羊全收（26分全收让其余三家+26分），人不够自动补电脑。',
    match_desc: '每局打到目标分（默认100分，最低分胜），默认3局一轮（可自定义1~99局）',
    rules: [
      {
        key: 'target',
        label: '每局目标分',
        default: '100',
        options: [
          ['26', '26分结束（极速）'],
          ['50', '50分结束（快速）'],
          ['100', '100分结束（经典）'],
          ['150', '150分结束（加长）'],
          ['200', '200分结束（耐久）'],
        ],
      },
      {
        key: 'moon',
        label: '全收规则',
        default: 'opp',
        options: [
          ['opp', '猪羊全收：对手各 +26 分'],
          ['self', '猪羊全收：自己 -26 分'],
        ],
      },
    ],
  },
  {
    id: 'wintractor',
    name: '拖拉机升级',
    ready: true,
    seats: 4,
    min_players: 4,
    desc: '经典 Windows 单机拖拉机升级（拖拉机图标）。两副牌4人对家配合（你与对家对左右两家），亮主反主、庄家扣8张底牌、甩牌、拖拉机、抠底翻倍，从2打起赢了继续打3直到先打过A才算打完一局；还原经典绿桌面、白底锐角纸牌与蓝格牌背。',
    match_desc: '每局从 2 打到过 A，默认3局一轮（可自定义1~99局，累计每局胜负分）',
    rules: [
      {
        key: 'match_end',
        label: '升级终点',
        default: 'A',
        options: [
          ['A', '从2打过A（标准完整局）'],
          ['10', '从2打过10（半局快速）'],
          ['6', '从2打过6（短局体验）'],
        ],
      },
      {
        key: 'throw',
        label: '甩牌',
        default: 'on',
        options: [
          ['on', '允许甩牌（甩不成要退回最小的一手）'],
          ['off', '不允许甩牌'],
        ],
      },
      {
        key: 'bottom',
        label: '抠底翻倍',
        default: 'size',
        options: [
          ['size', '按最后一手牌型（单×2、对×4、拖拉机更多）'],
          ['2', '固定×2'],
        ],
      },
      {
        key: 'timer',
        label: '出牌倒计时',
        default: 'off',
        options: [
          ['off', '不限时（单机推荐）'],
          ['30', '30秒'],
          ['20', '20秒'],
        ],
      },
    ],
  },
  { id: 'heibai', name: '黑白棋', ready: false, desc: '后续上线。' },
  { id: 'weiqi', name: '围棋', ready: false, desc: '后续上线。' },
  { id: 'guandan', name: '掼蛋', ready: false, desc: '后续上线。' },
];

export const CATS = ['全部', 'Windows经典', '扑克', '麻将', '棋类', '休闲'] as const;

export const ICONS: Record<string, [string, string, string]> = {
  doudizhu: ['斗', '扑克', '#c0392b'],
  doudizhu4: ['斗', '扑克', '#8e44ad'],
  tuolaji: ['🚜', '扑克', '#d35400'],
  jx27king: ['27', '扑克', '#b03a2e'],
  paodekuai: ['跑', '扑克', '#cb4335'],
  zhajinhua: ['金', '扑克', '#b7950b'],
  blackjack: ['21', '扑克', '#1f618d'],
  texas: ['德', '扑克', '#196f3d'],
  niuniu: ['牛', '扑克', '#b8860b'],
  guandan: ['掼', '扑克', '#7b241c'],
  xuezhan: ['血', '麻将', '#a93226'],
  tuidao: ['粤', '麻将', '#1e8449'],
  dazhong: ['麻', '麻将', '#117a65'],
  jiangxi: ['赣', '麻将', '#b03a2e'],
  fuzhou: ['抚', '麻将', '#148f77'],
  ganzhou: ['虔', '麻将', '#9a7d0a'],
  solitaire: ['纸', 'Windows经典', '#0b6623'],
  spider: ['蛛', 'Windows经典', '#1f618d'],
  freecell: ['空', 'Windows经典', '#117864'],
  minesweeper: ['雷', 'Windows经典', '#4a5568'],
  hearts: ['♥', 'Windows经典', '#b71c1c'],
  wintractor: ['🚜', 'Windows经典', '#c0392b'],
  gomoku: ['五', '棋类', '#2c3e50'],
  xiangqi: ['帅', '棋类', '#a04000'],
  checkers: ['跳', '棋类', '#2471a3'],
  junqi: ['军', '棋类', '#5d6d7e'],
  junqi2: ['陆', '棋类', '#7d6608'],
  heibai: ['黑', '棋类', '#212f3d'],
  weiqi: ['围', '棋类', '#4a235a'],
  ludo: ['飞', '休闲', '#e67e22'],
  lianliankan: ['连', '休闲', '#c2185b'],
};

const MULTIPLIER_SCORE_GAMES = new Set([
  'doudizhu',
  'doudizhu4',
  'paodekuai',
  'zhajinhua',
  'blackjack',
  'texas',
  'niuniu',
  'xuezhan',
  'tuidao',
  'dazhong',
  'jiangxi',
  'fuzhou',
  'ganzhou',
]);

export function isMultiplierScoreGame(id: string): boolean {
  return MULTIPLIER_SCORE_GAMES.has(id);
}

export interface MatchCountConfig {
  key: 'match_len' | 'match_hands';
  label: string;
  unit: string;
  defaultVal: string;
  presets: string[];
  isInternal: boolean;
}

const INTERNAL_MATCH_LEN_GAMES = new Set([
  'doudizhu',
  'doudizhu4',
  'paodekuai',
  'xuezhan',
  'tuidao',
  'dazhong',
  'jiangxi',
  'fuzhou',
  'ganzhou',
  'gomoku',
  'xiangqi',
  'checkers',
]);

const MATCH_HANDS_GAMES = new Set(['zhajinhua', 'blackjack', 'texas', 'niuniu']);
const BOARD_MATCH_GAMES = new Set(['gomoku', 'xiangqi', 'checkers']);
const LONG_SERIES_GAMES = new Set(['hearts', 'tuolaji', 'jx27king', 'wintractor']);
const CHESS_SERIES_GAMES = new Set(['junqi', 'junqi2']);

export function isInternalMatchCountGame(id: string): boolean {
  return INTERNAL_MATCH_LEN_GAMES.has(id) || MATCH_HANDS_GAMES.has(id);
}

export function getMatchCountConfig(id: string): MatchCountConfig {
  if (MATCH_HANDS_GAMES.has(id)) {
    return {
      key: 'match_hands',
      label: '完整局手数',
      unit: '手',
      defaultVal: '12',
      presets: ['5', '10', '12', '20', '30'],
      isInternal: true,
    };
  }
  if (BOARD_MATCH_GAMES.has(id)) {
    return {
      key: 'match_len',
      label: '对局盘数',
      unit: '盘',
      defaultVal: '5',
      presets: ['3', '5', '7', '10', '12'],
      isInternal: true,
    };
  }
  if (INTERNAL_MATCH_LEN_GAMES.has(id)) {
    return {
      key: 'match_len',
      label: '完整局盘数',
      unit: '盘',
      defaultVal: '8',
      presets: ['4', '8', '12', '16', '24'],
      isInternal: true,
    };
  }
  if (LONG_SERIES_GAMES.has(id)) {
    return {
      key: 'match_len',
      label: '对局局数',
      unit: '局',
      defaultVal: '3',
      presets: ['1', '2', '3', '5', '8'],
      isInternal: false,
    };
  }
  if (CHESS_SERIES_GAMES.has(id)) {
    return {
      key: 'match_len',
      label: '对局局数',
      unit: '局',
      defaultVal: '5',
      presets: ['3', '5', '7', '10', '12'],
      isInternal: false,
    };
  }
  return {
    key: 'match_len',
    label: '对局局数',
    unit: '局',
    defaultVal: '5',
    presets: ['3', '5', '8', '10', '15'],
    isInternal: false,
  };
}

export function defaultMatchCount(id: string): string {
  return getMatchCountConfig(id).defaultVal;
}

export function defaultRoundPoints(id: string): string {
  return MULTIPLIER_SCORE_GAMES.has(id) ? '1' : '10';
}

export function gameIcon(id: string): [string, string, string] {
  return ICONS[id] ?? ['?', '休闲', '#555555'];
}

export function readyCount(): number {
  return GAMES.filter((g) => g.ready).length;
}

export function getGame(id: string): GameDefinition | undefined {
  return GAMES.find((g) => g.id === id);
}

export function defaultRules(id: string): Record<string, string> {
  const countCfg = getMatchCountConfig(id);
  const out: Record<string, string> = {
    round_points: defaultRoundPoints(id),
    [countCfg.key]: countCfg.defaultVal,
  };
  const g = getGame(id);
  if (!g) return out;
  for (const r of g.rules ?? []) {
    out[r.key] = r.default;
  }
  if (g.fixed) {
    for (const [k, v] of Object.entries(g.fixed)) {
      out[k] = v;
    }
  }
  return out;
}
