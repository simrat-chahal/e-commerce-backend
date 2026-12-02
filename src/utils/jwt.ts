import jwt, { JwtPayload } from "jsonwebtoken";
import crypto from "node:crypto";

import { env } from "../config/env";
import { UserRole } from "../models/user.model";

// Token payload types
export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  type: "access";
}

export interface RefreshTokenPayload {
  sub: string;
  sid: string;
  type: "refresh";
}

// Generate access token
export function generateAccessToken(userId: string, role: UserRole): string {
  return jwt.sign(
    {
      role,
      type: "access",
    },
    env.jwt.accessSecret,
    {
      subject: userId,
      expiresIn: env.jwt.accessExpiresIn,
      algorithm: "HS256",
    },
  );
}

// Generate refresh token
export function generateRefreshToken(
  userId: string,
  sessionId: string,
): string {
  return jwt.sign(
    {
      sid: sessionId,
      type: "refresh",
    },
    env.jwt.refreshSecret,
    {
      subject: userId,
      expiresIn: env.jwt.refreshExpiresIn,
      algorithm: "HS256",
    },
  );
}

// Verify access token
export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.jwt.accessSecret, {
    algorithms: ["HS256"],
  });

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    decoded.type !== "access" ||
    typeof decoded.sub !== "string" ||
    !["customer", "admin"].includes(decoded.role as string)
  ) {
    throw new Error("Invalid access token payload");
  }

  return {
    sub: decoded.sub,
    role: decoded.role as UserRole,
    type: "access",
  };
}

// Verify refresh token
export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.jwt.refreshSecret, {
    algorithms: ["HS256"],
  });

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    decoded.type !== "refresh" ||
    typeof decoded.sub !== "string" ||
    typeof decoded.sid !== "string"
  ) {
    throw new Error("Invalid refresh token payload");
  }

  return {
    sub: decoded.sub,
    sid: decoded.sid,
    type: "refresh",
  };
}

// Hash refresh token before storing it in MongoDB
export function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Compare hashes without an ordinary string comparison.
export function compareTokenHashes(hashA: string, hashB: string): boolean {
  const bufferA = Buffer.from(hashA, "hex");
  const bufferB = Buffer.from(hashB, "hex");

  if (bufferA.length !== bufferB.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufferA, bufferB);
}
