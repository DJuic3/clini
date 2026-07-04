'use client';

import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { listSettings, updateSettings, type AppSetting } from '@/lib/admin-suite';

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSetting[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listSettings()
      .then((items) => {
        setSettings(items);
        setValues(
          Object.fromEntries(
            items.map((item) => [item.settingKey, item.settingValue || '']),
          ),
        );
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load settings'),
      );
  }, []);

  async function save() {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await updateSettings(values);
      setMessage('Settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="grid" style={{ gap: 20 }}>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Settings</h2>
          <p className="muted">
            Manage basic system defaults, support text, password policy hints,
            and notification toggles.
          </p>
        </div>
        <div className="card">
          {error ? <p className="error">{error}</p> : null}
          {message ? <p className="success">{message}</p> : null}
          <div className="grid grid-2">
            {settings.map((setting) => (
              <div className="field" key={setting.settingKey}>
                <label className="label" htmlFor={setting.settingKey}>
                  {setting.settingKey.replace(/_/g, ' ')}
                </label>
                <input
                  id={setting.settingKey}
                  className="input"
                  value={values[setting.settingKey] || ''}
                  onChange={(event) =>
                    setValues((current) => ({
                      ...current,
                      [setting.settingKey]: event.target.value,
                    }))
                  }
                />
                {setting.description ? (
                  <p className="muted">{setting.description}</p>
                ) : null}
              </div>
            ))}
          </div>
          <button className="btn" type="button" onClick={save} disabled={saving}>
            {saving ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </div>
    </AppShell>
  );
}
