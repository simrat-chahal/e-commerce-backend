import argon2 from "argon2";
import mongoose from "mongoose";

import User from "../models/user.model";
import Session from "../models/session.model";
import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  compareTokenHashes,
  verifyRefreshToken,
} from "../utils/jwt";

import { AppError } from "../utils/app-error";

interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone?: string;
}

interface LoginInput {
  email: string;
  password: string;
}

export async function registerUser(input: RegisterInput) {
  const email = input.email.trim().toLowerCase();

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw new Error("Email is already registered.");
  }

  const hashedPassword = await argon2.hash(input.password, {
    type: argon2.argon2id,
  });

  try {
    const user = await User.create({
      firstName: input.firstName,
      lastName: input.lastName,
      email,
      password: hashedPassword,
      phone: input.phone,
      role: "customer",
    });

    return {
      id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
    };
  } catch (error) {
    // Handles concurrent registration attempts for the same email.
    if (
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000
    ) {
      throw new Error("Email is already registered.");
    }

    throw error;
  }
}

export async function loginUser(input: LoginInput) {
  const email = input.email.trim().toLowerCase();

  const user = await User.findOne({ email }).select("+password");

  if (!user) {
    throw new Error("Invalid email or password.");
  }

  if (!user.isActive) {
    throw new Error("Your account is inactive.");
  }

  const isPasswordValid = await argon2.verify(user.password, input.password);

  if (!isPasswordValid) {
    throw new Error("Invalid email or password.");
  }

  // Create a session ID before generating the refresh token.
  const sessionId = new mongoose.Types.ObjectId();

  const accessToken = generateAccessToken(user._id.toString(), user.role);

  const refreshToken = generateRefreshToken(
    user._id.toString(),
    sessionId.toString(),
  );

  const refreshTokenHash = hashRefreshToken(refreshToken);

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await Session.create({
    _id: sessionId,
    user: user._id,
    refreshTokenHash,
    expiresAt,
  });

  return {
    user: {
      id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
    },
    accessToken,
    refreshToken,
  };
}

export async function refreshAuthTokens(refreshToken: string) {
  // 1. Verify JWT signature, expiration and payload.
  let payload;

  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError("Invalid or expired refresh token.", 401);
  }

  const incomingHash = hashRefreshToken(refreshToken);

  const mongoSession = await mongoose.startSession();

  let newAccessToken = "";
  let newRefreshToken = "";
  let reuseDetected = false;

  try {
    await mongoSession.withTransaction(async () => {
      const now = new Date();

      // 2. Find the original session and explicitly select its hash.
      const oldSession = await Session.findById(payload.sid)
        .select("+refreshTokenHash")
        .session(mongoSession);

      if (!oldSession || oldSession.user.toString() !== payload.sub) {
        throw new AppError("Invalid refresh session.", 401);
      }

      // 3. Detect reuse of a previously revoked refresh token.
      const tokenMatches = compareTokenHashes(
        oldSession.refreshTokenHash,
        incomingHash,
      );

      if (!tokenMatches) {
        throw new AppError("Invalid refresh token.", 401);
      }

      if (oldSession.revokedAt) {
        // A previously rotated token has been presented again.
        // Revoke all currently active sessions for this user.
        await Session.updateMany(
          {
            user: oldSession.user,
            revokedAt: null,
          },
          {
            $set: { revokedAt: now },
          },
          { session: mongoSession },
        );

        reuseDetected = true;
        return;
      }

      if (oldSession.expiresAt <= now) {
        throw new AppError("Refresh session has expired.", 401);
      }

      // 4. Verify that the account still exists and is active.
      const user = await User.findById(payload.sub).session(mongoSession);

      if (!user || !user.isActive) {
        throw new AppError("User account is unavailable.", 401);
      }

      // 5. Create the replacement session.
      const newSessionId = new mongoose.Types.ObjectId();

      newAccessToken = generateAccessToken(user._id.toString(), user.role);

      newRefreshToken = generateRefreshToken(
        user._id.toString(),
        newSessionId.toString(),
      );

      const newRefreshTokenHash = hashRefreshToken(newRefreshToken);

      const newExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      // 6. Atomically revoke the old session.
      const revokeResult = await Session.updateOne(
        {
          _id: oldSession._id,
          user: user._id,
          refreshTokenHash: incomingHash,
          revokedAt: null,
          expiresAt: { $gt: now },
        },
        {
          $set: {
            revokedAt: now,
            replacedBySession: newSessionId,
          },
        },
        { session: mongoSession },
      );

      if (revokeResult.modifiedCount !== 1) {
        throw new AppError("Refresh session is no longer active.", 401);
      }

      // 7. Create the new session.
      await Session.create(
        [
          {
            _id: newSessionId,
            user: user._id,
            refreshTokenHash: newRefreshTokenHash,
            expiresAt: newExpiresAt,
          },
        ],
        { session: mongoSession },
      );
    });
  } finally {
    await mongoSession.endSession();
  }

  if (reuseDetected) {
    throw new AppError(
      "Refresh token reuse detected. Please log in again.",
      401,
    );
  }

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}
