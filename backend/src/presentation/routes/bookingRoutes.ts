import { Router } from 'express';
import { BookingService } from '../../application/services/BookingService';
import { SeatInventoryService } from '../../application/services/SeatInventoryService';
import { MongoBookingRepository } from '../../infrastructure/database/MongoBookingRepository';
import { MongoEventInventoryRepository } from '../../infrastructure/database/MongoEventInventoryRepository';
import { EnvJwtTokenService } from '../../infrastructure/security/EnvJwtTokenService';
import { BookingController } from '../controllers/BookingController';
import { createAuthMiddleware } from '../middlewares/authMiddleware';

export function createBookingRouter(): Router {
  const router = Router();
  const bookingRepository = new MongoBookingRepository();
  const inventoryRepository = new MongoEventInventoryRepository();
  const bookingService = new BookingService(bookingRepository, inventoryRepository);
  const seatInventoryService = new SeatInventoryService(inventoryRepository);
  const controller = new BookingController(bookingService, seatInventoryService);

  const authenticate = createAuthMiddleware(new EnvJwtTokenService());

  router.get('/me', authenticate, controller.getMyBookings);
  router.post('/:id/cancel', authenticate, controller.cancel);

  return router;
}
