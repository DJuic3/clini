/**
 * Register the latest federated learning round into fl_rounds (+ optional model_versions).
 *
 * Reads ml/federated/rounds/latest_round.json by default.
 */
import fs from 'fs';
import path from 'path';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../config/db';

interface RoundArtifact {
  round_number: number;
  status?: string;
  participants?: number;
  n_samples_total?: number;
  facility_ids?: string[];
  algorithm?: string;
  completed_at?: string;
  metrics?: Record<string, unknown>;
  notes?: string;
}

async function main() {
  const roundsDir = path.resolve(__dirname, '../../../../ml/federated/rounds');
  const latestPath = path.join(roundsDir, 'latest_round.json');
  if (!fs.existsSync(latestPath)) {
    throw new Error(
      `Missing ${latestPath}. Run: python ml/federated/run_round.py`,
    );
  }

  const round = JSON.parse(fs.readFileSync(latestPath, 'utf8')) as RoundArtifact;
  const versionLabel = `v0.3-fedavg-r${String(round.round_number).padStart(3, '0')}`;
  const artifactPath = path.join(
    roundsDir,
    `round_${String(round.round_number).padStart(3, '0')}_model.joblib`,
  );
  const notes = JSON.stringify(
    {
      algorithm: round.algorithm,
      facilities: round.facility_ids,
      n_samples_total: round.n_samples_total,
      metrics: round.metrics,
      registered_from: 'register-fl-round.ts',
    },
    null,
    2,
  );

  const [existingModel] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM model_versions
     WHERE name = 'maternal_child_risk' AND version_label = ?
     LIMIT 1`,
    [versionLabel],
  );

  let modelVersionId: number;
  if (existingModel[0]?.id) {
    modelVersionId = Number(existingModel[0].id);
    await pool.query(
      `UPDATE model_versions
       SET artifact_path = ?, notes = ?, is_active = 0
       WHERE id = ?`,
      [artifactPath, notes, modelVersionId],
    );
  } else {
    const [inserted] = await pool.query<ResultSetHeader>(
      `INSERT INTO model_versions
         (name, version_label, model_type, artifact_path, is_active, notes)
       VALUES ('maternal_child_risk', ?, 'risk', ?, 0, ?)`,
      [versionLabel, artifactPath, notes],
    );
    modelVersionId = inserted.insertId;
  }

  const [existingRound] = await pool.query<RowDataPacket[]>(
    `SELECT id FROM fl_rounds
     WHERE model_version_id = ? AND round_number = ?
     LIMIT 1`,
    [modelVersionId, round.round_number],
  );

  let flRoundId: number;
  if (existingRound[0]?.id) {
    flRoundId = Number(existingRound[0].id);
    await pool.query(
      `UPDATE fl_rounds
       SET participants = ?, status = 'completed', metrics_json = ?, completed_at = NOW()
       WHERE id = ?`,
      [
        round.participants || 0,
        JSON.stringify(round.metrics || {}),
        flRoundId,
      ],
    );
  } else {
    const [inserted] = await pool.query<ResultSetHeader>(
      `INSERT INTO fl_rounds
         (model_version_id, round_number, participants, status, metrics_json, completed_at)
       VALUES (?, ?, ?, 'completed', ?, NOW())`,
      [
        modelVersionId,
        round.round_number,
        round.participants || 0,
        JSON.stringify(round.metrics || {}),
      ],
    );
    flRoundId = inserted.insertId;
  }

  console.log(
    JSON.stringify(
      {
        flRoundId,
        modelVersionId,
        versionLabel,
        roundNumber: round.round_number,
        participants: round.participants,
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
