import mongoose from 'mongoose';

const meetingSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    title: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'Spark Meeting'
    },
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    status: {
      type: String,
      enum: ['active', 'ended'],
      default: 'active',
      index: true
    },
    isLocked: {
      type: Boolean,
      default: false
    },
    startedAt: {
      type: Date,
      default: Date.now
    },
    endedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

meetingSchema.index({ hostId: 1, createdAt: -1 });

export const Meeting = mongoose.model('Meeting', meetingSchema);
