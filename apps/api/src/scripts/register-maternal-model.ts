/**
 * Register the UCI maternal LightGBM manifest into model_versions.
 */
import fs from 'fs';
import path from 'path';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../config/db';

async function main() {
  const activate = process.argv.includes('--activate');
  const manifestPath = path.resolve(
    __dirname,
    '../../../../ml/risk-model/models/maternal_uci_manifest.json',
  );

  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing ${manifestPath}`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    name?: string;
    version?: string;
    artifact?: string;
    promotion_gate?: { passed?: boolean; serve_in_api?: boolean };
    metrics?: unknown;
  };

  const name = manifest.name || 'maternal_uci_risk';
  const versionLabel = manifest.version || 'v1.0-uci-optuna';
  const artifactPath = path.resolve(path.dirname(manifestPath), manifest.artifact || '');
  const notes = JSON.stringify(
    {
      ...manifest,
      registered_from: 'register-maternal-model.ts',
      artifactPath,
    },
    null,
    2,
  );

  if (activate) {
    await pool.query(
      `UPDATE model_versions SET is_active = 0 WHERE name = ? AND model_type = 'risk'`,
      [name],
    );
  }

  const [existing] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM model_versions WHERE name = ? AND version_label = ? LIMIT 1`,
    [name, versionLabel],
  );

  let modelVersionId: number;
  if (existing[0]?.id) {
    modelVersionId = Number(existing[0].id);
    await pool.query(
      `UPDATE model_versions SET artifact_path = ?, is_active = ?, notes = ? WHERE id = ?`,
      [artifactPath, activate ? 1 : 0, notes, modelVersionId],
    );
  } else {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO model_versions (name, version_label, model_type, artifact_path, is_active, notes)
       VALUES (?, ?, 'risk', ?, ?, ?)`,
      [name, versionLabel, artifactPath, activate ? 1 : 0, notes],
    );
    modelVersionId = result.insertId;
  }

  console.log(
    JSON.stringify({ modelVersionId, name, versionLabel, artifactPath, isActive: activate }, null, 2),
  );
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
