import { Request, Response } from 'express';
import { AppDataSource } from '../ormconfig';
import { User, UserRole } from '../entities/User';
import { hashPassword } from '../utils/password';
import { sendEmail } from'../utils/email';
import { AuthRequest } from '../middlewares/authMiddleware';

const userRepo = AppDataSource.getRepository(User);

export const addAdmin = async (req: AuthRequest, res: Response) => {
  try {
    const { email, password, name } = req.body;
    const existing = await userRepo.findOne({ where: { email } });
    if (existing) {
      res.status(400).json({ message: 'Email already exists' });
      return;
    }
    const hashed = await hashPassword(password);
    const user = userRepo.create({ email, password: hashed, name, role: UserRole.ADMIN, isApproved: false });
    await userRepo.save(user);
    await sendEmail(user.email, 'Admin Registration', 'Congrats, wait for your approval from super-admin.');
    res.status(201).json({ message: 'Admin created, pending approval', user: { id: user.id, email: user.email, isApproved: user.isApproved } });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to add admin', error: err.message });
  }
};

export const getAdmins = async (req: AuthRequest, res: Response) => {
  try {
    const admins = await userRepo.find({ where: { role: UserRole.ADMIN } });
    res.json(admins);
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to get admins', error: err.message });
  }
};

export const approveAdmin = async (req: AuthRequest, res: Response) => {
  try {
    const admin = await userRepo.findOne({ where: { id: Number(req.params.id), role: UserRole.ADMIN } });
    if (!admin) {
      res.status(404).json({ message: 'Admin not found' });
      return;
    }
    admin.isApproved = true;
    await userRepo.save(admin);
    await sendEmail(admin.email, 'Admin Approved', 'Your admin account has been approved.');
    res.json({ message: 'Admin approved', admin });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to approve admin', error: err.message });
  }
};

export const rejectAdmin = async (req: AuthRequest, res: Response) => {
  try {
    const admin = await userRepo.findOne({ where: { id: Number(req.params.id), role: UserRole.ADMIN } });
    if (!admin) {
      res.status(404).json({ message: 'Admin not found' });
      return;
    }
    await userRepo.delete(admin.id);
    await sendEmail(admin.email, 'Admin Rejected', 'Your admin account request was rejected.');
    res.json({ message: 'Admin rejected and deleted' });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to reject admin', error: err.message });
  }
};

export const getUsers = async (req: AuthRequest, res: Response) => {
  try {
    const users = await userRepo.find();
    res.json(users);
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to get users', error: err.message });
  }
}; 