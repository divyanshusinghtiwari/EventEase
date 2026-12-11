import {
  validateCreateEventInput,
  validateEventSearchQuery,
  validateUpdateEventInput,
} from '../../src/application/validators/eventValidators';
import { ValidationError } from '../../src/domain/errors/AppErrors';

describe('eventValidators', () => {
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  describe('validateCreateEventInput', () => {
    it('normalizes and validates a valid create payload', () => {
      const result = validateCreateEventInput({
        eventCode: '  evt-101 ',
        name: '  Tech Summit 2026  ',
        venue: '  Main Auditorium  ',
        category: '  Conference  ',
        dateTime: futureDate,
        ticketPrice: 49.5,
        availableSeats: 150,
      });

      expect(result.eventCode).toBe('EVT-101');
      expect(result.name).toBe('Tech Summit 2026');
      expect(result.venue).toBe('Main Auditorium');
      expect(result.category).toBe('Conference');
      expect(result.dateTime).toBeInstanceOf(Date);
      expect(result.ticketPrice).toBe(49.5);
      expect(result.availableSeats).toBe(150);
    });

    it('rejects missing required fields', () => {
      expect(() =>
        validateCreateEventInput({
          eventCode: 'EVT-101',
          name: 'Tech Summit',
        }),
      ).toThrow(ValidationError);
    });

    it('rejects past or invalid event dates', () => {
      expect(() =>
        validateCreateEventInput({
          eventCode: 'EVT-101',
          name: 'Past Event',
          venue: 'Hall A',
          category: 'Music',
          dateTime: pastDate,
          ticketPrice: 20,
          availableSeats: 100,
        }),
      ).toThrow(ValidationError);

      expect(() =>
        validateCreateEventInput({
          eventCode: 'EVT-101',
          name: 'Bad Date Event',
          venue: 'Hall A',
          category: 'Music',
          dateTime: 'not-a-date',
          ticketPrice: 20,
          availableSeats: 100,
        }),
      ).toThrow(ValidationError);
    });

    it('rejects negative or non-numeric ticket prices', () => {
      expect(() =>
        validateCreateEventInput({
          eventCode: 'EVT-101',
          name: 'Summit',
          venue: 'Hall A',
          category: 'Tech',
          dateTime: futureDate,
          ticketPrice: -1,
          availableSeats: 50,
        }),
      ).toThrow(ValidationError);

      expect(() =>
        validateCreateEventInput({
          eventCode: 'EVT-101',
          name: 'Summit',
          venue: 'Hall A',
          category: 'Tech',
          dateTime: futureDate,
          ticketPrice: 'free' as unknown as number,
          availableSeats: 50,
        }),
      ).toThrow(ValidationError);
    });

    it('rejects negative or fractional seat counts', () => {
      expect(() =>
        validateCreateEventInput({
          eventCode: 'EVT-101',
          name: 'Summit',
          venue: 'Hall A',
          category: 'Tech',
          dateTime: futureDate,
          ticketPrice: 25,
          availableSeats: -10,
        }),
      ).toThrow(ValidationError);

      expect(() =>
        validateCreateEventInput({
          eventCode: 'EVT-101',
          name: 'Summit',
          venue: 'Hall A',
          category: 'Tech',
          dateTime: futureDate,
          ticketPrice: 25,
          availableSeats: 10.5,
        }),
      ).toThrow(ValidationError);
    });
  });

  describe('validateUpdateEventInput', () => {
    it('rejects an empty update payload', () => {
      expect(() => validateUpdateEventInput({})).toThrow(ValidationError);
    });

    it('validates partial updates and rejects past dates or invalid seats', () => {
      const valid = validateUpdateEventInput({
        name: ' Updated Name ',
        ticketPrice: 75,
      });
      expect(valid).toEqual({ name: 'Updated Name', ticketPrice: 75 });

      expect(() => validateUpdateEventInput({ dateTime: pastDate })).toThrow(ValidationError);
      expect(() => validateUpdateEventInput({ availableSeats: 1.5 })).toThrow(ValidationError);
      expect(() => validateUpdateEventInput({ ticketPrice: -5 })).toThrow(ValidationError);
    });
  });

  describe('validateEventSearchQuery', () => {
    it('parses valid combined search filters and pagination defaults', () => {
      const startDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
      const endDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();

      const parsed = validateEventSearchQuery({
        name: ' Jazz ',
        venue: ' Arena ',
        category: ' Music ',
        startDate,
        endDate,
        minPrice: '10',
        maxPrice: '100',
        page: '2',
        limit: '5',
      });

      expect(parsed.filters).toEqual({
        name: 'Jazz',
        venue: 'Arena',
        category: 'Music',
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        minPrice: 10,
        maxPrice: 100,
      });
      expect(parsed.pagination).toEqual({ page: 2, limit: 5 });
    });

    it('rejects invalid price bounds, invalid date ranges, and invalid pagination', () => {
      expect(() => validateEventSearchQuery({ minPrice: '-5' })).toThrow(ValidationError);
      expect(() => validateEventSearchQuery({ maxPrice: 'abc' })).toThrow(ValidationError);
      expect(() => validateEventSearchQuery({ minPrice: '100', maxPrice: '50' })).toThrow(
        ValidationError,
      );
      expect(() => validateEventSearchQuery({ startDate: 'bad-date' })).toThrow(ValidationError);
      expect(() =>
        validateEventSearchQuery({
          startDate: '2027-05-10T00:00:00.000Z',
          endDate: '2027-05-01T00:00:00.000Z',
        }),
      ).toThrow(ValidationError);
      expect(() => validateEventSearchQuery({ page: '0' })).toThrow(ValidationError);
      expect(() => validateEventSearchQuery({ limit: '101' })).toThrow(ValidationError);
    });

    it('expands date-only endDate (YYYY-MM-DD) to UTC end-of-day while preserving startDate UTC start-of-day and explicit ISO timestamps', () => {
      const parsed = validateEventSearchQuery({
        startDate: '2027-06-10',
        endDate: '2027-06-15',
      });

      expect(parsed.filters.startDate).toEqual(new Date('2027-06-10T00:00:00.000Z'));
      expect(parsed.filters.endDate).toEqual(new Date('2027-06-15T23:59:59.999Z'));

      const sameDay = validateEventSearchQuery({
        startDate: '2027-06-15',
        endDate: '2027-06-15',
      });
      expect(sameDay.filters.startDate).toEqual(new Date('2027-06-15T00:00:00.000Z'));
      expect(sameDay.filters.endDate).toEqual(new Date('2027-06-15T23:59:59.999Z'));

      const explicitIso = validateEventSearchQuery({
        startDate: '2027-06-10T08:15:00.000Z',
        endDate: '2027-06-15T14:30:00.000Z',
      });
      expect(explicitIso.filters.startDate).toEqual(new Date('2027-06-10T08:15:00.000Z'));
      expect(explicitIso.filters.endDate).toEqual(new Date('2027-06-15T14:30:00.000Z'));
    });

    it('rejects calendar-invalid date-only strings like 2027-02-30', () => {
      expect(() => validateEventSearchQuery({ endDate: '2027-02-30' })).toThrow(ValidationError);
      expect(() => validateEventSearchQuery({ startDate: '2027-13-01' })).toThrow(
        ValidationError,
      );
    });
  });
});
