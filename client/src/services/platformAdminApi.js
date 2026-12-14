import { api } from '../config/api';

export async function stats() {
  const response = await api.get('/api/platform/stats');
  return response.data.data.stats;
}

export async function listTechnicians({
  verificationStatus,
  specialization,
  availability,
  page = 1,
  limit = 20,
} = {}) {
  const response = await api.get('/api/platform/technicians', {
    params: { verificationStatus, specialization, availability, page, limit },
  });
  return response.data.data;
}

export async function getTechnician(technicianId) {
  const response = await api.get(`/api/platform/technicians/${technicianId}`);
  return response.data.data.technician;
}

export async function verifyTechnician(technicianId) {
  const response = await api.post(`/api/platform/technicians/${technicianId}/verify`);
  return response.data.data.technician;
}

export async function suspendTechnician(technicianId, reason) {
  const response = await api.post(`/api/platform/technicians/${technicianId}/suspend`, { reason });
  return response.data.data.technician;
}

export async function auditLogs({ page = 1, limit = 20 } = {}) {
  const response = await api.get('/api/platform/audit-logs', { params: { page, limit } });
  return response.data.data;
}
