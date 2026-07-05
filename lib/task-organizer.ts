export type TaskPriority = 'High' | 'Medium' | 'Low';
export type TaskDueLabel = 'Today' | 'This Week' | 'Later';
export type TaskStatus = 'todo' | 'done';
export type TaskCategory =
  | '営業'
  | 'CS'
  | '提案資料'
  | '開発'
  | '経理'
  | '社内'
  | 'その他';

export type TaskId = number;
export type ISODateString = string;

interface TaskCore {
  id: TaskId;
  title: string;
  status: TaskStatus;
  category: TaskCategory;
  reason: string;
  manualOrder: number;
  isUrgent: boolean;
  estimatedMinutes: number;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

interface TaskTiming {
  dueDate: ISODateString | null;
  dueText: string;
  dueLabel: TaskDueLabel;
  dueDateText: string;
}

interface TaskPriorityState {
  aiPriority: TaskPriority;
  manualPriority: TaskPriority;
}

export interface Task extends TaskCore, TaskTiming, TaskPriorityState {}
export type OrganizedTask = Task;

const createTimestamp = () => new Date().toISOString();

const normalizeTask = (task: Partial<Task> | null | undefined, fallbackOrder: number): Task => {
  const title = task?.title ?? '';
  const aiPriority = task?.aiPriority ?? 'Medium';
  const manualPriority = task?.manualPriority ?? aiPriority;
  const dueDateText = task?.dueDateText ?? '';
  const dueText = task?.dueText ?? dueDateText;

  return {
    id: task?.id ?? fallbackOrder,
    title,
    dueDate: task?.dueDate ?? null,
    dueText,
    dueLabel: task?.dueLabel ?? 'Later',
    dueDateText,
    aiPriority,
    manualPriority,
    category: task?.category ?? 'その他',
    reason: task?.reason ?? '',
    status: task?.status ?? 'todo',
    manualOrder: fallbackOrder,
    isUrgent: task?.isUrgent ?? false,
    estimatedMinutes: task?.estimatedMinutes ?? 30,
    createdAt: task?.createdAt ?? createTimestamp(),
    updatedAt: task?.updatedAt ?? createTimestamp(),
  };
};

const URGENT_KEYWORDS = [
  '今日',
  '本日',
  '至急',
  'すぐ',
  'クレーム',
  '障害',
  '社長指示',
  'お客様対応',
  '緊急',
];

const HIGH_PRIORITY_KEYWORDS = [
  '明日',
  '商談',
  '見積',
  '提案',
  '契約',
  '顧客',
  '返信',
  'CS',
];

const MEDIUM_PRIORITY_KEYWORDS = ['今週', '週内', '開発', '資料作成', '確認'];
const LOW_PRIORITY_KEYWORDS = ['整理', '調査', '後で', 'ルーティン', '数字入力', 'HubSpot更新'];

const CATEGORY_RULES: Array<{ keywords: string[]; category: TaskCategory }> = [
  { keywords: ['商談', '見積', '営業', '顧客'], category: '営業' },
  { keywords: ['CS', '返信', '問い合わせ', 'サポート'], category: 'CS' },
  { keywords: ['提案', '資料', 'deck', 'プレゼン'], category: '提案資料' },
  { keywords: ['開発', '実装', 'コード', 'デバッグ'], category: '開発' },
  { keywords: ['請求', '経費', '経理', '会計'], category: '経理' },
  { keywords: ['会議', '社内', '報告', 'mtg'], category: '社内' },
];

const normalizeText = (value: string) => value.trim();

const cleanTitle = (value: string) =>
  value.replace(/^[\s・\-＊]+/, '').replace(/[\s・\-＊]+$/g, '').trim();

const extractDueDateText = (title: string): string => {
  const normalized = title;

  const patterns = [
    /(今日|本日)(?:\d{1,2}(?::\d{2})?|午前|午後)?/,
    /(明日)(?:午前|午後)?/,
    /(今週(?:中|内)?|週内|来週)/,
    /\d{1,2}\/\d{1,2}(?:\s*[A-Za-z\u3041-\u30ff]+)?/,
    /\d{1,2}月\d{1,2}日/,
    /\d{1,2}時/,
  ];

  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match?.[0]) {
      const result = match[0].replace(/まで$/, '');
      return result.replace(/\s+/g, ' ').trim();
    }
  }

  return '';
};

const detectCategory = (title: string): TaskCategory => {
  const normalized = title.toLowerCase();

  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some((keyword) => normalized.includes(keyword.toLowerCase()))) {
      return rule.category;
    }
  }

  return 'その他';
};

const detectPriority = (title: string): TaskPriority => {
  const normalized = title;

  if (URGENT_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return 'High';
  }

  if (HIGH_PRIORITY_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return 'High';
  }

  if (MEDIUM_PRIORITY_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return 'Medium';
  }

  if (LOW_PRIORITY_KEYWORDS.some((keyword) => normalized.includes(keyword))) {
    return 'Low';
  }

  return 'Medium';
};

const detectDueLabel = (title: string, priority: TaskPriority): TaskDueLabel => {
  const normalized = title;

  if (normalized.includes('今日') || normalized.includes('本日') || normalized.includes('至急') || normalized.includes('すぐ')) {
    return 'Today';
  }

  if (normalized.includes('今週') || normalized.includes('週内') || normalized.includes('来週')) {
    return 'This Week';
  }

  if (priority === 'High') {
    return 'Today';
  }

  if (priority === 'Medium') {
    return 'This Week';
  }

  return 'Later';
};

const buildReason = (title: string, priority: TaskPriority, dueDateText: string): string => {
  if (priority === 'High') {
    return `${title} は期限や対応の緊張感があるため、高優先度として提案しました。`;
  }

  if (priority === 'Low') {
    return `${title} は確認・整理系のため、後続で進める前提で低めにしました。`;
  }

  if (dueDateText) {
    return `${title} は ${dueDateText} を軸に進める内容なので、中程度の優先度にしました。`;
  }

  return `${title} は今週の着手候補として、通常優先度で整理しました。`;
};

export const createTaskFromText = (
  text: string,
  id: number,
  manualOrder: number,
): OrganizedTask => {
  const title = cleanTitle(text);
  const aiPriority = detectPriority(title);
  const dueDateText = extractDueDateText(title);
  const dueLabel = detectDueLabel(title, aiPriority);
  const category = detectCategory(title);
  const reason = buildReason(title, aiPriority, dueDateText);
  const isUrgent = URGENT_KEYWORDS.some((keyword) => title.includes(keyword));
  const createdAt = createTimestamp();

  return normalizeTask(
    {
      id,
      title,
      dueDate: null,
      dueText: dueDateText,
      dueLabel,
      dueDateText,
      aiPriority,
      manualPriority: aiPriority,
      category,
      reason,
      status: 'todo',
      manualOrder,
      isUrgent,
      estimatedMinutes: 30,
      createdAt,
      updatedAt: createdAt,
    },
    manualOrder,
  );
};

export const reindexManualOrders = (tasks: OrganizedTask[]): OrganizedTask[] =>
  tasks.map((task, index) => normalizeTask(task, index));

export const organizeTextToTasks = (input: string, baseId = Date.now()): OrganizedTask[] => {
  const lines = input
    .split(/\r?\n+/)
    .map((line) => normalizeText(line))
    .filter(Boolean);

  return reindexManualOrders(
    lines.map((line, index) => createTaskFromText(line.replace(/^[-*•]\s*/, ''), baseId + index, index)),
  );
};
