const mongoose = require('mongoose');
const { ISSUE_STATUSES, ISSUE_PRIORITIES, ISSUE_CATEGORIES } = require('../config/constants');

const statusChangeSchema = new mongoose.Schema(
  {
    fromStatus: { type: String, enum: ISSUE_STATUSES, default: null },
    status: { type: String, enum: ISSUE_STATUSES, required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const assignmentChangeSchema = new mongoose.Schema(
  {
    previousTechnicianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TechnicianProfile',
      default: null,
    },
    technicianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TechnicianProfile',
      default: null,
    },
    action: { type: String, enum: ['ASSIGNED', 'REASSIGNED'], required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const issueSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    issueNumber: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    category: { type: String, enum: ISSUE_CATEGORIES, required: true },
    priority: { type: String, enum: ISSUE_PRIORITIES, default: 'MEDIUM', required: true },
    status: { type: String, enum: ISSUE_STATUSES, default: 'OPEN', required: true },
    reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedTechnicianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TechnicianProfile',
      default: null,
    },
    dueDate: { type: Date, default: null },
    location: { type: String, trim: true, maxlength: 240, default: '' },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    // Soft deletion: the document and its history are preserved. Null means active.
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // Internal history for the future Phase 5 activity timeline.
    statusHistory: { type: [statusChangeSchema], default: [] },
    assignmentHistory: { type: [assignmentChangeSchema], default: [] },
  },
  { timestamps: true },
);

issueSchema.index({ organizationId: 1, issueNumber: 1 }, { unique: true });
issueSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
issueSchema.index({ organizationId: 1, reporterId: 1, createdAt: -1 });
issueSchema.index({ organizationId: 1, assignedTechnicianId: 1 });
issueSchema.index({ organizationId: 1, category: 1 });
issueSchema.index({ organizationId: 1, priority: 1 });
issueSchema.index({ organizationId: 1, deletedAt: -1 });

issueSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    organizationId: this.organizationId.toString(),
    issueNumber: this.issueNumber,
    title: this.title,
    description: this.description,
    category: this.category,
    priority: this.priority,
    status: this.status,
    reporterId: this.reporterId.toString(),
    assignedTechnicianId: this.assignedTechnicianId ? this.assignedTechnicianId.toString() : null,
    dueDate: this.dueDate,
    location: this.location,
    resolvedAt: this.resolvedAt,
    closedAt: this.closedAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('Issue', issueSchema);
