import { Request, Response } from 'express';
import { AppDataSource } from '../ormconfig';
import { Event } from '../entities/Event';
import { User } from '../entities/User';
import { AuthRequest } from '../middlewares/authMiddleware';

const eventRepo = AppDataSource.getRepository(Event);
const userRepo = AppDataSource.getRepository(User);

export const addEvent = async (req: AuthRequest, res: Response) => {
  try {
    const { title, description, date, location, totalSeats } = req.body;
    if (!title || !description || !date || !location || !totalSeats) {
      res.status(400).json({ message: 'All fields are required.' });
      return;
    }
    const user = await userRepo.findOne({ where: { id: req.user?.id } });
    if (!user || (user.role !== 'admin' && user.role !== 'super-admin')) {
      res.status(403).json({ message: 'Forbidden' });
      return;
    }
    const event = eventRepo.create({
      title,
      description,
      date: new Date(date),
      location,
      totalSeats,
      availableSeats: totalSeats,
      createdBy: user,
    });
    await eventRepo.save(event);
    res.status(201).json(event);
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to add event', error: err.message });
  }
};

export const getEvents = async (req: Request, res: Response) => {
  try {
    const events = await eventRepo.find({ relations: ['createdBy'] });
    res.json(events);
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to get events', error: err.message });
  }
};

export const getEventById = async (req: Request, res: Response) => {
  try {
    const event = await eventRepo.findOne({ where: { id: Number(req.params.id) }, relations: ['createdBy'] });
    if (!event) {
      res.status(404).json({ message: 'Event not found' });
      return;
    }
    res.json(event);
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to get event', error: err.message });
  }
}; 