import { Event } from '../entities/Event';

export interface IEventInventoryRepository {
  findEventById(id: string): Promise<Event | null>;
  reserveSeats(eventId: string, tickets: number, now: Date): Promise<Event | null>;
  restoreSeats(eventId: string, tickets: number): Promise<Event | null>;
  addSeats(eventId: string, seats: number): Promise<Event | null>;
}
