import mongoose from 'mongoose';

const AVATAR_COLORS = [
  '#FF5A1F',
  '#0EA5E9',
  '#10B981',
  '#8B5CF6',
  '#EC4899',
  '#F59E0B',
  '#14B8A6'
];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    avatarColor: {
      type: String,
      default: () => AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]
    }
  },
  {
    timestamps: true
  }
);

userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    avatarColor: this.avatarColor,
    createdAt: this.createdAt
  };
};

export const User = mongoose.model('User', userSchema);
