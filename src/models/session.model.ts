import mongoose, { HydratedDocument, Schema, Types } from "mongoose";

export interface ISession {
  user: Types.ObjectId;
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  replacedBySession?: Types.ObjectId | null;
  userAgent?: string;
  ipAddress?: string;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    refreshTokenHash: {
      type: String,
      required: true,
      select: false,
    },

    expiresAt: {
      type: Date,
      required: true,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    replacedBySession: {
      type: Schema.Types.ObjectId,
      ref: "Session",
      default: null,
    },

    userAgent: {
      type: String,
      trim: true,
    },

    ipAddress: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  },
);

// Find sessions belonging to a user
sessionSchema.index({ user: 1 });

// Find a session using its refresh-token hash
sessionSchema.index({ refreshTokenHash: 1 }, { unique: true });

// Automatically delete expired sessions
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type SessionDocument = HydratedDocument<ISession>;

const Session =
  mongoose.models.Session || mongoose.model<ISession>("Session", sessionSchema);

export default Session;
