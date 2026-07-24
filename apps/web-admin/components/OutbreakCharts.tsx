'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OutbreakSummary } from '@/lib/outbreaks';

const PIE_COLORS = ['#b42318', '#b54708', '#0369a1', '#027a48'];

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

export default function OutbreakCharts({ summary }: { summary: OutbreakSummary }) {
  const byDisease = summary.charts.casesByDisease.map((row) => ({
    name: row.label,
    cases: Number(row.total),
  }));
  const byDay = summary.charts.casesByDay.map((row) => ({
    day: row.label.slice(5),
    cases: Number(row.total),
  }));
  const levels = summary.charts.alertLevels
    .filter((row) => Number(row.total) > 0)
    .map((row) => ({ name: row.label, value: Number(row.total) }));

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="grid grid-2">
        <ChartCard
          title="Where attention is needed"
          description="How many disease–clinic groups are at each warning level right now."
        >
          {levels.length === 0 ? (
            <EmptyChart label="No warning groups yet." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={levels}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                >
                  {levels.map((row, index) => (
                    <Cell
                      key={row.name}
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
          title="Cases by disease"
          description="Child sick assessments counted by disease in the selected period."
        >
          {byDisease.length === 0 ? (
            <EmptyChart label="No disease counts yet. Add sick assessments on child records." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={byDisease} layout="vertical" margin={{ left: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d7e3dd" />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="cases" name="Cases" fill="#0f766e" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      <ChartCard
        title="Daily sick-child entries"
        description="Total assessments each day — useful to spot a sudden climb."
      >
        {byDay.length === 0 ? (
          <EmptyChart label="No daily activity in this period." />
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={byDay}>
              <CartesianGrid strokeDasharray="3 3" stroke="#d7e3dd" />
              <XAxis dataKey="day" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="cases"
                name="Cases"
                stroke="#c45c26"
                strokeWidth={3}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </ChartCard>
    </div>
  );
}
