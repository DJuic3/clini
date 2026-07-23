'use client';

import { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  titleize,
  type DailyActivity,
  type GanttTask,
  type ReportSummary,
} from '@/lib/reports';

const PIE_COLORS = ['#0f766e', '#c45c26', '#0369a1', '#b54708', '#7c3aed', '#027a48'];
const STATUS_COLORS: Record<string, string> = {
  pending: '#b54708',
  assigned: '#0369a1',
  in_progress: '#0f766e',
  completed: '#027a48',
  cancelled: '#64748b',
  escalated: '#b42318',
};

function toPieData(rows: Array<{ label: string; total: number }>) {
  return rows.map((row) => ({
    name: titleize(row.label),
    value: Number(row.total),
  }));
}

function formatShortDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function ChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card chart-card">
      <h3 className="section-heading">{title}</h3>
      <p className="muted" style={{ marginTop: 4, marginBottom: 16 }}>
        {description}
      </p>
      <div className="chart-frame">{children}</div>
    </div>
  );
}

function EmptyChart({ label }: { label: string }) {
  return <p className="muted chart-empty">{label}</p>;
}

function ReferralGantt({ tasks }: { tasks: GanttTask[] }) {
  const timeline = useMemo(() => {
    if (tasks.length === 0) return null;

    const starts = tasks.map((task) => new Date(task.startAt).getTime());
    const ends = tasks.map((task) => new Date(task.endAt).getTime());
    const min = Math.min(...starts);
    const max = Math.max(...ends, min + 24 * 60 * 60 * 1000);
    const span = Math.max(max - min, 24 * 60 * 60 * 1000);

    return { min, span };
  }, [tasks]);

  if (!timeline) {
    return <EmptyChart label="No referral timelines yet." />;
  }

  const ticks = Array.from({ length: 5 }, (_, index) => {
    const value = timeline.min + (timeline.span * index) / 4;
    return formatShortDate(new Date(value).toISOString());
  });

  return (
    <div className="gantt">
      <div className="gantt-axis">
        <div className="gantt-axis-label" />
        <div className="gantt-axis-track">
          {ticks.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
      </div>
      {tasks.map((task) => {
        const start = new Date(task.startAt).getTime();
        const end = Math.max(new Date(task.endAt).getTime(), start + 6 * 60 * 60 * 1000);
        const left = ((start - timeline.min) / timeline.span) * 100;
        const width = ((end - start) / timeline.span) * 100;
        const color = STATUS_COLORS[task.status] || 'var(--primary)';

        return (
          <div className="gantt-row" key={task.id}>
            <div className="gantt-label" title={task.label}>
              <strong>#{task.id}</strong>
              <span>{task.label}</span>
            </div>
            <div className="gantt-track">
              <div
                className="gantt-bar"
                style={{
                  left: `${Math.max(0, left)}%`,
                  width: `${Math.min(100 - left, Math.max(width, 2))}%`,
                  background: color,
                }}
                title={`${titleize(task.status)} · ${titleize(task.priority)}`}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function DashboardCharts({ summary }: { summary: ReportSummary }) {
  const encounterPie = toPieData(summary.encounterTypes || []);
  const riskPie = toPieData(summary.riskLevels || []);
  const referralPie = toPieData(summary.referralStatuses || []);
  const dailyActivity: DailyActivity[] = summary.dailyActivity || [];
  const ganttTasks = summary.ganttTasks || [];

  const facilityLine = (summary.facilityActivity || []).map((facility) => ({
    name: facility.facilityName,
    encounters: Number(facility.encounters),
    referrals: Number(facility.referrals),
  }));

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="grid grid-2">
        <ChartCard
          title="Encounter mix"
          description="Pie chart of maternal, child, and general triage volume."
        >
          {encounterPie.length === 0 ? (
            <EmptyChart label="No encounter mix data yet." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={encounterPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label={({ name, percent }) =>
                    `${name} ${((percent || 0) * 100).toFixed(0)}%`
                  }
                >
                  {encounterPie.map((entry, index) => (
                    <Cell
                      key={entry.name}
                      fill={PIE_COLORS[index % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Risk distribution"
          description="Pie chart of low, medium, and high risk scores."
        >
          {riskPie.length === 0 ? (
            <EmptyChart label="No risk data yet." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={riskPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={2}
                  label
                >
                  {riskPie.map((entry, index) => (
                    <Cell
                      key={entry.name}
                      fill={PIE_COLORS[index % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <div className="grid grid-2">
        <ChartCard
          title="14-day activity trend"
          description="Line graph of encounters, referrals, and high-risk cases."
        >
          {dailyActivity.every(
            (row) => row.encounters === 0 && row.referrals === 0 && row.highRisk === 0,
          ) ? (
            <EmptyChart label="No daily activity in the last 14 days." />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={dailyActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d7e3dd" />
                <XAxis dataKey="date" tickFormatter={formatShortDate} minTickGap={24} />
                <YAxis allowDecimals={false} />
                <Tooltip labelFormatter={(value) => formatShortDate(String(value))} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="encounters"
                  name="Encounters"
                  stroke="#0f766e"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="referrals"
                  name="Referrals"
                  stroke="#c45c26"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="highRisk"
                  name="High risk"
                  stroke="#b42318"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Facility comparison"
          description="Broken line graph comparing encounters and referrals by facility."
        >
          {facilityLine.length === 0 ? (
            <EmptyChart label="No facility activity yet." />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={facilityLine}>
                <CartesianGrid strokeDasharray="4 4" stroke="#d7e3dd" />
                <XAxis dataKey="name" interval={0} angle={-18} textAnchor="end" height={70} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Line
                  type="linear"
                  dataKey="encounters"
                  name="Encounters"
                  stroke="#0369a1"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  dot={{ r: 4, fill: '#0369a1' }}
                />
                <Line
                  type="linear"
                  dataKey="referrals"
                  name="Referrals"
                  stroke="#7c3aed"
                  strokeWidth={2.5}
                  strokeDasharray="2 4"
                  dot={{ r: 4, fill: '#7c3aed' }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <div className="grid grid-2">
        <ChartCard
          title="Referral status mix"
          description="Pie chart of pending, completed, and other referral states."
        >
          {referralPie.length === 0 ? (
            <EmptyChart label="No referral status data yet." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={referralPie}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label
                >
                  {referralPie.map((entry, index) => (
                    <Cell
                      key={entry.name}
                      fill={PIE_COLORS[index % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Referral workflow Gantt"
          description="Timeline from referral open to follow-up, review, or close."
        >
          <ReferralGantt tasks={ganttTasks} />
        </ChartCard>
      </div>
    </div>
  );
}
