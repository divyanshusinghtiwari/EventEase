import { SeatInventoryService } from '../../src/application/services/SeatInventoryService';
import { IEventInventoryRepository } from '../../src/domain/repositories/IEventInventoryRepository';
import { Event } from '../../src/domain/entities/Event';
import { NotFoundError, ValidationError } from '../../src/domain/errors/AppErrors';

describe('SeatInventoryService (addSeats)', () => {
  let inventoryRepo: jest.Mocked<IEventInventoryRepository>;
  let seatService: SeatInventoryService;

  const eventId = '507f1f77bcf86cd799439011';
  const sampleEvent: Event = {
    id: eventId,
    eventCode: 'EVT-401',
    name: 'Cloud Summit',
    venue: 'Hall A',
    category: 'Tech',
    dateTime: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    ticketPrice: 100,
    availableSeats: 50,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    inventoryRepo = {
      findEventById: jest.fn(),
      reserveSeats: jest.fn(),
      restoreSeats: jest.fn(),
      addSeats: jest.fn(),
    };
    seatService = new SeatInventoryService(inventoryRepo);
  });

  it('adds positive integer seats atomically and returns public event', async () => {
    inventoryRepo.addSeats.mockResolvedValue({
      ...sampleEvent,
      availableSeats: 75,
    });

    const updated = await seatService.addSeats(eventId, { seats: 25 });

    expect(inventoryRepo.addSeats).toHaveBeenCalledWith(eventId, 25);
    expect(updated.availableSeats).toBe(75);
  });

  it('rejects invalid eventId or non-positive/fractional seats with ValidationError', async () => {
    await expect(seatService.addSeats('bad-id', { seats: 10 })).rejects.toThrow(
      ValidationError,
    );
    await expect(seatService.addSeats(eventId, { seats: 0 })).rejects.toThrow(
      ValidationError,
    );
    await expect(seatService.addSeats(eventId, { seats: -5 })).rejects.toThrow(
      ValidationError,
    );
    await expect(seatService.addSeats(eventId, { seats: 3.5 })).rejects.toThrow(
      ValidationError,
    );
    expect(inventoryRepo.addSeats).not.toHaveBeenCalled();
  });

  it('throws NotFoundError when event does not exist', async () => {
    inventoryRepo.addSeats.mockResolvedValue(null);

    await expect(seatService.addSeats(eventId, { seats: 10 })).rejects.toThrow(
      NotFoundError,
    );
  });
});
