import type { ReactNode } from 'react';

function formatDate(value: unknown) {
  if (!value) return '—';
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    return text.slice(0, 10);
  }
  return text;
}

function formatLanguage(value: unknown) {
  const code = String(value || '').toLowerCase();
  if (code === 'en') return 'English';
  if (code === 'sn') return 'Shona';
  if (code === 'nd') return 'Ndebele';
  return code || '—';
}

function titleize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

function listLabels(
  records: Array<Record<string, unknown>>,
  key: string,
  limit = 3,
) {
  const labels = records
    .map((record) => String(record[key] || '').trim())
    .filter(Boolean);
  if (labels.length === 0) return 'None recorded';
  const shown = labels.slice(0, limit).join(', ');
  if (labels.length > limit) {
    return `${shown} +${labels.length - limit} more`;
  }
  return shown;
}

function latestImmunization(records: Array<Record<string, unknown>>) {
  const latest = records[0];
  if (!latest) return 'None recorded';
  const vaccine = String(latest.vaccine_type || 'Vaccine');
  const dose = latest.dose_label ? ` (${latest.dose_label})` : '';
  const date = latest.date_given ? ` — ${formatDate(latest.date_given)}` : '';
  return `${vaccine}${dose}${date}`;
}

function latestGrowth(records: Array<Record<string, unknown>>) {
  const latest = records[0];
  if (!latest) return '—';
  const parts = [
    latest.weight_kg ? `${latest.weight_kg} kg` : null,
    latest.length_height_cm ? `${latest.length_height_cm} cm` : null,
    latest.nutrition_status ? titleize(String(latest.nutrition_status)) : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

export interface ChildHealthCardData {
  childName: string;
  motherName?: string | null;
  fatherName?: string | null;
  nameConfirmed?: boolean;
  sex?: unknown;
  dateOfBirth?: unknown;
  cardId?: unknown;
  facilityName?: unknown;
  guardianName?: unknown;
  birthWeightKg?: unknown;
  birthHeightCm?: unknown;
  placeOfBirth?: unknown;
  riskLevel?: unknown;
  allergies: Array<Record<string, unknown>>;
  conditions: Array<Record<string, unknown>>;
  medications: Array<Record<string, unknown>>;
  immunizations: Array<Record<string, unknown>>;
  growth: Array<Record<string, unknown>>;
  riskFlags: Array<Record<string, unknown>>;
}

export interface MotherHealthCardData {
  fullName: string;
  phone?: string | null;
  email?: string | null;
  facilityName?: string | null;
  languagePref?: string;
  cardId?: string | number;
  childrenCount: number;
  healthRecordCount: number;
  latestRisk?: string | null;
  latestVisitDate?: string | null;
}

function CardField({
  label,
  value,
  wide,
}: {
  label: string;
  value: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={`health-card__field ${wide ? 'health-card__field--wide' : ''}`}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function ChildHealthCardPrint({ data }: { data: ChildHealthCardData }) {
  const allergyText = listLabels(data.allergies, 'allergen_name');
  const conditionText = listLabels(data.conditions, 'condition_name');
  const medicationText = listLabels(data.medications, 'medication_name');
  const childInitial = String(data.childName || '?').slice(0, 1).toUpperCase();
  const hasAlerts =
    data.allergies.length > 0 ||
    data.riskFlags.length > 0 ||
    String(data.riskLevel || '').toLowerCase() === 'high';

  return (
    <section className="health-card-print" aria-hidden="true">
      <article className="health-card health-card--child">
        <header className="health-card__header">
          <div className="health-card__brand">
            <img src="/logo.png" alt="" className="health-card__logo" />
            <div>
              <strong>CliniVoice AI</strong>
              <span>Maternal & Child Health</span>
            </div>
          </div>
          <div className="health-card__title-block">
            <p className="health-card__country">Republic of Zimbabwe</p>
            <h1>Child Health Card</h1>
          </div>
        </header>

        <div className="health-card__body">
          <aside className="health-card__id-panel">
            <div className="health-card__photo" aria-hidden="true">
              <span>{childInitial}</span>
            </div>
            <div className="health-card__card-id">
              <span>Card number</span>
              <strong>{String(data.cardId || '—')}</strong>
            </div>
            <div className="health-card__chip">Under-5 record</div>
          </aside>

          <div className="health-card__details">
            <p className="health-card__patient-name">{data.childName || '—'}</p>
            {!data.nameConfirmed ? (
              <p className="health-card__pending-name">Child name pending confirmation</p>
            ) : null}
            <dl className="health-card__fields">
              <CardField label="Mother's name" value={String(data.motherName || '—')} />
              <CardField label="Father's name" value={String(data.fatherName || '—')} />
              <CardField label="Sex" value={titleize(String(data.sex || '—'))} />
              <CardField label="Date of birth" value={formatDate(data.dateOfBirth)} />
              <CardField label="Facility" value={String(data.facilityName || '—')} />
              <CardField
                label="Birth weight / height"
                value={`${data.birthWeightKg ? `${data.birthWeightKg} kg` : '—'} / ${
                  data.birthHeightCm ? `${data.birthHeightCm} cm` : '—'
                }`}
              />
              <CardField
                label="Place of birth"
                value={titleize(String(data.placeOfBirth || '—'))}
              />
              <CardField label="Latest growth" value={latestGrowth(data.growth)} wide />
              <CardField label="Last immunization" value={latestImmunization(data.immunizations)} wide />
            </dl>
          </div>
        </div>

        {hasAlerts ? (
          <div className="health-card__alert">
            <strong>Clinical alert</strong>
            <span>
              {data.allergies.length > 0 ? `Allergies: ${allergyText}. ` : ''}
              {data.riskFlags.length > 0
                ? `Risk flags: ${listLabels(data.riskFlags, 'flag_label')}. `
                : ''}
              {String(data.riskLevel || '').toLowerCase() === 'high'
                ? 'Latest triage risk: high.'
                : ''}
            </span>
          </div>
        ) : null}

        <div className="health-card__clinical-strip">
          <div>
            <span>Allergies</span>
            <strong>{allergyText}</strong>
          </div>
          <div>
            <span>Conditions</span>
            <strong>{conditionText}</strong>
          </div>
          <div>
            <span>Medications</span>
            <strong>{medicationText}</strong>
          </div>
          <div>
            <span>Latest risk</span>
            <strong>{titleize(String(data.riskLevel || '—'))}</strong>
          </div>
        </div>

        <footer className="health-card__footer">
          <p>Present this card at clinic, growth monitoring, and immunization visits.</p>
          <p>
            Issued {new Date().toLocaleDateString('en-GB')} · CliniVoice AI · Not a substitute
            for clinical notes
          </p>
        </footer>
      </article>
    </section>
  );
}

export function MotherHealthCardPrint({ data }: { data: MotherHealthCardData }) {
  return (
    <section className="health-card-print" aria-hidden="true">
      <article className="health-card health-card--mother">
        <header className="health-card__header">
          <div className="health-card__brand">
            <img src="/logo.png" alt="" className="health-card__logo" />
            <div>
              <strong>CliniVoice AI</strong>
              <span>Maternal & Child Health</span>
            </div>
          </div>
          <div className="health-card__title-block">
            <p className="health-card__country">Republic of Zimbabwe</p>
            <h1>Maternal Health Card</h1>
          </div>
        </header>

        <div className="health-card__body">
          <aside className="health-card__id-panel">
            <div className="health-card__photo health-card__photo--mother" aria-hidden="true">
              <span>{String(data.fullName || '?').slice(0, 1).toUpperCase()}</span>
            </div>
            <div className="health-card__card-id">
              <span>Patient ID</span>
              <strong>{String(data.cardId || '—')}</strong>
            </div>
            <div className="health-card__chip">Mother profile</div>
          </aside>

          <div className="health-card__details">
            <p className="health-card__patient-name">{data.fullName}</p>
            <dl className="health-card__fields">
              <CardField label="Phone" value={data.phone || '—'} />
              <CardField label="Email" value={data.email || '—'} />
              <CardField label="Facility" value={data.facilityName || '—'} />
              <CardField label="Language" value={formatLanguage(data.languagePref)} />
              <CardField label="Linked children" value={String(data.childrenCount)} />
              <CardField label="Health records" value={String(data.healthRecordCount)} />
              <CardField
                label="Latest visit"
                value={formatDate(data.latestVisitDate)}
                wide
              />
              <CardField
                label="Latest risk level"
                value={titleize(String(data.latestRisk || '—'))}
                wide
              />
            </dl>
          </div>
        </div>

        <div className="health-card__clinical-strip">
          <div>
            <span>Antenatal / maternal visits</span>
            <strong>{String(data.healthRecordCount)} recorded</strong>
          </div>
          <div>
            <span>Children on file</span>
            <strong>{String(data.childrenCount)}</strong>
          </div>
          <div>
            <span>Facility</span>
            <strong>{data.facilityName || '—'}</strong>
          </div>
          <div>
            <span>Status</span>
            <strong>Active patient</strong>
          </div>
        </div>

        <footer className="health-card__footer">
          <p>Present this card at ANC, postnatal, and referral visits.</p>
          <p>
            Issued {new Date().toLocaleDateString('en-GB')} · CliniVoice AI · Not a substitute
            for clinical notes
          </p>
        </footer>
      </article>
    </section>
  );
}
