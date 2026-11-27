import mongoose from 'mongoose';

const meetingHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    meetingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Meeting',
      required: true
    },
    meetingCode: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    meetingTitle: {
      type: String,
      trim: true,
      default: 'Spark Meeting'
    },
    role: {
      type: String,
      enum: ['host', 'participant'],
      default: 'participant'
    },
    joinedAt: {
      type: Date,
      default: Date.now
    },
    leftAt: {
      type: Date,
      default: null
    },
    durationSeconds: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  {
    timestamps: true
  }
);

meetingHistorySchema.index({ userId: 1, joinedAt: -1 });
meetingHistorySchema.index({ userId: 1, meetingId: 1 }, { unique: true });

export const MeetingHistory = mongoose.model('MeetingHistory', meetingHistorySchema);
