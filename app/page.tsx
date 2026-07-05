'use client';

import { useEffect, useMemo, useState } from 'react';
import '../styles/work-os.css';
import {
  createTaskFromText,
  organizeTextToTasks,
  reindexManualOrders,
  type OrganizedTask,
  type TaskCategory,
  type TaskDueLabel,
  type TaskPriority,
} from '../lib/task-organizer';

type ViewMode = 'Inbox' | TaskDueLabel | 'Done';

const initialInput = `・宮川ホームケア提案資料（7/8商談）
・営業報告書の数字入力（今日18:00まで）
・CS返信
・〇〇様へ見積送付（明日午前まで）`;

const navItems: Array<{ id: ViewMode; label: string; hint: string }> = [
  { id: 'Inbox', label: 'Inbox', hint: '入力と整理' },
  { id: 'Today', label: '今日やること', hint: '最優先の仕事' },
  { id: 'This Week', label: '今週', hint: '着手予定' },
  { id: 'Later', label: '後で', hint: '余裕のある仕事' },
  { id: 'Done', label: '完了', hint: '終えた仕事' },
];

const priorityOrder: Record<TaskPriority, number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

const priorityMeta: Record<TaskPriority, { label: string; pillClass: string }> = {
  High: {
    label: '高',
    pillClass: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  Medium: {
    label: '中',
    pillClass: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  Low: {
    label: '低',
    pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
};

const dueLabelText: Record<TaskDueLabel, string> = {
  Today: '今日',
  'This Week': '今週',
  Later: '後で',
};

const categoryBadgeClass: Record<TaskCategory, string> = {
  営業: 'bg-sky-100 text-sky-700',
  CS: 'bg-violet-100 text-violet-700',
  提案資料: 'bg-orange-100 text-orange-700',
  開発: 'bg-emerald-100 text-emerald-700',
  経理: 'bg-stone-100 text-stone-700',
  社内: 'bg-indigo-100 text-indigo-700',
  その他: 'bg-zinc-100 text-zinc-700',
};

const storageKey = 'sawai-os-tasks';

const buildInitialTasks = () => {
  if (typeof window === 'undefined') {
    return organizeTextToTasks(initialInput, 100);
  }

  const raw = window.localStorage.getItem(storageKey);
  if (!raw) {
    return organizeTextToTasks(initialInput, 100);
  }

  try {
    const parsed = JSON.parse(raw) as OrganizedTask[];
    return reindexManualOrders(parsed);
  } catch {
    return organizeTextToTasks(initialInput, 100);
  }
};

const sortTasksForDisplay = (tasks: OrganizedTask[]) =>
  [...tasks].sort((left, right) => {
    if (left.status !== right.status) {
      return left.status === 'todo' ? -1 : 1;
    }

    if (left.manualOrder !== right.manualOrder) {
      return left.manualOrder - right.manualOrder;
    }

    const priorityDelta = priorityOrder[left.manualPriority] - priorityOrder[right.manualPriority];
    if (priorityDelta !== 0) {
      return priorityDelta;
    }

    return left.id - right.id;
  });

export default function HomePage() {
  const [tasks, setTasks] = useState<OrganizedTask[]>(() => buildInitialTasks());
  const [draft, setDraft] = useState('');
  const [activeView, setActiveView] = useState<ViewMode>('Inbox');
  const [expandedTaskIds, setExpandedTaskIds] = useState<number[]>([]);
  const [statusMessage, setStatusMessage] = useState(
    '箇条書きでやることを入力してください。期日や優先度はAIが提案します。',
  );

  useEffect(() => {
    window.localStorage.setItem(storageKey, JSON.stringify(tasks));
  }, [tasks]);

  const orderedTasks = useMemo(() => sortTasksForDisplay(tasks), [tasks]);

  const visibleTasks = useMemo(() => {
    if (activeView === 'Inbox') {
      return orderedTasks.filter((task) => task.status === 'todo');
    }

    if (activeView === 'Done') {
      return orderedTasks.filter((task) => task.status === 'done');
    }

    return orderedTasks.filter((task) => task.status === 'todo' && task.dueLabel === activeView);
  }, [activeView, orderedTasks]);

  const topPriorityTask = useMemo(() => {
    const candidates = orderedTasks.filter((task) => task.status === 'todo' && task.dueLabel === 'Today');
    if (!candidates.length) {
      return null;
    }

    return [...candidates].sort((left, right) => {
      const priorityDelta = priorityOrder[left.manualPriority] - priorityOrder[right.manualPriority];
      if (priorityDelta !== 0) {
        return priorityDelta;
      }

      return left.manualOrder - right.manualOrder;
    })[0];
  }, [orderedTasks]);

  const activeViewLabel = activeView === 'Inbox' ? 'Inbox' : activeView === 'Done' ? '完了' : dueLabelText[activeView];

  const handleOrganize = () => {
    if (!draft.trim()) {
      setStatusMessage('まずはタスクを書いてください。');
      return;
    }

    const parsed = organizeTextToTasks(draft, Date.now()).map((task, index) => ({
      ...task,
      manualOrder: tasks.length + index,
    }));
    setTasks((current) => reindexManualOrders([...parsed, ...current]));
    setStatusMessage(`${parsed.length}件をAI整理しました。期日・優先順位・カテゴリを提案しています。`);
    setDraft('');
  };

  const handleEmergencyAdd = () => {
    const title = draft.trim() || '緊急対応';
    const emergencyTask = createTaskFromText(title, Date.now(), 0);
    const urgentTask: OrganizedTask = {
      ...emergencyTask,
      aiPriority: 'High',
      manualPriority: 'High',
      dueDate: null,
      dueText: '緊急',
      dueLabel: 'Today',
      dueDateText: '緊急',
      isUrgent: true,
      reason: '緊急対応として追加されたため',
      status: 'todo',
      manualOrder: 0,
      estimatedMinutes: 30,
      createdAt: emergencyTask.createdAt,
      updatedAt: emergencyTask.updatedAt,
    };

    setTasks((current) => reindexManualOrders([urgentTask, ...current]));
    setDraft('');
    setStatusMessage('緊急タスクを今日の最優先に追加しました。');
  };

  const handlePriorityChange = (taskId: number, value: TaskPriority) => {
    setTasks((current) =>
      current.map((task) => (task.id === taskId ? { ...task, manualPriority: value } : task)),
    );
  };

  const handleMoveTask = (taskId: number, value: 'up' | 'down') => {
    setTasks((current) => {
      const base = [...current];
      const index = base.findIndex((task) => task.id === taskId);
      if (index < 0) {
        return current;
      }

      const swapIndex = value === 'up' ? index - 1 : index + 1;
      if (swapIndex < 0 || swapIndex >= base.length) {
        return current;
      }

      [base[index], base[swapIndex]] = [base[swapIndex], base[index]];
      return reindexManualOrders(base);
    });
  };

  const handleToggleDone = (taskId: number, checked: boolean) => {
    setTasks((current) =>
      current.map((task) => (task.id === taskId ? { ...task, status: checked ? 'done' : 'todo' } : task)),
    );
  };

  const handleToggleDetail = (taskId: number) => {
    setExpandedTaskIds((current) =>
      current.includes(taskId) ? current.filter((id) => id !== taskId) : [...current, taskId],
    );
  };

  const handleStartPriority = () => {
    setActiveView('Today');
    setStatusMessage('今日の最優先タスクを確認しました。');
  };

  const handleClear = () => {
    setDraft('');
    setStatusMessage('入力をクリアしました。');
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.96),_rgba(248,250,252,0.98))] text-zinc-900">
      <header className="border-b border-zinc-200/80 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.3em] text-zinc-500">AI Work Assistant</p>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-950">Sawai OS</h1>
          </div>
          <div className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-sm text-zinc-600">
            仕事を先に進める、AI整理型ワークOS
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row lg:px-8 lg:py-8">
        <aside className="w-full shrink-0 rounded-[24px] border border-zinc-200 bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.04)] lg:w-64">
          <div className="mb-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.25em] text-zinc-500">Views</h2>
          </div>
          <nav className="space-y-2">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              const count = item.id === 'Inbox'
                ? tasks.filter((task) => task.status === 'todo').length
                : item.id === 'Done'
                  ? tasks.filter((task) => task.status === 'done').length
                  : tasks.filter((task) => task.status === 'todo' && task.dueLabel === item.id).length;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`flex w-full items-center justify-between rounded-2xl px-3 py-3 text-left transition ${
                    isActive ? 'bg-zinc-900 text-white shadow-sm' : 'bg-zinc-50 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <span>
                    <span className="block text-sm font-medium">{item.label}</span>
                    <span className={`mt-1 block text-xs ${isActive ? 'text-zinc-300' : 'text-zinc-500'}`}>
                      {item.hint}
                    </span>
                  </span>
                  <span className={`text-xs ${isActive ? 'text-zinc-300' : 'text-zinc-500'}`}>{count}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="flex-1 space-y-6">
          <section className="rounded-[28px] border border-zinc-200 bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
              <div className="rounded-[24px] border border-rose-100 bg-gradient-to-br from-rose-50 via-white to-white p-5">
                <div className="flex items-center gap-2 text-sm font-medium text-rose-700">
                  <span className="text-lg">🔥</span>
                  <span>今日の最優先</span>
                </div>
                {topPriorityTask ? (
                  <>
                    <h2 className="mt-3 text-xl font-semibold text-zinc-950">{topPriorityTask.title}</h2>
                    <p className="mt-2 text-sm leading-6 text-zinc-600">
                      期限: {topPriorityTask.dueDateText || dueLabelText[topPriorityTask.dueLabel]}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-1 text-sm font-medium ${priorityMeta[topPriorityTask.manualPriority].pillClass}`}>
                        {priorityMeta[topPriorityTask.manualPriority].label}
                      </span>
                      <span className={`rounded-full border px-2.5 py-1 text-sm font-medium ${categoryBadgeClass[topPriorityTask.category]}`}>
                        {topPriorityTask.category}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleStartPriority}
                      className="mt-5 rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700"
                    >
                      開始する
                    </button>
                  </>
                ) : (
                  <>
                    <h2 className="mt-3 text-xl font-semibold text-zinc-950">今日の最優先はまだありません</h2>
                    <p className="mt-2 text-sm leading-6 text-zinc-600">箇条書きを入力して、AIに整理させましょう。</p>
                  </>
                )}
              </div>

              <div>
                <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-sm font-medium text-zinc-500">Inbox入力</p>
                    <h3 className="text-lg font-semibold text-zinc-950">やることを箇条書きで流し込む</h3>
                  </div>
                  <div className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-sm text-zinc-600">
                    AIが期日・優先度を提案
                  </div>
                </div>

                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={'例:\n・宮川ホームケア提案資料（7/8商談）\n・営業報告書の数字入力（今日18:00まで）'}
                  className="min-h-[220px] w-full rounded-[20px] border border-zinc-200 bg-zinc-50 px-4 py-4 text-sm leading-7 text-zinc-800 outline-none ring-0 transition focus:border-zinc-400 focus:bg-white"
                />

                <div className="mt-4 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleOrganize}
                    className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700"
                  >
                    AI整理
                  </button>
                  <button
                    type="button"
                    onClick={handleEmergencyAdd}
                    className="rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-100"
                  >
                    緊急追加
                  </button>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="rounded-full border border-zinc-200 bg-white px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
                  >
                    クリア
                  </button>
                </div>

                <div className="mt-4 rounded-[18px] border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
                  {statusMessage}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-[28px] border border-zinc-200 bg-white p-4 shadow-[0_8px_30px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-zinc-500">タスク一覧</p>
                <h3 className="text-lg font-semibold text-zinc-950">{activeViewLabel}</h3>
              </div>
              <div className="rounded-full bg-zinc-100 px-3 py-1 text-sm text-zinc-600">{visibleTasks.length}件</div>
            </div>

            <div className="overflow-hidden rounded-[22px] border border-zinc-200 bg-zinc-50">
              <div className="hidden border-b border-zinc-200 bg-white px-4 py-3 text-xs font-semibold uppercase tracking-[0.22em] text-zinc-500 lg:grid lg:grid-cols-[36px_minmax(0,1.2fr)_140px_120px_120px_120px_90px] lg:items-center">
                <div />
                <div>タスク</div>
                <div>期日</div>
                <div>カテゴリ</div>
                <div>AI優先度</div>
                <div>現在の優先度</div>
                <div>操作</div>
              </div>

              <div className="divide-y divide-zinc-200">
                {visibleTasks.map((task) => {
                  const isExpanded = expandedTaskIds.includes(task.id);
                  return (
                    <div
                      key={task.id}
                      className={`grid gap-3 px-4 py-4 lg:grid-cols-[36px_minmax(0,1.2fr)_140px_120px_120px_120px_90px] lg:items-center ${task.status === 'done' ? 'opacity-70' : ''}`}
                    >
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          checked={task.status === 'done'}
                          onChange={(event) => handleToggleDone(task.id, event.target.checked)}
                          className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className={`font-semibold text-zinc-900 ${task.status === 'done' ? 'line-through' : ''}`}>
                            {task.title}
                          </p>
                          {task.isUrgent ? (
                            <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700">
                              緊急
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
                          <span className="rounded-full bg-white px-2.5 py-1">
                            {task.dueDateText ? `期日: ${task.dueDateText}` : dueLabelText[task.dueLabel]}
                          </span>
                          <span className={`rounded-full px-2.5 py-1 ${categoryBadgeClass[task.category]}`}>{task.category}</span>
                        </div>
                        {isExpanded && task.reason ? (
                          <p className="mt-3 rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-sm leading-6 text-zinc-600">
                            {task.reason}
                          </p>
                        ) : null}
                      </div>

                      <div className="text-sm text-zinc-600">
                        {task.dueDateText ? task.dueDateText : dueLabelText[task.dueLabel]}
                      </div>

                      <div>
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-sm font-medium ${categoryBadgeClass[task.category]}`}>
                          {task.category}
                        </span>
                      </div>

                      <div>
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-sm font-medium ${priorityMeta[task.aiPriority].pillClass}`}>
                          {priorityMeta[task.aiPriority].label}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2">
                        <select
                          value={task.manualPriority}
                          onChange={(event) => handlePriorityChange(task.id, event.target.value as TaskPriority)}
                          className="rounded-full border border-zinc-200 bg-white px-2.5 py-1.5 text-sm font-medium text-zinc-700 outline-none"
                        >
                          <option value="High">高</option>
                          <option value="Medium">中</option>
                          <option value="Low">低</option>
                        </select>
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-sm font-medium ${priorityMeta[task.manualPriority].pillClass}`}>
                          {priorityMeta[task.manualPriority].label}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 rounded-full border border-zinc-200 bg-white p-1">
                          <button
                            type="button"
                            onClick={() => handleMoveTask(task.id, 'up')}
                            className="rounded-full px-2 py-1 text-sm text-zinc-600 hover:bg-zinc-100"
                            aria-label="上へ"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveTask(task.id, 'down')}
                            className="rounded-full px-2 py-1 text-sm text-zinc-600 hover:bg-zinc-100"
                            aria-label="下へ"
                          >
                            ↓
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleDetail(task.id)}
                          className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50"
                        >
                          {isExpanded ? '閉じる' : '詳細'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
