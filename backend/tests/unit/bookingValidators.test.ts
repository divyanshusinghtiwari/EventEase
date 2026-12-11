import {
  validateAddSeatsInput,
  validateBookTicketsInput,
  validateMongoObjectId,
} from '../../src/application/validators/bookingValidators';
import { ValidationError } from '../../src/domain/errors/AppErrors';

describe('bookingValidators', () => {
  describe('validateMongoObjectId', () => {
    it('accepts a valid 24-hex ObjectId string', () => {
      const id = '507f1f77bcf86cd799439011';
      expect(validateMongoObjectId(id, 'booking ID')).toBe(id);
    });

    it.each(['', '123', 'not-an-object-id', 'zzzzzzzzzzzzzzzzzzzzzzzz'])(
      'rejects invalid ID "%s" with ValidationError',
      (badId) => {
        expect(() => validateMongoObjectId(badId, 'booking ID')).toThrow(
          ValidationError,
        );
      },
    );
  });

  describe('validateBookTicketsInput', () => {
    it('accepts a positive integer ticket count', () => {
      expect(validateBookTicketsInput({ tickets: 1 })).toEqual({ tickets: 1 });
      expect(validateBookTicketsInput({ tickets: 5 })).toEqual({ tickets: 5 });
    });

    it.each([
      {},
      { tickets: 0 },
      { tickets: -2 },
      { tickets: 1.5 },
      { tickets: '2' },
      { tickets: null },
      { tickets: NaN },
      null,
    ])('rejects invalid book payload %p with ValidationError', (payload) => {
      expect(() => validateBookTicketsInput(payload)).toThrow(ValidationError);
    });
  });

  describe('validateAddSeatsInput', () => {
    it('accepts a positive integer seat count', () => {
      expect(validateAddSeatsInput({ seats: 1 })).toEqual({ seats: 1 });
      expect(validateAddSeatsInput({ seats: 25 })).toEqual({ seats: 25 });
    });

    it.each([
      {},
      { seats: 0 },
      { seats: -10 },
      { seats: 2.75 },
      { seats: '10' },
      { seats: null },
      null,
    ])('rejects invalid add-seats payload %p with ValidationError', (payload) => {
      expect(() => validateAddSeatsInput(payload)).toThrow(ValidationError);
    });
  });
});
