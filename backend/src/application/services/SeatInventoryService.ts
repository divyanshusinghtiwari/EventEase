import { PublicEvent, toPublicEvent } from '../../domain/entities/Event';
import { NotFoundError } from '../../domain/errors/AppErrors';
import { IEventInventoryRepository } from '../../domain/repositories/IEventInventoryRepository';
import {
  validateAddSeatsInput,
  validateMongoObjectId,
} from '../validators/bookingValidators';

export class SeatInventoryService {
  constructor(
    private readonly eventInventoryRepository: IEventInventoryRepository,
  ) {}

  async addSeats(eventId: string, rawInput: unknown): Promise<PublicEvent> {
    const validEventId = validateMongoObjectId(eventId, 'event ID');
    const { seats } = validateAddSeatsInput(rawInput);

    const updated = await this.eventInventoryRepository.addSeats(validEventId, seats);
    if (!updated) {
      throw new NotFoundError('Event not found');
    }

    return toPublicEvent(updated);
  }
}
