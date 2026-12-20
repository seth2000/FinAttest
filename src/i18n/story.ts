import type { Locale } from '../core/types';

type RoadmapState = 'done' | 'next' | 'conditional' | 'later';

export interface StoryCopy {
  metaTitle: string;
  hero: {
    eyebrow: string;
    titleLead: string;
    titleEm: string;
    lead: string;
    primaryCta: string;
    secondaryCta: string;
    dossierAria: string;
    dossierKicker: string;
    dossierBadge: string;
    stageValue: string;
    stageLabel: string;
    usableLabel: string;
    factLabel: string;
    conflictLabel: string;
    snapshotLabel: string;
  };
  principles: { title: string; body: string }[];
  why: {
    kicker: string;
    titleLead: string;
    titleEm: string;
    intro: string;
    problems: { tag: string; title: string; body: string }[];
    quote: string;
    quoteBy: string;
  };
  now: {
    kicker: string;
    titleLead: string;
    titleEm: string;
    intro: string;
    deliveredKicker: string;
    deliveredTitle: string;
    capabilities: { title: string; body: string }[];
    limitsKicker: string;
    limitsTitle: string;
    limits: { title: string; body: string }[];
    proofKicker: string;
    proofTitle: string;
    proofIntro: string;
    proofCta: string;
    proofFootnote: string;
  };
  roadmap: {
    kicker: string;
    titleLead: string;
    titleEm: string;
    intro: string;
    gateLabel: string;
    phases: {
      code: string;
      state: RoadmapState;
      status: string;
      when: string;
      title: string;
      body: string;
      gate: string;
    }[];
    guardrailTitle: string;
    guardrail: string;
  };
  join: {
    kicker: string;
    titleLead: string;
    titleEm: string;
    intro: string;
    audiences: { tag: string; title: string; ask: string }[];
    ctaKicker: string;
    ctaTitle: string;
    ctaBody: string;
    primaryCta: string;
    planCta: string;
    validationCta: string;
    feedbackCta: string;
    note: string;
  };
  closing: { quote: string; by: string };
}

const en: StoryCopy = {
  metaTitle: 'About FinAttest — Why it exists, where it stands, where it goes',
  hero: {
    eyebrow: 'Why FinAttest exists',
    titleLead: 'Financial data',
    titleEm: 'should show its work.',
    lead: 'Most data products hand over a number. FinAttest is an experiment in handing over the number together with its evidence, its definition and the reasons it may not be comparable.',
    primaryCta: 'Open the working prototype',
    secondaryCta: 'Read the full plan',
    dossierAria: 'FinAttest status at a glance',
    dossierKicker: 'Current dossier',
    dossierBadge: 'Synthetic pack',
    stageValue: 'P0 · Delivered',
    stageLabel: 'Prototype stage — a small slice, tested end to end',
    usableLabel: 'usable EBITDA answers',
    factLabel: 'evidence-backed facts',
    conflictLabel: 'conflict blockers',
    snapshotLabel: 'Snapshot',
  },
  principles: [
    {
      title: 'Evidence before certainty',
      body: 'A value is only as good as the trail behind it.',
    },
    {
      title: 'A non-answer is a feature',
      body: 'Not applicable and blocked are useful, different answers.',
    },
    {
      title: 'Comparability is part of the number',
      body: 'Context is not a footnote; it changes what can be concluded.',
    },
    {
      title: 'Scale is earned',
      body: 'No global platform until a small slice proves useful.',
    },
  ],
  why: {
    kicker: 'The problem',
    titleLead: 'A precise number',
    titleEm: 'can still be a bad answer.',
    intro:
      'Financial data is not short of digits. It is short of visible reasoning: what was measured, which definition was used, and whether two rows mean the same thing.',
    problems: [
      {
        tag: '01 · Definitions',
        title: 'The same word hides different arithmetic.',
        body: 'Operating profit, lease treatment, impairment and one-offs vary by standard and company. A metric without a versioned definition is a guess wearing a suit.',
      },
      {
        tag: '02 · Comparability',
        title: 'A clean table invites false rankings.',
        body: 'IFRS and US GAAP, by nature or by function, different year ends and different currencies can all sit side by side without a warning. Accuracy does not make a comparison valid.',
      },
      {
        tag: '03 · Confidence',
        title: 'A score without a trail is theatre.',
        body: 'A decimal or a grade means little if the reader cannot open the input, see the source line and understand why a conflict stopped the calculation.',
      },
    ],
    quote:
      'The unit of trust is not a row in a table. It is an answer that is willing to show its reasoning.',
    quoteBy: 'The working principle behind FinAttest',
  },
  now: {
    kicker: 'Where we are',
    titleLead: 'A small prototype,',
    titleEm: 'deliberately.',
    intro:
      'We reversed the order of the earlier plan. Before any global crawler, message bus or paid API, we built a static, file-driven working paper to test one promise: a financial value can be traced, refused and compared without theatre.',
    deliveredKicker: 'Working today',
    deliveredTitle: 'What is already real',
    capabilities: [
      {
        title: 'Traceable arithmetic',
        body: 'Every derived value opens into its formula, reported inputs, validation gate, evidence grade and filing excerpt.',
      },
      {
        title: 'Rules that refuse',
        body: 'A 0.92% source conflict blocks Kanso’s EBITDA. A bank returns NOT_APPLICABLE instead of a meaningless total.',
      },
      {
        title: 'Time-aware revisions',
        body: 'Cedar & Finch moves from $941m to $957m when a correction becomes known; earlier snapshots cannot see the later version.',
      },
      {
        title: 'Bilingual, inspectable, extensible',
        body: 'English and Chinese switch live; formulas are versioned JSON; the OCR adaptor is an explicit, default-off CLI boundary.',
      },
    ],
    limitsKicker: 'Known limits',
    limitsTitle: 'What is not proven yet',
    limits: [
      {
        title: 'Synthetic fixtures only',
        body: 'No accuracy claim is made about real issuers, real PDFs or real XBRL.',
      },
      {
        title: 'No extraction pipeline',
        body: 'There is no crawler, PDF parser or OCR-to-fact path. The OCR example uses a local mock.',
      },
      {
        title: 'No FX, TTM or peer sets',
        body: 'Currencies and periods are flagged, not converted. Only seven income-statement items are modelled.',
      },
      {
        title: 'No market proof yet',
        body: 'No paying customer, SLA or redistribution sign-off. Demand and curation cost are the next tests.',
      },
    ],
    proofKicker: 'The pack at a glance',
    proofTitle: 'Four cases. Four different dispositions.',
    proofIntro:
      'The same synthetic pack produces a strong number, a weaker-evidence number, a blocked calculation and a non-answer. Every outcome is visible.',
    proofCta: 'Open a working paper',
    proofFootnote:
      'Checked in this repository: 35 unit tests · 21 browser checks · 8 automated accessibility audits · 0 backend services.',
  },
  roadmap: {
    kicker: 'Where it goes next',
    titleLead: 'Earn each step.',
    titleEm: 'Or stop before the next.',
    intro:
      'The plan is deliberately staged: each phase must earn the next, and a failed gate is a reason to stop or narrow — not to add features. The timeline assumes one founder at 20–25 hours a week.',
    gateLabel: 'Exit gate',
    phases: [
      {
        code: 'P0',
        state: 'done',
        status: 'Delivered',
        when: 'Now',
        title: 'Validation prototype',
        body: 'A static, file-driven workbench: evidence grades, comparability flags, point-in-time revisions, bilingual UI, formula sandbox and a default-off OCR boundary.',
        gate: 'Repository checks pass; a first-time reader can explain the flags and the blocked case without coaching.',
      },
      {
        code: 'P1',
        state: 'next',
        status: 'Next',
        when: 'Weeks 1–4 · ~80–100 h',
        title: 'Evidence pilot',
        body: 'Curate 10–12 real issuers across two fiscal years. Interview 5–8 target analysts, follow two of them for two weeks, and record the time spent on every event.',
        gate: 'At least 4/5 readers explain the flags; 2/5 use an output in real work; median curation ≤45 minutes per event; 2 paid pilot commitments at a stated price.',
      },
      {
        code: 'P2',
        state: 'conditional',
        status: 'Only if P1 passes',
        when: 'Weeks 5–12 · ~140–180 h',
        title: 'One-market evidence pipeline',
        body: 'One market first, recommended US SEC EDGAR. 50–100 non-bank issuers, two fiscal years, the same seven items. Automate only after the manual path has been measured.',
        gate: 'Double-reviewed golden set has no known unexplained numeric errors; acceptance precision ≥99%; median refresh ≤20 minutes per issuer; two paid partners still active.',
      },
      {
        code: 'P3',
        state: 'conditional',
        status: 'Only if P2 passes',
        when: 'Weeks 13–24 · ~180–240 h',
        title: 'Hosted commercial beta',
        body: '100–300 US issuers, a read-only API and weekly data packs, one small managed database, object storage for source snapshots, auth and billing. Only now does a backend earn its place.',
        gate: 'At least 3 paying customers renew for two cycles; support stays ≤4 hours per week; infrastructure and tools ≤US$300 per month.',
      },
      {
        code: 'P4',
        state: 'later',
        status: 'Later',
        when: 'After month 6',
        title: 'Expand only where demand pulls',
        body: 'IFRS/ESEF markets, IFRS 18 transition, bank and insurer templates, more notes and history. 10,000+ issuers is a team-and-funding decision, not a near-term milestone.',
        gate: 'Each new segment needs its own golden set, accuracy report and unit economics before it ships.',
      },
    ],
    guardrailTitle: 'The rule between stages',
    guardrail:
      'If comprehension, real workflow use or paid commitment fails, we do not build a crawler or an API to hide it. We narrow the problem, change the deliverable, or stop.',
  },
  join: {
    kicker: 'Where you come in',
    titleLead: 'This should be argued with,',
    titleEm: 'not admired.',
    intro:
      'FinAttest is a working hypothesis, not a finished product. The most useful thing you can do is test it against a real comparison problem and tell us where it breaks.',
    audiences: [
      {
        tag: 'Analysts & researchers',
        title: 'Bring a real comparison.',
        ask: 'Try one issuer pair you already know. Tell us whether the working paper changes your view, saves time, or gets in the way.',
      },
      {
        tag: 'Accounting reviewers',
        title: 'Attack the definitions.',
        ask: 'Where would EBITDA, revenue or lease treatment need a different rule? Show us the filing that should change the design.',
      },
      {
        tag: 'Design partners & builders',
        title: 'Give us a hard case.',
        ask: 'Bring a small, public set of issuers with a workflow you repeat. Builders can inspect the data pack, tests and open issues.',
      },
    ],
    ctaKicker: 'Read, inspect, challenge',
    ctaTitle: 'The workbench is open. The reasoning is in the files.',
    ctaBody:
      'Start with the prototype, then read what is proven and what would make us stop. The repository is deliberately small enough to inspect in one sitting.',
    primaryCta: 'Open the workbench',
    planCta: 'Read plan v3',
    validationCta: 'See the validation note',
    feedbackCta: 'Discuss on GitHub',
    note: 'No sign-up, no tracking, no server to call. Feedback through GitHub Issues is welcome.',
  },
  closing: {
    quote:
      'A trusted financial number is not one that sounds certain. It is one whose reasoning can survive being checked.',
    by: 'FinAttest · working principle',
  },
};

const zh: StoryCopy = {
  metaTitle: '关于 FinAttest — 为什么做、现在如何、以后怎么走',
  hero: {
    eyebrow: '为什么做 FinAttest',
    titleLead: '财务数据，应该',
    titleEm: '把推理过程摆出来。',
    lead: '多数数据产品只交给你一个数字。FinAttest 想验证另一种交付方式：同时给出数字、证据、所用定义，以及它为什么可能不适合直接比较。',
    primaryCta: '打开验证原型',
    secondaryCta: '阅读完整计划',
    dossierAria: 'FinAttest 当前状态概览',
    dossierKicker: '当前档案',
    dossierBadge: '合成数据包',
    stageValue: 'P0 · 已交付',
    stageLabel: '原型阶段——一个小切片，已经从头到尾验证过',
    usableLabel: '份可用的 EBITDA 结果',
    factLabel: '条有证据的事实',
    conflictLabel: '个来源冲突阻断',
    snapshotLabel: '快照',
  },
  principles: [
    {
      title: '先有证据，再谈确定',
      body: '数值的可信度，取决于它背后的证据链。',
    },
    {
      title: '“不回答”也是功能',
      body: '不适用与已阻断，都是有用且不同的结果。',
    },
    {
      title: '可比性是答案的一部分',
      body: '口径背景不是脚注，它决定了数字能说明什么。',
    },
    {
      title: '规模化是结果，不是起点',
      body: '小切片没有证明价值之前，不建全球平台。',
    },
  ],
  why: {
    kicker: '问题在哪里',
    titleLead: '一个精确的数字，',
    titleEm: '也可能是一个糟糕的答案。',
    intro:
      '财务数据并不缺数字。缺的是把推理过程摆在明面上：到底算了什么、用了哪个定义、两行数字是不是在说同一件事。',
    problems: [
      {
        tag: '01 · 定义',
        title: '同一个名称，背后可能是完全不同的算法。',
        body: '营业利润、租赁处理、减值和一次性项目，会随准则与公司而变。没有版本化定义的指标，只是一个穿着西装的猜测。',
      },
      {
        tag: '02 · 可比性',
        title: '一张干净的表格，很容易诱导错误排名。',
        body: 'IFRS 与 US GAAP、按性质与按功能列报、不同财年、不同币种，都可能毫无提示地并排出现。数字准确，不代表比较有效。',
      },
      {
        tag: '03 · 可信度',
        title: '没有证据链的分数，只是表演。',
        body: '如果读者不能点开输入、看到来源行、理解冲突为何阻断计算，小数点和等级都没有多少意义。',
      },
    ],
    quote: '值得信任的不是表格里的一行数字，而是一个愿意展示推理过程的答案。',
    quoteBy: 'FinAttest 的工作原则',
  },
  now: {
    kicker: '现在走到哪里',
    titleLead: '原型很小，',
    titleEm: '但边界很清楚。',
    intro:
      '我们把原计划的顺序反了过来。在没有全球爬虫、消息队列或付费 API 之前，先用一个静态、文件驱动的工作底稿验证一件事：财务数字可以被追溯、被拒绝，也可以不靠表演进行比较。',
    deliveredKicker: '现在已经跑通',
    deliveredTitle: '目前真正成立的东西',
    capabilities: [
      {
        title: '有迹可循的算式',
        body: '每个派生值都能逐层展开：公式、已报告输入、校验门槛、证据等级和申报摘录。',
      },
      {
        title: '懂得拒绝的规则',
        body: '0.92% 的来源冲突会阻断 Kanso 的 EBITDA；银行返回“不适用”，而不是一个没有意义的总数。',
      },
      {
        title: '能回到过去的修订',
        body: '返利更正公开后，Cedar & Finch 从 9.41 亿美元变为 9.57 亿美元；更早的快照看不到后来的版本。',
      },
      {
        title: '双语、可检查、可扩展',
        body: '中英文实时切换；公式是版本化 JSON；OCR 适配层是独立、默认关闭的 CLI 边界。',
      },
    ],
    limitsKicker: '已知边界',
    limitsTitle: '还没有被证明的东西',
    limits: [
      {
        title: '只有合成样例',
        body: '没有对真实发行人、真实 PDF 或真实 XBRL 作出任何准确率声明。',
      },
      {
        title: '没有抽取流水线',
        body: '没有爬虫、PDF 解析器或从 OCR 到事实的路径；OCR 示例使用的是本地模拟服务。',
      },
      {
        title: '没有汇率、TTM 或同业组',
        body: '币种和期间只做提示，不做换算；目前只建模了七个利润表科目。',
      },
      {
        title: '还没有市场验证',
        body: '没有付费客户、SLA 或再分发授权结论；需求和整理成本是下一轮要验证的事。',
      },
    ],
    proofKicker: '数据包一瞥',
    proofTitle: '四个案例，四种结果。',
    proofIntro:
      '同一个合成数据包，给出一个强证据数字、一个弱证据数字、一个被阻断的计算和一个“不适用”。每一种结果都公开原因。',
    proofCta: '打开工作底稿',
    proofFootnote:
      '本仓库已验证：35 个单元测试 · 21 项浏览器检查 · 8 次自动化无障碍审计 · 0 个后台服务。',
  },
  roadmap: {
    kicker: '接下来怎么走',
    titleLead: '每一步，都要先拿到证据。',
    titleEm: '拿不到，就停下。',
    intro:
      '计划刻意分阶段：每一阶段都必须先拿到进入下一阶段的证据；门槛没过，就该停下或收缩，而不是继续加功能。时间估算按一位创始人每周投入 20–25 小时计算。',
    gateLabel: '过关条件',
    phases: [
      {
        code: 'P0',
        state: 'done',
        status: '已交付',
        when: '当前',
        title: '验证原型',
        body: '静态、文件驱动的工作底稿：证据等级、可比性提示、时点修订、双语界面、公式沙盒，以及默认关闭的 OCR 边界。',
        gate: '仓库检查全部通过；第一次接触的人无需提示，就能解释各项提示的含义和被阻断的原因。',
      },
      {
        code: 'P1',
        state: 'next',
        status: '下一步',
        when: '第 1–4 周 · 约 80–100 小时',
        title: '证据试点',
        body: '整理 10–12 家真实发行人、每家两个财年；访谈 5–8 位目标分析师，追踪其中两位两周，并记录每个报告事件的实际耗时。',
        gate: '至少 4/5 的读者能讲清各项提示；2/5 会把结果用于真实工作；每个事件整理耗时中位数不超过 45 分钟；按公开价格拿到 2 份付费试点承诺。',
      },
      {
        code: 'P2',
        state: 'conditional',
        status: 'P1 通过后才做',
        when: '第 5–12 周 · 约 140–180 小时',
        title: '单一市场证据管道',
        body: '先做一个市场，建议从美国 SEC EDGAR 开始：50–100 家非银行发行人、两个财年、同样七个科目。先量化手工路径，再谈自动化。',
        gate: '双人复核的黄金集没有已知且未解释的数值错误；验收精确率不低于 99%；每家发行人的刷新耗时中位数不超过 20 分钟；两家付费合作方仍在持续使用。',
      },
      {
        code: 'P3',
        state: 'conditional',
        status: 'P2 通过后才做',
        when: '第 13–24 周 · 约 180–240 小时',
        title: '托管商业测试版',
        body: '100–300 家美国发行人，只读 API 与每周数据包，一个小型托管数据库，对象存储保存来源快照，加上登录与计费。到这一步，后台才有存在的必要。',
        gate: '至少 3 家付费客户连续续费两个周期；每周支持时间不超过 4 小时；基础设施与工具支出每月不超过 300 美元。',
      },
      {
        code: 'P4',
        state: 'later',
        status: '更远期',
        when: '第 6 个月之后',
        title: '只在有需求拉动时扩张',
        body: 'IFRS/ESEF 市场、IFRS 18 过渡、银行与保险模板、更多附注和历史数据。1 万家发行人需要团队与融资，不是近期里程碑。',
        gate: '每进入一个新细分，都要先有自己的黄金集、准确率报告和单位经济模型，才能上线。',
      },
    ],
    guardrailTitle: '阶段之间的硬规则',
    guardrail:
      '如果读者看不懂、真实工作里用不上，或者没人愿意付费，我们不会靠建爬虫和 API 来掩盖。我们会缩小问题、改变交付物，或者停下来。',
  },
  join: {
    kicker: '需要你参与的地方',
    titleLead: '这个项目需要被质疑，',
    titleEm: '而不是被围观。',
    intro:
      'FinAttest 是一个正在验证的假设，不是完成品。最有价值的参与方式，是拿一个真实的比较问题来试用，并告诉我们它在哪里不成立。',
    audiences: [
      {
        tag: '分析师与研究者',
        title: '带一个真实比较来。',
        ask: '选一对你熟悉的发行人，试用一次。告诉我们这份工作底稿是改变了判断、节省了时间，还是反而碍事。',
      },
      {
        tag: '会计审阅者',
        title: '来挑战这些定义。',
        ask: 'EBITDA、收入或租赁处理在哪些地方需要不同规则？请拿出那份应该改变设计的申报原文。',
      },
      {
        tag: '设计伙伴与开发者',
        title: '给我们一个难题。',
        ask: '带来一小组公开发行人，以及你反复执行的工作流程；开发者可以直接查看数据包、测试和待解决问题。',
      },
    ],
    ctaKicker: '阅读、检查、质疑',
    ctaTitle: '工作台已经打开，推理过程都在文件里。',
    ctaBody:
      '先看原型，再看哪些东西已经被证明、哪些情况会让我们停下来。仓库刻意做得很小，一次坐下来就能看完。',
    primaryCta: '打开工作台',
    planCta: '阅读计划 v3',
    validationCta: '查看验证记录',
    feedbackCta: '在 GitHub 上讨论',
    note: '无需注册、不做跟踪、没有后台可调；欢迎通过 GitHub Issues 提供反馈。',
  },
  closing: {
    quote: '值得信任的财务数字，不是听起来最确定的那个，而是经得起检查的那个。',
    by: 'FinAttest · 工作原则',
  },
};

export const storyCopy: Record<Locale, StoryCopy> = {
  en,
  'zh-CN': zh,
};
