import { NextFunction, Request, Response } from 'express';
import { BookingService } from '../../application/services/BookingService';
import { SeatInventoryService } from '../../application/services/SeatInventoryService';
import { UnauthorizedError } from '../../domain/errors/AppErrors';
import type {} from '../types/express';

export class BookingController {
  constructor(
    private readonly bookingService: BookingService,
    private readonly seatInventoryService: SeatInventoryService,
  ) {}

  book = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const result = await this.bookingService.bookTickets(
        req.user.userId,
        String(req.params.id),
        req.body,
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  getMyBookings = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const bookings = await this.bookingService.getMyBookings(req.user.userId);
      res.status(200).json({ bookings });
    } catch (error) {
      next(error);
    }
  };

  cancel = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }

      const booking = await this.bookingService.cancelBooking(
        req.user.userId,
        String(req.params.id),
      );
      res.status(200).json({ booking });
    } catch (error) {
      next(error);
    }
  };

  addSeats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const event = await this.seatInventoryService.addSeats(
        String(req.params.id),
        req.body,
      );
      res.status(200).json({ event });
    } catch (error) {
      next(error);
    }
  };
}
