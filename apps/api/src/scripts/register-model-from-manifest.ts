/**
 * Register a trained risk-model manifest into model_versions.
 *
 * Reads ml/risk-model/models/manifest.json by default and upserts metadata.
 * Does not activate the model for API serving (is_active stays 0 unless --activate).
 */
import fs from 'fs';
import path from 'path';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../config/db';

interface Manifest {
  name?: string;
  version?: string;
  framework?: string;
  status?: string;
  artifact?: string;
  trained_at?: string;
  promotion_gate?: {
    passed?: boolean;
    serve_in_api?: boolean;
    criteria?: string;
  };
  metrics?: unknown;
  n_train?: number;
  n_val?: number;
}

async function main() {
  const activate = process.argv.includes('--activate');
  const manifestPath = path.resolve(
    __dirname,
    '../../../../ml/risk-model/models/manifest.json',
  );

  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `Missing ${manifestPath}. Train first: python ml/risk-model/train.py`,
    );
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Manifest;
  const name = manifest.name || 'maternal_child_risk';
  const versionLabel = manifest.version || 'v0.2-gbdt';
  const artifactPath = path.resolve(
    path.dirname(manifestPath),
    manifest.artifact || 'model.joblib',
  );
  const notes = JSON.stringify(
    {
      framework: manifest.framework,
      status: manifest.status,
      trained_at: manifest.trained_at,
      n_train: manifest.n_train,
      n_val: manifest.n_val,
      promotion_gate: manifest.promotion_gate,
      metrics_summary: {
        val: (manifest.metrics as { val?: unknown } | undefined)?.val,
      },
      registered_from: 'register-model-from-manifest.ts',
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
      `UPDATE model_versions
       SET artifact_path = ?, is_active = ?, notes = ?
       WHERE id = ?`,
      [artifactPath, activate ? 1 : 0, notes, modelVersionId],
    );
  } else {
    const [result] = await pool.query<ResultSetHeader>(
      `INSERT INTO model_versions
         (name, version_label, model_type, artifact_path, is_active, notes)
       VALUES (?, ?, 'risk', ?, ?, ?)`,
      [name, versionLabel, artifactPath, activate ? 1 : 0, notes],
    );
    modelVersionId = result.insertId;
  }

  console.log(
    JSON.stringify(
      {
        modelVersionId,
        name,
        versionLabel,
        artifactPath,
        isActive: activate,
        promotionGatePassed: Boolean(manifest.promotion_gate?.passed),
      },
      null,
      2,
    ),
  );

  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
