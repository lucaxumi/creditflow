import { ApiProperty } from '@nestjs/swagger';

export class LivenessDto {
  @ApiProperty({ enum: ['ok'] })
  status!: 'ok';

  @ApiProperty({ enum: ['creditflow-api'] })
  service!: 'creditflow-api';
}

export class ReadinessDto {
  @ApiProperty({ enum: ['ready'] })
  status!: 'ready';

  @ApiProperty({ enum: ['ready'] })
  database!: 'ready';
}

export class ReadinessUnavailableDto {
  @ApiProperty({ enum: ['unavailable'] })
  status!: 'unavailable';

  @ApiProperty({ enum: ['unavailable'] })
  database!: 'unavailable';
}
