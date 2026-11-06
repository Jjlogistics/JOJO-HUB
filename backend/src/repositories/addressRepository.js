import { BaseRepository } from './baseRepository.js'
import * as model from '../models/addressModel.js'
export class AddressRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
