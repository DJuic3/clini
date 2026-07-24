import { apiFetch } from '@/lib/api';

export type ModelType = 'risk' | 'nlp' | 'embedding' | 'outbreak';
export type ProtocolSource = 'WHO' | 'MOHCC' | 'OTHER';

interface RawModelVersion {
  id: number;
  name: string;
  version_label: string;
  model_type: ModelType;
  artifact_path: string | null;
  is_active: number;
  notes: string | null;
  created_at: string;
}

interface RawFlRound {
  id: number;
  round_number: number;
  participants: number;
  status: string;
  metrics_json: string | Record<string, unknown> | null;
  model_name: string | null;
  version_label: string | null;
  created_at: string;
}

interface RawFacility {
  id: number;
  name: string;
  code: string;
  district: string;
  ward: string | null;
  address: string | null;
  created_at: string;
}

interface RawProtocol {
  id: number;
  title: string;
  source: ProtocolSource;
  version_label: string;
  category: string | null;
  file_path?: string | null;
  content_text: string | null;
  is_active: number;
  created_at?: string;
}

export interface ModelVersion {
  id: number;
  name: string;
  versionLabel: string;
  modelType: ModelType;
  artifactPath: string | null;
  isActive: boolean;
  notes: string | null;
  createdAt: string;
}

export interface FlRound {
  id: number;
  roundNumber: number;
  participants: number;
  status: string;
  metricsJson: string | Record<string, unknown> | null;
  modelName: string | null;
  versionLabel: string | null;
  createdAt: string;
}

export interface Facility {
  id: number;
  name: string;
  code: string;
  district: string;
  ward: string | null;
  address: string | null;
  createdAt: string;
}

export interface ProtocolDocument {
  id: number;
  title: string;
  source: ProtocolSource;
  versionLabel: string;
  category: string | null;
  filePath: string | null;
  contentText: string | null;
  isActive: boolean;
  createdAt: string | null;
}

export interface ModelPayload {
  name: string;
  versionLabel: string;
  modelType: ModelType;
  artifactPath?: string | null;
  isActive: boolean;
  notes?: string | null;
}

export interface FacilityPayload {
  name: string;
  code: string;
  district: string;
  ward?: string | null;
  address?: string | null;
}

export interface ProtocolPayload {
  title: string;
  source: ProtocolSource;
  versionLabel: string;
  category?: string | null;
  filePath?: string | null;
  contentText: string;
  isActive?: boolean;
}

function mapModel(model: RawModelVersion): ModelVersion {
  return {
    id: model.id,
    name: model.name,
    versionLabel: model.version_label,
    modelType: model.model_type,
    artifactPath: model.artifact_path,
    isActive: Boolean(model.is_active),
    notes: model.notes,
    createdAt: model.created_at,
  };
}

function mapFlRound(round: RawFlRound): FlRound {
  return {
    id: round.id,
    roundNumber: round.round_number,
    participants: round.participants,
    status: round.status,
    metricsJson: round.metrics_json,
    modelName: round.model_name,
    versionLabel: round.version_label,
    createdAt: round.created_at,
  };
}

function mapFacility(facility: RawFacility): Facility {
  return {
    id: facility.id,
    name: facility.name,
    code: facility.code,
    district: facility.district,
    ward: facility.ward,
    address: facility.address,
    createdAt: facility.created_at,
  };
}

function mapProtocol(protocol: RawProtocol): ProtocolDocument {
  return {
    id: protocol.id,
    title: protocol.title,
    source: protocol.source,
    versionLabel: protocol.version_label,
    category: protocol.category,
    filePath: protocol.file_path || null,
    contentText: protocol.content_text,
    isActive: Boolean(protocol.is_active),
    createdAt: protocol.created_at || null,
  };
}

export async function listModels() {
  const data = await apiFetch<{ models: RawModelVersion[]; flRounds: RawFlRound[] }>(
    '/models',
  );
  return {
    models: data.models.map(mapModel),
    flRounds: data.flRounds.map(mapFlRound),
  };
}

export async function getModel(id: number) {
  const data = await apiFetch<{ model: RawModelVersion }>(`/models/${id}`);
  return mapModel(data.model);
}

export async function createModel(payload: ModelPayload) {
  const data = await apiFetch<{ modelVersionId: number }>('/models', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.modelVersionId;
}

export async function updateModel(id: number, payload: ModelPayload) {
  await apiFetch(`/models/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function listFacilities() {
  const data = await apiFetch<{ facilities: RawFacility[] }>('/facilities');
  return data.facilities.map(mapFacility);
}

export async function getFacility(id: number) {
  const data = await apiFetch<{ facility: RawFacility }>(`/facilities/${id}`);
  return mapFacility(data.facility);
}

export async function createFacility(payload: FacilityPayload) {
  const data = await apiFetch<{ facilityId: number }>('/facilities', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.facilityId;
}

export async function updateFacility(id: number, payload: FacilityPayload) {
  await apiFetch(`/facilities/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function listProtocols(query = '') {
  const path = query ? `/protocols?q=${encodeURIComponent(query)}` : '/protocols';
  const data = await apiFetch<{ protocols: RawProtocol[] }>(path);
  return data.protocols.map(mapProtocol);
}

export async function getProtocol(id: number) {
  const data = await apiFetch<{ protocol: RawProtocol }>(`/protocols/${id}`);
  return mapProtocol(data.protocol);
}

export async function createProtocol(payload: ProtocolPayload) {
  const data = await apiFetch<{ protocolId: number }>('/protocols', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.protocolId;
}

export async function updateProtocol(id: number, payload: ProtocolPayload) {
  await apiFetch(`/protocols/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function createFlRound(payload: {
  modelVersionId?: number | null;
  roundNumber: number;
  participants?: number;
  status?: 'pending' | 'aggregating' | 'completed' | 'failed';
  metrics?: Record<string, unknown>;
}) {
  const data = await apiFetch<{ flRoundId: number }>('/models/fl-rounds', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.flRoundId;
}

export async function registerLatestFlRound() {
  return apiFetch<{
    flRoundId: number;
    modelVersionId: number;
    versionLabel: string;
    roundNumber: number;
    participants: number;
  }>('/models/fl-rounds/register-latest', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
