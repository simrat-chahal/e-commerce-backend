import type { Request, Response, NextFunction } from "express";

import {
  registerUser,
  loginUser,
  refreshAuthTokens,
} from "../services/auth.service";

import {
  clearAuthCookies,
  REFRESH_COOKIE,
  setAuthCookies,
} from "../utils/cookies";
import User from "../models/user.model";
import { AppError } from "../utils/app-error";

export async function register(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = await registerUser(req.body);

    return res.status(201).json({
      success: true,
      message: "Registration successful.",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await loginUser(req.body);

    setAuthCookies(res, result.accessToken, result.refreshToken);

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      data: result.user,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMe(req: Request, res: Response) {
  try {
    const user = await User.findById(req.user?.id).select("-password");

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "User account is unavailable.",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
      },
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve user information.",
    });
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const refreshToken = req.cookies?.[REFRESH_COOKIE];

    if (!refreshToken || typeof refreshToken !== "string") {
      clearAuthCookies(res);

      return res.status(401).json({
        success: false,
        message: "Refresh token is required.",
      });
    }

    const tokens = await refreshAuthTokens(refreshToken);

    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    return res.status(200).json({
      success: true,
      message: "Tokens refreshed successfully.",
    });
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 401) {
      clearAuthCookies(res);
    }

    next(error);
  }
}
