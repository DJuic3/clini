'use client';

import { useMemo, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const COLORS = ['#0f766e', '#0369a1', '#c45c26', '#b54708', '#7c3aed', '#0e7490', '#be123c'];

type Dataset = {
  file: string;
  records: number;
  intents: number;
  domains: string[];
};

function ChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="card chart-card" style={{ padding: 18 }}>
      <h3 style={{ margin: 0, fontSize: '1rem' }}>{title}</h3>
      <p className="muted" style={{ margin: '4px 0 16px', fontSize: '0.8125rem' }}>
        {description}
      </p>
      <div className="chart-frame">{children}</div>
    </div>
  );
}

function EmptyChart({ label }: { label: string }) {
  return <p className="muted chart-empty">{label}</p>;
}

function shortFile(file: string) {
  return file.replace(/\.jsonl$/i, '').replace(/_/g, ' ');
}

export default function AiAdminCharts({ datasets }: { datasets: Dataset[] }) {
  const byRecords = useMemo(
    () =>
      [...datasets]
        .map((dataset) => ({
          name: shortFile(dataset.file),
          file: dataset.file,
          records: dataset.records,
          intents: dataset.intents,
        }))
        .sort((a, b) => b.records - a.records),
    [datasets],
  );

  const byIntents = useMemo(
    () =>
      [...datasets]
        .map((dataset) => ({
          name: shortFile(dataset.file),
          intents: dataset.intents,
        }))
        .sort((a, b) => b.intents - a.intents),
    [datasets],
  );

  const domainData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const dataset of datasets) {
      for (const domain of dataset.domains) {
        const key = domain || 'unknown';
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [datasets]);

  const shareData = useMemo(() => {
    return byRecords
      .filter((row) => row.records > 0)
      .map((row) => ({ name: row.name, value: row.records }));
  }, [byRecords]);

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="grid grid-2" style={{ gap: 16 }}>
        <ChartCard
          title="Records by dataset"
          description="How many Q&A rows each knowledge file contributes."
        >
          {byRecords.length === 0 ? (
            <EmptyChart label="No datasets loaded yet." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={byRecords} margin={{ top: 8, right: 8, left: 0, bottom: 48 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  angle={-28}
                  textAnchor="end"
                  height={70}
                  tick={{ fontSize: 11 }}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="records" name="Records" fill="#0f766e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Knowledge share"
          description="Share of total training records across files."
        >
          {shareData.length === 0 ? (
            <EmptyChart label="No record counts to chart." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={shareData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={92}
                  paddingAngle={2}
                >
                  {shareData.map((entry, index) => (
                    <Cell
                      key={entry.name}
                      fill={COLORS[index % COLORS.length]}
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

      <div className="grid grid-2" style={{ gap: 16 }}>
        <ChartCard
          title="Intent coverage"
          description="Distinct intents covered in each dataset file."
        >
          {byIntents.length === 0 ? (
            <EmptyChart label="No intents to chart." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={byIntents} margin={{ top: 8, right: 8, left: 0, bottom: 48 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  angle={-28}
                  textAnchor="end"
                  height={70}
                  tick={{ fontSize: 11 }}
                />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="intents" name="Intents" fill="#0369a1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Domains across files"
          description="How many datasets mention each domain tag."
        >
          {domainData.length === 0 ? (
            <EmptyChart label="No domain tags found." />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={domainData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={92}
                >
                  {domainData.map((entry, index) => (
                    <Cell
                      key={entry.name}
                      fill={COLORS[index % COLORS.length]}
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
    </div>
  );
}
