import type { Request, Response, NextFunction } from "express";

import { verifyAccessToken } from "../utils/jwt";
import { ACCESS_COOKIE } from "../utils/cookies";

export function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[ACCESS_COOKIE];

    if (!token || typeof token !== "string") {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please log in.",
      });
    }

    const payload = verifyAccessToken(token);

    req.user = {
      id: payload.sub,
      role: payload.role,
    };

    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired access token.",
    });
  }
}
