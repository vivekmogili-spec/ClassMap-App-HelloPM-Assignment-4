import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Search } from 'lucide-react';
import { getScoreLabel, getScoreStyles } from '../lib/adaptive';
import {
  AttemptDoc,
  TOPICS,
  TOPIC_LABELS,
  TestDoc,
  TopicKey,
} from '../types/classmap';

interface ClassPerformanceDashboardProps {
  tests: TestDoc[];
  attempts: AttemptDoc[];
  fixedTestId?: string;
  externalShowSample?: boolean;
  hideControlsBar?: boolean;
  onSelectStudent: (testId: string, attemptId: string) => void;
  onOpenClassMap?: (testId: string) => void;
}

type HeatmapSort =
  | 'struggling'
  | 'strongest'
  | 'name'
  | TopicKey;

type HistorySort =
  | 'newest'
  | 'oldest'
  | 'lowest'
  | 'highest'
  | 'student';

interface TopicAverageDatum {
  topic: TopicKey;
  label: string;
  avgScore: number;
  avgPct: number;
  tier: 'Weak' | 'Okay' | 'Strong';
  barLabel: string;
  fill: string;
  weakCount: number;
  okayCount: number;
  strongCount: number;
  totalStudents: number;
}

interface TestTrendDatum {
  testId: string;
  testName: string;
  shortLabel: string;
  dateLabel: string;
  finishedCount: number;
  fractions: number;
  equations: number;
  percentages: number;
  geometry: number;
  classAvgTotal: number;
}

interface HeatmapCellDatum {
  x: number;
  y: number;
  colKey: TopicKey | 'total';
  colLabel: string;
  studentName: string;
  studentLabel: string;
  testName: string;
  testId: string;
  attemptId: string;
  score: number;
  maxScore: number;
  tier: 'Weak' | 'Okay' | 'Strong';
  fill: string;
  stroke: string;
  textColor: string;
  isSample: boolean;
}

const HEATMAP_COLUMNS: { key: TopicKey | 'total'; label: string }[] = [
  { key: 'fractions', label: 'Fractions' },
  { key: 'equations', label: 'Equations' },
  { key: 'percentages', label: 'Percentages' },
  { key: 'geometry', label: 'Geometry' },
  { key: 'total', label: 'Total (/32)' },
];

function formatShortDate(date: Date | null): string {
  if (!date) return 'Just now';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getAverageTier(avgScore: number): 'Weak' | 'Okay' | 'Strong' {
  if (avgScore < 4) return 'Weak';
  if (avgScore < 6) return 'Okay';
  return 'Strong';
}

function getAverageBarFill(tier: 'Weak' | 'Okay' | 'Strong'): string {
  if (tier === 'Weak') return '#C94A38';
  if (tier === 'Okay') return '#C98A1B';
  return '#2A7B42';
}

function getTopicCellStyle(score: number): {
  tier: 'Weak' | 'Okay' | 'Strong';
  fill: string;
  stroke: string;
  textColor: string;
} {
  if (score <= 1) {
    return { tier: 'Weak', fill: '#F4BEB8', stroke: '#D97C72', textColor: '#6E1409' };
  }
  if (score <= 3) {
    return { tier: 'Weak', fill: '#F8D7D3', stroke: '#E5A39B', textColor: '#8A1F11' };
  }
  if (score <= 5) {
    return { tier: 'Okay', fill: '#FCE7B2', stroke: '#E4BF64', textColor: '#6B4200' };
  }
  if (score <= 7) {
    return { tier: 'Strong', fill: '#D9EEDB', stroke: '#97C99E', textColor: '#174B23' };
  }
  return { tier: 'Strong', fill: '#B8E0BE', stroke: '#77B981', textColor: '#113D1B' };
}

function getTotalCellStyle(total: number): {
  tier: 'Weak' | 'Okay' | 'Strong';
  fill: string;
  stroke: string;
  textColor: string;
} {
  if (total <= 12) {
    return { tier: 'Weak', fill: '#F8D7D3', stroke: '#E5A39B', textColor: '#8A1F11' };
  }
  if (total <= 23) {
    return { tier: 'Okay', fill: '#FCE7B2', stroke: '#E4BF64', textColor: '#6B4200' };
  }
  return { tier: 'Strong', fill: '#CDE8D1', stroke: '#87C491', textColor: '#1B5428' };
}

interface BarTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: TopicAverageDatum }>;
}

const TopicBarTooltip: React.FC<BarTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-3 text-sm shadow-sm space-y-1">
      <p className="font-semibold text-[#1A1C22]">{d.label}</p>
      <p className="text-[#1A1C22] tabular-nums">
        Average: {d.avgScore.toFixed(1)} / 8 pts ({d.avgPct}%) · {d.tier}
      </p>
      <p className="text-xs text-[#5B5F6B] tabular-nums">
        Strong: {d.strongCount} · Okay: {d.okayCount} · Weak: {d.weakCount}
      </p>
    </div>
  );
};

interface TrendTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: TestTrendDatum }>;
}

const TestTrendTooltip: React.FC<TrendTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-3 text-sm shadow-sm space-y-1">
      <p className="font-semibold text-[#1A1C22]">{d.testName}</p>
      <p className="text-xs text-[#5B5F6B]">
        {d.dateLabel} · {d.finishedCount} {d.finishedCount === 1 ? 'student' : 'students'} finished
      </p>
      <p className="text-[#1A1C22] font-medium tabular-nums">
        Class avg: {d.classAvgTotal.toFixed(1)} / 32 pts
      </p>
      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs text-[#1A1C22] tabular-nums pt-0.5">
        <span>Fractions: {d.fractions.toFixed(1)}/8</span>
        <span>Equations: {d.equations.toFixed(1)}/8</span>
        <span>Percentages: {d.percentages.toFixed(1)}/8</span>
        <span>Geometry: {d.geometry.toFixed(1)}/8</span>
      </div>
    </div>
  );
};

interface HeatmapTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: HeatmapCellDatum }>;
}

const HeatmapCellTooltip: React.FC<HeatmapTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const cell = payload[0].payload;
  const pct = Math.round((cell.score / cell.maxScore) * 100);
  return (
    <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-3 text-sm shadow-sm space-y-1">
      <p className="font-semibold text-[#1A1C22]">
        {cell.studentName} · {cell.colLabel}
      </p>
      <p className="text-[#1A1C22] tabular-nums">
        Score: {cell.score} / {cell.maxScore} pts ({pct}%) · {cell.tier}
      </p>
      {cell.testName && (
        <p className="text-xs text-[#5B5F6B]">{cell.testName}</p>
      )}
      <p className="text-xs text-[#2F4BD8]">Click to open student breakdown</p>
    </div>
  );
};

interface CustomScatterCellProps {
  cx?: number;
  cy?: number;
  payload?: HeatmapCellDatum;
  isActive?: boolean;
  cellWidth: number;
  cellHeight: number;
  onSelect: (cell: HeatmapCellDatum) => void;
}

const HeatmapCellShape: React.FC<CustomScatterCellProps> = ({
  cx,
  cy,
  payload,
  isActive,
  cellWidth,
  cellHeight,
  onSelect,
}) => {
  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) {
    return null;
  }
  const x = cx - cellWidth / 2;
  const y = cy - cellHeight / 2;
  const scoreText = `${payload.score}/${payload.maxScore}`;

  return (
    <g
      onClick={() => onSelect(payload)}
      style={{ cursor: 'pointer' }}
      role="button"
      tabIndex={0}
      aria-label={`${payload.studentName}, ${payload.colLabel}: ${payload.score} of ${payload.maxScore}, ${payload.tier}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(payload);
        }
      }}
    >
      <rect
        x={x}
        y={y}
        width={cellWidth}
        height={cellHeight}
        rx={6}
        fill={payload.fill}
        stroke={isActive ? '#1A1C22' : payload.stroke}
        strokeWidth={isActive ? 2 : 1}
      />
      <text
        x={cx}
        y={cy - 3}
        textAnchor="middle"
        dominantBaseline="central"
        fill={payload.textColor}
        fontSize={12}
        fontWeight={600}
        style={{ fontVariantNumeric: 'tabular-nums', pointerEvents: 'none' }}
      >
        {scoreText}
      </text>
      <text
        x={cx}
        y={cy + 11}
        textAnchor="middle"
        dominantBaseline="central"
        fill={payload.textColor}
        fontSize={10}
        fontWeight={500}
        style={{ pointerEvents: 'none' }}
      >
        {payload.tier}
      </text>
    </g>
  );
};

export const ClassPerformanceDashboard: React.FC<ClassPerformanceDashboardProps> = ({
  tests,
  attempts,
  fixedTestId,
  externalShowSample,
  hideControlsBar = false,
  onSelectStudent,
  onOpenClassMap,
}) => {
  const [selectedTestId, setSelectedTestId] = useState<string>(fixedTestId ?? 'all');
  const [sortBy, setSortBy] = useState<HeatmapSort>('struggling');
  const [internalShowSample, setInternalShowSample] = useState(false);
  const [sampleToggledByUser, setSampleToggledByUser] = useState(false);

  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | 'finished' | 'in_progress'>('all');
  const [historySort, setHistorySort] = useState<HistorySort>('newest');

  const heatmapWrapperRef = useRef<HTMLDivElement | null>(null);
  const [heatmapPlotContainerWidth, setHeatmapPlotContainerWidth] = useState(640);

  useEffect(() => {
    if (fixedTestId) {
      setSelectedTestId(fixedTestId);
    }
  }, [fixedTestId]);

  useEffect(() => {
    const el = heatmapWrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const next = el.clientWidth;
      if (next > 0) setHeatmapPlotContainerWidth(next);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const testById = useMemo(() => {
    const map = new Map<string, TestDoc>();
    for (const t of tests) {
      map.set(t.id, t);
    }
    return map;
  }, [tests]);

  const effectiveTestId = fixedTestId ?? selectedTestId;

  const scopedAttempts = useMemo(() => {
    return attempts.filter((a) => {
      if (effectiveTestId !== 'all' && a.testId !== effectiveTestId) return false;
      return true;
    });
  }, [attempts, effectiveTestId]);

  const scopedFinishedAttempts = useMemo(
    () => scopedAttempts.filter((a) => a.status === 'finished'),
    [scopedAttempts],
  );

  const realFinished = useMemo(
    () => scopedFinishedAttempts.filter((a) => !a.isSample),
    [scopedFinishedAttempts],
  );
  const sampleFinished = useMemo(
    () => scopedFinishedAttempts.filter((a) => a.isSample),
    [scopedFinishedAttempts],
  );

  const hasReal = realFinished.length > 0;
  const hasSample = sampleFinished.length > 0;

  useEffect(() => {
    if (typeof externalShowSample === 'boolean') return;
    if (!sampleToggledByUser) {
      setInternalShowSample(hasSample && !hasReal);
    }
  }, [externalShowSample, hasSample, hasReal, sampleToggledByUser]);

  const showSample =
    typeof externalShowSample === 'boolean' ? externalShowSample : internalShowSample;

  const visibleStudents = useMemo(() => {
    return scopedFinishedAttempts.filter((a) => showSample || !a.isSample);
  }, [scopedFinishedAttempts, showSample]);

  const sortedStudents = useMemo(() => {
    return [...visibleStudents].sort((a, b) => {
      if (sortBy === 'struggling') {
        if (a.totalPoints !== b.totalPoints) return a.totalPoints - b.totalPoints;
        return a.studentName.localeCompare(b.studentName);
      }
      if (sortBy === 'strongest') {
        if (a.totalPoints !== b.totalPoints) return b.totalPoints - a.totalPoints;
        return a.studentName.localeCompare(b.studentName);
      }
      if (sortBy === 'name') {
        return a.studentName.localeCompare(b.studentName);
      }
      const diff = a.topicScores[sortBy] - b.topicScores[sortBy];
      if (diff !== 0) return diff;
      return a.studentName.localeCompare(b.studentName);
    });
  }, [visibleStudents, sortBy]);

  const topicAverages: TopicAverageDatum[] = useMemo(() => {
    const count = visibleStudents.length;
    return TOPICS.map((topic) => {
      if (count === 0) {
        return {
          topic,
          label: TOPIC_LABELS[topic],
          avgScore: 0,
          avgPct: 0,
          tier: 'Weak',
          barLabel: '0.0 / 8',
          fill: getAverageBarFill('Weak'),
          weakCount: 0,
          okayCount: 0,
          strongCount: 0,
          totalStudents: 0,
        };
      }
      let sum = 0;
      let weakCount = 0;
      let okayCount = 0;
      let strongCount = 0;
      for (const s of visibleStudents) {
        const pts = s.topicScores[topic];
        sum += pts;
        const label = getScoreLabel(pts);
        if (label === 'Weak') weakCount += 1;
        else if (label === 'Okay') okayCount += 1;
        else strongCount += 1;
      }
      const avgScore = Math.round((sum / count) * 10) / 10;
      const avgPct = Math.round((avgScore / 8) * 100);
      const tier = getAverageTier(avgScore);
      return {
        topic,
        label: TOPIC_LABELS[topic],
        avgScore,
        avgPct,
        tier,
        barLabel: `${avgScore.toFixed(1)} / 8 · ${tier}`,
        fill: getAverageBarFill(tier),
        weakCount,
        okayCount,
        strongCount,
        totalStudents: count,
      };
    });
  }, [visibleStudents]);

  const overviewStats = useMemo(() => {
    const totalStudents = visibleStudents.length;
    const inProgressCount = scopedAttempts.filter(
      (a) => a.status === 'in_progress' && (showSample || !a.isSample),
    ).length;

    if (totalStudents === 0) {
      return {
        totalStudents: 0,
        inProgressCount,
        avgTotal: 0,
        avgPct: 0,
        strongStudents: 0,
        needsSupportStudents: 0,
        weakestTopic: null as TopicAverageDatum | null,
      };
    }

    let totalSum = 0;
    let strongStudents = 0;
    let needsSupportStudents = 0;

    for (const s of visibleStudents) {
      totalSum += s.totalPoints;
      if (s.totalPoints >= 24) strongStudents += 1;
      if (s.totalPoints <= 12) needsSupportStudents += 1;
    }

    const avgTotal = Math.round((totalSum / totalStudents) * 10) / 10;
    const avgPct = Math.round((avgTotal / 32) * 100);
    const weakestTopic = [...topicAverages].sort((a, b) => a.avgScore - b.avgScore)[0] ?? null;

    return {
      totalStudents,
      inProgressCount,
      avgTotal,
      avgPct,
      strongStudents,
      needsSupportStudents,
      weakestTopic,
    };
  }, [visibleStudents, scopedAttempts, showSample, topicAverages]);

  // Cross-test historical summaries and trend (chronological oldest -> newest for trend line)
  const testHistoryRows = useMemo(() => {
    const orderedTests = [...tests].sort(
      (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
    );
    return orderedTests.map((t) => {
      const testAttempts = attempts.filter((a) => a.testId === t.id && (showSample || !a.isSample));
      const finished = testAttempts.filter((a) => a.status === 'finished');
      const inProgress = testAttempts.filter((a) => a.status === 'in_progress');
      const count = finished.length;

      const avgByTopic: Record<TopicKey, number> = {
        fractions: 0,
        equations: 0,
        percentages: 0,
        geometry: 0,
      };
      let avgTotal = 0;

      if (count > 0) {
        let totalSum = 0;
        for (const a of finished) {
          totalSum += a.totalPoints;
          for (const topic of TOPICS) {
            avgByTopic[topic] += a.topicScores[topic];
          }
        }
        avgTotal = Math.round((totalSum / count) * 10) / 10;
        for (const topic of TOPICS) {
          avgByTopic[topic] = Math.round((avgByTopic[topic] / count) * 10) / 10;
        }
      }

      const weakestTopic =
        count > 0
          ? [...TOPICS].sort((a, b) => avgByTopic[a] - avgByTopic[b])[0]
          : null;

      return {
        test: t,
        finishedCount: count,
        inProgressCount: inProgress.length,
        avgByTopic,
        avgTotal,
        weakestTopic,
      };
    });
  }, [tests, attempts, showSample]);

  const trendData: TestTrendDatum[] = useMemo(() => {
    return [...testHistoryRows]
      .filter((row) => row.finishedCount > 0)
      .sort((a, b) => (a.test.createdAt?.getTime() ?? 0) - (b.test.createdAt?.getTime() ?? 0))
      .map((row) => ({
        testId: row.test.id,
        testName: row.test.name,
        shortLabel:
          row.test.name.length > 14 ? `${row.test.name.slice(0, 14)}…` : row.test.name,
        dateLabel: formatShortDate(row.test.createdAt),
        finishedCount: row.finishedCount,
        fractions: row.avgByTopic.fractions,
        equations: row.avgByTopic.equations,
        percentages: row.avgByTopic.percentages,
        geometry: row.avgByTopic.geometry,
        classAvgTotal: row.avgTotal,
      }));
  }, [testHistoryRows]);

  // Unified historical attempts ledger (includes both finished and in_progress across all/selected tests)
  const historicalAttemptRows = useMemo(() => {
    const queryLower = historySearch.trim().toLowerCase();
    const pool = scopedAttempts.filter((a) => {
      if (!showSample && a.isSample) return false;
      if (historyStatusFilter !== 'all' && a.status !== historyStatusFilter) return false;
      if (queryLower) {
        const tName = testById.get(a.testId)?.name ?? '';
        const matchesStudent = a.studentName.toLowerCase().includes(queryLower);
        const matchesTest = tName.toLowerCase().includes(queryLower);
        if (!matchesStudent && !matchesTest) return false;
      }
      return true;
    });

    const getAttemptTime = (a: AttemptDoc) =>
      (a.finishedAt ?? a.startedAt ?? testById.get(a.testId)?.createdAt)?.getTime() ?? 0;

    return [...pool].sort((a, b) => {
      if (historySort === 'newest') return getAttemptTime(b) - getAttemptTime(a);
      if (historySort === 'oldest') return getAttemptTime(a) - getAttemptTime(b);
      if (historySort === 'lowest') {
        if (a.totalPoints !== b.totalPoints) return a.totalPoints - b.totalPoints;
        return a.studentName.localeCompare(b.studentName);
      }
      if (historySort === 'highest') {
        if (a.totalPoints !== b.totalPoints) return b.totalPoints - a.totalPoints;
        return a.studentName.localeCompare(b.studentName);
      }
      return a.studentName.localeCompare(b.studentName);
    });
  }, [scopedAttempts, showSample, historyStatusFilter, historySearch, historySort, testById]);

  const { heatmapData, studentLabels } = useMemo(() => {
    const cells: HeatmapCellDatum[] = [];
    const labels: string[] = [];

    sortedStudents.forEach((student, rowIdx) => {
      const testName = testById.get(student.testId)?.name ?? '';
      const displayLabel =
        effectiveTestId === 'all' && tests.length > 1 && testName
          ? `${student.studentName} · ${testName.slice(0, 10)}`
          : student.studentName;
      labels.push(displayLabel);

      TOPICS.forEach((topic, colIdx) => {
        const score = student.topicScores[topic];
        const style = getTopicCellStyle(score);
        cells.push({
          x: colIdx,
          y: rowIdx,
          colKey: topic,
          colLabel: TOPIC_LABELS[topic],
          studentName: student.studentName,
          studentLabel: displayLabel,
          testName,
          testId: student.testId,
          attemptId: student.id,
          score,
          maxScore: 8,
          tier: style.tier,
          fill: style.fill,
          stroke: style.stroke,
          textColor: style.textColor,
          isSample: student.isSample,
        });
      });

      const totalStyle = getTotalCellStyle(student.totalPoints);
      cells.push({
        x: 4,
        y: rowIdx,
        colKey: 'total',
        colLabel: 'Total',
        studentName: student.studentName,
        studentLabel: displayLabel,
        testName,
        testId: student.testId,
        attemptId: student.id,
        score: student.totalPoints,
        maxScore: 32,
        tier: totalStyle.tier,
        fill: totalStyle.fill,
        stroke: totalStyle.stroke,
        textColor: totalStyle.textColor,
        isSample: student.isSample,
      });
    });

    return { heatmapData: cells, studentLabels: labels };
  }, [sortedStudents, testById, effectiveTestId, tests.length]);

  const rowHeight = 48;
  const chartMarginTop = 12;
  const xAxisHeight = 32;
  const chartMarginBottom = 12;
  const chartMarginLeft = 8;
  const yAxisWidth = effectiveTestId === 'all' && tests.length > 1 ? 136 : 108;
  const chartMarginRight = 16;

  const effectiveChartWidth = Math.max(heatmapPlotContainerWidth, 580);
  const plotWidth = Math.max(
    effectiveChartWidth - chartMarginLeft - yAxisWidth - chartMarginRight,
    300,
  );
  const cellWidth = Math.max(66, Math.floor(plotWidth / 5) - 8);
  const cellHeight = 38;
  const heatmapHeight = Math.max(
    180,
    sortedStudents.length * rowHeight + chartMarginTop + xAxisHeight + chartMarginBottom,
  );
  const yTicks = useMemo(
    () => sortedStudents.map((_, idx) => idx),
    [sortedStudents],
  );

  if (tests.length === 0 && attempts.length === 0) {
    return null;
  }

  return (
    <section
      className="space-y-4"
      aria-labelledby={hideControlsBar ? undefined : 'class-performance-heading'}
    >
      {!hideControlsBar && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <h2
              id="class-performance-heading"
              className="text-lg font-semibold text-[#1A1C22]"
            >
              All class tests &amp; historical results
            </h2>
            <p className="text-sm text-[#5B5F6B]">
              Combined proficiency metrics, score heatmap, and complete student history across tests
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tests.length > 1 && !fixedTestId && (
              <>
                <label className="sr-only" htmlFor="dashboard-test-filter">
                  Filter by test
                </label>
                <select
                  id="dashboard-test-filter"
                  value={selectedTestId}
                  onChange={(e) => setSelectedTestId(e.target.value)}
                  className="min-h-[44px] px-3 py-2 bg-white border border-[#E3E3DD] rounded-[10px] text-sm font-medium text-[#1A1C22] focus:outline-none focus:border-[#2F4BD8] cursor-pointer"
                >
                  <option value="all">All tests ({tests.length})</option>
                  {tests.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </>
            )}

            {hasSample && typeof externalShowSample !== 'boolean' && (
              <label className="inline-flex items-center gap-2 min-h-[44px] px-3 py-2 rounded-[10px] bg-white border border-[#E3E3DD] text-sm text-[#1A1C22] cursor-pointer whitespace-nowrap shrink-0">
                <input
                  type="checkbox"
                  checked={showSample}
                  onChange={(e) => {
                    setSampleToggledByUser(true);
                    setInternalShowSample(e.target.checked);
                  }}
                  className="w-4 h-4 accent-[#2F4BD8]"
                />
                <span>Show sample students ({sampleFinished.length})</span>
              </label>
            )}
          </div>
        </div>
      )}

      {showSample && hasSample && !hideControlsBar && (
        <div className="bg-[#FCE7B2] text-[#6B4200] rounded-[10px] px-4 py-3 text-sm font-medium">
          Showing sample class data. Real student scores replace sample data by default once a student finishes.
        </div>
      )}

      {visibleStudents.length === 0 && historicalAttemptRows.length === 0 ? (
        <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-3">
          <p className="text-base text-[#1A1C22]">
            No student test attempts recorded yet for this view.
          </p>
          <p className="text-sm text-[#5B5F6B]">
            Once students start or complete any test, their scores, topic averages, heatmap, and historical log will appear here automatically.
          </p>
          {onOpenClassMap && tests[0] && (
            <button
              type="button"
              onClick={() => onOpenClassMap(effectiveTestId !== 'all' ? effectiveTestId : tests[0].id)}
              className="min-h-[44px] px-4 py-2 rounded-[10px] bg-white border border-[#E3E3DD] text-sm font-medium text-[#2F4BD8] hover:bg-[#F7F7F4] transition-colors cursor-pointer"
            >
              Open class map to share link or load sample class
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {!hideControlsBar && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 space-y-1">
                <p className="text-xs font-medium text-[#5B5F6B]">Class average</p>
                <p className="text-xl font-semibold text-[#1A1C22] tabular-nums">
                  {overviewStats.avgTotal.toFixed(1)} / 32
                </p>
                <p className="text-xs text-[#5B5F6B] tabular-nums">
                  {overviewStats.avgPct}% · {overviewStats.totalStudents} finished
                  {overviewStats.inProgressCount > 0 ? ` · ${overviewStats.inProgressCount} active` : ''}
                </p>
              </div>

              <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 space-y-1">
                <p className="text-xs font-medium text-[#5B5F6B]">Weakest topic</p>
                <p className="text-xl font-semibold text-[#1A1C22] truncate">
                  {overviewStats.weakestTopic?.label ?? '—'}
                </p>
                <p className="text-xs text-[#8A1F11] tabular-nums">
                  Avg {overviewStats.weakestTopic?.avgScore.toFixed(1) ?? '0.0'} / 8 ·{' '}
                  {overviewStats.weakestTopic?.weakCount ?? 0} weak
                </p>
              </div>

              <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 space-y-1">
                <p className="text-xs font-medium text-[#5B5F6B]">Performing well</p>
                <p className="text-xl font-semibold text-[#1B5428] tabular-nums">
                  {overviewStats.strongStudents} of {overviewStats.totalStudents}
                </p>
                <p className="text-xs text-[#5B5F6B]">Strong overall (24–32 pts)</p>
              </div>

              <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 space-y-1">
                <p className="text-xs font-medium text-[#5B5F6B]">Needs support</p>
                <p className="text-xl font-semibold text-[#8A1F11] tabular-nums">
                  {overviewStats.needsSupportStudents} of {overviewStats.totalStudents}
                </p>
                <p className="text-xs text-[#5B5F6B]">Weak overall (0–12 pts)</p>
              </div>
            </div>
          )}

          {visibleStudents.length > 0 && (
            <>
              <div className={`grid grid-cols-1 ${!hideControlsBar && trendData.length >= 2 ? 'lg:grid-cols-2' : ''} gap-4`}>
                <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-[#1A1C22]">
                        Average proficiency by topic
                      </h3>
                      <p className="text-xs text-[#5B5F6B]">
                        Mean student score out of 8 points across {visibleStudents.length}{' '}
                        {visibleStudents.length === 1 ? 'submission' : 'submissions'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5B5F6B]">
                      <span>Weak &lt; 4</span>
                      <span aria-hidden="true">·</span>
                      <span>Okay 4–5.9</span>
                      <span aria-hidden="true">·</span>
                      <span>Strong 6–8</span>
                    </div>
                  </div>

                  <div className="w-full h-[250px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={topicAverages}
                        margin={{ top: 24, right: 16, left: 0, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E3E3DD" vertical={false} />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: '#1A1C22', fontSize: 13, fontWeight: 500 }}
                          axisLine={{ stroke: '#E3E3DD' }}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 8]}
                          ticks={[0, 2, 4, 6, 8]}
                          tick={{ fill: '#5B5F6B', fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                          width={32}
                        />
                        <ReferenceLine
                          y={4}
                          stroke="#6B4200"
                          strokeDasharray="4 4"
                          strokeOpacity={0.45}
                        />
                        <ReferenceLine
                          y={6}
                          stroke="#1B5428"
                          strokeDasharray="4 4"
                          strokeOpacity={0.45}
                        />
                        <Tooltip content={<TopicBarTooltip />} cursor={{ fill: '#F7F7F4' }} />
                        <Bar dataKey="avgScore" radius={[6, 6, 0, 0]} maxBarSize={68}>
                          {topicAverages.map((entry) => (
                            <Cell key={entry.topic} fill={entry.fill} />
                          ))}
                          <LabelList
                            dataKey="barLabel"
                            position="top"
                            fill="#1A1C22"
                            fontSize={12}
                            fontWeight={600}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {!hideControlsBar && trendData.length >= 2 && (
                  <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 space-y-4">
                    <div>
                      <h3 className="text-base font-semibold text-[#1A1C22]">
                        Historical trend across tests
                      </h3>
                      <p className="text-xs text-[#5B5F6B]">
                        Average score per topic (0–8) from oldest to newest test
                      </p>
                    </div>

                    <div className="w-full h-[250px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={trendData}
                          margin={{ top: 12, right: 16, left: 0, bottom: 8 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E3E3DD" vertical={false} />
                          <XAxis
                            dataKey="shortLabel"
                            tick={{ fill: '#1A1C22', fontSize: 12 }}
                            axisLine={{ stroke: '#E3E3DD' }}
                            tickLine={false}
                          />
                          <YAxis
                            domain={[0, 8]}
                            ticks={[0, 2, 4, 6, 8]}
                            tick={{ fill: '#5B5F6B', fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                            width={32}
                          />
                          <Tooltip content={<TestTrendTooltip />} />
                          <Legend wrapperStyle={{ fontSize: 12 }} />
                          <Line
                            type="monotone"
                            dataKey="fractions"
                            name="Fractions"
                            stroke="#2F4BD8"
                            strokeWidth={2}
                            dot={{ r: 4 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="equations"
                            name="Equations"
                            stroke="#C94A38"
                            strokeWidth={2}
                            dot={{ r: 4 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="percentages"
                            name="Percentages"
                            stroke="#C98A1B"
                            strokeWidth={2}
                            dot={{ r: 4 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="geometry"
                            name="Geometry"
                            stroke="#1B5428"
                            strokeWidth={2}
                            dot={{ r: 4 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#1A1C22]">
                      Student proficiency heatmap
                    </h3>
                    <p className="text-xs text-[#5B5F6B]">
                      Darker red highlights students needing immediate help. Click any cell to inspect answers.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-[#5B5F6B] mr-1">Order:</span>
                    {(
                      [
                        { key: 'struggling', label: 'Needs support first' },
                        { key: 'strongest', label: 'Top first' },
                        { key: 'name', label: 'Name A-Z' },
                        { key: 'fractions', label: 'Fractions' },
                        { key: 'equations', label: 'Equations' },
                        { key: 'percentages', label: 'Percentages' },
                        { key: 'geometry', label: 'Geometry' },
                      ] as { key: HeatmapSort; label: string }[]
                    ).map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        onClick={() => setSortBy(option.key)}
                        className={`min-h-[36px] px-2.5 py-1 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          sortBy === option.key
                            ? 'bg-[#2F4BD8] text-white'
                            : 'bg-[#F7F7F4] text-[#1A1C22] hover:bg-[#E3E3DD]/60'
                        }`}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#1A1C22]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3.5 h-3.5 rounded-[3px] bg-[#F4BEB8] border border-[#D97C72]" aria-hidden="true" />
                    <span>0–1 pts · Weak (urgent)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3.5 h-3.5 rounded-[3px] bg-[#F8D7D3] border border-[#E5A39B]" aria-hidden="true" />
                    <span>2–3 pts · Weak</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3.5 h-3.5 rounded-[3px] bg-[#FCE7B2] border border-[#E4BF64]" aria-hidden="true" />
                    <span>4–5 pts · Okay</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3.5 h-3.5 rounded-[3px] bg-[#D9EEDB] border border-[#97C99E]" aria-hidden="true" />
                    <span>6–7 pts · Strong</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block w-3.5 h-3.5 rounded-[3px] bg-[#B8E0BE] border border-[#77B981]" aria-hidden="true" />
                    <span>8 pts · Strong (mastery)</span>
                  </span>
                </div>

                <p className="text-xs text-[#5B5F6B] sm:hidden">
                  Swipe heatmap sideways to see all columns.
                </p>

                <div ref={heatmapWrapperRef} className="w-full overflow-x-auto">
                  <div style={{ minWidth: 580, height: heatmapHeight }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart
                        margin={{
                          top: chartMarginTop,
                          right: chartMarginRight,
                          bottom: chartMarginBottom,
                          left: chartMarginLeft,
                        }}
                      >
                        <XAxis
                          type="number"
                          dataKey="x"
                          domain={[-0.5, 4.5]}
                          ticks={[0, 1, 2, 3, 4]}
                          orientation="top"
                          height={xAxisHeight}
                          interval={0}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#1A1C22', fontSize: 12, fontWeight: 600 }}
                          tickFormatter={(val) => HEATMAP_COLUMNS[Number(val)]?.label ?? ''}
                        />
                        <YAxis
                          type="number"
                          dataKey="y"
                          reversed
                          domain={[-0.5, Math.max(sortedStudents.length - 0.5, 0.5)]}
                          ticks={yTicks}
                          interval={0}
                          width={yAxisWidth}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: '#1A1C22', fontSize: 12, fontWeight: 500 }}
                          tickFormatter={(val) => studentLabels[Number(val)] ?? ''}
                        />
                        <Tooltip
                          cursor={false}
                          content={<HeatmapCellTooltip />}
                        />
                        <Scatter
                          data={heatmapData}
                          isAnimationActive={false}
                          shape={(props: unknown) => {
                            const p = props as {
                              cx?: number;
                              cy?: number;
                              payload?: HeatmapCellDatum;
                              isActive?: boolean;
                            };
                            return (
                              <HeatmapCellShape
                                cx={p.cx}
                                cy={p.cy}
                                payload={p.payload}
                                isActive={p.isActive}
                                cellWidth={cellWidth}
                                cellHeight={cellHeight}
                                onSelect={(cell) => onSelectStudent(cell.testId, cell.attemptId)}
                              />
                            );
                          }}
                        />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </>
          )}

          {!hideControlsBar && (
            <div className="space-y-4">
              {testHistoryRows.length > 0 && (
                <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 space-y-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#1A1C22]">
                      Test-by-test summary
                    </h3>
                    <p className="text-xs text-[#5B5F6B]">
                      Historical averages for every test created in Class 8 Maths
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left min-w-[680px]">
                      <thead>
                        <tr className="border-b border-[#E3E3DD] text-xs font-semibold text-[#5B5F6B]">
                          <th className="py-2.5 pr-3">Test</th>
                          <th className="py-2.5 px-2">Date</th>
                          <th className="py-2.5 px-2">Completed</th>
                          <th className="py-2.5 px-2">Fractions</th>
                          <th className="py-2.5 px-2">Equations</th>
                          <th className="py-2.5 px-2">Percentages</th>
                          <th className="py-2.5 px-2">Geometry</th>
                          <th className="py-2.5 px-2">Class avg</th>
                          <th className="py-2.5 pl-2 text-right">Map</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3E3DD] text-sm">
                        {testHistoryRows.map((row) => (
                          <tr key={row.test.id} className="hover:bg-[#F7F7F4]/60">
                            <td className="py-3 pr-3 font-medium text-[#1A1C22]">
                              {row.test.name}
                            </td>
                            <td className="py-3 px-2 text-[#5B5F6B] whitespace-nowrap">
                              {formatShortDate(row.test.createdAt)}
                            </td>
                            <td className="py-3 px-2 text-[#1A1C22] tabular-nums whitespace-nowrap">
                              {row.finishedCount} finished
                              {row.inProgressCount > 0 ? (
                                <span className="text-xs text-[#5B5F6B]">
                                  {' '}· {row.inProgressCount} active
                                </span>
                              ) : null}
                            </td>
                            {TOPICS.map((topic) => (
                              <td
                                key={topic}
                                className="py-3 px-2 text-[#1A1C22] tabular-nums whitespace-nowrap"
                              >
                                {row.finishedCount > 0
                                  ? `${row.avgByTopic[topic].toFixed(1)} / 8`
                                  : '—'}
                              </td>
                            ))}
                            <td className="py-3 px-2 font-semibold text-[#1A1C22] tabular-nums whitespace-nowrap">
                              {row.finishedCount > 0 ? `${row.avgTotal.toFixed(1)} / 32` : '—'}
                            </td>
                            <td className="py-3 pl-2 text-right whitespace-nowrap">
                              {onOpenClassMap && (
                                <button
                                  type="button"
                                  onClick={() => onOpenClassMap(row.test.id)}
                                  className="inline-flex items-center gap-1 min-h-[36px] text-sm font-medium text-[#2F4BD8] hover:underline cursor-pointer"
                                >
                                  <span>Open</span>
                                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#1A1C22]">
                      All historical student results ({historicalAttemptRows.length})
                    </h3>
                    <p className="text-xs text-[#5B5F6B]">
                      Every student test record across all class tests. Click any row to view question-level answers.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search
                        className="w-4 h-4 text-[#5B5F6B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        placeholder="Search student or test..."
                        aria-label="Search student or test"
                        className="w-full min-h-[40px] pl-9 pr-3 py-1.5 bg-[#F7F7F4] border border-[#E3E3DD] rounded-[8px] text-sm text-[#1A1C22] placeholder:text-[#5B5F6B] focus:outline-none focus:border-[#2F4BD8]"
                      />
                    </div>

                    <select
                      aria-label="Filter by completion status"
                      value={historyStatusFilter}
                      onChange={(e) =>
                        setHistoryStatusFilter(
                          e.target.value as 'all' | 'finished' | 'in_progress',
                        )
                      }
                      className="min-h-[40px] px-2.5 py-1.5 bg-[#F7F7F4] border border-[#E3E3DD] rounded-[8px] text-sm text-[#1A1C22] focus:outline-none focus:border-[#2F4BD8] cursor-pointer"
                    >
                      <option value="all">All statuses</option>
                      <option value="finished">Finished only</option>
                      <option value="in_progress">In progress</option>
                    </select>

                    <select
                      aria-label="Sort historical results"
                      value={historySort}
                      onChange={(e) => setHistorySort(e.target.value as HistorySort)}
                      className="min-h-[40px] px-2.5 py-1.5 bg-[#F7F7F4] border border-[#E3E3DD] rounded-[8px] text-sm text-[#1A1C22] focus:outline-none focus:border-[#2F4BD8] cursor-pointer"
                    >
                      <option value="newest">Newest first</option>
                      <option value="oldest">Oldest first</option>
                      <option value="lowest">Lowest score first</option>
                      <option value="highest">Highest score first</option>
                      <option value="student">Student name A-Z</option>
                    </select>
                  </div>
                </div>

                {historicalAttemptRows.length === 0 ? (
                  <p className="text-sm text-[#5B5F6B] py-2">
                    No student records match your current search or filter.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left min-w-[740px]">
                      <thead>
                        <tr className="border-b border-[#E3E3DD] text-xs font-semibold text-[#5B5F6B]">
                          <th className="py-2.5 pr-3">Student</th>
                          <th className="py-2.5 px-2">Test</th>
                          <th className="py-2.5 px-2">Date</th>
                          <th className="py-2.5 px-2">Status</th>
                          {TOPICS.map((t) => (
                            <th key={t} className="py-2.5 px-2">
                              {TOPIC_LABELS[t]}
                            </th>
                          ))}
                          <th className="py-2.5 pl-2">Total (/32)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3E3DD] text-sm">
                        {historicalAttemptRows.map((attempt) => {
                          const testObj = testById.get(attempt.testId);
                          const dateVal =
                            attempt.finishedAt ?? attempt.startedAt ?? testObj?.createdAt ?? null;
                          const isFinished = attempt.status === 'finished';

                          return (
                            <tr
                              key={attempt.id}
                              onClick={() => onSelectStudent(attempt.testId, attempt.id)}
                              className="hover:bg-[#F7F7F4]/80 transition-colors cursor-pointer"
                            >
                              <td className="py-2.5 pr-3 font-medium text-[#1A1C22]">
                                <span>{attempt.studentName}</span>
                                {attempt.isSample && (
                                  <span className="text-xs text-[#5B5F6B] font-normal ml-1.5">
                                    Sample
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-2 text-[#1A1C22]">
                                {testObj?.name ?? 'Class test'}
                              </td>
                              <td className="py-2.5 px-2 text-[#5B5F6B] whitespace-nowrap">
                                {formatShortDate(dateVal)}
                              </td>
                              <td className="py-2.5 px-2 whitespace-nowrap">
                                <span
                                  className={
                                    isFinished
                                      ? 'text-xs font-medium text-[#1B5428]'
                                      : 'text-xs font-medium text-[#6B4200]'
                                  }
                                >
                                  {isFinished ? 'Finished' : 'In progress'}
                                </span>
                              </td>
                              {TOPICS.map((topic) => {
                                const pts = attempt.topicScores[topic];
                                const label = getScoreLabel(pts);
                                const styles = getScoreStyles(label);
                                return (
                                  <td key={topic} className="py-2 px-2 whitespace-nowrap">
                                    {isFinished ? (
                                      <span
                                        className={`inline-block px-2 py-1 rounded-[6px] text-xs font-semibold tabular-nums ${styles.bg} ${styles.text}`}
                                      >
                                        {pts} · {label}
                                      </span>
                                    ) : (
                                      <span className="text-xs text-[#5B5F6B] tabular-nums">
                                        {pts} pts
                                      </span>
                                    )}
                                  </td>
                                );
                              })}
                              <td className="py-2.5 pl-2 font-semibold text-[#1A1C22] tabular-nums whitespace-nowrap">
                                {attempt.totalPoints} / 32
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
