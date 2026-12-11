import { EventService } from '../../src/application/services/EventService';
import { IEventRepository } from '../../src/domain/repositories/IEventRepository';
import { Event } from '../../src/domain/entities/Event';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../src/domain/errors/AppErrors';

describe('EventService', () => {
  let eventRepo: jest.Mocked<IEventRepository>;
  let eventService: EventService;

  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const sampleEvent: Event = {
    id: '507f1f77bcf86cd799439011',
    eventCode: 'EVT-101',
    name: 'DevConf 2026',
    venue: 'Convention Center',
    category: 'Technology',
    dateTime: futureDate,
    ticketPrice: 99,
    availableSeats: 200,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    eventRepo = {
      findById: jest.fn(),
      findByEventCode: jest.fn(),
      create: jest.fn(),
      findUpcoming: jest.fn(),
      searchUpcoming: jest.fn(),
      updateById: jest.fn(),
      deleteById: jest.fn(),
    };
    eventService = new EventService(eventRepo);
  });

  describe('createEvent', () => {
    it('creates a new event when eventCode is unique and fields are valid', async () => {
      eventRepo.findByEventCode.mockResolvedValue(null);
      eventRepo.create.mockResolvedValue(sampleEvent);

      const created = await eventService.createEvent({
        eventCode: 'evt-101',
        name: 'DevConf 2026',
        venue: 'Convention Center',
        category: 'Technology',
        dateTime: futureDate.toISOString(),
        ticketPrice: 99,
        availableSeats: 200,
      });

      expect(eventRepo.findByEventCode).toHaveBeenCalledWith('EVT-101');
      expect(eventRepo.create).toHaveBeenCalledWith({
        eventCode: 'EVT-101',
        name: 'DevConf 2026',
        venue: 'Convention Center',
        category: 'Technology',
        dateTime: futureDate,
        ticketPrice: 99,
        availableSeats: 200,
      });
      expect(created.id).toBe(sampleEvent.id);
      expect(created.eventCode).toBe('EVT-101');
    });

    it('rejects duplicate eventCode with ConflictError', async () => {
      eventRepo.findByEventCode.mockResolvedValue(sampleEvent);

      await expect(
        eventService.createEvent({
          eventCode: 'EVT-101',
          name: 'Another Event',
          venue: 'Venue',
          category: 'Tech',
          dateTime: futureDate.toISOString(),
          ticketPrice: 50,
          availableSeats: 50,
        }),
      ).rejects.toThrow(ConflictError);

      expect(eventRepo.create).not.toHaveBeenCalled();
    });

    it('rejects past event date with ValidationError', async () => {
      await expect(
        eventService.createEvent({
          eventCode: 'EVT-102',
          name: 'Old Event',
          venue: 'Venue',
          category: 'Tech',
          dateTime: new Date(Date.now() - 60000).toISOString(),
          ticketPrice: 50,
          availableSeats: 50,
        }),
      ).rejects.toThrow(ValidationError);
    });
  });

  describe('listUpcomingEvents', () => {
    it('returns paginated upcoming events', async () => {
      eventRepo.findUpcoming.mockResolvedValue({
        events: [sampleEvent],
        total: 1,
      });

      const result = await eventService.listUpcomingEvents({ page: '1', limit: '10' });

      expect(eventRepo.findUpcoming).toHaveBeenCalledWith(expect.any(Date), {
        page: 1,
        limit: 10,
      });
      expect(result.events).toHaveLength(1);
      expect(result.pagination).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
    });
  });

  describe('searchEvents', () => {
    it('forwards validated filters and pagination to repository', async () => {
      eventRepo.searchUpcoming.mockResolvedValue({
        events: [sampleEvent],
        total: 1,
      });

      const result = await eventService.searchEvents({
        category: 'Technology',
        minPrice: '50',
        maxPrice: '150',
      });

      expect(eventRepo.searchUpcoming).toHaveBeenCalledWith(
        expect.any(Date),
        expect.objectContaining({
          category: 'Technology',
          minPrice: 50,
          maxPrice: 150,
        }),
        { page: 1, limit: 10 },
      );
      expect(result.events).toHaveLength(1);
    });
  });

  describe('updateEvent', () => {
    it('updates an existing event', async () => {
      eventRepo.findById.mockResolvedValue(sampleEvent);
      eventRepo.updateById.mockResolvedValue({
        ...sampleEvent,
        ticketPrice: 120,
      });

      const updated = await eventService.updateEvent(sampleEvent.id, {
        ticketPrice: 120,
      });

      expect(updated.ticketPrice).toBe(120);
    });

    it('throws NotFoundError when event does not exist', async () => {
      eventRepo.findById.mockResolvedValue(null);

      await expect(
        eventService.updateEvent(sampleEvent.id, { ticketPrice: 120 }),
      ).rejects.toThrow(NotFoundError);
    });

    it('throws ConflictError when changing eventCode to an existing code on another event', async () => {
      eventRepo.findById.mockResolvedValue(sampleEvent);
      eventRepo.findByEventCode.mockResolvedValue({
        ...sampleEvent,
        id: '507f1f77bcf86cd799439099',
        eventCode: 'EVT-999',
      });

      await expect(
        eventService.updateEvent(sampleEvent.id, { eventCode: 'EVT-999' }),
      ).rejects.toThrow(ConflictError);
    });
  });

  describe('deleteEvent', () => {
    it('deletes an existing event', async () => {
      eventRepo.deleteById.mockResolvedValue(true);

      await expect(eventService.deleteEvent(sampleEvent.id)).resolves.toBeUndefined();
      expect(eventRepo.deleteById).toHaveBeenCalledWith(sampleEvent.id);
    });

    it('throws NotFoundError when deleting a missing event', async () => {
      eventRepo.deleteById.mockResolvedValue(false);

      await expect(eventService.deleteEvent(sampleEvent.id)).rejects.toThrow(NotFoundError);
    });
  });
});
