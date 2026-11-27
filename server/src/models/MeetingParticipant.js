import mongoose from 'mongoose';

const meetingParticipantSchema = new mongoose.Schema(
  {
    meetingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Meeting',
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    guestId: {
      type: String,
      default: null
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    role: {
      type: String,
      enum: ['host', 'participant', 'guest'],
      default: 'participant'
    },
    socketId: {
      type: String,
      required: true,
      index: true
    },
    isAudioMuted: {
      type: Boolean,
      default: false
    },
    isVideoOff: {
      type: Boolean,
      default: false
    },
    isScreenSharing: {
      type: Boolean,
      default: false
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    joinedAt: {
      type: Date,
      default: Date.now
    },
    leftAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

meetingParticipantSchema.index({ meetingId: 1, isActive: 1 });
meetingParticipantSchema.index({ socketId: 1, isActive: 1 });

export const MeetingParticipant = mongoose.model('MeetingParticipant', meetingParticipantSchema);
