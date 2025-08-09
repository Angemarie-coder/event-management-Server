import { Router } from 'express';
import { register, login, forgotPassword, resetPassword, getProfile, verifyEmail } from '../controllers/authController';
import { authenticateJWT } from '../middlewares/authMiddleware';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/profile', authenticateJWT, getProfile);
router.get('/verify-email', verifyEmail);

export default router; 