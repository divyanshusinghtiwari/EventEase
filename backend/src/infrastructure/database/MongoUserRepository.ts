import { CreateUserInput, User } from '../../domain/entities/User';
import { ConflictError } from '../../domain/errors/AppErrors';
import { IUserRepository } from '../../domain/repositories/IUserRepository';
import { UserDocument, UserModel } from './models/UserModel';
import { isMongoDuplicateKeyError } from './mongoErrors';

function toDomainUser(doc: UserDocument): User {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash,
    role: doc.role,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export class MongoUserRepository implements IUserRepository {
  async findByEmail(email: string): Promise<User | null> {
    const doc = await UserModel.findOne({ email: email.trim().toLowerCase() }).exec();
    return doc ? toDomainUser(doc) : null;
  }

  async findById(id: string): Promise<User | null> {
    const doc = await UserModel.findById(id).exec();
    return doc ? toDomainUser(doc) : null;
  }

  async create(data: CreateUserInput): Promise<User> {
    try {
      const doc = await UserModel.create({
        name: data.name,
        email: data.email.trim().toLowerCase(),
        passwordHash: data.passwordHash,
        role: data.role,
      });
      return toDomainUser(doc);
    } catch (error) {
      if (isMongoDuplicateKeyError(error)) {
        throw new ConflictError('Email address is already registered');
      }
      throw error;
    }
  }
}
