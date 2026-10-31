import dotenv from "dotenv";
import type { SignOptions } from "jsonwebtoken";

dotenv.config();

function getRequiredEnv(key: string): string {
  const value = process.env[key];

  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}

const accessSecret = getRequiredEnv("JWT_ACCESS_SECRET");
const refreshSecret = getRequiredEnv("JWT_REFRESH_SECRET");

if (accessSecret.length < 32 || refreshSecret.length < 32) {
  throw new Error("JWT secrets must be at least 32 characters long.");
}

if (accessSecret === refreshSecret) {
  throw new Error("Access and refresh JWT secrets must be different.");
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",

  jwt: {
    accessSecret,
    refreshSecret,

    accessExpiresIn: (process.env.JWT_ACCESS_EXPIRES_IN ??
      "15m") as SignOptions["expiresIn"],

    refreshExpiresIn: (process.env.JWT_REFRESH_EXPIRES_IN ??
      "30d") as SignOptions["expiresIn"],
  },
};
