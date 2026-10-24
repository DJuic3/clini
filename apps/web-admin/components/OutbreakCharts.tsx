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
import type { OutbreakLevel, OutbreakSummary } from '@/lib/outbreaks';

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

function levelHeatColor(level: OutbreakLevel, cases: number) {
  if (cases <= 0) return '#f3f6f4';
  switch (level) {
    case 'critical':
      return '#f04438';
    case 'alert':
      return '#f79009';
    case 'watch':
      return '#2e90fa';
    default:
      return cases >= 3 ? '#32d583' : '#a6f4c5';
  }
}

function correlationColor(value: number | null) {
  if (value == null) return '#eef2f0';
  // Diverging: negative cool blue → neutral → positive warm red
  const t = Math.max(-1, Math.min(1, value));
  if (t >= 0) {
    const intensity = Math.round(255 - t * 140);
    return `rgb(255, ${intensity}, ${intensity})`;
  }
  const intensity = Math.round(255 + t * 140);
  return `rgb(${intensity}, ${intensity}, 255)`;
}

function OutbreakHeatmap({ summary }: { summary: OutbreakSummary }) {
  const heatmap = summary.charts.heatmap;
  if (!heatmap || heatmap.places.length === 0 || heatmap.diseases.length === 0) {
    return <EmptyChart label="Not enough place–disease data for a heatmap yet." />;
  }

  const cellMap = new Map(
    heatmap.cells.map((cell) => [`${cell.place}||${cell.disease}`, cell]),
  );
  const maxCases = Math.max(1, ...heatmap.cells.map((cell) => cell.cases));

  return (
    <div className="outbreak-matrix-wrap">
      <table className="outbreak-matrix">
        <thead>
          <tr>
            <th>Place</th>
            {heatmap.diseases.map((disease) => (
              <th key={disease} title={disease}>
                <span>{disease}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {heatmap.places.map((place) => (
            <tr key={place}>
              <th title={place}>{place}</th>
              {heatmap.diseases.map((disease) => {
                const cell = cellMap.get(`${place}||${disease}`);
                const cases = cell?.cases ?? 0;
                const level = cell?.level ?? 'normal';
                return (
                  <td
                    key={`${place}-${disease}`}
                    style={{
                      background: levelHeatColor(level, cases),
                      color: cases > 0 && (level === 'critical' || level === 'alert')
                        ? '#fff'
                        : '#102a20',
                      opacity: cases === 0 ? 0.55 : 0.55 + (cases / maxCases) * 0.45,
                    }}
                    title={`${place} · ${disease}: ${cases} case(s) in 7 days (${level})`}
                  >
                    {cases > 0 ? cases : '·'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="outbreak-matrix-legend">
        <span>
          <i style={{ background: '#f04438' }} /> Urgent
        </span>
        <span>
          <i style={{ background: '#f79009' }} /> Rising
        </span>
        <span>
          <i style={{ background: '#2e90fa' }} /> Watch
        </span>
        <span>
          <i style={{ background: '#32d583' }} /> Usual
        </span>
      </div>
    </div>
  );
}

function OutbreakCorrelation({ summary }: { summary: OutbreakSummary }) {
  const correlation = summary.charts.correlation;
  if (!correlation || correlation.diseases.length < 2) {
    return (
      <EmptyChart label="Need at least two diseases with daily history to show correlation." />
    );
  }

  const valueAt = (a: string, b: string) =>
    correlation.matrix.find(
      (row) => row.diseaseA === a && row.diseaseB === b,
    )?.coefficient ?? null;

  return (
    <div className="outbreak-matrix-wrap">
      <table className="outbreak-matrix outbreak-correlation">
        <thead>
          <tr>
            <th>Disease</th>
            {correlation.diseases.map((disease) => (
              <th key={disease} title={disease}>
                <span>{disease}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {correlation.diseases.map((rowDisease) => (
            <tr key={rowDisease}>
              <th title={rowDisease}>{rowDisease}</th>
              {correlation.diseases.map((colDisease) => {
                const value = valueAt(rowDisease, colDisease);
                return (
                  <td
                    key={`${rowDisease}-${colDisease}`}
                    style={{
                      background: correlationColor(value),
                      fontWeight: rowDisease === colDisease ? 700 : 500,
                    }}
                    title={
                      value == null
                        ? `${rowDisease} × ${colDisease}: not enough variation`
                        : `${rowDisease} × ${colDisease}: r = ${value.toFixed(2)}`
                    }
                  >
                    {value == null ? '—' : value.toFixed(2)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {correlation.topPairs.length > 0 ? (
        <div className="outbreak-corr-pairs">
          <strong>Strongest links</strong>
          <ul>
            {correlation.topPairs.slice(0, 5).map((pair) => (
              <li key={`${pair.diseaseA}-${pair.diseaseB}`}>
                {pair.diseaseA} ↔ {pair.diseaseB}:{' '}
                <strong>
                  r = {pair.coefficient.toFixed(2)}
                  {Math.abs(pair.coefficient) >= 0.6
                    ? ' (moves together)'
                    : Math.abs(pair.coefficient) <= 0.2
                      ? ' (weak)'
                      : ''}
                </strong>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="outbreak-matrix-legend">
        <span>
          <i style={{ background: 'rgb(115,115,255)' }} /> Opposite trend
        </span>
        <span>
          <i style={{ background: '#eef2f0' }} /> None / weak
        </span>
        <span>
          <i style={{ background: 'rgb(255,115,115)' }} /> Same trend
        </span>
      </div>
    </div>
  );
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
          title="Heatmap — place × disease"
          description="Cases in the last 7 days by clinic/ward and disease. Darker / warmer cells need more attention."
        >
          <OutbreakHeatmap summary={summary} />
        </ChartCard>

        <ChartCard
          title="Core relation — disease correlation"
          description="How daily case counts move together (Pearson r). High positive values mean those illnesses rise and fall in the same weeks."
        >
          <OutbreakCorrelation summary={summary} />
        </ChartCard>
      </div>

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
