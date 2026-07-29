'use client';

import { useMemo } from 'react';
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
import type { FlRound, ModelType, ModelVersion } from '@/lib/admin-resources';

const PIE_COLORS = ['#0f766e', '#c45c26', '#0369a1', '#b54708', '#7c3aed'];
const TYPE_COLORS: Record<string, string> = {
  risk: '#0f766e',
  nlp: '#0369a1',
  embedding: '#c45c26',
  outbreak: '#b54708',
};

const TYPE_LABELS: Record<ModelType, string> = {
  risk: 'Risk scoring',
  nlp: 'Symptom language',
  embedding: 'Guidance matching',
  outbreak: 'Outbreak early warning',
};

function parseMetrics(value: FlRound['metricsJson']) {
  if (!value) return null;
  if (typeof value === 'object') return value as Record<string, unknown>;
  try {
    return JSON.parse(value) as Record<string, unknown>;
  } catch {
    return null;
  }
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

export default function ModelCharts({
  models,
  flRounds,
}: {
  models: ModelVersion[];
  flRounds: FlRound[];
}) {
  const usageData = useMemo(() => {
    const inUse = models.filter((model) => model.isActive).length;
    const notInUse = models.length - inUse;
    return [
      { name: 'In use now', value: inUse },
      { name: 'Not in use', value: notInUse },
    ].filter((row) => row.value > 0);
  }, [models]);

  const typeData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const model of models) {
      counts.set(model.modelType, (counts.get(model.modelType) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([type, value]) => ({
      name: TYPE_LABELS[type as ModelType] || type,
      type,
      value,
    }));
  }, [models]);

  const qualityTrend = useMemo(() => {
    return [...flRounds]
      .sort((a, b) => a.roundNumber - b.roundNumber)
      .map((round) => {
        const metrics = parseMetrics(round.metricsJson);
        const fed = metrics?.federated as { macro_f1?: number } | undefined;
        const score =
          typeof fed?.macro_f1 === 'number'
            ? Math.round(fed.macro_f1 * 100)
            : null;
        return {
          name: `#${round.roundNumber}`,
          quality: score,
          clinics: round.participants,
        };
      })
      .filter((row) => row.quality != null);
  }, [flRounds]);

  const clinicCounts = useMemo(() => {
    return [...flRounds]
      .sort((a, b) => a.roundNumber - b.roundNumber)
      .map((round) => ({
        name: `#${round.roundNumber}`,
        clinics: round.participants,
      }));
  }, [flRounds]);

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="card" style={{ padding: 18 }}>
        <h3 style={{ margin: '0 0 6px', fontSize: '1rem' }}>Picture view</h3>
        <p className="muted" style={{ margin: 0, fontSize: '0.875rem' }}>
          Simple charts showing which AI helpers are in use, what kinds you have,
          and how clinic learning updates are doing over time.
        </p>
      </div>

      <div className="grid grid-2">
        <ChartCard
          title="In use vs not in use"
          description="How many AI helper versions are currently turned on in the app."
        >
          {usageData.length === 0 ? (
            <EmptyChart label="No model versions yet." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={usageData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={2}
                >
                  {usageData.map((row, index) => (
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
          title="Helpers by type"
          description="Count of versions for risk scoring, symptom language, and guidance matching."
        >
          {typeData.length === 0 ? (
            <EmptyChart label="No model types to show yet." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={typeData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                >
                  {typeData.map((row) => (
                    <Cell
                      key={row.name}
                      fill={TYPE_COLORS[row.type] || PIE_COLORS[0]}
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
          title="Learning quality over time"
          description="Higher % means the clinic learning update looked stronger on a simple accuracy check."
        >
          {qualityTrend.length === 0 ? (
            <EmptyChart label="No quality scores from clinic updates yet." />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={qualityTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d7e3dd" />
                <XAxis dataKey="name" />
                <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  formatter={(value) => [`${value}%`, 'Quality']}
                  labelFormatter={(label) => `Update ${label}`}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="quality"
                  name="Quality %"
                  stroke="#0f766e"
                  strokeWidth={3}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Clinics in each update"
          description="How many clinics joined each shared learning update."
        >
          {clinicCounts.length === 0 ? (
            <EmptyChart label="No clinic learning updates yet." />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={clinicCounts}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d7e3dd" />
                <XAxis dataKey="name" />
                <YAxis allowDecimals={false} />
                <Tooltip
                  formatter={(value) => [value, 'Clinics']}
                  labelFormatter={(label) => `Update ${label}`}
                />
                <Legend />
                <Bar
                  dataKey="clinics"
                  name="Clinics"
                  fill="#0369a1"
                  radius={[8, 8, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
    </div>
  );
}
