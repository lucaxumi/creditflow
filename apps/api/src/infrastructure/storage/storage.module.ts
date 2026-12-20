import { Module } from '@nestjs/common';
import { ConfigModule } from '../../config/config.module';
import { ObjectStorage } from './object-storage.service';

@Module({ imports: [ConfigModule], providers: [ObjectStorage], exports: [ObjectStorage] })
export class StorageModule {}
