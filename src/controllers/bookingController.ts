import { Request, Response } from 'express';
import { AppDataSource } from '../ormconfig';
import { Booking, BookingStatus } from '../entities/Booking';
import { Event } from '../entities/Event';
import { User } from '../entities/User';
import { sendEmail } from '../utils/email';
import { AuthRequest } from '../middlewares/authMiddleware';

const bookingRepo = AppDataSource.getRepository(Booking);
const eventRepo = AppDataSource.getRepository(Event);
const userRepo = AppDataSource.getRepository(User);

export const bookTicket = async (req: AuthRequest, res: Response) => {
  try {
    const { eventId, seatCount } = req.body;
    if (!eventId || !seatCount || seatCount < 1) {
      return res.status(400).json({ message: 'Event and seat count are required.' });
    }
    const event = await eventRepo.findOne({ where: { id: eventId } });
    if (!event) {
      return res.status(404).json({ message: 'Event not found.' });
    }
    if (event.availableSeats < seatCount) {
      return res.status(400).json({ message: 'Not enough available seats.' });
    }
    const user = await userRepo.findOne({ where: { id: req.user?.id } });
    if (!user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    // Create booking
    const booking = bookingRepo.create({
      user,
      event,
      seatCount,
      status: BookingStatus.PENDING,
    });
    await bookingRepo.save(booking);
    // Decrease available seats
    event.availableSeats -= seatCount;
    await eventRepo.save(event);
    res.status(201).json(booking);
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to book ticket', error: err.message });
  }
};

export const getBookings = async (req: AuthRequest, res: Response) => {
  try {
    const user = await userRepo.findOne({ where: { id: req.user?.id } });
    if (!user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    const bookings = await bookingRepo.find({
      where: { user: { id: user.id } },
      relations: ['event'],
      order: { createdAt: 'DESC' },
    });
    res.json(bookings);
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to get bookings', error: err.message });
  }
};

export const getBookingById = async (req: Request, res: Response) => {
  // Get booking by ID logic here
  res.send('Get booking by ID endpoint');
};

export const approveBooking = async (req: AuthRequest, res: Response) => {
  try {
    const bookingId = Number(req.params.id);
    const booking = await bookingRepo.findOne({ where: { id: bookingId }, relations: ['user', 'event'] });
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }
    if (booking.status !== BookingStatus.PENDING) {
      return res.status(400).json({ message: 'Booking already processed.' });
    }
    booking.status = BookingStatus.APPROVED;
    await bookingRepo.save(booking);
    // Send approval email
    await sendEmail(
      booking.user.email,
      'Booking Approved',
      `Your booking for event "${booking.event.title}" has been approved!`
    );
    res.json({ message: 'Booking approved', booking });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to approve booking', error: err.message });
  }
};

export const rejectBooking = async (req: AuthRequest, res: Response) => {
  try {
    const bookingId = Number(req.params.id);
    const booking = await bookingRepo.findOne({ where: { id: bookingId }, relations: ['user', 'event'] });
    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }
    if (booking.status !== BookingStatus.PENDING) {
      return res.status(400).json({ message: 'Booking already processed.' });
    }
    booking.status = BookingStatus.REJECTED;
    await bookingRepo.save(booking);
    // Restore seats
    booking.event.availableSeats += booking.seatCount;
    await eventRepo.save(booking.event);
    // Send rejection email
    await sendEmail(
      booking.user.email,
      'Booking Rejected',
      `Your booking for event "${booking.event.title}" was rejected. Please try another event or booking.`
    );
    res.json({ message: 'Booking rejected', booking });
  } catch (err: any) {
    res.status(500).json({ message: 'Failed to reject booking', error: err.message });
  }
}; 