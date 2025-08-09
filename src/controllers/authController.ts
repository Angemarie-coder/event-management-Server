import { Request, Response } from 'express';
import { AppDataSource } from '../ormconfig';
import { User } from '../entities/User';
import { UserRole } from '../entities/User';
import { hashPassword, comparePassword } from '../utils/password';
import { generateToken } from '../utils/jwt';
import { AuthRequest } from '../middlewares/authMiddleware';
import { PasswordResetToken } from '../entities/PasswordResetToken';
import { sendEmail } from '../utils/email';
import crypto from 'crypto';

const userRepo = AppDataSource.getRepository(User);
const tokenRepo = AppDataSource.getRepository(PasswordResetToken);

export const register = async (req: Request, res: Response) => {
  try {
    const { email, password, name, role = 'user' } = req.body;
    const existing = await userRepo.findOne({ where: { email } });
    if (existing) {
      res.status(400).json({ message: 'Email already exists' });
      return;
    }

    const hashed = await hashPassword(password);
    // Regular users are automatically approved, only admins need approval
    const isApproved = role === 'admin' ? false : true;
    const user = userRepo.create({ email, password: hashed, name, role, isApproved });
    await userRepo.save(user);

    // ✅ Notify Super Admin if an admin registers
    if (role === 'admin') {
      const superAdmins = await userRepo.find({ where: { role: UserRole.SUPER_ADMIN } });

      const approvalLink = `${req.protocol}://${req.get('host')}/api/admins/${user.id}/approve`;
      const rejectionLink = `${req.protocol}://${req.get('host')}/api/admins/${user.id}/reject`;

      const message = `
        Hello Super Admin,

        A new admin has requested access:

        Name: ${name}
        Email: ${email}

        ✅ Approve: ${approvalLink}
        ❌ Reject: ${rejectionLink}

        Regards,
        Your Event Management System
      `;

      for (const sa of superAdmins) {
        await sendEmail(sa.email, 'New Admin Registration Request', message);
      }
    }

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        isApproved: user.isApproved
      }
    });
  } catch (err: any) {
    res.status(500).json({ message: 'Registration failed', error: err.message });
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    const user = await userRepo.findOne({ where: { email } });
    if (!user) {
      res.status(400).json({ message: 'Invalid credentials' });
      return;
    }
    if (!user.isApproved) {
      res.status(403).json({ message: 'Account not approved yet' });
      return;
    }
    const valid = await comparePassword(password, user.password);
    if (!valid) {
      res.status(400).json({ message: 'Invalid credentials' });
      return;
    }
    const token = generateToken({ id: user.id, role: user.role });
    res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
  } catch (err: any) {
    res.status(500).json({ message: 'Login failed', error: err.message });
  }
};

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    const user = await userRepo.findOne({ where: { email } });
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60); // 1 hour
    const resetToken = tokenRepo.create({ user, token, expiresAt });
    await tokenRepo.save(resetToken);
    const resetLink = `${req.protocol}://${req.get('host')}/reset-password?token=${token}`;
    await sendEmail(user.email, 'Password Reset', `Reset your password: ${resetLink}`);
    res.json({ message: 'Password reset email sent' });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to send reset email', error: err.message });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { token, newPassword } = req.body;
    const resetToken = await tokenRepo.findOne({ where: { token }, relations: ['user'] });
    if (!resetToken || resetToken.expiresAt < new Date()) {
      res.status(400).json({ message: 'Invalid or expired token' });
      return;
    }
    const user = resetToken.user;
    user.password = await hashPassword(newPassword);
    await userRepo.save(user);
    await tokenRepo.delete({ id: resetToken.id });
    res.json({ message: 'Password reset successful' });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to reset password', error: err.message });
  }
};

export const getProfile = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }
    const user = await userRepo.findOne({ where: { id: req.user.id } });
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    res.json({ id: user.id, email: user.email, name: user.name, role: user.role, isApproved: user.isApproved });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to get profile', error: err.message });
  }
};

export const verifyEmail = async (req: Request, res: Response) => {
  try {
    const { token } = req.query;
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ message: 'Invalid or missing token' });
    }
    // Find user by verification token
    const user = await userRepo.findOne({ where: { verificationToken: token } });
    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired verification token' });
    }
    user.isVerified = true;
    user.verificationToken = undefined;
    await userRepo.save(user);
    res.json({ message: 'Email verified successfully' });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to verify email', error: err.message });
  }
};