import { Router } from 'express';
import { BookingService } from '../../application/services/BookingService';
import { EventService } from '../../application/services/EventService';
import { SeatInventoryService } from '../../application/services/SeatInventoryService';
import { MongoBookingRepository } from '../../infrastructure/database/MongoBookingRepository';
import { MongoEventInventoryRepository } from '../../infrastructure/database/MongoEventInventoryRepository';
import { MongoEventRepository } from '../../infrastructure/database/MongoEventRepository';
import { EnvJwtTokenService } from '../../infrastructure/security/EnvJwtTokenService';
import { BookingController } from '../controllers/BookingController';
import { EventController } from '../controllers/EventController';
import { createAuthMiddleware } from '../middlewares/authMiddleware';
import { requireRole } from '../middlewares/roleMiddleware';

export function createEventRouter(): Router {
  const router = Router();
  const eventRepository = new MongoEventRepository();
  const eventService = new EventService(eventRepository);
  const eventController = new EventController(eventService);

  const bookingRepository = new MongoBookingRepository();
  const inventoryRepository = new MongoEventInventoryRepository();
  const bookingService = new BookingService(bookingRepository, inventoryRepository);
  const seatInventoryService = new SeatInventoryService(inventoryRepository);
  const bookingController = new BookingController(bookingService, seatInventoryService);

  const authenticate = createAuthMiddleware(new EnvJwtTokenService());
  const adminOnly = requireRole('admin');

  router.get('/', eventController.listUpcoming);
  router.get('/search', eventController.search);
  router.post('/', authenticate, adminOnly, eventController.create);
  router.put('/:id', authenticate, adminOnly, eventController.update);
  router.delete('/:id', authenticate, adminOnly, eventController.delete);
  router.post('/:id/book', authenticate, bookingController.book);
  router.post('/:id/add-seats', authenticate, adminOnly, bookingController.addSeats);

  return router;
}
