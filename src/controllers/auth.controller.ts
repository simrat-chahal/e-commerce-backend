import type { Request, Response, NextFunction } from "express";

import { registerUser, loginUser } from "../services/auth.service";

import { setAuthCookies } from "../utils/cookies";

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
